"""Regenerate data/people/, the well-known people behind the People page.

Usage:
    python tools/build_people_data.py WORK_FOLDER
    python tools/build_people_data.py WORK_FOLDER --add

Asks the Wikidata Query Service (CC0) for people with articles in many languages, and the Open
Gauquelin Database (CC BY-SA 4.0) for times of birth. Answers are kept in WORK_FOLDER, so that a
run that was cut short goes on where it stopped; the whole takes about two hours. With --add the
people who are in the list already stay as they are, and only those who are missing are asked about.

Wikidata gives whole dates in the Gregorian calendar whatever the source had, and says which that
was. A month or year alone is given as in the source. "0970s" is a decade, "-001400c" the 14th
century BC and "-002000m" a millennium.
"""
import csv
import gzip
import io
import json
import math
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from functools import lru_cache

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, ROOT)

from astronomy.times import GREGORIAN, JULIAN as JULIAN_CALENDAR, calendar_date, julian_day  # noqa: E402
from city_search import local_utc_offsets, normalize_name  # noqa: E402
from moments import parse_local  # noqa: E402

PEOPLE_PATH = os.path.join(ROOT, "data", "people", "people.tsv.gz")
PROPOSED_PATH = os.path.join(ROOT, "data", "people", "proposed_births.json")
TIMES_PATH = os.path.join(ROOT, "data", "people", "birth_times.tsv")
CITIES_PATH = os.path.join(ROOT, "data", "cities.tsv.gz")

SPARQL = "https://query.wikidata.org/sparql"
TIMES_URL = "https://opengauquelin.org/download/ogdb-time.csv.zip"
AGENT = "synchro-observatory-build/1.0 (data import script)"

# How well known a person is: the number of Wikipedias and sister projects with an article.
LEAST_ARTICLES = 15
LEAST_ARTICLES_WITH_TIME = 8  # for those whose time of birth is known
MOST_ARTICLES = 420
# Asia, Africa, Latin America and Oceania write in few of the languages that have a Wikipedia, so their people have fewer
# articles for the same fame.
LEAST_ARTICLES_AFAR = 8  # but not in sport, where every player of a national team has as many
LEAST_ARTICLES_OLD_AFAR = 4  # for those born before OLD, and artists of any time
OLD = 1900
BATCH = 800
AT_ONCE = 4  # the service allows five

JULIAN = "Q1985786"
MOST_NAMES = 20  # besides the main one
PRECISIONS = {"6": "millennium", "7": "century", "8": "decade", "9": "year", "10": "month", "11": "day"}
EXACTNESS = ("day", "month", "year", "decade", "century", "millennium")
# People, figures of the Bible, and people of whom it is disputed whether they lived, such as Homer.
KINDS = "wd:Q5 wd:Q20643955 wd:Q21070568"
# Wikidata has these only as legendary: Yellow Emperor, Shennong, Yao, Shun, Gilgamesh and Oduduwa of the Yoruba. The others have no
# date there at all, though it is known that they lived long ago.
LEGENDARY = tuple("""
    Q29201 Q313336 Q819556 Q313342 Q159709 Q1750413
    Q379898 Q1792784 Q574679 Q44853 Q237381 Q5767200 Q2353373 Q196653 Q235097 Q313856 Q349653 Q335304 Q755755 Q16206163 Q237851 Q984630
    Q234825 Q263512 Q968582 Q6824822 Q716237 Q44277 Q231068 Q1175697 Q1338403 Q2703023 Q2746669 Q1343039 Q2599441
""".split())

ARAB_LEAGUE = "Q7172"
# Countries that Wikidata has in Asia, but most of whose people lived elsewhere, and some of novels and films.
NOT_ASIA = set("""
    Q159 Q15180 Q1606043 Q139319 Q4304392 Q61292 Q6605 Q6809 Q5971 Q5338 Q190513 Q5118 Q1157215
    Q644636 Q178897 Q181254 Q178913 Q682167 Q13405524 Q766543 Q6680233 Q406 Q16869 Q1379299 Q7204 Q31063
    Q3812458 Q1161521 Q1933477
""".split())
# The same for the other continents: Spain, Portugal, Persia, Macedonia and the like, and Wakanda.
NOT_THERE = set("""
    Q217196 Q766543 Q1044536 Q903779 Q13405524 Q124003554 Q389688 Q83891 Q41137 Q10914393 Q7204 Q5813 Q104472514 Q104471321
    Q898025 Q766099 Q26760958 Q66759193 Q2804040 Q3091514 Q3472725 Q107217674 Q391189 Q56772881 Q1152445
""".split())
# North America is not asked for as a whole, as it has the United States and Canada: these are Mexico, Central America and the Caribbean.
MIDDLE_AMERICA = """
    Q96 Q170603 Q1109279 Q5062192 Q288200 Q2608489 Q794210 Q124841467 Q2605410 Q28567
    Q800 Q792 Q811 Q804 Q774 Q783 Q242 Q1643555 Q190025 Q9063401 Q2077243 Q738264
    Q241 Q2039931 Q14905932 Q786 Q790 Q861551 Q766 Q2526023 Q1183 Q541745 Q754 Q7842409 Q244 Q778 Q781 Q784 Q769 Q763 Q760 Q757
    Q17012 Q17054 Q126125 Q25227 Q1796551 Q25228 Q21203 Q25396 Q25305 Q5785 Q25279 Q13353 Q25528 Q18221 Q11703 Q829655
    Q199821 Q1141215 Q630882
""".split()
# Name, what the countries belong to, more countries, those left out, and those asked about one by one, as the service cannot give
# the people of several large ones at once.
AFAR = (
    ("asia", f"{{ ?c wdt:P30 wd:Q48 }} UNION {{ ?c wdt:P463 wd:{ARAB_LEAGUE} }}", (), NOT_ASIA, ("Q17", "Q668", "Q43", "Q148", "Q794", "Q801", "Q884")),
    ("africa", "?c wdt:P30 wd:Q15", (), NOT_THERE, ("Q258", "Q1033", "Q11768", "Q79", "Q12560")),
    ("america", "?c wdt:P30 wd:Q18", MIDDLE_AMERICA, NOT_THERE, ("Q155", "Q414", "Q96", "Q298", "Q739", "Q419", "Q77", "Q717", "Q241")),
    ("oceania", "VALUES ?continent { wd:Q55643 wd:Q3960 wd:Q538 } ?c wdt:P30 ?continent", (), NOT_THERE, ("Q408", "Q664")),
)
# Islands and coasts that belong to France, the Netherlands, the United States or New Zealand, whose people are citizens of these.
TERRITORIES = """
    Q30971 Q33788 Q35555 Q17070 Q17063 Q17012 Q17054 Q3769 Q1183 Q11703 Q16641 Q16635 Q21203 Q25279 Q26988
""".split()


def ask(query):
    """Rows of the answer as lists of plain values."""
    for attempt in range(6):
        request = urllib.request.Request(
            SPARQL, data=urllib.parse.urlencode({"query": query}).encode(),
            headers={"User-Agent": AGENT, "Accept": "text/csv"},
        )
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                text = response.read().decode("utf-8")
            if "java.util.concurrent.TimeoutException" in text or "\tat com.bigdata" in text:
                raise ValueError("The service ran out of time.")
            head, *rows = csv.reader(io.StringIO(text))
            if not text.endswith("\n") or any(len(row) != len(head) for row in rows):
                raise ValueError("The answer broke off.")
            return [[value.removeprefix("http://www.wikidata.org/entity/") for value in row] for row in rows]
        except urllib.error.HTTPError as error:
            pause = int(error.headers.get("Retry-After") or 0)
            time.sleep(max(pause, 5 * 2 ** attempt))
        except (OSError, ValueError):
            time.sleep(5 * 2 ** attempt)
    raise RuntimeError("Wikidata does not answer.")


def kept(folder, name, load):
    """What `load()` gives, or gave in an earlier run."""
    path = os.path.join(folder, name + ".json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as source:
            return json.load(source)
    found = load()
    with open(path + ".part", "w", encoding="utf-8") as output:
        json.dump(found, output, ensure_ascii=False)
    os.replace(path + ".part", path)
    return found


def births(folder, least):
    """{ person: [articles, [[time, precision, calendar], ...]] }, only the best statements of each."""
    def load(articles):
        return kept(folder, f"births-{articles}", lambda: ask(f"""
            SELECT DISTINCT ?p ?t ?precision ?calendar WHERE {{
              VALUES ?kind {{ {KINDS} }}
              ?p wikibase:sitelinks {articles} ; wdt:P31 ?kind .
              OPTIONAL {{
                ?p p:P569 ?s . ?s a wikibase:BestRank ; psv:P569 ?v .
                ?v wikibase:timeValue ?t ; wikibase:timePrecision ?precision ; wikibase:timeCalendarModel ?calendar .
              }}
            }}"""))

    numbers = range(least, MOST_ARTICLES)
    people = {}
    with ThreadPoolExecutor(AT_ONCE) as pool:
        for articles, rows in zip(numbers, pool.map(load, numbers)):
            for person, *born in rows:
                statements = people.setdefault(person, [articles, []])[1]
                if born[0]:
                    statements.append(born)
    return people


def people_from_afar(folder):
    """{ person: articles } for those with fewer articles than the others need: by citizenship, or else by the place of birth,
    which the service can tell only of those with a few more articles, or by the places of birth and death together."""
    asked, everywhere = [], set()
    for name, belong, more, left_out, large in AFAR:
        countries = {row[0] for row in kept(folder, f"{name}-countries", lambda: ask(f"""
            SELECT DISTINCT ?c WHERE {{ {belong} . FILTER EXISTS {{ [] wdt:P27 ?c }} }}"""))}
        countries = (countries | set(more)) - left_out - everywhere
        everywhere |= countries
        others = sorted(countries - set(large))
        groups = [[country] for country in large if country in countries] + [others[start:start + 25] for start in range(0, len(others), 25)]
        asked += [(name, group, articles) for group in groups for articles in range(LEAST_ARTICLES_OLD_AFAR, LEAST_ARTICLES)]

    def citizens(item):
        name, group, articles = item
        return articles, kept(folder, f"{name}-{group[0]}-{len(group)}-{articles}", lambda: ask(f"""
            SELECT DISTINCT ?p WHERE {{
              VALUES ?c {{ {" ".join("wd:" + country for country in group)} }}
              ?p wikibase:sitelinks {articles} ; wdt:P27 ?c ; wdt:P31 wd:Q5 .
            }}"""))

    def without_country(articles):
        return articles, kept(folder, f"afar-born-{articles}", lambda: ask(f"""
            SELECT DISTINCT ?p ?c WHERE {{
              hint:Query hint:optimizer "None" .
              ?p wikibase:sitelinks {articles} ; wdt:P19 ?place . FILTER NOT EXISTS {{ ?p wdt:P27 [] }}
              ?p wdt:P31 wd:Q5 . ?place wdt:P17 ?c .
            }}"""))

    def lived_there(countries):
        """Those who were born and died there, or died there and nothing else is known, but have another citizenship or none."""
        return kept(folder, f"lived-{countries[0]}-{len(countries)}", lambda: ask(f"""
            SELECT DISTINCT ?p ?articles WHERE {{
              hint:Query hint:optimizer "None" .
              VALUES ?c {{ {" ".join("wd:" + country for country in countries)} }}
              ?place wdt:P17 ?c . ?p wdt:P20 ?place ; wikibase:sitelinks ?articles .
              FILTER(?articles >= {LEAST_ARTICLES_OLD_AFAR} && ?articles < {LEAST_ARTICLES})
              ?p wdt:P31 wd:Q5 . FILTER NOT EXISTS {{ ?p wdt:P27 ?c }}
              OPTIONAL {{ ?p wdt:P19/wdt:P17 ?born }}
              FILTER(?born = ?c || !BOUND(?born) && NOT EXISTS {{ ?p wdt:P27 [] }})
            }}"""))

    def born_in_territory(territory):
        return kept(folder, f"territory-{territory}", lambda: ask(f"""
            SELECT DISTINCT ?p ?articles WHERE {{
              hint:Query hint:optimizer "None" .
              ?place wdt:P131* wd:{territory} . ?p wdt:P19 ?place ; wikibase:sitelinks ?articles .
              FILTER(?articles >= {LEAST_ARTICLES_OLD_AFAR} && ?articles < {LEAST_ARTICLES})
              ?p wdt:P31 wd:Q5 .
            }}"""))

    # Large countries alone, the others eight at a time.
    alone = [country for *_, large in AFAR for country in large if country in everywhere]
    others = sorted(everywhere - set(alone))
    by_place = [[country] for country in alone] + [others[start:start + 8] for start in range(0, len(others), 8)]
    people = {}
    with ThreadPoolExecutor(AT_ONCE) as pool:
        for rows in [*pool.map(lived_there, by_place), *pool.map(born_in_territory, TERRITORIES)]:
            people.update((person, int(articles)) for person, articles in rows)
        for articles, rows in pool.map(citizens, asked):
            people.update((row[0], articles) for row in rows)
        for articles, rows in pool.map(without_country, range(LEAST_ARTICLES_AFAR, LEAST_ARTICLES)):
            people.update((person, articles) for person, country in rows if country in everywhere)
    return people


def in_batches(folder, name, ids, query):
    """The rows of `query(values)` for all ids, a batch at a time."""
    ids = sorted(ids, key=lambda item: int(item[1:]))
    batches = [ids[start:start + BATCH] for start in range(0, len(ids), BATCH)]

    def load(number):
        values = " ".join("wd:" + item for item in batches[number])
        return kept(folder, f"{name}-{batches[number][0]}-{len(batches[number])}", lambda: ask(query(values)))

    with ThreadPoolExecutor(AT_ONCE) as pool:
        return [row for rows in pool.map(load, range(len(batches))) for row in rows]


def births_query(values):
    return f"""
        SELECT ?p ?t ?precision ?calendar WHERE {{
          VALUES ?p {{ {values} }}
          ?p p:P569 ?s . ?s a wikibase:BestRank ; psv:P569 ?v .
          ?v wikibase:timeValue ?t ; wikibase:timePrecision ?precision ; wikibase:timeCalendarModel ?calendar .
        }}"""


def other_dates_query(values):
    """For people whose best date is "unknown": the dates that are given besides."""
    return f"""
        SELECT ?p ?kind ?t ?precision ?calendar WHERE {{
          VALUES ?p {{ {values} }}
          VALUES (?claim ?value ?kind) {{ (p:P569 psv:P569 "birth") (p:P570 psv:P570 "death") }}
          ?p ?claim ?s . ?s ?value ?v ; wikibase:rank ?rank . FILTER(?rank != wikibase:DeprecatedRank)
          ?v wikibase:timeValue ?t ; wikibase:timePrecision ?precision ; wikibase:timeCalendarModel ?calendar .
        }}"""


def legendary_query(values):
    return f"""
        SELECT DISTINCT ?p WHERE {{
          VALUES ?p {{ {values} }} VALUES ?kind {{ {KINDS.removeprefix("wd:Q5 ")} }} ?p wdt:P31 ?kind .
        }}"""


def fame_query(values):
    return f"SELECT ?p ?articles WHERE {{ VALUES ?p {{ {values} }} ?p wikibase:sitelinks ?articles . }}"


def names_query(values):
    return f"""
        SELECT ?p ?kind ?text WHERE {{
          VALUES ?p {{ {values} }}
          {{ ?p rdfs:label ?text . FILTER(LANG(?text) IN ("en", "ru", "mul")) BIND(CONCAT("label-", LANG(?text)) AS ?kind) }}
          UNION {{ ?p skos:altLabel ?text . FILTER(LANG(?text) IN ("en", "ru", "mul")) BIND("other" AS ?kind) }}
          UNION {{ ?p schema:description ?text . FILTER(LANG(?text) = "en") BIND("description" AS ?kind) }}
        }}"""


def facts_query(values):
    return f"""
        SELECT ?p ?kind ?value ?precision WHERE {{
          VALUES ?p {{ {values} }}
          {{ ?p wdt:P106 ?value . BIND("occupation" AS ?kind) }}
          UNION {{ ?p wdt:P19 ?value . BIND("place" AS ?kind) }}
          UNION {{ ?p p:P570 ?s . ?s a wikibase:BestRank ; psv:P570 ?v .
                   ?v wikibase:timeValue ?value ; wikibase:timePrecision ?precision . BIND("death" AS ?kind) }}
          UNION {{ ?p p:P570 ?s . ?s a wikibase:BestRank, wdno:P570 . BIND("living" AS ?kind) }}
          UNION {{ ?p p:P1317/psv:P1317 ?v . ?v wikibase:timeValue ?value ; wikibase:timePrecision ?precision . BIND("active" AS ?kind) }}
          UNION {{ ?p p:P2031/psv:P2031 ?v . ?v wikibase:timeValue ?value ; wikibase:timePrecision ?precision . BIND("active" AS ?kind) }}
        }}"""


def places_query(values):
    return f"""
        SELECT ?p ?name ?at ?country WHERE {{
          VALUES ?p {{ {values} }}
          ?p wdt:P625 ?at .
          OPTIONAL {{ ?p rdfs:label ?en . FILTER(LANG(?en) = "en") }}
          OPTIONAL {{ ?p rdfs:label ?mul . FILTER(LANG(?mul) = "mul") }}
          BIND(COALESCE(?en, ?mul) AS ?name)
          OPTIONAL {{ ?p wdt:P17 ?c . ?c rdfs:label ?country . FILTER(LANG(?country) = "en") }}
        }}"""


def near_places_query(values):
    """For places without coordinates, such as former names of cities: what they became, or what they lie in."""
    return f"""
        SELECT ?p ?name ?at ?country WHERE {{
          VALUES ?p {{ {values} }}
          ?p wdt:P1366|wdt:P131|wdt:P276|wdt:P361 ?near . ?near wdt:P625 ?at .
          ?p rdfs:label ?name . FILTER(LANG(?name) = "en")
          OPTIONAL {{ ?near wdt:P17 ?c . ?c rdfs:label ?country . FILTER(LANG(?country) = "en") }}
        }}"""


def references_query(values):
    return f"""
        SELECT ?p ?t (COUNT(?r) AS ?references) WHERE {{
          VALUES ?p {{ {values} }}
          ?p p:P569 ?s . ?s a wikibase:BestRank ; psv:P569/wikibase:timeValue ?t .
          OPTIONAL {{ ?s prov:wasDerivedFrom ?r }}
        }} GROUP BY ?p ?t"""


def labels_query(values):
    return f"""
        SELECT ?p ?name WHERE {{
          VALUES ?p {{ {values} }} ?p rdfs:label ?name . FILTER(LANG(?name) = "en")
        }}"""


def candidate_names_query(values):
    return f"""
        SELECT DISTINCT ?p ?text WHERE {{
          VALUES ?p {{ {values} }}
          ?p rdfs:label|skos:altLabel ?text . FILTER(LANG(?text) IN ("en", "mul", "fr", "de", "it", "nl"))
        }}"""


# ---- Dates -----------------------------------------------------------------------------------

def iso_day(value):
    """1452-04-24T00:00:00Z -> 1452-04-24, and years before 1 with six digits as JavaScript has them."""
    year, rest = re.match(r"([+-]?\d+)(-\d\d-\d\d)T", value).groups()
    return (f"{int(year):04d}" if int(year) >= 0 else f"{int(year):07d}") + rest


def known_part(value, precision):
    day = iso_day(value)
    year = day[:-6]
    return {
        "day": day, "month": day[:-3], "year": year,
        # The decade is 0970 for all its years, but a century can be the 1400 or the 1301 of the 14th.
        "decade": f"{year[:-1]}0s", "century": year + "c", "millennium": year + "m",
    }[precision]


def last_year_of(birth, precision):
    """The latest year that a date of birth can mean."""
    year = year_of(birth)
    return {"decade": year + 9, "century": -(-year // 100) * 100, "millennium": -(-year // 1000) * 1000}.get(precision, year)


def year_of(day):
    return int(re.match(r"-?\d+", day)[0])


def calendar_of(day, calendar):
    """Before October 1582 there was no Gregorian calendar, so a date that is marked as such then is doubtful."""
    if calendar == JULIAN:
        return "julian"
    return "doubtful" if year_of(day) < 1582 or day < "1582-10-15" else "gregorian"


def from_julian(day):
    """The Gregorian date of a day that is written in the Julian calendar."""
    year, month, number = map(int, re.match(r"(-?\d+)-(\d\d)-(\d\d)", day).groups())
    year, month, number, _ = calendar_date(julian_day(year, month, number, 12, JULIAN_CALENDAR), GREGORIAN)
    return iso_day(f"{year}-{month:02d}-{number:02d}T")


def choose_birth(statements, references):
    """The most exact date, of several the one with the most sources; and the other days given."""
    known = []
    for t, p, calendar in statements:
        precision = PRECISIONS.get(p)
        if not precision:
            continue
        born = known_part(t, precision)
        sources = references.get(born, 0)
        calendar = calendar_of(born, calendar) if precision == "day" else ""
        # The well-known days of birth among them, such as 16 December 1485 of Catherine of Aragon, are all Julian ones.
        if calendar == "doubtful":
            born = from_julian(born)
        known.append((born, precision, calendar, sources))
    if not known:
        return None
    known.sort(key=lambda item: (EXACTNESS.index(item[1]), item[2] == "doubtful", -item[3], item[0]))
    birth, precision, calendar, _ = known[0]
    others = sorted({born for born, exact, *_ in known if exact == precision and born != birth})
    return birth, precision, calendar, others


# ---- Places ----------------------------------------------------------------------------------

class Cities:
    """The nearest city of our own list, for time zones."""

    def __init__(self):
        self.cells = defaultdict(list)
        with gzip.open(CITIES_PATH, "rt", encoding="utf-8", newline="\n") as source:
            for line in source:
                _, _, country, lat, lon, _, zone, _ = line.rstrip("\n").split("\t")
                self.cells[int(float(lat) // 2), int(float(lon) // 2)].append((float(lat), float(lon), country, zone))

    def nearest(self, lat, lon):
        here = int(lat // 2), int(lon // 2)
        shrink = max(0.05, math.cos(math.radians(lat)))
        for reach in (1, 3, 8, 90):
            near = [city for i in range(-reach, reach + 1) for j in range(-reach, reach + 1)
                    for city in self.cells.get((here[0] + i, (here[1] + j + 90) % 180 - 90), ())]
            if near:
                return min(near, key=lambda city: (city[0] - lat) ** 2 + (((city[1] - lon + 180) % 360 - 180) * shrink) ** 2)


COUNTRY_NAMES = {
    "People's Republic of China": "China", "Kingdom of the Netherlands": "Netherlands",
    "Kingdom of Denmark": "Denmark", "Republic of Ireland": "Ireland",
}


def describe_places(rows, cities):
    found = {}
    for place, name, at, country in rows:
        point = re.match(r"Point\((\S+) (\S+)\)", at)
        if not point:
            continue
        lon, lat = map(float, point.groups())
        if place not in found:
            found[place] = {"name": name, "lat": lat, "lon": lon, "countries": set()}
        if country:
            found[place]["countries"].add(COUNTRY_NAMES.get(country, country))
    for place in found.values():
        _, _, near, place["zone"] = cities.nearest(place["lat"], place["lon"])
        countries = place.pop("countries")
        country = near if near in countries or not countries else min(countries)
        place["country"] = "" if country == place["name"] else country
    return found


# ---- Fields ----------------------------------------------------------------------------------

# The first line that fits the English name of an occupation says its field.
FIELD_WORDS = [
    ("sport", r"player|footballer|sport|athlet|coach|racing|racer|cyclist|boxer|wrestl|swimmer|skier|skater|runner|jumper|thrower|golfer|gymnast|fencer|rower|judoka|karateka|martial|referee|driver|biathlete|triathl|climber|mountaineer|canoeist|surfer|sprinter|pentathl|decathl|heptathl|weightlift|archer|equestrian|jockey|cricketer|kayaker|olympic competitor|competitor in|bobsled|luger|curler|diver|snowboard|figure skat|snooker|darts|kickbox|taekwondo|sumo|rikishi|matador|bullfight|torero|powerlift|bodybuild|marathon|alpine|cross-country|middle-distance|long-distance|speed skat|short track|ice dancer|racewalk|discus|javelin|high jump|long jump|triple jump|shot put|hammer throw|competitive|professional wrestl|amateur wrestl|artistic gymnast|mixed martial|motorcycle|racing automobile|formula one|rally|track and field|american football|canadian football|rugby|ice hockey|field hockey|water polo|beach volley|football|sport shooter|sumo|chess|go player|shogi|esports|professional gamer|pole vault|manager of association|association football|sports|hurdler|goalkeeper|orienteer|bandy|poker"),
    ("music", r"singer|music|composer|conductor|pianist|violin|guitar|songwrit|rapper|drummer|cellist|organist|lyricist|vocal|soprano|tenor|baritone|bass|mezzo|contralto|opera|record producer|disc jockey|dj\b|jazz|flaut|trumpet|saxophon|harpsichord|librett|beatmaker|bandleader|kapellmeister|choir|harpist|clarinet|lutenist|accordion|percussion|keyboard|troubadour|audio engineer|recording artist|film score|electronic musician|pop |rock |classical (?:pianist|guitarist|composer|musician)|gospel|hip hop|folk |chanson|multi-instrument|troubador|bassist|instrument|idol|cantor|minnes"),
    ("stage", r"actor|actress|film|theat|television|screenwriter|dancer|ballet|choreograph|comedian|presenter|radio|model\b|cinemat|seiy|voice act|stage|circus|magician|entertainer|clown|stunt|youtuber|host|showrunner|animator|puppet|pornograph|director of photography|humorist|influencer|streamer|beauty pageant|performer|impresario|video blog|podcast"),
    ("literature", r"writer|poet|novelist|author|playwright|journalist|essay|translator|editor|literary|dramaturge|blogger|chronicler|columnist|publicist|biograph|fabulist|dramatist|lexicograph|correspondent|diarist|storytell|reporter|bard|critic\b|librarian|publisher|hagiograph|epigram"),
    ("philosophy", r"philosoph|ethicist|logician|sophist"),
    ("art", r"painter|artist|sculptor|architect|photograph|illustrat|designer|engraver|cartoon|draw|graphic|calligraph|printmak|ceram|lithograph|comics|mangaka|potter|goldsmith|art (?:historian|critic|collector|dealer)|collector|curator|etcher|muralist|miniatur|drafts|fashion|couturier|tapestry|scenograph|glass|jewel|landscap|caricatur|watercolo|xylograph|medal|copperplate|gardener"),
    ("exploration", r"explorer|astronaut|cosmonaut|navigator|traveler|travell|aviator|aircraft pilot|test pilot|seafarer|conquist|taikonaut|polar|speleolog|pilot"),
    ("religion", r"priest|bishop|cardinal|pope|religio|theolog|monk|nun\b|friar|rabbi|imam|missionar|pastor|preacher|saint|clergy|clergyman|abbot|abbess|cleric|minister of|prophet|mystic|deacon|lama|hermit|faqih|ulama|muhaddith|mufassir|qadi|sufi|evangelist|reformer|bhikkhu|ayatollah|transitional|christian|mufti|akhoond|vicar|parson|presbyter|guru|spiritual"),
    ("science", r"scien|physic|chemi|mathemat|astronom|biolog|botan|zoolog|engineer|invent|histor|econom|psycholog|sociolog|anthropolog|archaeolog|archeolog|geolog|geograph|linguist|philolog|medic|doctor|surgeon|psychiat|psychoanal|neurolog|professor|academic|teacher|pedagog|researcher|computer|programmer|statistic|ornitholog|entomolog|paleontolog|naturalist|explorer of|ecolog|genetic|meteorolog|cartograph|pharmac|nurse|dentist|ethnograph|ethnolog|oriental|egyptolog|patholog|immunolog|virolog|bacteriolog|astrolog|alchem|scholar|classical|demograph|mineralog|geodes|geophys|veterinar|anatom|ophthalm|gyn[ae]|pediatr|cardiolog|epidemiolog|educat|jurist|numismat|mycolog|physiolog|crystallograph|metallurg|agronom|sinolog|hellenist|latinist|slavicist|botanical|musicolog|folklor|lecturer|bryolog|ichthyolog|herpetolog|malacolog|arachnolog|phycolog|pteridolog|carcinolog|assyriolog|orientalist|researcher|primatolog|medievalist|germanist|romanist|midwife|technolog|horticult"),
    ("politics", r"(?:\w+ )*activist|politic|monarch|ruler|king\b|queen|emperor|sovereign|president|diplomat|minister|governor|mayor|aristocrat|noble|activist|revolution|lawyer|judge|prince|statesperson|regent|civil servant|official|trade union|suffrag|consort|sultan|caliph|senator|courtier|feminist|resistance|spy|feudatory|partisan|ambassador|leader|dissident|abolition|anarch|lord|legis|court|prosecutor|magistrate|concubine|mistress|samurai|daimyo|shogun|lady|socialite|peace"),
    ("military", r"militar|soldier|officer|general|admiral|warrior|fighter|commander|condottier|naval|army|air force|mercenary|sniper|knight|guerrilla|war\b|combatant|marshal|flying ace"),
    ("business", r"business|entrepreneur|banker|manager|merchant|industrial|executive|investor|restaurat|chef|cook|financ|trader|winemaker|farmer|landowner|salesperson|philanthrop|manufactur|accountant|consult|real estate|shipowner|printer|economist"),
]
# In these fields the words count only at the beginning: "archer" is not in "researcher", nor "bass" in "ambassador".
_WHOLE = ("sport", "music", "politics", "military")
_FIELD_WORDS = [(field, re.compile(rf"\b(?:{words})" if field in _WHOLE else words)) for field, words in FIELD_WORDS]
# What many people did besides what they are known for counts half.
FIELD_ORDER = [*(field for field, _ in FIELD_WORDS), "other"]
_BESIDES = {"university teacher", "teacher", "professor", "lecturer", "academic", "pedagogue", "educator", "researcher",
            "writer", "author", "editor", "autobiographer", "non-fiction writer", "publisher", "film producer"}
# Words with a part that would lead to the wrong field.
FIELD_EXCEPTIONS = {
    "military officer": "military", "military leader": "military", "military personnel": "military", "military commander": "military",
    "naval officer": "military", "flying ace": "military", "military flight engineer": "military", "fighter pilot": "military",
    "art historian": "art", "economist": "science", "trade unionist": "politics", "political scientist": "science", "journalist": "literature",
    "music critic": "music", "literary critic": "literature", "film critic": "stage", "critic": "literature", "teacher": "science",
    "communist": "politics", "human rights activist": "politics", "partisan": "military", "resistance fighter": "politics",
    "jurist": "science", "lawyer": "politics", "sailor": "military", "competitive sailor": "sport", "stage actor": "stage",
    "chess player": "sport", "opera singer": "music", "opinion journalist": "literature", "minister": "religion",
    "disc jockey": "music", "art critic": "art", "literary historian": "literature", "botanical collector": "science", "scientific collector": "science",
    "police officer": "other", "freedom fighter": "politics", "philanthropist": "business", "foreign minister": "politics",
    "prime minister": "politics", "music historian": "music", "association football referee": "sport", "women's rights activist": "politics",
    "human rights defender": "politics", "political activist": "politics", "peace activist": "politics", "environmentalist": "politics",
    "head of government": "politics", "member of parliament": "politics", "director": "stage", "producer": "stage", "test pilot": "exploration",
    "military physician": "science", "army officer": "military", "naval architect": "science", "patron of the arts": "business",
    "erotic photography model": "stage", "model": "stage", "fashion model": "stage", "military historian": "science", "sports commentator": "sport",
    "autobiographer": "literature", "comics artist": "art", "artistic gymnast": "sport", "motivational speaker": "other",
}
_RULER = re.compile(r"\b(king|queen|emperor|empress|prince|princess|president|prime minister|duke|duchess|tsar|sultan|pharaoh|monarch|ruler|politician|chancellor|caliph|khan|consort|noble\w*|count|countess|first lady|dauphin|infant[ae]|khagan|khaan|ajaw|oba|emir|amir|nawab|shah|raja|maharaja|cacique|chieftain|nomarch|tlatoani|negus)\b", re.I)


def field_of_occupation(label):
    label = label.lower()
    if label in FIELD_EXCEPTIONS:
        return FIELD_EXCEPTIONS[label]
    return next((field for field, words in _FIELD_WORDS if words.search(label)), None)


def field_of(occupations, description):
    """The field that the description names first, if there is an occupation of it; else the one with the most occupations."""
    votes = defaultdict(int)
    for label in occupations:
        field = field_of_occupation(label)
        if field:
            votes[field] += 1 if label in _BESIDES else 2
    if not votes:
        return "politics" if _RULER.search(description) else field_of_occupation(description) or "other"
    text = description.lower()
    if _RULER.search(text) and "politics" in votes:
        return "politics"

    def place(field):
        found = field != "other" and dict(_FIELD_WORDS)[field].search(text)
        return (found.start() if found else len(text) + 1, -votes[field], FIELD_ORDER.index(field))
    return min(votes, key=place)


# ---- Times of birth --------------------------------------------------------------------------

TIME_OF_DAY = re.compile(r" ([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$")


def times_of_birth(folder):
    """Records of the Open Gauquelin Database that have a time, by the day of birth."""
    path = os.path.join(folder, "ogdb-time.csv.zip")
    if not os.path.exists(path):
        request = urllib.request.Request(TIMES_URL, headers={"User-Agent": AGENT})
        with urllib.request.urlopen(request, timeout=120) as response, open(path, "wb") as output:
            output.write(response.read())
    by_day = defaultdict(list)
    with zipfile.ZipFile(path) as archive:
        name = next(name for name in archive.namelist() if name.endswith(".csv"))
        text = archive.read(name).decode("utf-8")
    for row in csv.DictReader(io.StringIO(text), delimiter=";"):
        day = row["DATE"][:10] or row["OGID"][-10:]
        for column in ("DATE", "DATE-UT"):
            # Some have blanks for a time, or 24:00, which can be the midnight of either day.
            if not TIME_OF_DAY.search(row[column]):
                row[column] = row[column][:10]
        if " " in row["DATE"] or " " in row["DATE-UT"]:
            by_day[day].append(row)
    return by_day


def seconds_of(offset):
    hours, minutes, *seconds = map(int, offset[1:].split(":"))
    return (-1 if offset[0] == "-" else 1) * (hours * 3600 + minutes * 60 + sum(seconds))


def offset_text(seconds):
    hours, rest = divmod(abs(seconds), 3600)
    text = f"{'-' if seconds < 0 else '+'}{hours:02d}:{rest // 60:02d}"
    return f"{text}:{rest % 60:02d}" if rest % 60 else text


def local_time(row, day, place):
    """The time on the clock at the birth and its offset, or None where the record does not agree with itself."""
    def usual(local):
        if not place:
            return None
        found = local_utc_offsets(local.replace(second=0), place["zone"])
        own_time = seconds_of(local_utc_offsets(datetime(1700, 1, 1), place["zone"])[0])
        # Before time zones a zone has the mean time of its main city, but every place kept its own.
        if found and seconds_of(found[0]) == own_time and local.year < 1920:
            return round(place["lon"] * 240)
        return seconds_of(found[0]) if found else None

    universal = datetime.fromisoformat(row["DATE-UT"]) if " " in row["DATE-UT"] else None
    if " " not in row["DATE"]:
        # Only the moment is known, so the clock is ours.
        offset = usual(universal)
        if offset is None:
            return None
        local = universal + timedelta(seconds=offset)
        local = (local + timedelta(seconds=30)).replace(second=0)
        offset = round((local - universal).total_seconds())
    else:
        local = datetime.fromisoformat(row["DATE"])
        if row["TZO"]:
            offset = seconds_of(row["TZO"])
        elif universal:
            offset = round((local - universal).total_seconds())
        else:
            offset = usual(local)
        if offset is None:
            return None
    if local.date().isoformat() != day or abs(offset) > 14 * 3600:
        return None
    return f"{local:%H:%M}", offset_text(offset)


def names_agree(row, names):
    """The family name has to be there whole, and the first of the given names."""
    family = normalize_name(re.sub(r"\(.*?\)", "", row["FNAME"])).split()
    given = normalize_name(row["GNAME"]).split()
    if not family or not given:
        return False
    return any(set(family) <= words and given[0] in words for words in (set(normalize_name(name).split()) for name in names))


def other_names(label, text):
    """The Russian name and others to search for, without those whose words are all in another one."""
    russian = [name.replace("\t", " ") for name in text["label-ru"] if name != label and readable(name)]
    names = sorted({name.replace("\t", " ") for name in text["other"] if name != label and readable(name)}, key=lambda name: (len(name), name))
    words = {name: frozenset(normalize_name(name).split()) for name in [label, *russian, *names]}
    kept_words, chosen = [words[name] for name in [label, *russian]], []
    for name in reversed(names):
        if not any(words[name] <= known for known in kept_words):
            kept_words.append(words[name])
            chosen.append(name)
    return [*russian, *reversed(chosen)][:MOST_NAMES]


def already_listed():
    """{ person: line } of the present list."""
    with gzip.open(PEOPLE_PATH, "rt", encoding="utf-8", newline="\n") as source:
        return {line.split("\t", 1)[0]: line.rstrip("\n") for line in source}


def main(folder, *options):
    os.makedirs(folder, exist_ok=True)
    listed = already_listed() if "--add" in options else {}
    everyone = births(folder, LEAST_ARTICLES if listed else LEAST_ARTICLES_WITH_TIME)
    for person, articles in in_batches(folder, "legendary-fame", LEGENDARY, fame_query):
        everyone[person] = [int(articles), []]
    for person, *born in in_batches(folder, "legendary-births", LEGENDARY, births_query):
        everyone[person][1].append(born)
    times = {} if listed else times_of_birth(folder)
    well_known = {person for person, (articles, _) in everyone.items() if articles >= LEAST_ARTICLES} | set(LEGENDARY)

    # Who of the people is in the Gauquelin database: born on the same day, with the same name.
    same_day = {}
    for person, (_, statements) in everyone.items():
        days = {iso_day(t) for t, precision, _ in statements if precision == "11"}
        if len(days) == 1 and times.get(min(days)):
            same_day[person] = min(days)
    names = defaultdict(set)
    for person, text in in_batches(folder, "candidates", same_day, candidate_names_query):
        names[person].add(text)
    matches = defaultdict(list)
    for person, day in same_day.items():
        for row in times[day]:
            if names_agree(row, names[person]):
                matches[person].append(row)
    records = Counter(row["OGID"] for rows in matches.values() for row in rows)
    matches = {person: rows[0] for person, rows in matches.items() if len(rows) == 1 and records[rows[0]["OGID"]] == 1}
    added = matches.keys() - well_known
    there = well_known | added | listed.keys()
    afar = {person: articles for person, articles in people_from_afar(folder).items() if person not in there}
    for person, articles in afar.items():
        everyone[person] = [articles, []]
    for person, *born in in_batches(folder, "afar-births", afar, births_query):
        everyone[person][1].append(born)
    # Who is described by hand in the other file.
    with open(PROPOSED_PATH, encoding="utf-8") as source:
        by_hand = {person["id"] for person in json.load(source) if "name" in person}
    well_known -= listed.keys() | by_hand
    chosen = well_known | added | afar.keys()
    dateless = {person for person in chosen if not everyone[person][1]}
    other_deaths = defaultdict(list)
    for person, kind, *found in in_batches(folder, "other-dates", dateless, other_dates_query):
        (everyone[person][1] if kind == "birth" else other_deaths[person]).append(found)
    legends = {row[0] for row in in_batches(folder, "legends", dateless, legendary_query)} | set(LEGENDARY)

    several = {person for person in chosen if len(everyone[person][1]) > 1}
    references = defaultdict(dict)
    for person, t, count in in_batches(folder, "references", several, references_query):
        references[person][iso_day(t)] = int(count)

    facts = defaultdict(lambda: defaultdict(list))
    for person, kind, value, precision in [*in_batches(folder, "facts", well_known, facts_query), *in_batches(folder, "facts", added, facts_query),
                                       *in_batches(folder, "facts-afar", afar, facts_query)]:
        facts[person][kind].append((value, precision) if kind in ("death", "active") else value)
    is_item = re.compile(r"Q\d+").fullmatch  # unknown values have no id
    for person, deaths in other_deaths.items():
        facts[person]["death"] = [known for known in facts[person]["death"] if known[1] in PRECISIONS] or [(t, precision) for t, precision, _ in deaths]
    occupations = dict(in_batches(folder, "occupations", {item for fact in facts.values() for item in fact["occupation"] if is_item(item)}, labels_query))

    def is_wanted(person):
        """Of the people from afar with few articles."""
        labels = [occupations[item] for item in fact_items(person) if item in occupations]
        field = field_of(labels, "")
        birth = choose_birth(everyone[person][1], references[person])
        years = [year_of(known_part(t, PRECISIONS[p])) for t, p in facts[person]["death"] + facts[person]["active"] if p in PRECISIONS]
        old = last_year_of(birth[0], birth[1]) < OLD if birth else bool(years) and min(years) < OLD
        artist = field == "art" and any(re.search(r"paint|calligraph|sculpt|architect|printmak|potter|ceram|engrav", label) for label in labels)
        return field != "sport" and (everyone[person][0] >= LEAST_ARTICLES_AFAR or old or artist)

    def fact_items(person):
        return dict.fromkeys(facts[person]["occupation"])

    chosen -= {person for person in afar if not is_wanted(person)}
    texts = defaultdict(lambda: defaultdict(list))
    for name, group in (("names", well_known), ("names", added), ("names-afar", chosen & afar.keys())):
        for person, kind, text in in_batches(folder, name, group, names_query):
            texts[person][kind].append(" ".join(text.split()))
    cities = Cities()
    birthplaces = {item for person in chosen for item in facts[person]["place"] if is_item(item)}
    places = describe_places(in_batches(folder, "places", birthplaces, places_query), cities)
    places |= describe_places(in_batches(folder, "near-places", birthplaces - places.keys(), near_places_query), cities)

    adult = date.today().year - 18
    lines, time_lines, count = {}, [], defaultdict(int)
    order = sorted(chosen, key=lambda person: (-everyone[person][0], int(person[1:])))
    for person in order:
        fact, text = facts[person], texts[person]
        birth = choose_birth(everyone[person][1], references[person])
        label = (text["label-en"] or text["label-mul"] or text["label-ru"] or [None])[0]
        deaths = sorted((known_part(t, PRECISIONS[p]) for t, p in fact["death"] if p in PRECISIONS), key=lambda item: (-len(item.rstrip("scm")), item))
        dead = bool(fact["death"])
        active = sorted(known_part(t, PRECISIONS[p]) for t, p in fact["active"] if p in PRECISIONS)
        if birth:
            day, precision, calendar, other_births = birth
        elif active and (dead or year_of(active[0]) < OLD):
            day, precision, calendar, other_births = active[0], "active", "", []
        elif dead:
            day, precision, calendar, other_births = "", "unknown", "", []
        elif person in legends:
            day, precision, calendar, other_births = "", "unknown", "", []
        if not label or not (birth or dead or person in legends or active and year_of(active[0]) < OLD):
            count["left out: no date or no name"] += 1
            continue
        if birth and not dead and last_year_of(day, precision) >= adult:
            count["left out: living and under age"] += 1
            continue
        place = next((places[item] for item in sorted(fact["place"], key=lambda item: item.zfill(12)) if item in places and places[item]["name"]), None)
        description = (text["description"] or [""])[0]
        # The list has the years of life already.
        if day:
            description = re.sub(rf"\s*\([^()]*\b{abs(year_of(day))}\b[^()]*\)$", "", description)
        labels = [occupations[item] for item in dict.fromkeys(fact["occupation"]) if item in occupations]
        row = [
            person, label, description[:140], field_of(labels, description), day, precision, calendar, "|".join(other_births), deaths[0] if deaths else "",
            *((place["name"], place["country"], f"{place['lat']:.4f}", f"{place['lon']:.4f}", place["zone"]) if place else [""] * 5),
            "|".join(other_names(label, text)),
        ]
        lines[person] = "\t".join(value.replace("\t", " ") for value in row)
        count[f"birth: {precision}"] += 1
        count["field: " + row[3]] += 1
        count["calendar: " + calendar] += 1
        count["several dates"] += bool(other_births)
        count["place"] += bool(place)
        if person in matches and precision == "day":
            time = local_time(matches[person], day, place)
            if time:
                time_lines.append("\t".join([person, *time, matches[person]["OGID"]]))
    count["time of birth"] = len(time_lines)
    count["new"] = len(lines)
    if listed:
        # Whoever has lost articles meanwhile keeps the place after the one before.
        fame, last = {}, MOST_ARTICLES
        for person in listed:
            fame[person] = last = min(last, everyone[person][0]) if person in everyone else last
        fame |= {person: everyone[person][0] for person in lines}
        lines = listed | lines
        # The sort keeps the order among those with as many articles: first the ones that were listed before.
        lines = {person: lines[person] for person in sorted(lines, key=lambda person: -fame[person])}

    os.makedirs(os.path.dirname(PEOPLE_PATH), exist_ok=True)
    # A fixed mtime keeps the file identical when the data has not changed.
    with open(PEOPLE_PATH, "wb") as raw, gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as packed:
        packed.write(("\n".join(lines.values()) + "\n").encode("utf-8"))
    if not listed:
        write_times(time_lines)
    print(len(lines), "people written")
    for name in sorted(count):
        print(f"  {name}: {count[name]}")


def write_times(time_lines):
    with open(TIMES_PATH, "w", encoding="utf-8", newline="\n") as output:
        output.write("# Times of birth from the Open Gauquelin Database, https://opengauquelin.org/, by Thierry Graff.\n"
                     "# Licence: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/. Changed: matched with Wikidata by name and day of birth;\n"
                     "# where the source has only universal time, the clock time is worked out from the time zone of the place.\n"
                     "# Wikidata id, time on the clock, its UTC offset, id of the record in the source.\n")
        output.write("\n".join(time_lines) + "\n")


@lru_cache(maxsize=None)
def is_readable(char):
    return unicodedata.name(char, "").startswith(("LATIN", "CYRILLIC", "MODIFIER"))


def readable(name):
    """Names in Latin and Cyrillic letters can be searched for; others are left out."""
    letters = [char for char in name if char.isalpha()]
    return "|" not in name and bool(letters) and all(is_readable(char) for char in letters)


if __name__ == "__main__":
    main(*sys.argv[1:])
