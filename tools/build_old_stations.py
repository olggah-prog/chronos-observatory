"""Makes data/weather/old_stations.bin and old_stations.tsv.gz: what weather stations measured before 1950, from weather services and archives that GHCN-Daily lacks.

    pip install numpy
    python tools/build_old_stations.py WORK_FOLDER

Fetches about 3 GB into WORK_FOLDER (what is there already is not fetched again) and takes about an hour, because the pages of Japan are asked for slowly. All sources allow
commercial use if they are named. Links and licences: ARCHITECTURE.md, "The weather of the day".

    AT  GeoSphere Austria, klima-v2-1d               CC BY 4.0
    CH  MeteoSwiss, automatic weather stations (SMN) CC BY 4.0
    CN  Png, Chen, Chu and Feng, Zenodo 3380868      CC BY 4.0
    CZ  Czech Hydrometeorological Institute          CC BY 4.0
    DE  Deutscher Wetterdienst, daily KL             CC BY 4.0
    FR  Meteo-France, with its lands overseas        Licence Ouverte 2.0
    JP  Japan Meteorological Agency                  Public Data License 1.0, which goes with CC BY 4.0
    LA  Dominguez-Castro et al., PANGAEA.871490      CC BY 3.0
    NL  KNMI, "antieke waarnemingen"                 CC BY 4.0
    SE  SMHI                                         CC BY 4.0
    ST  Stockholm, Bolin Centre                      ODC-By 1.0

Only stations with temperatures are taken. A line of the list: id, latitude, longitude, height, name, years with temperature, years with rain and snow, source,
first day (ISO), number of days, begin and size of its part in the .bin. That part is a packed (lzma) array of int16 with a row for each of COLUMNS and a column for each day;
MISSING is a gap, and all numbers but `seen` are tenths.
"""
import csv
import datetime
import gzip
import json
import lzma
import os
import re
import sys
import time
import urllib.request
import zipfile
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import numpy as np

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
from weather import MISSING, OLD_COLUMNS as COLUMNS, SEEN_BITS  # noqa: E402

TARGET = os.path.join(HERE, "data", "weather", "old_stations")
FIRST, END = "1700-01-01", "1950-01-01"
STARTS_BEFORE = "1940"
FEWEST_DAYS = 28  # with a temperature

DWD = "https://opendata.dwd.de/climate_environment/CDC/observations_germany/climate/daily/kl/historical/"
AUSTRIA = "https://dataset.api.hub.geosphere.at/v1/station/historical/klima-v2-1d"
KNMI = "https://cdn.knmi.nl/knmi/map/page/klimatologie/gegevens/daggegevens/antieke_wrn/"
SWISS = "https://data.geo.admin.ch/"
CZECH = "https://opendata.chmi.cz/meteorology/climate/"
SMHI = "https://opendata-download-metobs.smhi.se/api/version/1.0/parameter"
FRANCE = "https://www.data.gouv.fr/api/1/datasets/6569b51ae64326786e4e8e1a/"
JAPAN = "https://www.data.jma.go.jp/stats/etrn/view/daily_s1.php"


def fetch(url, path, pause=0):
    """The path of the file, or None if the server does not have it."""
    if os.path.exists(path):
        return path
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=90) as answer:
                data = answer.read()
            with open(path + ".part", "wb") as file:
                file.write(data)
            os.replace(path + ".part", path)
            time.sleep(pause)
            return path
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            problem = error
        except OSError as error:
            problem = error
        time.sleep(2 + 3 * attempt)
    raise RuntimeError(f"{url}: {problem}")


def fetch_all(jobs, at_once=8, pause=0):
    with ThreadPoolExecutor(at_once) as pool:
        return [path for path in pool.map(lambda job: fetch(*job, pause), jobs) if path]


def number(text):
    try:
        return float(text)
    except (TypeError, ValueError):
        return None


class Station:
    """Collects the values of one station."""

    def __init__(self, source, id, name, latitude, longitude, height):
        self.source, self.id, self.name = source, f"{source}{id}", " ".join(name.split())
        self.latitude, self.longitude, self.height = latitude, longitude, height
        self.days = defaultdict(dict)

    def add(self, day, **values):
        """`day` as 1879-03-14. Values that are None are gaps."""
        if FIRST <= day < END:
            found = {name: value for name, value in values.items() if value is not None}
            if found:
                self.days[day].update(found)

    def reading(self, day, value):
        """The thermometer at some hour. Up to five of a day are kept, in their order."""
        if value is not None and FIRST <= day < END:
            for column in READINGS:
                if column not in self.days[day]:
                    self.days[day][column] = value
                    return

    def see(self, day, *names):
        if names and FIRST <= day < END:
            self.days[day]["seen"] = self.days[day].get("seen", 0) | sum(1 << SEEN_BITS.index(name) for name in set(names))

    def packed(self):
        """(line without the place in the file, bytes), or None if there is too little."""
        warm = {day for day, values in self.days.items() if any(name in values for name in WARM)}
        if len(warm) < FEWEST_DAYS or min(warm) >= STARTS_BEFORE:
            return None
        first, last = (datetime.date.fromisoformat(pick(self.days)) for pick in (min, max))
        table = np.full((len(COLUMNS), (last - first).days + 1), MISSING, dtype="<i2")
        if any(values.get("cloud", 0) > 100 for values in self.days.values()):  # written in tenths of the sky and given out as eighths, and nobody says until which year
            for values in self.days.values():
                values.pop("cloud", None)
        for day, values in self.days.items():
            low, high = values.get("low", -99), values.get("high", 99)
            if low > high:  # one of the two is wrong, and nobody knows which
                del values["low"], values["high"]
            elif not low - 1 <= values.get("mean", low) <= high + 1:
                del values["mean"]
            if values.get("precipitation", 0) < 0:
                del values["precipitation"]
            place = (datetime.date.fromisoformat(day) - first).days
            for name, value in values.items():
                if name == "seen":
                    table[COLUMNS.index(name), place] = value
                elif name in WARM and not -60 <= value <= 60:
                    continue
                else:
                    table[COLUMNS.index(name), place] = min(32767, round(value * 10))
        wet = {day for day, values in self.days.items() if "precipitation" in values}
        height = "" if self.height is None else f"{self.height:.0f}"
        line = [self.id, f"{self.latitude:.4f}", f"{self.longitude:.4f}", height, self.name, as_ranges({int(day[:4]) for day in warm}), as_ranges({int(day[:4]) for day in wet}),
                self.source, first.isoformat(), str(table.shape[1])]
        return line, lzma.compress(table.tobytes(), preset=6)


READINGS = [name for name in COLUMNS if name.startswith("reading")]
WARM = {"high", "low", "mean", *READINGS}


def as_ranges(years):
    ranges = []
    for year in sorted(years):
        if ranges and ranges[-1][1] == year - 1:
            ranges[-1][1] = year
        else:
            ranges.append([year, year])
    return ",".join(str(first) if first == last else f"{first}-{last}" for first, last in ranges)


def dashed(day):
    return f"{day[:4]}-{day[4:6]}-{day[6:8]}"


# One function for each source gives the jobs, and one reads a job ------------------------------------------------------------------------

def germany(work):
    listing = open(fetch(DWD + "KL_Tageswerte_Beschreibung_Stationen.txt", f"{work}/de/stations.txt"), encoding="latin-1").read().splitlines()[2:]
    names = open(fetch(DWD, f"{work}/de/index.html")).read()
    jobs = []
    for line in listing:
        id, begin, _, height, latitude, longitude = line.split()[:6]
        file = re.search(f'tageswerte_KL_{id}_[^"]+?zip', names)
        if begin < STARTS_BEFORE and file:
            jobs.append((DWD + file[0], f"{work}/de/{file[0]}", (id, line[61:102].strip(), float(latitude), float(longitude), float(height))))
    fetch_all([job[:2] for job in jobs])
    return [job[1:] for job in jobs]


def read_germany(job):
    path, about = job
    station = Station("DE", *about)
    with zipfile.ZipFile(path) as packed:
        name = next(name for name in packed.namelist() if name.startswith("produkt"))
        header, *lines = packed.read(name).decode("latin-1").splitlines()
    names = [name.strip() for name in header.split(";")]
    for line in lines:
        row = dict(zip(names, line.split(";")))
        day = dashed(row["MESS_DATUM"].strip())
        if day >= END:
            break
        value = {name: None if row[name].strip() == "-999" else number(row[name]) for name in ("TXK", "TNK", "TMK", "RSK", "SHK_TAG", "UPM", "FM", "NM")}
        station.add(day, high=value["TXK"], low=value["TNK"], mean=value["TMK"], precipitation=value["RSK"], snow_depth_cm=value["SHK_TAG"],
                    humidity=value["UPM"], wind=value["FM"], cloud=None if value["NM"] is None else value["NM"] * 12.5)
    return [station]


def austria(work):
    about = json.load(open(fetch(AUSTRIA + "/metadata", f"{work}/at/metadata.json")))
    parameters = "tlmax,tlmin,tl_mittel,tl_i,tl_ii,tl_iii,rr,sh,bewm_mittel,rf_mittel,vv_mittel"
    jobs = []
    for item in about["stations"]:
        if item["type"] == "INDIVIDUAL" and item["valid_from"] < STARTS_BEFORE:  # the others are put together from these
            url = f"{AUSTRIA}?parameters={parameters}&start={max(item['valid_from'][:10], '1775-01-01')}&end=1949-12-31&station_ids={item['id']}&output_format=csv"
            jobs.append((url, f"{work}/at/{item['id']}.csv", (item["id"], item["name"], item["lat"], item["lon"], item["altitude"])))
    fetch_all([job[:2] for job in jobs], at_once=3)
    return [job[1:] for job in jobs]


def read_austria(job):
    path, about = job
    station = Station("AT", *about)
    for row in csv.DictReader(open(path)):
        day = row["time"][:10]
        value = {name: number(text) for name, text in row.items()}
        station.add(day, high=value["tlmax"], low=value["tlmin"], mean=value["tl_mittel"], precipitation=none_below_zero(value["rr"]), snow_depth_cm=none_below_zero(value["sh"]),
                    cloud=value["bewm_mittel"], humidity=value["rf_mittel"], wind=value["vv_mittel"])
        if value["tlmax"] is None and value["tlmin"] is None and value["tl_mittel"] is None:
            for name in ("tl_i", "tl_ii", "tl_iii"):
                station.reading(day, value[name])
    return [station]


def none_below_zero(value):
    return None if value is None else max(value, 0)  # -1 stands for "nothing fell"


def switzerland(work):
    url, files = SWISS + "api/stac/v1/collections/ch.meteoschweiz.ogd-smn/items?limit=100", []
    while url:
        with urllib.request.urlopen(url, timeout=60) as answer:
            page = json.load(answer)
        files += [(asset["href"], f"{work}/ch/{name}") for item in page["features"] for name, asset in item["assets"].items() if name.endswith("_d_historical.csv")]
        url = next((link["href"] for link in page["links"] if link["rel"] == "next"), None)
    listing = fetch(SWISS + "ch.meteoschweiz.ogd-smn/ogd-smn_meta_stations.csv", f"{work}/ch/stations.csv")
    about = {row["station_abbr"]: row for row in csv.DictReader(open(listing, encoding="latin-1"), delimiter=";")}
    jobs = []
    for path in fetch_all(files):
        row = about[os.path.basename(path).split("_")[1].upper()]
        jobs.append((path, (row["station_abbr"], row["station_name"], float(row["station_coordinates_wgs84_lat"]), float(row["station_coordinates_wgs84_lon"]), number(row["station_height_masl"]))))
    return jobs


def read_switzerland(job):
    path, about = job
    station = Station("CH", *about)
    for row in csv.DictReader(open(path, encoding="latin-1"), delimiter=";"):
        day = row["reference_timestamp"]
        day = f"{day[6:10]}-{day[3:5]}-{day[:2]}"
        if day >= END:
            break
        station.add(day, high=number(row["tre200dx"]), low=number(row["tre200dn"]), mean=number(row["tre200d0"]), precipitation=number(row["rre150d0"]),
                    humidity=number(row["ure200d0"]), wind=number(row["fkl010d0"]), snow_depth_cm=number(row["htoautd0"]))
    return [station]


CZECH_ELEMENTS = {"T": ("temperature", "mean"), "TMA": ("temperature", "high"), "TMI": ("temperature", "low"), "SRA": ("precipitation", "precipitation"),
                  "SCE": ("snow", "snow_depth_cm"), "SNO": ("snow", "new_snow_cm")}


def czechia(work):
    places, elements = (json.load(open(fetch(f"{CZECH}historical/metadata/meta{i}.json", f"{work}/cz/meta{i}.json")))["data"]["data"]["values"] for i in (1, 2))
    wanted = defaultdict(set)
    for kind, id, begin, _, element, *_ in elements:
        if kind == "DLY" and begin < STARTS_BEFORE and element in CZECH_ELEMENTS:
            wanted[id].add(element)
    about = {}
    for id, _, begin, _, name, longitude, latitude, height in sorted(places, key=lambda place: place[2]):
        if begin < STARTS_BEFORE or id not in about:  # where it stood last before 1940
            about[id] = (id, name, latitude, longitude, height)
    jobs = [(id, sorted(found)) for id, found in wanted.items() if found & {"T", "TMA", "TMI"} and id in about]
    path = f"{work}/cz/{{}}-{{}}.csv"
    fetch_all([(f"{CZECH}historical_csv/data/daily/{CZECH_ELEMENTS[element][0]}/dly-{id}-{element}.csv", path.format(id, element)) for id, found in jobs for element in found])
    return [([(element, path.format(id, element)) for element in found if os.path.exists(path.format(id, element))], about[id]) for id, found in jobs]


def read_czechia(job):
    files, about = job
    station = Station("CZ", *about)
    for element, path in files:
        for line in open(path):
            _, _, time_of_day, moment, value, *_ = line.split(",")
            if moment[:10] >= END and moment != "DT":
                break
            if element != "T" or time_of_day == "AVG":
                station.add(moment[:10], **{CZECH_ELEMENTS[element][1]: number(value)})
    return [station]


SWEDISH = {2: "mean", 19: "low", 20: "high", 5: "precipitation"}


def sweden(work):
    files, about = defaultdict(list), {}
    for parameter in SWEDISH:
        for item in json.load(open(fetch(f"{SMHI}/{parameter}.json", f"{work}/se/{parameter}.json")))["station"]:
            if item["from"] / 1000 < datetime.datetime(1940, 1, 1, tzinfo=datetime.timezone.utc).timestamp():
                files[item["id"]].append((parameter, f"{work}/se/{parameter}_{item['id']}.csv"))
                about[item["id"]] = item["name"]
    files = {id: found for id, found in files.items() if any(parameter != 5 for parameter, _ in found)}
    fetch_all([(f"{SMHI}/{parameter}/station/{id}/period/corrected-archive/data.csv", path) for id, found in files.items() for parameter, path in found])
    return [([item for item in found if os.path.exists(item[1])], (id, about[id])) for id, found in files.items()]


def read_sweden(job):
    files, (id, name) = job
    station = None
    for parameter, path in files:
        rows = csv.reader(open(path, encoding="utf-8-sig"), delimiter=";")
        for row in rows:
            if row and row[0].startswith("Tidsperiod"):
                places = []
                for row in rows:
                    if not row:
                        break
                    places.append(row)
                place = [place for place in places if place[0] < STARTS_BEFORE][-1:] or places[:1]
                station = station or Station("SE", id, name, float(place[0][3]), float(place[0][4]), number(place[0][2]))
            elif len(row) > 4 and re.fullmatch(r"\d{4}-\d\d-\d\d", row[2]):
                if row[2] >= END:
                    break
                station.add(row[2], **{SWEDISH[parameter]: number(row[3])})
    return [station] if station else []


def stockholm(work):
    return [(fetch("https://bolin.su.se/data/data/stockholm_daily_mean_temperature.csv", f"{work}/st/stockholm.csv"),)]


def read_stockholm(job):
    station = Station("ST", "1", "Stockholm", 59.3417, 18.0549, 44)
    for row in csv.DictReader(open(job[0])):
        station.add(row["date"], mean=number(row["raw"]))
    return [station]


def france(work):
    listing = json.load(open(fetch(FRANCE, f"{work}/fr/files.json")))
    urls = sorted(item["url"] for item in listing["resources"] if "avant" in item["url"])
    fetch_all([(url, f"{work}/fr/{os.path.basename(url)}") for url in urls])
    main = [f"{work}/fr/{os.path.basename(url)}" for url in urls if "RR-T-Vent" in url]
    return [(path, path.replace("RR-T-Vent", "autres-parametres")) for path in main]


FRENCH_SEEN = {"NEIG": "snow", "BROU": "fog", "ORAG": "thunder", "GRELE": "hail", "VERGLAS": "glaze"}


def read_france(job):
    stations = {}

    def value(row, name):
        return None if row["Q" + name] == "2" else number(row[name])  # 2: in doubt

    for i, path in enumerate(job):
        if not os.path.exists(path):
            continue
        for row in csv.DictReader(gzip.open(path, "rt"), delimiter=";"):
            id, day = row["NUM_POSTE"], dashed(row["AAAAMMJJ"])
            if i == 0:
                if id not in stations:
                    stations[id] = Station("FR", id, row["NOM_USUEL"].title(), float(row["LAT"]), float(row["LON"]), number(row["ALTI"]))
                stations[id].add(day, high=value(row, "TX"), low=value(row, "TN"), mean=value(row, "TM"), precipitation=value(row, "RR"), wind=value(row, "FFM"))
            elif id in stations:
                stations[id].add(day, humidity=value(row, "UM"), new_snow_cm=value(row, "HNEIGEF"), snow_depth_cm=value(row, "NEIGETOTX"))
                stations[id].see(day, *(seen for name, seen in FRENCH_SEEN.items() if row[name] == "1"))
    return list(stations.values())


# The old measurements of the Netherlands have no places in the files, so these are the towns.
# Without 56, Breda 1726-1741: its thermometer had another scale that nobody explains, July would be colder than January.
DUTCH = {
    "42": ("Zwanenburg", 52.38, 4.75), "43": ("Utrecht", 52.09, 5.12), "44": ("Haarlem", 52.38, 4.64), "45": ("Delft", 52.01, 4.36), "46": ("Alkmaar", 52.63, 4.75),
    "47": ("Bergen", 52.67, 4.70), "48": ("Haarlem", 52.38, 4.64), "49": ("Delft / Rijnsburg", 52.01, 4.36), "50": ("Leiden", 52.16, 4.49), "51": ("Leiden", 52.16, 4.49),
    "52": ("Amsterdam", 52.37, 4.90), "53": ("Amsterdam", 52.37, 4.90), "54": ("Vlissingen", 51.44, 3.57), "55": ("Middelburg", 51.50, 3.61),
    "57": ("Breda", 51.59, 4.78), "001": ("De Bilt", 52.10, 5.18), "002": ("Den Helder", 52.96, 4.76), "003": ("Vlissingen", 51.44, 3.57), "006": ("Groningen", 53.22, 6.57),
    "007": ("Maastricht", 50.85, 5.69), "155": ("Utrecht", 52.09, 5.12),
}
DUTCH_FILES = ("49-1706 49-1721 57-1778 43-1728 155-1848 155-1861 155-1881 48-1735 44-1788 44-1801 44-1821 42-1738 42-1761 42-1781 42-1801 42-1821 42-1841 51-1740 50-1776 "
               "47-1741 46-1741 52-1762 53-1779 54-1768 003-1854 003-1881 45-1777 45-1801 55-1782 001-1897 002-1848 002-1861 002-1881 006-1848 006-1861 006-1881 007-1851 007-1861 007-1881").split()
DUTCH_WORDS = {"REG": "rain", "RET": "rain", "BUY": "rain", "STO": "drizzle", "MOT": "drizzle", "SNE": "snow", "HAG": "hail", "ONW": "thunder", "DON": "thunder", "MIS": "fog", "MIG": "fog",
               "YZL": "glaze", "NOO": "northern lights"}


def netherlands(work):
    paths = fetch_all([(f"{KNMI}his-{name}.zip", f"{work}/nl/{name}.zip") for name in DUTCH_FILES])
    files = defaultdict(list)
    for path in paths:
        files[os.path.basename(path).split("-")[0]].append(path)
    return [(paths, id) for id, paths in files.items()]


def read_netherlands(job):
    paths, id = job
    station = Station("NL", id, *DUTCH[id], None)
    for path in paths:
        with zipfile.ZipFile(path) as packed:
            lines = packed.read(packed.namelist()[0]).decode("latin-1").splitlines()
        rain, highs, lows = defaultdict(float), defaultdict(list), defaultdict(list)
        for line in lines:
            row = [cell.strip() for cell in line.split(",")]
            if len(row) < 9 or not re.fullmatch(r"\d{8}", row[1]):
                continue
            day = dashed(row[1])
            if len(id) == 2:  # Fahrenheit, and words of three letters
                if row[4] and (float(row[4]) or day[5:7] in ("12", "01", "02")):  # a 0 in summer is a gap
                    station.reading(day, (float(row[4]) / 10 - 32) / 1.8)
                words = [text[i:i + 3] for text in (row[7], row[9] if len(row) > 9 else "") for i in range(0, len(text), 3)]
                station.see(day, *(DUTCH_WORDS[word] for word in words if word in DUTCH_WORDS))
            else:
                if row[7]:
                    station.reading(day, float(row[7]) / 10)
                if row[8]:
                    lows[day].append(float(row[8]) / 10)
                if row[9]:
                    highs[day].append(float(row[9]) / 10)
                if row[10]:
                    rain[day] += float(row[10]) / 10
        for day, amount in rain.items():
            station.add(day, precipitation=amount)
        for day in highs.keys() | lows.keys():
            station.add(day, high=max(highs[day], default=None), low=min(lows[day], default=None))
    return [station]


def china(work):
    return [(fetch("https://zenodo.org/records/3380868/files/wthr-19121949-annotated.csv?download=1", f"{work}/cn/china.csv"),)]


def read_china(job):
    stations, places = {}, {}
    rows = list(csv.DictReader(open(job[0])))
    for row in rows:
        if row["latitude"] and row["longitude"] and row["station"] not in places:
            places[row["station"]] = (float(row["latitude"]), float(row["longitude"]), number(row["elevation"]))
    for row in rows:
        name = row["station"]
        if name not in places:
            continue
        if name not in stations:
            stations[name] = Station("CN", len(stations) + 1, name.title(), *places[name])
        day = datetime.datetime.strptime(row["date"], "%d%b%Y").date().isoformat()
        stations[name].add(day, high=number(row["tmax_hmm"]), low=number(row["tmin_hmm"]), precipitation=number(row["prec_hmm"]))  # without what the author found to be wrong
    return list(stations.values())


# Only the oldest stations of the largest cities, as every month is a page: prefecture, station, first year, name and place.
JAPANESE = [
    (14, 47412, 1876, "Sapporo", 43.0600, 141.3283, 17), (23, 47430, 1872, "Hakodate", 41.8167, 140.7533, 35), (44, 47662, 1875, "Tokyo", 35.6917, 139.7500, 25),
    (51, 47636, 1890, "Nagoya", 35.1667, 136.9650, 51), (61, 47759, 1880, "Kyoto", 35.0133, 135.7317, 41), (62, 47772, 1883, "Osaka", 34.6817, 135.5183, 23),
    (67, 47765, 1879, "Hiroshima", 34.3983, 132.4617, 4), (84, 47817, 1878, "Nagasaki", 32.7333, 129.8667, 27), (54, 47604, 1881, "Niigata", 37.8933, 139.0183, 4),
    (88, 47827, 1883, "Kagoshima", 31.5550, 130.5467, 4), (91, 47936, 1890, "Naha", 26.2067, 127.6850, 28), (63, 47770, 1896, "Kobe", 34.6967, 135.2117, 5),
]


def japan(work):
    jobs = []
    for region, id, first, *_ in JAPANESE:
        for year in range(first, 1940):
            for month in range(1, 13):
                jobs.append((f"{JAPAN}?prec_no={region}&block_no={id}&year={year}&month={month}&day=&view=", f"{work}/jp/{id}_{year}_{month:02d}.html"))
    fetch_all(jobs, at_once=4, pause=0.2)
    return [(work, id, first, name, latitude, longitude, height) for _, id, first, name, latitude, longitude, height in JAPANESE]


def read_japan(job):
    work, id, first, *about = job
    station = Station("JP", id, *about)

    def value(cell):
        cell = re.sub(r"<[^>]+>", "", cell).strip()
        return 0.0 if cell == "--" else None if cell.endswith("]") else number(cell.rstrip(" )"))  # ]: too many gaps

    for year in range(first, 1940):
        for month in range(1, 13):
            path = f"{work}/jp/{id}_{year}_{month:02d}.html"
            if not os.path.exists(path):
                continue
            for line in re.findall(r'<tr class="mtx" style="text-align:right;">(.*?)</tr>', open(path, encoding="utf-8").read(), re.DOTALL):
                cells = re.findall(r"<td[^>]*>(.*?)</td>", line, re.DOTALL)
                day = f"{year}-{month:02d}-{int(re.sub(r'<[^>]+>', '', cells[0])):02d}"
                cells = cells[1:]
                station.add(day, precipitation=value(cells[2]), mean=value(cells[5]), high=value(cells[6]), low=value(cells[7]), humidity=value(cells[8]), wind=value(cells[10]))
                station.add(day, new_snow_cm=value(cells[16]) or None, snow_depth_cm=value(cells[17]) or None)
    return [station]


def latin_america(work):
    path = fetch("https://doi.pangaea.de/10.1594/PANGAEA.871490?format=zip", f"{work}/la/pangaea.zip")
    with zipfile.ZipFile(path) as packed:
        return [(path, name) for name in packed.namelist() if name.endswith(".tab")]


def read_latin_america(job):
    path, name = job
    with zipfile.ZipFile(path) as packed:
        head, body = packed.read(name).decode("utf-8").split("*/\n", 1)
    header, *lines = [line.split("\t") for line in body.split("\n") if line]
    if not re.match(r"\d{4}-\d\d-\d\d", lines[0][0]):
        return []  # months
    town = re.search(r"\bin (?:the )?([A-Z][^,]+?),", head.split("\n")[1])
    id = os.path.basename(name)[:-4].split("_")[1]
    latitude, longitude = (float(re.search(rf"{name}: (-?[\d.]+)", head)[1]) for name in ("LATITUDE", "LONGITUDE"))
    station = Station("LA", id, town[1].title(), latitude, longitude, None)
    columns, celsius = [], any(text.startswith("T") and "[°C]" in text for text in header)
    for i, text in enumerate(header):
        if "indoors" in text or "barom" in text or "TdTd" in text:
            continue
        if text.startswith("T") and "[°C]" in text:
            kind = {"TxTx": "high", "TnTn": "low"}.get(text[:4]) or ("mean" if text.startswith("TTT day m") else "reading")
            columns.append((i, kind, 1))
        elif not celsius and re.match(r"T air.*(Reaumur|Reamur)", text):
            columns.append((i, "high" if "maximum" in text else "low" if "minimum" in text else "mean" if "mean" in text else "reading", 1.25))
        elif text.startswith(("Precip [mm]", "Precip day total [mm")):
            columns.append((i, "precipitation", 1))
    for line in lines:
        if not re.match(r"\d{4}-\d\d-\d\d", line[0]):
            continue
        for i, kind, factor in columns:
            value = number(line[i]) if i < len(line) else None
            if value is None:
                continue
            if kind == "reading":
                station.reading(line[0][:10], value * factor)
            elif kind == "precipitation":
                station.add(line[0][:10], precipitation=station.days.get(line[0][:10], {}).get("precipitation", 0) + value)
            else:
                station.add(line[0][:10], **{kind: value * factor})
    return [station]


SOURCES = [(germany, read_germany), (austria, read_austria), (switzerland, read_switzerland), (czechia, read_czechia), (sweden, read_sweden), (stockholm, read_stockholm),
           (france, read_france), (netherlands, read_netherlands), (china, read_china), (japan, read_japan), (latin_america, read_latin_america)]


def pack(job):
    read, what = job
    return [packed for packed in (station.packed() for station in read(what)) if packed]


def main(work):
    lines, place = [], 0
    with ProcessPoolExecutor() as pool, open(TARGET + ".bin", "wb") as file:
        for jobs_of, read in SOURCES:
            jobs = [(read, what) for what in jobs_of(work)]
            stations = [station for found in pool.map(pack, jobs) for station in found]
            for line, data in stations:
                file.write(data)
                lines.append("\t".join([*line, str(place), str(len(data))]))
                place += len(data)
            print(jobs_of.__name__, len(stations), "stations,", f"{place / 1e6:.1f} MB so far", flush=True)
    with open(TARGET + ".tsv.gz", "wb") as file, gzip.GzipFile(fileobj=file, mode="wb", mtime=0) as packed:
        packed.write(("\n".join(lines) + "\n").encode())


if __name__ == "__main__":
    main(sys.argv[1])
