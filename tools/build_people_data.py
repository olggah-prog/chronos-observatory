"""Regenerate data/people/, the well-known people behind the People page.

Usage:
    python tools/build_people_data.py WORK_FOLDER

Asks the Wikidata Query Service (CC0) for people with articles in many languages, and the Open
Gauquelin Database (CC BY-SA 4.0) for times of birth. Answers are kept in WORK_FOLDER, so that a
run that was cut short goes on where it stopped; the whole takes about an hour.

Wikidata gives whole dates in the Gregorian calendar whatever the source had, and says which that
was. A month or year alone is given as in the source.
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
TIMES_PATH = os.path.join(ROOT, "data", "people", "birth_times.tsv")
CITIES_PATH = os.path.join(ROOT, "data", "cities.tsv.gz")

SPARQL = "https://query.wikidata.org/sparql"
TIMES_URL = "https://opengauquelin.org/download/ogdb-time.csv.zip"
AGENT = "synchro-observatory-build/1.0 (data import script)"

# How well known a person is: the number of Wikipedias and sister projects with an article.
LEAST_ARTICLES = 15
LEAST_ARTICLES_WITH_TIME = 8  # for those whose time of birth is known
MOST_ARTICLES = 420
BATCH = 800
AT_ONCE = 2  # the service allows five

JULIAN = "Q1985786"
MOST_NAMES = 12  # besides the main one
PRECISIONS = {"9": "year", "10": "month", "11": "day"}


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
            rows = list(csv.reader(io.StringIO(text)))[1:]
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


def births(folder):
    """{ person: [articles, [[time, precision, calendar], ...]] }, only the best statements of each."""
    def load(articles):
        return kept(folder, f"births-{articles}", lambda: ask(f"""
            SELECT ?p ?t ?precision ?calendar WHERE {{
              ?p wikibase:sitelinks {articles} ; wdt:P31 wd:Q5 ; p:P569 ?s .
              ?s a wikibase:BestRank ; psv:P569 ?v .
              ?v wikibase:timeValue ?t ; wikibase:timePrecision ?precision ; wikibase:timeCalendarModel ?calendar .
            }}"""))

    numbers = range(LEAST_ARTICLES_WITH_TIME, MOST_ARTICLES)
    people = {}
    with ThreadPoolExecutor(AT_ONCE) as pool:
        for articles, rows in zip(numbers, pool.map(load, numbers)):
            for person, *born in rows:
                people.setdefault(person, [articles, []])[1].append(born)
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
    return {"day": day, "month": day[:-3], "year": day[:-6]}[precision]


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
    known.sort(key=lambda item: (["day", "month", "year"].index(item[1]), item[2] == "doubtful", -item[3], item[0]))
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
_RULER = re.compile(r"\b(king|queen|emperor|empress|prince|princess|president|prime minister|duke|duchess|tsar|sultan|pharaoh|monarch|ruler|politician|chancellor|caliph|khan|consort|noble\w*|count|countess|first lady|dauphin|infant[ae])\b", re.I)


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


def main(folder):
    os.makedirs(folder, exist_ok=True)
    everyone = births(folder)
    times = times_of_birth(folder)
    well_known = {person for person, (articles, _) in everyone.items() if articles >= LEAST_ARTICLES}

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
    chosen = well_known | added

    several = {person for person in chosen if len(everyone[person][1]) > 1}
    references = defaultdict(dict)
    for person, t, count in in_batches(folder, "references", several, references_query):
        references[person][iso_day(t)] = int(count)

    facts = defaultdict(lambda: defaultdict(list))
    for person, kind, value, precision in [*in_batches(folder, "facts", well_known, facts_query), *in_batches(folder, "facts", added, facts_query)]:
        facts[person][kind].append((value, precision) if kind == "death" else value)
    texts = defaultdict(lambda: defaultdict(list))
    for person, kind, text in [*in_batches(folder, "names", well_known, names_query), *in_batches(folder, "names", added, names_query)]:
        texts[person][kind].append(" ".join(text.split()))
    is_item = re.compile(r"Q\d+").fullmatch  # unknown values have no id
    occupations = dict(in_batches(folder, "occupations", {item for fact in facts.values() for item in fact["occupation"] if is_item(item)}, labels_query))
    cities = Cities()
    birthplaces = {item for fact in facts.values() for item in fact["place"] if is_item(item)}
    places = describe_places(in_batches(folder, "places", birthplaces, places_query), cities)
    places |= describe_places(in_batches(folder, "near-places", birthplaces - places.keys(), near_places_query), cities)

    adult = date.today().year - 18
    lines, time_lines, count = [], [], defaultdict(int)
    order = sorted(chosen, key=lambda person: (-everyone[person][0], int(person[1:])))
    for person in order:
        fact, text = facts[person], texts[person]
        birth = choose_birth(everyone[person][1], references[person])
        label = (text["label-en"] or text["label-mul"] or text["label-ru"] or [None])[0]
        if not birth or not label:
            count["left out: no year or no name"] += 1
            continue
        day, precision, calendar, other_births = birth
        deaths = sorted((known_part(t, PRECISIONS[p]) for t, p in fact["death"] if p in PRECISIONS), key=lambda item: (-len(item), item))
        dead = bool(fact["death"])
        if not dead and year_of(day) >= adult:
            count["left out: living and under age"] += 1
            continue
        place = next((places[item] for item in sorted(fact["place"], key=lambda item: item.zfill(12)) if item in places and places[item]["name"]), None)
        description = (text["description"] or [""])[0]
        # The list has the years of life already.
        description = re.sub(rf"\s*\([^()]*\b{abs(year_of(day))}\b[^()]*\)$", "", description)
        others = [name for name in dict.fromkeys(text["label-ru"] + sorted(text["other"], key=lambda name: (len(name), name))) if name != label and readable(name)]
        labels = [occupations[item] for item in dict.fromkeys(fact["occupation"]) if item in occupations]
        row = [
            person, label, description[:140], field_of(labels, description), day, precision, calendar, "|".join(other_births), deaths[0] if deaths else "",
            *((place["name"], place["country"], f"{place['lat']:.4f}", f"{place['lon']:.4f}", place["zone"]) if place else [""] * 5),
            "|".join(others[:MOST_NAMES]),
        ]
        lines.append("\t".join(value.replace("\t", " ") for value in row))
        count[f"date to the {precision}"] += 1
        count["field: " + row[3]] += 1
        count["calendar: " + calendar] += 1
        count["several dates"] += bool(other_births)
        count["place"] += bool(place)
        if person in matches and precision == "day":
            time = local_time(matches[person], day, place)
            if time:
                time_lines.append("\t".join([person, *time, matches[person]["OGID"]]))
    count["time of birth"] = len(time_lines)

    os.makedirs(os.path.dirname(PEOPLE_PATH), exist_ok=True)
    # A fixed mtime keeps the file identical when the data has not changed.
    with open(PEOPLE_PATH, "wb") as raw, gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as packed:
        packed.write(("\n".join(lines) + "\n").encode("utf-8"))
    with open(TIMES_PATH, "w", encoding="utf-8", newline="\n") as output:
        output.write("# Times of birth from the Open Gauquelin Database, https://opengauquelin.org/, by Thierry Graff.\n"
                     "# Licence: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/. Changed: matched with Wikidata by name and day of birth;\n"
                     "# where the source has only universal time, the clock time is worked out from the time zone of the place.\n"
                     "# Wikidata id, time on the clock, its UTC offset, id of the record in the source.\n")
        output.write("\n".join(time_lines) + "\n")
    print(len(lines), "people written")
    for name in sorted(count):
        print(f"  {name}: {count[name]}")


@lru_cache(maxsize=None)
def is_readable(char):
    return unicodedata.name(char, "").startswith(("LATIN", "CYRILLIC", "MODIFIER"))


def readable(name):
    """Names in Latin and Cyrillic letters can be searched for; others are left out."""
    letters = [char for char in name if char.isalpha()]
    return "|" not in name and bool(letters) and all(is_readable(char) for char in letters)


if __name__ == "__main__":
    main(sys.argv[1])
