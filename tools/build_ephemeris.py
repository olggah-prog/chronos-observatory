"""Makes data/ephemeris: where the Sun, Moon and planets are from 4019 BC to 3004 AD.

    python tools/build_ephemeris.py WORK_FOLDER

The source is DE441 of JPL (Park et al. 2021, https://ssd.jpl.nasa.gov/doc/de440_de441.html), which NASA lets anyone use,
also in products that are sold (https://naif.jpl.nasa.gov/naif/rules.html). Of its 3 GB only the years of the site are asked for,
about 750 MB, and kept in WORK_FOLDER. They are written anew as longer and shorter-numbered Chebyshev series, which stay within
`TOLERANCE` of the original. As seen from the Earth that is some thousandths of an arcsecond. Needs `pip install jplephem`.
"""
import json
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from jplephem.daf import DAF
from jplephem.excerpter import RemoteFile

SOURCE = "https://ssd.jpl.nasa.gov/ftp/eph/planets/bsp/de441.bsp"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "ephemeris")
FIRST, LAST = 1721045.5 - 4018 * 365.2425, 1721045.5 + 3004 * 365.2425
MARGIN = 1700  # days, more than the longest piece
PART = 20_000_000  # bytes asked for at once
J2000 = 2451545.0
CODES = {"Sun": 10, "Mercury": 1, "Venus": 2, "EMB": 3, "Mars": 4, "Jupiter": 5, "Saturn": 6, "Uranus": 7, "Neptune": 8, "Pluto": 9, "Moon": 301, "Earth": 399}
# What each series is counted from, days in one piece, and how far it may be from the original, in km.
SERIES = {
    "Moon": ("Earth", 32, 0.004), "EMB": ("Sun", 96, 0.1), "Sun": (None, 128, 1.0), "Mercury": ("Sun", 44, 0.25),
    "Venus": ("Sun", 96, 0.1), "Mars": ("Sun", 128, 0.15), "Jupiter": (None, 400, 1.0), "Saturn": (None, 400, 2.0),
    "Uranus": (None, 800, 4.0), "Neptune": (None, 800, 6.0), "Pluto": (None, 800, 6.0),
}
NODES = 72


class Source:
    """The years that are needed of DE441, from WORK_FOLDER."""

    def __init__(self, folder: str):
        self.folder = folder
        os.makedirs(folder, exist_ok=True)
        index = os.path.join(folder, "index.json")
        if not os.path.exists(index):
            self._fetch(index)
        with open(index, encoding="utf-8") as file:
            segments = json.load(file)
        self.segments = {}
        for item in sorted(segments, key=lambda item: item["init"]):
            table = np.memmap(os.path.join(folder, item["file"]), dtype="<f8", mode="r").reshape(item["count"], item["size"])
            self.segments.setdefault(item["target"], []).append((item["init"], item["days"], table))

    def _fetch(self, index: str) -> None:
        daf = DAF(RemoteFile(SOURCE))
        found, jobs = [], []
        for number, (_, values) in enumerate(list(daf.summaries())):
            target, start, end = int(values[2]), int(values[-2]), int(values[-1])
            if target not in CODES.values():
                continue
            init, length, size, count = daf.read_array(end - 3, end)
            size = int(size)
            first, last = (((jd - J2000) * 86400.0 - init) // length for jd in (FIRST - MARGIN, LAST + MARGIN))
            first, last = int(max(0, min(count, first))), int(max(0, min(count, last + 1)))
            if first == last:
                continue
            name = f"{target}_{number}.bin"
            found.append({"file": name, "target": target, "init": J2000 + (init + first * length) / 86400.0,
                          "days": length / 86400.0, "size": size, "count": last - first})
            begin, stop = (start - 1 + size * first) * 8, (start - 1 + size * last) * 8
            with open(os.path.join(self.folder, name), "wb") as file:
                file.truncate(stop - begin)
            jobs += [(name, at - begin, at, min(stop, at + PART)) for at in range(begin, stop, PART)]

        def get(job):
            name, offset, at, stop = job
            request = urllib.request.Request(SOURCE, headers={"Range": f"bytes={at}-{stop - 1}"})
            with urllib.request.urlopen(request, timeout=300) as answer:
                data = answer.read()
            if len(data) != stop - at:
                raise RuntimeError("JPL sent less than was asked for. Start again.")
            with open(os.path.join(self.folder, name), "r+b") as file:
                file.seek(offset)
                file.write(data)

        with ThreadPoolExecutor(4) as pool:
            list(pool.map(get, jobs))
        with open(index, "w", encoding="utf-8") as file:
            json.dump(found, file)

    def _read(self, name: str, jd: np.ndarray) -> np.ndarray:
        """Kilometres from the centre that DE441 itself uses: the solar system's, or for the Moon and Earth their common one."""
        pieces = self.segments[CODES[name]]
        out = np.empty((len(jd), 3))
        which = np.searchsorted([init for init, _, _ in pieces], jd, side="right") - 1
        for number, (init, days, table) in enumerate(pieces):
            here = np.nonzero(which == number)[0]
            if not len(here):
                continue
            row = np.clip((jd[here] - init) // days, 0, len(table) - 1).astype(int)
            terms = np.asarray(table[row])[:, 2:].reshape(len(here), 3, -1)
            out[here] = chebyshev(terms, (jd[here] - init - row * days) * 2.0 / days - 1.0)
        return out

    def __call__(self, name: str, centre, jd: np.ndarray) -> np.ndarray:
        place = self._read(name, jd)
        return place - self._read(centre, jd) if centre else place


def chebyshev(terms: np.ndarray, x: np.ndarray) -> np.ndarray:
    x = x[:, None]
    one, two = np.zeros(terms.shape[:2]), np.zeros(terms.shape[:2])
    for k in range(terms.shape[2] - 1, 0, -1):
        one, two = terms[:, :, k] + 2.0 * x * one - two, one
    return terms[:, :, 0] + x * one - two


def series(source: Source, name: str) -> dict:
    """Write one body and return its entry in the index."""
    centre, days, tolerance = SERIES[name]
    count = int(np.ceil((LAST - FIRST) / days))
    angle = np.pi * (np.arange(NODES) + 0.5) / NODES
    jd = (FIRST + (np.arange(count)[:, None] + (np.cos(angle) + 1.0) / 2.0) * days).ravel()
    values = np.concatenate([source(name, centre, part) for part in np.array_split(jd, len(jd) // 200_000 + 1)]).reshape(count, NODES, 3)
    matrix = np.cos(np.arange(NODES)[:, None] * angle) * 2.0 / NODES
    matrix[0] /= 2.0
    terms = np.einsum("kn,pnc->pkc", matrix, values)

    # What is left out, and what rounding adds, are each a part of what is allowed.
    left_out = np.cumsum(np.abs(terms).max(axis=(0, 2))[::-1])[::-1]
    size = int(np.argmax(left_out < tolerance / 2.0))
    unit = tolerance / 4.0
    whole = np.round(terms[:, :size] / unit).astype(np.int64)
    # The first terms are large and the last ones small, so each group gets numbers of its own length.
    largest = np.maximum.accumulate(np.abs(whole).max(axis=(0, 2))[::-1])[::-1]
    lengths = [next(length for length in (1, 2, 4, 8) if value < 2 ** (8 * length - 1)) for value in largest]
    groups = [(length, lengths.count(length)) for length in (8, 4, 2, 1) if length in lengths]
    row = np.zeros(count, dtype=[(f"n{length}", f"<i{length}", (number, 3)) for length, number in groups])
    at = 0
    for length, number in groups:
        row[f"n{length}"] = whole[:, at:at + number]
        at += number
    row.tofile(os.path.join(OUT, f"{name.lower()}.bin"))
    return {"centre": centre, "days": days, "unit_km": unit, "count": count, "groups": groups}


def main() -> None:
    source = Source(sys.argv[1])
    os.makedirs(OUT, exist_ok=True)
    bodies = {name: series(source, name) for name in SERIES}
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as file:
        json.dump({"source": SOURCE, "first_jd": FIRST, "bodies": bodies}, file, indent=1)
        file.write("\n")


if __name__ == "__main__":
    main()
