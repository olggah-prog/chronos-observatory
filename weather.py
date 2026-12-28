"""The weather of a day at a place, as far back as there are sources for it.

Two kinds of answers are kept apart:
  calculated  a weather model for a square of the Earth. ERA5 from 1940 until a few days ago, 25 km and hour by hour; after that, and for the days ahead, the forecast of ECMWF;
              from 1806 to 1939 the 20th Century Reanalysis of NOAA, 1 degree and every three hours.
  measured    what the nearest weather stations wrote down for the day (GHCN-Daily of NOAA), and before 1950 also stations from national weather services, the oldest from 1706.

All are read from open archives, only the small parts or the one file that is needed, so there is no key, no payment and no limit for non-commercial use as with
the usual weather services. Licences: ARCHITECTURE.md, "The weather of the day".
"""
import csv
import gzip
import io
import lzma
import os
import re
import struct
import tempfile
import time
import urllib.request
import zlib
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from threading import Lock

import numpy as np
import omfiles
import urllib3

STATIONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "weather", "stations.tsv.gz")
OLD_STATIONS = os.path.join(os.path.dirname(STATIONS), "old_stations")  # .tsv.gz is the list and .bin the measurements
HEIGHTS_OF_OLD_DAYS = os.path.join(os.path.dirname(STATIONS), "noaa_20cr_heights.npy")
MODELS = "https://openmeteo.s3.amazonaws.com/data/"
MEASURED = "https://noaa-ghcn-pds.s3.amazonaws.com/csv.gz/by_station/"
OLD_DAYS = "https://downloads.psl.noaa.gov/Datasets/20thC_ReanV3/"
TIMEOUT = 12
HOUR = 3600

FIRST_CALCULATED = date(1806, 1, 1)
FIRST_OF_ERA5 = date(1940, 1, 1)
FIRST_MEASURED = 1706
DAYS_AHEAD = 15

FARTHEST = 100  # km to a station
AT_ONCE = 4  # station files
MOST_TRIED = 12
USUAL_DAYS = 7  # before and after the day, for what is usual at a station
USUAL_YEARS = 10  # fewer do not say what is usual

_files = ThreadPoolExecutor(32, thread_name_prefix="weather")
_pieces = ThreadPoolExecutor(32, thread_name_prefix="weather-piece")
_parts = ThreadPoolExecutor(8, thread_name_prefix="weather-part")


class Unavailable(Exception):
    """A source does not answer. Not the same as having nothing for the day."""


# Reading a few numbers out of large files ------------------------------------------------------------------------------------------------

@lru_cache(maxsize=1)
def _connections():
    """Connections that stay open, as every number takes several short questions."""
    kind = {"num_pools": 4, "maxsize": 40, "timeout": urllib3.Timeout(connect=5, read=TIMEOUT), "retries": urllib3.Retry(2, backoff_factor=0.2, status_forcelist=(500, 502, 503, 504))}
    proxy = urllib.request.getproxies().get("https")
    return urllib3.ProxyManager(proxy, **kind) if proxy else urllib3.PoolManager(**kind)


def _ask(url, part=None):
    """The answer, or None if there is no such file. `part` is as in the header Range."""
    try:
        answer = _connections().request("GET", url, headers={"Range": f"bytes={part}"} if part else {})
    except urllib3.exceptions.HTTPError as error:
        raise Unavailable(str(error))
    if answer.status in (403, 404):
        return None
    if answer.status != (206 if part else 200):
        raise Unavailable(f"{answer.status} from {url}")
    return answer


class _RemoteFile:
    """What omfiles needs of a file: its size, and parts of it. The end is asked for at once, because the description of the file is there."""

    END = 1024

    def __init__(self, url, answer):
        self.url = url
        self.bytes = int(answer.headers["Content-Range"].rsplit("/", 1)[1])
        self.end = answer.data

    def size(self, *_):
        return self.bytes

    def cat_file(self, *place, start=None, end=None, **_):
        if start is None:
            start, end = place[-2:]
        end_begins = self.bytes - len(self.end)
        if start >= end_begins:
            return self.end[start - end_begins:end - end_begins]
        answer = _ask(self.url, f"{start}-{end - 1}")
        if answer is None:
            raise Unavailable(self.url)
        return answer.data

    _cat_file = cat_file


@lru_cache(maxsize=256)
def _end_of(url, hour):
    answer = _ask(url, f"-{_RemoteFile.END}")
    return answer and _RemoteFile(url, answer)


def _open(path):
    file = _end_of(MODELS + path, int(time.time()) // HOUR)  # the newest files grow
    return file and omfiles.OmFileReader.from_fsspec(file, path)


def _read(path, *where):
    """Numbers from a file of a model, or None if there is no such file."""
    try:
        reader = _open(path)
        return None if reader is None else np.asarray(reader[where], dtype=float)
    except RuntimeError as error:  # omfiles wraps what went wrong while reading
        raise Unavailable(str(error))


# Calculated by a model -------------------------------------------------------------------------------------------------------------------


class _Model:
    def __init__(self, source, name, step, length, last_year_file, cells=4):
        self.source, self.square_km = source, 100 // cells
        self.name, self.step, self.length, self.last_year_file, self.cells = name, step, length, last_year_file, cells

    def cell(self, latitude, longitude):
        row = min(180 * self.cells, round((latitude + 90) * self.cells))
        return row, round((longitude + 180) * self.cells) % (360 * self.cells)

    def _steps(self, path, cell, first, count):
        """`count` values from the step `first`; those outside the file are missing."""
        values = np.full(count, np.nan)
        begin, stop = max(0, first), min(self._length_of(path), first + count)
        if begin < stop:
            found = _read(path, *cell, slice(begin, stop))
            if found is None:
                return None
            values[begin - first:stop - first] = found
        return values

    def _length_of(self, path):
        name, number = path.rsplit("/", 1)[1][:-3].split("_")
        if name == "chunk":
            return self.length
        year = int(number)
        return ((date(year + 1, 1, 1) - date(year, 1, 1)).days * 24 * HOUR) // self.step

    def series(self, variable, cell, start, count):
        """`count` steps from the moment `start`, a multiple of the step in seconds."""
        values = np.full(count, np.nan)
        done = 0
        while done < count:
            at = start + done * self.step
            year = datetime.fromtimestamp(at, timezone.utc).year
            year_start = int(datetime(year, 1, 1, tzinfo=timezone.utc).timestamp())
            in_year = (f"{self.name}/{variable}/year_{year}.om", (at - year_start) // self.step)
            index = at // self.step
            in_chunk = (f"{self.name}/{variable}/chunk_{index // self.length}.om", index % self.length)
            part = None
            for path, first in (in_year, in_chunk) if year <= self.last_year_file else (in_chunk, in_year):
                size = min(count - done, self._length_of(path) - first)
                part = self._steps(path, cell, first, size)
                if part is not None:
                    break
            if part is None:
                part = np.full(size, np.nan)
            values[done:done + len(part)] = part
            done += len(part)
        return values


ERA5 = _Model("ERA5", "copernicus_era5", HOUR, 504, 2021)
ERA5_LAND = _Model("ERA5", "copernicus_era5_land", HOUR, 504, 2021, cells=10)
FORECAST = _Model("ECMWF", "ecmwf_ifs025", 3 * HOUR, 104, 0)


class _OldDays:
    """The 20th Century Reanalysis, version 3: the mean of 80 calculations. One netCDF file for a variable and a year, in which every step is a packed map of the Earth.

    The files are HDF5, and of that only what is needed is read here: where the tree with the places of the maps begins, the way down the tree, and the maps.
    """

    source, square_km, step = "20CR", 100, 3 * HOUR
    MAP = (181, 360)
    LAYOUT = re.compile(rb"\x03\x02\x04(.{8})" + re.escape(struct.pack("<4I", 1, *MAP, 4)), re.DOTALL)  # version 3, in pieces, 3 dimensions and the size of a number
    KEY = 48  # bytes for one branch: size of the piece, filters, three places and one more, address
    BRANCHES = 64

    def cell(self, latitude, longitude):
        return round(latitude + 90), round(longitude) % 360

    @staticmethod
    def _part(url, start, size):
        answer = _ask(url, f"{start}-{start + size - 1}")
        return answer and answer.data

    @lru_cache(maxsize=1024)
    def _tree(self, url):
        """Where the tree begins, or None if there is no such file."""
        beginning = self._part(url, 0, 16384)
        if beginning is None:
            return None
        layout = self.LAYOUT.search(beginning)
        if not layout:
            raise Unavailable(f"{url} is not as expected")
        return struct.unpack("<Q", layout[1])[0]

    @lru_cache(maxsize=4096)
    def _branches(self, url, address):
        """(level, [(first step, bytes, address)])"""
        node = self._part(url, address, 24 + self.KEY * self.BRANCHES)
        if not node or node[:5] != b"TREE\x01":
            raise Unavailable(f"{url} is not as expected")
        branches = []
        for i in range(struct.unpack_from("<H", node, 6)[0]):
            size, _, step, _, _, _, below = struct.unpack_from("<2I5Q", node, 24 + self.KEY * i)
            branches.append((step, size, below))
        return node[5], branches

    def _place(self, url, step):
        address = self._tree(url)
        while True:
            level, branches = self._branches(url, address)
            first, size, address = max(branch for branch in branches if branch[0] <= step)
            if level == 0:
                if first != step:
                    raise Unavailable(f"{url} has no step {step}")
                return address, size

    def _steps(self, url, cell, first, count):
        """`count` values from the step `first`, or None if there is no such file."""
        if self._tree(url) is None:
            return None
        places = [self._place(url, step) for step in range(first, first + count)]
        # Maps that lie one after another are asked for together.
        groups = []
        for address, size in places:
            if groups and groups[-1][0] + sum(groups[-1][1]) == address:
                groups[-1][1].append(size)
            else:
                groups.append((address, [size]))
        number = 4 * (cell[0] * self.MAP[1] + cell[1])
        values = []
        for (_, sizes), packed in zip(groups, _pieces.map(lambda group: self._part(url, group[0], sum(group[1])), groups)):
            begin = 0
            for size in sizes:
                try:
                    plain = zlib.decompress(packed[begin:begin + size])
                except zlib.error as error:
                    raise Unavailable(str(error))
                quarter = len(plain) // 4  # the first bytes of all numbers, then the second ones, and so on
                values.append(struct.unpack("<f", bytes(plain[i * quarter + number // 4] for i in range(4)))[0])
                begin += size
        return np.array([value if value > -1e30 else np.nan for value in values])

    def series(self, variable, cell, start, count):
        """`count` steps from the moment `start`, a multiple of the step in seconds."""
        moments = [datetime.fromtimestamp(start + i * self.step, timezone.utc) for i in range(count)]
        values = np.full(count, np.nan)
        for year in sorted({moment.year for moment in moments}):
            places = [i for i, moment in enumerate(moments) if moment.year == year]
            first = int((moments[places[0]] - datetime(year, 1, 1, tzinfo=timezone.utc)).total_seconds()) // self.step
            found = self._steps(f"{OLD_DAYS}{variable}.{year}.nc", cell, first, len(places))
            if found is not None:
                values[places] = found
        return values


OLD = _OldDays()

# our name: name in the files
_ALIKE = {
    "temperature": "temperature_2m", "pressure": "pressure_msl", "cloud": "cloud_cover", "cloud_low": "cloud_cover_low", "cloud_middle": "cloud_cover_mid",
    "cloud_high": "cloud_cover_high", "precipitation": "precipitation", "snowfall": "snowfall_water_equivalent", "gust": "wind_gusts_10m",
    "wind_u": "wind_u_component_10m", "wind_v": "wind_v_component_10m",
}
_VARIABLES = {
    ERA5: {**_ALIKE, "dew_point": "dew_point_2m"},
    FORECAST: {**_ALIKE, "humidity": "relative_humidity_2m"},
    OLD: {
        "temperature": "2mSI/air.2m", "lowest": "2mSI/tmin.2m", "highest": "2mSI/tmax.2m", "spread": "spreads/2mSI/air.2m", "humidity": "2mSI/rhum.2m", "pressure": "miscSI/prmsl",
        "cloud": "miscSI/tcdc.eatm", "cloud_low": "cldLyrSI/tcdc.lowcld", "cloud_middle": "cldLyrSI/tcdc.midcld", "cloud_high": "cldLyrSI/tcdc.topcld",
        "precipitation": "accumsSI/apcp", "is_snow": "sfcSI/csnow", "snow_depth": "accumsSI/snod", "wind_u": "10mSI/uwnd.10m", "wind_v": "10mSI/vwnd.10m",
    },
}
# These are of the time that ends at the moment, the others are of the moment itself.
_OF_THE_TIME_BEFORE = {"precipitation", "snowfall", "is_snow", "gust", "lowest", "highest"}


_heights = None


def _height_map():
    """The heights of all squares in metres, -999 where there is only water."""
    global _heights
    if _heights is None:
        answer = _ask(MODELS + "copernicus_era5/static/HSURF.om")
        if answer is None:
            raise Unavailable("heights")
        with tempfile.NamedTemporaryFile(suffix=".om") as file:
            file.write(answer.data)
            file.flush()
            _heights = np.array(omfiles.OmFileReader(file.name)[:, :])
    return _heights


@lru_cache(maxsize=1)
def _heights_of_old_days():
    return np.load(HEIGHTS_OF_OLD_DAYS)


def _best_cell(model, latitude, longitude):
    """The nearest square with land, and its height. On the coast the nearest one can be all water, where frost and heat are much milder."""
    height_map = _heights_of_old_days() if model is OLD else _height_map()
    rows, columns = height_map.shape
    west = 0 if model is OLD else -180
    row, column = model.cell(latitude, longitude)
    around = [(r, (column + step) % columns) for r in range(max(0, row - 1), min(rows - 1, row + 1) + 1) for step in (-1, 0, 1)]
    heights = {cell: float(height_map[cell]) for cell in around}
    if heights[row, column] > -900:
        return (row, column), heights[row, column]
    land = [cell for cell in around if heights[cell] > -900]
    if not land:
        return (row, column), None
    nearest = min(land, key=lambda cell: _distance(latitude, longitude, cell[0] * 180 / (rows - 1) - 90, cell[1] * 360 / columns + west))
    return nearest, heights[nearest]


def _humidity(temperature, dew_point):
    """Relative humidity in per cent, after Magnus with the numbers of Alduchov and Eskridge (1996)."""
    def pressure(t):
        return np.exp(17.625 * t / (243.04 + t))
    return np.clip(100 * pressure(dew_point) / pressure(temperature), 0, 100)


def _number(value, digits=1):
    return None if value is None or np.isnan(value) else round(float(value), digits) + 0.0


def _calculated_by(model, start, end, latitude, longitude):
    cell, height = _best_cell(model, latitude, longitude)
    step = model.step
    first = -(-start // step) * step  # the first whole step of the local day
    count = (end - first - 1) // step + 1
    jobs = {name: _files.submit(model.series, variable, cell, first + (step if name in _OF_THE_TIME_BEFORE else 0), count) for name, variable in _VARIABLES[model].items()}
    snow_job = None
    if model is ERA5 and first >= int(datetime(1950, 1, 2, tzinfo=timezone.utc).timestamp()):
        snow_job = _files.submit(ERA5_LAND.series, "snow_depth", ERA5_LAND.cell(cell[0] / 4 - 90 if height is None else latitude, longitude), first, count)
    elif model is FORECAST:
        snow_job = _files.submit(model.series, "snow_depth", cell, first, count)
    data = {name: job.result() for name, job in jobs.items()}
    nothing = np.full(count, np.nan)
    snow = snow_job.result() if snow_job else data.pop("snow_depth", nothing)
    if model is OLD:
        for name in ("temperature", "lowest", "highest"):
            data[name] = data[name] - 273.15
        data["snowfall"] = data["precipitation"] * data["is_snow"]
        data["gust"] = nothing
    snow = np.where(snow > 10, np.nan, snow)  # metres: that is a glacier

    if np.isnan(data["temperature"]).sum() > count / 6:  # the day is not there, or only its beginning
        return None
    if np.nanmax(data["pressure"], initial=0) > 2000:
        data["pressure"] = data["pressure"] / 100  # Pa
    if "dew_point" in data:
        data["humidity"] = _humidity(data["temperature"], data["dew_point"])
    data["snowfall"] = np.minimum(data["snowfall"], data["precipitation"])  # the two are rounded apart from each other
    data["wind"] = np.hypot(data["wind_u"], data["wind_v"])
    data["wind_from"] = np.degrees(np.arctan2(-data["wind_u"], -data["wind_v"])) % 360

    def total(name):
        return None if np.isnan(data[name]).all() else _number(np.nansum(data[name]))

    def mean(values, digits=0):
        return None if np.isnan(values).all() else _number(np.nanmean(values), digits)

    windy = not np.isnan(data["wind_u"]).all()
    moments = [first + i * step for i in range(count)]
    digits = {"humidity": 0, "cloud": 0, "cloud_low": 0, "cloud_middle": 0, "cloud_high": 0, "wind_from": 0, "precipitation": 2, "snowfall": 2}
    shown = ("temperature", "humidity", "pressure", "cloud", "cloud_low", "cloud_middle", "cloud_high", "wind", "wind_from", "gust", "precipitation", "snowfall")
    return {
        "source": model.source,
        "square_km": model.square_km,
        "step_hours": step // HOUR,
        "square_height": None if height is None else round(height),
        "at_sea": height is None,
        "hours": [{"utc": moment, **{name: _number(data[name][i], digits.get(name, 1)) for name in shown}} for i, moment in enumerate(moments)],
        "day": {
            "low": _number(np.nanmin(data.get("lowest", data["temperature"]))), "high": _number(np.nanmax(data.get("highest", data["temperature"]))), "mean": mean(data["temperature"], 1),
            "humidity": mean(data["humidity"]), "pressure": mean(data["pressure"]), "cloud": mean(data["cloud"]),
            "cloud_low": mean(data["cloud_low"]), "cloud_middle": mean(data["cloud_middle"]), "cloud_high": mean(data["cloud_high"]),
            "precipitation": total("precipitation"), "snowfall": total("snowfall"),
            "wind": mean(data["wind"], 1), "gust": None if np.isnan(data["gust"]).all() else _number(np.nanmax(data["gust"])),
            "wind_from": _number(np.degrees(np.arctan2(-np.nanmean(data["wind_u"]), -np.nanmean(data["wind_v"]))) % 360, 0) if windy else None,
            "snow_depth_cm": None if np.isnan(snow).all() else _number(np.nanmax(snow) * 100, 0),
            **({"spread": mean(data["spread"], 1)} if "spread" in data else {}),
        },
    }


def _calculated(day, start, end, latitude, longitude, now):
    if day < FIRST_CALCULATED or day > now.date() + timedelta(days=DAYS_AHEAD):
        return None
    found = _calculated_by(ERA5, start, end, latitude, longitude) if FIRST_OF_ERA5 <= day < now.date() - timedelta(days=3) else None
    if found is None and day <= FIRST_OF_ERA5:  # in the east its first day has no beginning
        found = _calculated_by(OLD, start, end, latitude, longitude)
    if found is None and day > now.date() - timedelta(days=40):
        found = _calculated_by(FORECAST, start, end, latitude, longitude)
        if found:
            found["ahead"] = end > now.timestamp()
    return found


# Measured at stations --------------------------------------------------------------------------------------------------------------------

def _distance(latitude, longitude, latitudes, longitudes):
    """Kilometres."""
    phi, phis = np.radians(latitude), np.radians(latitudes)
    half = np.sin((phis - phi) / 2) ** 2 + np.cos(phi) * np.cos(phis) * np.sin(np.radians(np.asarray(longitudes) - longitude) / 2) ** 2
    return 12742 * np.arcsin(np.sqrt(half))


def _has_year(ranges, year):
    for part in ranges.split(","):
        first, _, last = part.partition("-")
        if first and int(first) <= year <= int(last or first):
            return True
    return False


@lru_cache(maxsize=1)
def _stations():
    """Those of GHCN-Daily, whose lines have 7 parts, and the old ones, whose lines have 12."""
    rows = []
    for path in (STATIONS, OLD_STATIONS + ".tsv.gz"):
        with gzip.open(path, "rt", encoding="utf-8") as file:
            rows += [line.rstrip("\n").split("\t") for line in file]
    return rows, np.array([float(row[1]) for row in rows]), np.array([float(row[2]) for row in rows])


def _near(latitude, longitude, year):
    """Stations that measured in the year, the nearest first: (kilometres, row)."""
    rows, latitudes, longitudes = _stations()
    distances = _distance(latitude, longitude, latitudes, longitudes)
    near = np.flatnonzero(distances <= FARTHEST)
    found = []
    for i in near[np.argsort(distances[near])]:
        # The list is made once in a while, so stations of its last years are thought to go on.
        if any(_has_year(ranges, year) or (year > _last_listed() and _has_year(ranges, _last_listed())) for ranges in rows[i][5:7]):
            found.append((float(distances[i]), rows[i]))
    # Those with the temperature first, as rain without it says little.
    with_temperature = [item for item in found if item[1][5] and (_has_year(item[1][5], year) or year > _last_listed())]
    return (with_temperature + [item for item in found if item not in with_temperature])[:MOST_TRIED]


@lru_cache(maxsize=1)
def _last_listed():
    return max(int(row[5].replace("-", ",").split(",")[-1]) for row in _stations()[0] if row[5])


# GHCN name: our name, and by how much the number is to be divided
_ELEMENTS = {
    "TMAX": ("high", 10), "TMIN": ("low", 10), "TAVG": ("mean", 10), "PRCP": ("precipitation", 10), "SNOW": ("new_snow_cm", 10), "SNWD": ("snow_depth_cm", 10),
    "AWND": ("wind", 10), "WSFG": ("gust", 10), "WSF5": ("gust", 10), "WSFI": ("gust", 10), "RHAV": ("humidity", 1), "ASLP": ("pressure", 10), "TSUN": ("sun_minutes", 1),
    "ACMH": ("cloud", 1), "ACMC": ("cloud", 1), "ACSH": ("cloud", 1), "ACSC": ("cloud", 1),
}
_SEEN = {
    "01": "fog", "02": "fog", "03": "thunder", "04": "ice pellets", "05": "hail", "06": "glaze", "07": "dust or sand", "08": "smoke or haze", "09": "blowing snow", "10": "tornado",
    "11": "damaging wind", "13": "mist", "14": "drizzle", "15": "freezing rain", "16": "rain", "17": "freezing rain", "18": "snow", "21": "fog", "22": "fog",
}


@lru_cache(maxsize=24)
def _station_file(station):
    answer = _ask(MEASURED + station + ".csv.gz")
    return answer and answer.data


def _station_day(station, day):
    """What the station has for the day, and what is usual there in these days of the year. None without anything."""
    packed = _station_file(station)
    if not packed:
        return None
    wanted = day.strftime("%Y%m%d")
    around = {(day + timedelta(days=step)).strftime("%m%d") for step in range(-USUAL_DAYS, USUAL_DAYS + 1)}
    found, seen, usual = {}, [], {"TMAX": defaultdict(list), "TMIN": defaultdict(list)}
    for row in csv.reader(io.StringIO(gzip.decompress(packed).decode())):
        when, element = row[1], row[2]
        if when != wanted and (element not in usual or when[4:] not in around):
            continue
        value, note, failed, source = row[3:7]
        if failed.strip() or source == "E":  # E: only for non-commercial use, see tools/build_weather_data.py
            continue
        if element in usual and when[4:] in around:
            usual[element][when[:4]].append(int(value) / 10)
        if when != wanted:
            continue
        if element in _ELEMENTS:
            name, divisor = _ELEMENTS[element]
            found.setdefault(name, round(int(value) / divisor, 1))
            if element == "PRCP" and note == "T":
                found["trace"] = True
        elif element[:2] == "WT" and element[2:] in _SEEN and _SEEN[element[2:]] not in seen:
            seen.append(_SEEN[element[2:]])
    if not found and not seen:
        return None
    if seen:
        found["seen"] = seen
    years = sorted(set(usual["TMAX"]) & set(usual["TMIN"]))
    if "high" in found and len(years) >= USUAL_YEARS:
        high, low = (float(np.mean([np.mean(usual[element][year]) for year in years])) for element in ("TMAX", "TMIN"))
        found["usual"] = {"high": round(high, 1), "low": round(low, 1), "first_year": int(years[0]), "last_year": int(years[-1])}
    return found


# The old stations: tools/build_old_stations.py packs a table for each, with these rows and a column for each day.
OLD_COLUMNS = ["high", "low", "mean", "precipitation", "snow_depth_cm", "new_snow_cm", "cloud", "humidity", "wind", "reading1", "reading2", "reading3", "reading4", "reading5", "seen"]
MISSING = -32768
SEEN_BITS = ["rain", "drizzle", "snow", "hail", "thunder", "fog", "glaze", "northern lights"]


@lru_cache(maxsize=64)
def _old_table(place, size, days):
    with open(OLD_STATIONS + ".bin", "rb") as file:
        file.seek(place)
        return np.frombuffer(lzma.decompress(file.read(size)), dtype="<i2").reshape(len(OLD_COLUMNS), days)


def _old_station_day(row, day):
    """The same as _station_day for one of the old stations. `readings` is there where nobody wrote down the lowest, the highest or the mean."""
    first, days = date.fromisoformat(row[8]), int(row[9])
    column = (day - first).days
    if not 0 <= column < days:
        return None
    table = _old_table(int(row[10]), int(row[11]), days)
    values = {name: int(value) for name, value in zip(OLD_COLUMNS, table[:, column]) if value != MISSING}
    seen = values.pop("seen", 0)
    readings = [values.pop(name) / 10 for name in OLD_COLUMNS if name.startswith("reading") and name in values]
    found = {name: round(value / 10) if name in ("cloud", "humidity") else value / 10 for name, value in values.items()}
    if readings and not {"high", "low", "mean"} & set(found):
        found["readings"] = readings
    if seen:
        found["seen"] = [name for i, name in enumerate(SEEN_BITS) if seen >> i & 1]
    if "high" in found:
        usual = []
        for year in range(first.year, first.year + days // 365 + 2):
            middle = (date(year, day.month, min(day.day, 28)) - first).days
            if not 0 <= middle < days:
                continue
            both = table[:2, max(0, middle - USUAL_DAYS):middle + USUAL_DAYS + 1]
            both = both[:, (both != MISSING).all(axis=0)]
            if both.size:
                usual.append((year, *both.mean(axis=1) / 10))
        if len(usual) >= USUAL_YEARS:
            years, highs, lows = zip(*usual)
            found["usual"] = {"high": round(float(np.mean(highs)), 1), "low": round(float(np.mean(lows)), 1), "first_year": years[0], "last_year": years[-1]}
    return found or None


def _day_at(row, day):
    return _station_day(row[0], day) if len(row) == 7 else _old_station_day(row, day)


def _measured(day, latitude, longitude):
    """The nearest station with the temperature, and another one if only that has the rain."""
    chosen, wet = None, None
    failures = 0
    near = _near(latitude, longitude, day.year)
    for begin in range(0, len(near), AT_ONCE):
        group = near[begin:begin + AT_ONCE]
        jobs = [_files.submit(_day_at, row, day) for _, row in group]
        for (distance, row), job in zip(group, jobs):
            try:
                values = job.result()
            except Unavailable:
                failures += 1
                continue
            if not values:
                continue
            answer = {"id": row[0], "source": row[7] if len(row) > 7 else "GHCN", "name": row[4] if len(row) > 7 else row[4].title(), "distance_km": round(distance), "height": int(row[3]) if row[3] else None, **values}
            if chosen is None and {"high", "low", "mean", "readings"} & set(values):
                chosen = answer
            if wet is None and "precipitation" in values:
                wet = answer
        if chosen and wet:
            break
    if chosen is None and wet is None and failures:
        raise Unavailable("stations")
    if chosen is None or wet is None or chosen is wet:
        return [answer for answer in (chosen or wet,) if answer]
    return [chosen] if "precipitation" in chosen else [chosen, {name: value for name, value in wet.items() if name in ("id", "source", "name", "distance_km", "height", "precipitation", "trace", "new_snow_cm", "snow_depth_cm", "seen")}]


# Together --------------------------------------------------------------------------------------------------------------------------------

@lru_cache(maxsize=512)
def _kept(day, start, end, latitude, longitude, now_hour):
    """The answer; `now_hour` makes that it is asked for anew when the forecast can have changed."""
    now = datetime.fromtimestamp(now_hour * HOUR, timezone.utc)
    measured = _parts.submit(_measured, day, latitude, longitude) if FIRST_MEASURED <= day.year and day <= now.date() else None
    answer = {"calculated": None, "measured": [], "unavailable": []}
    try:
        answer["calculated"] = _calculated(day, start, end, latitude, longitude, now)
    except Unavailable:
        answer["unavailable"].append("calculated")
    if measured:
        try:
            answer["measured"] = measured.result()
        except Unavailable:
            answer["unavailable"].append("measured")
    if answer["unavailable"]:
        raise _Partial(answer)  # not to be kept
    return answer


class _Partial(Exception):
    pass


def weather_of_day(day, start, end, latitude, longitude, now=None):
    """The weather of the local day `day` (a date), which lasts from `start` to `end` in seconds of UTC.

    `calculated` is the model or None, `measured` a list of stations, and `unavailable` names the sources that did not answer.
    """
    if not 20 * HOUR <= end - start <= 28 * HOUR:
        raise ValueError("A day has about 24 hours.")
    if abs(start - datetime(day.year, day.month, day.day, tzinfo=timezone.utc).timestamp()) > 28 * HOUR:
        raise ValueError("The day does not begin then.")
    now = now or datetime.now(timezone.utc)
    recent = abs((now.date() - day).days) < 60
    hour = int(now.timestamp()) // HOUR
    # For old days nothing changes, so they are kept as long as there is room.
    try:
        answer = _kept(day, start, end, round(latitude, 3), round(longitude, 3), hour if recent else hour // 720 * 720)
    except _Partial as partial:
        answer = partial.args[0]
    return {"day": day.isoformat(), **answer}
