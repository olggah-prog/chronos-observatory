"""Makes data/weather/stations.tsv.gz: which weather stations measured in which years, and noaa_20cr_heights.npy: the heights of the squares of the 20th Century Reanalysis.

    pip install pyarrow h5py numpy
    python tools/build_weather_data.py

From GHCN-Daily of NOAA (https://registry.opendata.aws/noaa-ghcn/), which NOAA gives into the public domain (CC0). The values themselves are not kept here:
weather.py reads the file of a station when somebody asks for a day. Reads about 2 GB and takes about two minutes.

Measurements that NOAA has from the European Climate Assessment & Dataset (source flag E) are left out, because ECA&D allows only
non-commercial use of them (https://www.ecad.eu/documents/ECAD_datapolicy.pdf).

Each line: id, latitude, longitude, height in metres (empty if not known), name, years with temperature, years with rain and snow.
The years with rain end in 1939: later ones have ERA5, and a station with temperature is asked for its rain anyway.

The heights are whole metres, from 90 degrees south to north and from 0 degrees to the east, with -999 where there is only water.
"""
import gzip
import io
import os
import re
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

import h5py
import numpy as np
import pyarrow.compute as pc
import pyarrow.parquet as pq

BUCKET = "https://noaa-ghcn-pds.s3.amazonaws.com/"
TARGET = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "weather", "stations.tsv.gz")
OLD_DAYS = "https://downloads.psl.noaa.gov/Datasets/20thC_ReanV3/timeInvariantSI/"
HEIGHTS = os.path.join(os.path.dirname(TARGET), "noaa_20cr_heights.npy")
FIRST_YEAR = 1763  # the oldest daily measurements in GHCN-Daily
ERA5_START = 1940
FEWEST_DAYS = 60  # in a year, or the station is not worth asking


def fetch(path):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(BUCKET + path, timeout=60) as answer:
                return answer.read()
        except OSError:
            if attempt == 4:
                raise
            time.sleep(1 + attempt)


def files_under(prefix):
    token = ""
    while True:
        listing = fetch("?" + urllib.parse.urlencode({"list-type": 2, "prefix": prefix, **({"continuation-token": token} if token else {})})).decode()
        yield from re.findall(r"<Key>([^<]+)</Key>", listing)
        more = re.search(r"<NextContinuationToken>([^<]+)", listing)
        if not more:
            return
        token = more[1]


def stations_of(job):
    """The stations that measured an element in a year."""
    element, year = job
    days = defaultdict(int)
    for path in files_under(f"parquet/by_year/YEAR={year}/ELEMENT={element}/"):
        table = pq.read_table(io.BytesIO(fetch(urllib.parse.quote(path))), columns=["ID", "S_FLAG", "Q_FLAG"])
        source, failed = (pc.utf8_trim_whitespace(pc.fill_null(table[name], "")) for name in ("S_FLAG", "Q_FLAG"))
        table = table.filter(pc.and_(pc.not_equal(source, "E"), pc.equal(failed, "")))
        for row in table["ID"].value_counts().to_pylist():
            days[row["values"]] += row["counts"]
    return element, year, [station for station, count in days.items() if count >= FEWEST_DAYS]


def as_ranges(years):
    """1901-1903,1910"""
    ranges = []
    for year in sorted(years):
        if ranges and ranges[-1][1] == year - 1:
            ranges[-1][1] = year
        else:
            ranges.append([year, year])
    return ",".join(str(first) if first == last else f"{first}-{last}" for first, last in ranges)


def make_heights():
    maps = {}
    for file, name in (("hgt.sfc.sflx.nc", "hgt"), ("land.sflx.nc", "land")):
        with urllib.request.urlopen(OLD_DAYS + file, timeout=60) as answer, h5py.File(io.BytesIO(answer.read())) as data:
            maps[name] = data[name][0]
    np.save(HEIGHTS, np.where(maps["land"] > 0, np.round(maps["hgt"]), -999).astype(np.int16))


def main():
    years = {"TMAX": defaultdict(set), "PRCP": defaultdict(set)}
    this_year = time.gmtime().tm_year
    jobs = [("TMAX", year) for year in range(FIRST_YEAR, this_year + 1)] + [("PRCP", year) for year in range(FIRST_YEAR, ERA5_START)]
    with ThreadPoolExecutor(8) as pool:
        for element, year, stations in pool.map(stations_of, jobs):
            for station in stations:
                years[element][station].add(year)
            if year % 50 == 0:
                print(element, year, len(stations))
    lines = []
    for text in fetch("ghcnd-stations.txt").decode().splitlines():
        station = text[:11]
        warm, wet = years["TMAX"].get(station, set()), years["PRCP"].get(station, set())
        if warm or wet:
            height = float(text[31:37])
            lines.append("\t".join([station, text[12:20].strip(), text[21:30].strip(), "" if height < -900 else f"{height:.0f}", " ".join(text[41:71].split()), as_ranges(warm), as_ranges(wet)]))
    os.makedirs(os.path.dirname(TARGET), exist_ok=True)
    make_heights()
    with open(TARGET, "wb") as file, gzip.GzipFile(fileobj=file, mode="wb", mtime=0) as packed:
        packed.write(("\n".join(lines) + "\n").encode())
    print(len(lines), "stations")


if __name__ == "__main__":
    main()
