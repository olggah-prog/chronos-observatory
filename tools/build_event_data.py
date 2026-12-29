"""Regenerate data/events/events.tsv.gz, the events of history behind the Synchronies.

Usage:
    python tools/build_event_data.py WORK_FOLDER

Asks the Wikidata Query Service (CC0) for what happened at a known time and has articles in many languages. Answers are kept in
WORK_FOLDER, so that a run that was cut short goes on where it stopped; the whole takes about a quarter of an hour. Chinese needs
`pip install opencc-python-reimplemented`, see build_names.py.

Each line: Wikidata id, group, number of articles, first day, last day (empty for one day), and the names, English first, then
in the order of LANGUAGES. Days are Gregorian at all times. "1914-07" is a month and "1914" a year; those are as in the source.
"-" as the last day says that only the beginning is known.
"""
import gzip
import os
import re
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from build_names import is_own, one_script  # noqa: E402
from build_people_data import AT_ONCE, PRECISIONS, ask, calendar_of, from_julian, in_batches, iso_day, kept, known_part, year_of  # noqa: E402

from events_of_history import EVENTS_PATH, LANGUAGES  # noqa: E402

# When something was: a point in time, a beginning and an end, a launch, a discovery, a first performance, an opening, a publication;
# and the least number of articles to be asked about.
DATES = {"P585": 12, "P580": 12, "P582": 12, "P619": 12, "P575": 40, "P1191": 25, "P1619": 60, "P577": 60}
SPANS = ((60, 420), (40, 60), (30, 40), (25, 30), (21, 25), (18, 21), (16, 18), (14, 16), (13, 14), (12, 13))

# What belongs to a group: all kinds below these in Wikidata. The first group that fits counts.
GROUPS = {
    "sport": "Q16510064 Q18608583 Q114609228 Q27020041 Q500834",
    "nature": "Q8065 Q7944 Q7692360 Q8070 Q7935 Q8092 Q60186 Q168247 Q8068 Q3241045 Q12184",  # with famines and epidemics
    "space": "Q5916 Q26529 Q2133344 Q148578 Q26540 Q40218",
    "disaster": "Q3839081 Q171558 Q2223653 Q3199915 Q750215 Q3882219 Q132821 Q3002150 Q179057 Q168983",
    "politics": "Q40231 Q131569 Q45382 Q10931 Q273120 Q43109 Q209715 Q2334719 Q1464916",
    "war": "Q180684 Q178561 Q198 Q188055 Q645883 Q831663 Q124734 Q467011 Q104212151",
}
# These themselves, without what is below them, where that would be too much.
ONLY = {
    "politics": "Q51645 Q7755 Q175331 Q861911 Q263233 Q321839 Q3002772 Q12890393 Q1190554 Q1656682",
    "discovery": "Q11344 Q634 Q1086783 Q1632885 Q61702557 Q1972 Q2537 Q2199 Q44559 Q6655 Q523 Q5864 Q318 Q2488 Q839954 Q3863 Q1931185",
    "art": "Q11424 Q202866 Q7725634 Q47461344 Q8261 Q1344 Q58483083 Q105543609 Q482994 Q25379 Q2743 Q11399 Q9734 Q1784533 Q172754",
    "building": "Q12570 Q1244442 Q11303 Q33506 Q207694 Q17431399 Q12280 Q12518 Q537127 Q5503 Q12819564 Q570116 Q9259 Q12284 Q153562 Q1440300 Q158218 Q24354 Q2319498 Q194195 Q2416723",
}
ELECTIONS = "Q40231"
OLYMPIC_GAMES = {"Q135976384", "Q135976383", "Q5389", "Q19317"}  # editions, and the World Cup
FAR_KINDS = {"Q3863", "Q318", "Q2488", "Q523", "Q839954", "Q1931185"}
BY_DATE = {"P575": "discovery", "P1191": "art", "P577": "art", "P1619": "building", "P619": "space"}


# Wrong or misleading here: the Declaration of Human Rights with a year of its own, and Auschwitz as a place that was opened.
LEFT_OUT = {"Q7813", "Q7341"}
# One event told for every country, and moons that have only a number.
NOT_NAMED = re.compile(r"COVID-19 .*\bin\b|^S/\d|^Jupiter [LXVI]+$")


def least_articles(group, year, is_election):
    """How many articles make an event known enough: today's have more of them for the same weight, and there are more of them."""
    if group == "art":
        return 25 if year < 1900 else 95
    if group in ("building", "sport"):
        return 75
    if group == "discovery":
        return 50
    least = 12 if year < 1500 else 15 if year < 1900 else 20 if year < 2000 else 28
    return least + 20 if is_election else least + 5 if group == "space" else least


def dates_of_all(folder):
    """{ event: (articles, { property: [[time, precision, calendar], ...] }) }"""
    jobs = [(name, low, high) for low, high in SPANS for name, least in DATES.items() if low >= least]

    def load(job):
        name, low, high = job
        return kept(folder, f"dates-{name}-{low}-{high}", lambda: ask(f"""
            SELECT DISTINCT ?e ?n ?t ?precision ?calendar WHERE {{
              hint:Query hint:optimizer "None" .
              VALUES ?n {{ {" ".join(map(str, range(low, high)))} }}
              ?e wikibase:sitelinks ?n . ?e p:{name} ?s . ?s a wikibase:BestRank ; psv:{name} ?v .
              ?v wikibase:timeValue ?t ; wikibase:timePrecision ?precision ; wikibase:timeCalendarModel ?calendar . FILTER(?precision >= 9)
            }}"""))

    found = {}
    with ThreadPoolExecutor(AT_ONCE) as pool:
        for (name, *_), rows in zip(jobs, pool.map(load, jobs)):
            for event, articles, *when in rows:
                if event.startswith("Q"):
                    found.setdefault(event, (int(articles), defaultdict(list)))[1][name].append(when)
    return found


def kinds_below(folder):
    """{ group: all its kinds }, and those of elections."""
    roots = sorted({root for line in GROUPS.values() for root in line.split()})

    def load(root):
        return {row[0] for row in kept(folder, "below-" + root, lambda: ask(f"SELECT DISTINCT ?k WHERE {{ ?k wdt:P279* wd:{root} }}"))}

    with ThreadPoolExecutor(AT_ONCE) as pool:
        below = dict(zip(roots, pool.map(load, roots)))
    return {group: set().union(*(below[root] for root in line.split())) for group, line in GROUPS.items()}, below[ELECTIONS]


def day_of(when):
    """A date as in the file: a Gregorian day, or the month or year of the source."""
    t, p, calendar = when
    precision = PRECISIONS[p]
    known = known_part(t, precision)
    return from_julian(known) if precision == "day" and calendar_of(iso_day(t), calendar) == "doubtful" else known


def time_of(dates):
    """(first, last) of an event, or None where it is no single one: something that comes every year has many dates."""
    def best(name):
        days = sorted({day_of(when) for when in dates.get(name, ())}, key=lambda day: (-len(day.lstrip("-")), day))
        return days if len(days) <= 3 else None

    starts, ends, points = best("P580"), best("P582"), best("P585")
    if starts is None or ends is None or points is None:
        return None
    if starts:
        first, last = starts[0], ends[0] if ends else "-"
        backwards = last != "-" and (year_of(first) > year_of(last) or year_of(first) == year_of(last) and len(first) == len(last) and first > last)
        return None if backwards else (first, "" if first == last else last)
    if points:
        return points[0], ""
    for name in ("P619", "P1191", "P575", "P1619", "P577"):
        if dates.get(name):
            # A film or a book came out in many countries; the first day counts.
            days = [day_of(when) for when in dates[name]]
            first_year = min(map(year_of, days))
            return min((day for day in days if year_of(day) == first_year), key=lambda day: (-len(day.lstrip("-")), day)), ""
    return None


def choose(found, kinds, groups, elections):
    chosen = {}
    alone = {group: set(line.split()) for group, line in ONLY.items()}
    for event, (articles, dates) in found.items():
        own = kinds[event]
        when = time_of(dates)
        if not when or not own or "Q5" in own or event in LEFT_OUT or when[0] > date.today().isoformat():
            continue
        group = next((group for group, below in groups.items() if own & below), None) or next((group for group, few in alone.items() if own & few), None)
        only = {BY_DATE.get(name) for name in dates}
        if group == "sport" and not own & OLYMPIC_GAMES:
            continue
        if group in ("discovery", "art", "building") and group not in only and "Q172754" not in own:
            continue
        if not group or (group == "space" and "P619" not in dates and "P585" not in dates and "P580" not in dates):
            continue
        year = year_of(when[0])
        least = least_articles(group, year, own & elections)
        if group == "building" and len(when[0].lstrip("-")) < 8:
            continue  # the year is often that of a museum in an old palace
        if group == "discovery" and own & FAR_KINDS:
            least = 65
        if articles >= least:
            chosen[event] = (group, articles, *when)
    return chosen


def names_query(values):
    languages = ", ".join(f'"{language}"' for language in ("en", "mul", *LANGUAGES))
    return f"""
        SELECT ?e ?l ?name WHERE {{
          VALUES ?e {{ {values} }} ?e rdfs:label ?name . BIND(LANG(?name) AS ?l) FILTER(?l IN ({languages}))
        }}"""


# "Mainz (Schlacht)" and the like: what is in brackets tells apart the articles of an encyclopedia.
def plain(name):
    return re.sub(r"\s*[（(][^（）()]*[）)]$", "", " ".join(name.split()))


def main(folder):
    os.makedirs(folder, exist_ok=True)
    found = dates_of_all(folder)
    kinds = defaultdict(set)
    for event, kind in in_batches(folder, "kinds", found, lambda values: f"SELECT ?e ?k WHERE {{ VALUES ?e {{ {values} }} ?e wdt:P31 ?k }}"):
        kinds[event].add(kind)
    chosen = choose(found, kinds, *kinds_below(folder))
    names = defaultdict(dict)
    for event, language, name in in_batches(folder, "names", chosen, names_query):
        names[event][language] = plain(name)
    scripts = {language: one_script(language) for language in LANGUAGES}
    rows = []
    for event, (group, articles, first, last) in chosen.items():
        english = names[event].get("en") or names[event].get("mul")
        if not english or NOT_NAMED.search(english):
            continue
        others = [names[event].get(language, "") for language in LANGUAGES]
        others = [scripts[language](name) if is_own(name, language) else "" for language, name in zip(LANGUAGES, others)]
        # Upper case is for the first letter of a line.
        rows.append((event, group, str(articles), first, last, *(name[:1].upper() + name[1:] for name in (english, *others))))
    rows.sort(key=lambda row: (year_of(row[3]), row[3], int(row[0][1:])))
    os.makedirs(os.path.dirname(EVENTS_PATH), exist_ok=True)
    with open(EVENTS_PATH, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, filename="") as output:
        output.write("".join("\t".join(row) + "\n" for row in rows).encode("utf-8"))
    print(f"{len(rows)} events")


if __name__ == "__main__":
    main(*sys.argv[1:])
