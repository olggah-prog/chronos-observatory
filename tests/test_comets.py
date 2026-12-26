"""Comets are compared with JPL Horizons and with what people of the time wrote down."""
import json
import math
import os
import unittest
from concurrent.futures import ThreadPoolExecutor

import swisseph as swe

import comet_engine
from celestial_events import PRECISIONS, SOURCES, julian_day_of, list_events
from comet_engine import (
    comet_conjunctions, comet_details, comet_ids, comet_list, comet_position, comet_track, comets_at,
    find_perihelion, heliocentric, historical_records, lunar_mansions, two_body,
)
from moments import Moment
from sky_engine import get_cosmogram_snapshot

HERE = os.path.dirname(os.path.abspath(__file__))
RECORD_KEYS = {"id", "date", "civilization", "region", "original_name", "description", "primary_source", "read_in", "identification"}


def difference(a, b):
    return (a - b + 180.0) % 360.0 - 180.0


def day(year, month, day_of_month, hour=0.0):
    calendar = swe.JUL_CAL if (year, month, day_of_month) < (1582, 10, 15) else swe.GREG_CAL
    return swe.julday(year, month, day_of_month, hour, calendar)


class TwoBodyTest(unittest.TestCase):
    def test_there_and_back_on_every_kind_of_orbit(self):
        escape = math.sqrt(2 * comet_engine.GM_SUN)
        for name, speed in (("circle", escape / math.sqrt(2)), ("ellipse", escape * 0.95), ("parabola", escape), ("hyperbola", escape * 1.4)):
            for days in (0.5, 30.0, 700.0):
                with self.subTest(orbit=name, days=days):
                    start, h = (1.0, 0.0, 0.0), 0.001
                    velocity = (0.0, speed * 0.8, speed * 0.6)
                    there = two_body(start, velocity, days)
                    moving = [(b - a) / (2 * h) for a, b in zip(two_body(start, velocity, days - h), two_body(start, velocity, days + h))]
                    back = two_body(there, moving, -days)
                    for a, b in zip(back, start):
                        self.assertAlmostEqual(a, b, delta=2e-4)


class HorizonsTest(unittest.TestCase):
    """tests/data/horizons_comets.json: apparent geocentric places from JPL Horizons."""

    def test_places_agree(self):
        with open(os.path.join(HERE, "data", "horizons_comets.json"), encoding="utf-8") as file:
            rows = json.load(file)
        self.assertGreaterEqual(len(rows), 20)
        for row in rows:
            with self.subTest(comet=row["comet"], jd=row["jd_tt"]):
                jd = row["jd_tt"]
                for _ in range(3):
                    jd = row["jd_tt"] - swe.deltat_ex(jd, swe.FLG_SWIEPH)
                place = comet_position(row["comet"], jd, "tropical")
                # Precession in old times is modelled a little differently by JPL.
                allowed = 1.0 if row["jd_tt"] > 2378497 else 5.0
                along = difference(place["longitude"], row["lon"]) * math.cos(math.radians(row["lat"])) * 3600
                self.assertLess(abs(along), allowed)
                self.assertLess(abs(place["latitude"] - row["lat"]) * 3600, allowed)
                self.assertLess(abs(difference(place["right_ascension"], row["ra"])) * math.cos(math.radians(row["dec"])) * 3600, allowed)
                self.assertAlmostEqual(place["distance_au"], row["delta"], delta=1e-5)
                self.assertAlmostEqual(place["sun_distance_au"], row["r"], delta=1e-5)
                self.assertAlmostEqual(place["elongation_from_sun"], row["elong"], delta=0.01)


class CatalogueTest(unittest.TestCase):
    def test_every_passage_has_its_path_and_is_nearest_to_the_sun_there(self):
        for comet_id in comet_ids():
            details = comet_details(comet_id)
            for passage in details["passages"]:
                with self.subTest(comet=comet_id, perihelion=passage["perihelion_utc"]):
                    jd = passage["perihelion_jd_tt"]
                    at, *around = [math.dist(heliocentric(comet_id, jd + shift), (0, 0, 0)) for shift in (0, -0.5, 0.5)]
                    self.assertAlmostEqual(at, passage["perihelion_au"], delta=2e-5)
                    self.assertLess(at, min(around))
                    self.assertAlmostEqual(passage["elements"]["q"], at, delta=2e-4)

    def test_the_path_has_no_jumps(self):
        for comet_id in ("1P", "2P", "109P", "C/1995 O1", "C/1882 R1-A"):
            for path in comet_engine._path(comet_id):
                for state in path["states"][1:-1]:
                    with self.subTest(comet=comet_id, day=state[0]):
                        if not path["from"] < state[0] - 0.001 < state[0] + 0.001 < path["to"]:
                            continue
                        before, after = (heliocentric(comet_id, state[0] + shift) for shift in (-0.001, 0.001))
                        self.assertLess(math.dist(before, after), 0.002 * 0.4)

    def test_known_dates(self):
        found = {comet["id"]: [passage["perihelion_utc"][:10] for passage in comet["passages"]] for comet in comet_list()}
        for comet_id, date in (("1P", "1986-02-09"), ("1P", "1910-04-20"), ("1P", "1759-03-13"), ("C/1995 O1", "1997-04-01"),
                               ("C/1996 B2", "1996-05-01"), ("C/2020 F3", "2020-07-03"), ("12P", "2024-04-21")):
            self.assertIn(date, found[comet_id], comet_id)

    def test_nothing_is_shown_without_an_orbit(self):
        self.assertIsNone(comet_position("C/1995 O1", day(1500, 1, 1)))
        self.assertIsNone(comet_position("1P", day(-2000, 1, 1)))
        self.assertEqual(comets_at(day(-2000, 1, 1)), [])

    def test_only_future_returns_are_predictions(self):
        built = Moment.parse(comet_engine._catalogue()["built"] + "T00:00:00+00:00")
        for comet in comet_list():
            for passage in comet["passages"]:
                with self.subTest(comet=comet["id"], perihelion=passage["perihelion_utc"]):
                    self.assertIn(passage["quality"], ("measured", "reconstructed", "linked", "predicted"))
                    if passage["quality"] == "predicted":
                        self.assertGreater((Moment.parse(passage["perihelion_utc"]) - built).total_seconds(), -86400)
                    if passage["perihelion_utc"].startswith("-") or int(passage["perihelion_utc"][:4]) < 1577:
                        self.assertIn(passage["quality"], ("reconstructed", "linked"))


class PlaceTest(unittest.TestCase):
    def test_sidereal_and_tropical_differ_by_the_ayanamsha(self):
        jd = day(1986, 4, 1)
        sidereal, tropical = (comet_position("1P", jd, zodiac) for zodiac in ("sidereal", "tropical"))
        self.assertAlmostEqual(difference(tropical["longitude"], sidereal["longitude"]), swe.get_ayanamsa_ex_ut(jd, swe.FLG_SWIEPH)[1], places=5)
        self.assertEqual(tropical["latitude"], sidereal["latitude"])

    def test_speed_is_the_change_of_longitude(self):
        jd = day(1997, 3, 20)
        first, second = (comet_position("C/1995 O1", jd + shift, "tropical")["longitude"] for shift in (-0.5, 0.5))
        self.assertAlmostEqual(difference(second, first), comet_position("C/1995 O1", jd, "tropical")["speed_deg_per_day"], delta=0.01)

    def test_great_comets_are_bright_when_they_were_seen(self):
        for comet_id, jd in (("1P", day(1066, 4, 24)), ("C/1995 O1", day(1997, 4, 1)), ("C/1577 V1", day(1577, 11, 13)), ("C/2020 F3", day(2020, 7, 14))):
            self.assertTrue(comet_position(comet_id, jd)["bright"], comet_id)
        self.assertFalse(comet_position("1P", day(2020, 1, 1))["bright"])

    def test_bright_comets_return_for_a_whole_year(self):
        for month in range(1, 13):
            self.assertTrue(comet_position("1P", day(1986, month, 26))["returning"], month)
        self.assertFalse(comet_position("1P", day(1988, 1, 1))["returning"])
        self.assertFalse(comet_position("C/1980 E1", day(1982, 3, 12))["returning"])  # never bright

    def test_conjunctions_tell_the_true_distance(self):
        comet = {"id": "x", "longitude": 359.5, "latitude": 40.0}
        found = comet_conjunctions([comet], [{"name": "Mars", "longitude": 0.5, "latitude": 0.0}, {"name": "Venus", "longitude": 3.0, "latitude": 40.0}], [])
        self.assertEqual([(item["body"], item["orb"]) for item in found], [("Mars", 1.0)])
        self.assertAlmostEqual(found[0]["separation"], 40.0, delta=0.05)

    def test_track(self):
        track = comet_track("1P", Moment.parse("1985-10-01T00:00:00+00:00"), Moment.parse("1986-06-01T00:00:00+00:00"))
        distances = [math.dist(point["comet"], (0, 0, 0)) for point in track["points"]]
        self.assertAlmostEqual(min(distances), 0.587, delta=0.002)
        self.assertTrue(all(0.98 < math.dist(point["earth"], (0, 0, 0)) < 1.02 for point in track["points"]))
        with self.assertRaises(ValueError):
            comet_track("C/1995 O1", Moment.parse("1500-10-01T00:00:00+00:00"), Moment.parse("1501-06-01T00:00:00+00:00"))

    def test_search_goes_on_from_the_one_found(self):
        first = find_perihelion(Moment.parse("1985-01-01T00:00:00+00:00"))
        self.assertEqual((first["comet"], first["perihelion_utc"][:10]), ("1P", "1986-02-09"))
        second = find_perihelion(Moment.parse(first["perihelion_utc"]))
        self.assertGreater(second["perihelion_utc"], first["perihelion_utc"])
        self.assertEqual(find_perihelion(Moment.parse(second["perihelion_utc"]), backwards=True), first)

    def test_many_at_once(self):
        days = [day(year, 3, 1) for year in range(1700, 2020, 10)]
        with ThreadPoolExecutor(8) as pool:
            together = list(pool.map(comets_at, days))
        self.assertEqual(together, [comets_at(jd) for jd in days])


class LunarMansionTest(unittest.TestCase):
    def test_all_twenty_eight(self):
        self.assertEqual([mansion["number"] for mansion in lunar_mansions()], list(range(1, 29)))

    def test_they_go_around_the_sky_once_in_order(self):
        # Zi (20) and Shen (21) changed places in later centuries because of precession, the others stay in order.
        edges = comet_engine._mansion_edges(-100)
        self.assertAlmostEqual(sum((b - a) % 360 for a, b in zip(edges, edges[1:] + edges[:1])), 360.0, delta=1e-6)

    def test_chinese_records_of_halley(self):
        # The mansion written down in the annals against the calculated one. The record gives a day, not an hour,
        # Halley can go ten degrees and more in a day, and Zi (20) and Shen (21) are very narrow: so two mansions at most.
        checked = 0
        for record in historical_records()["records"]:
            if record["identification"].get("comet") != "1P" or record["civilization"] != "China":
                continue
            for place in record.get("positions", []):
                if place.get("lunar_mansion") and place.get("date"):
                    with self.subTest(record=record["id"], place=place["text"]):
                        found = comet_position("1P", julian_day_of(place["date"]) + 0.8)["lunar_mansion"]["number"]
                        self.assertLessEqual(abs(difference(found * 360 / 28, place["lunar_mansion"] * 360 / 28)), 2 * 360 / 28 + 0.1)
                        checked += 1
        self.assertGreaterEqual(checked, 5)


class RecordsTest(unittest.TestCase):
    def test_every_record_can_be_checked(self):
        records = historical_records()["records"]
        self.assertEqual(len({record["id"] for record in records}), len(records))
        for record in records:
            with self.subTest(record=record["id"]):
                self.assertLessEqual(RECORD_KEYS, set(record))
                self.assertIn(record["date"]["precision"], PRECISIONS)
                self.assertLessEqual(record["date"]["from"], record["date"]["to"])
                self.assertTrue(record["primary_source"]["work"])
                self.assertTrue(record["read_in"] and all(source["url"].startswith("https://") for source in record["read_in"]))
                self.assertIn(record["identification"]["confidence"], ("certain", "probable", "possible", "unidentified"))
                comet = record["identification"].get("comet")
                self.assertTrue(comet is None or comet in comet_ids())
                self.assertEqual(comet is None, record["identification"]["confidence"] == "unidentified")


class EventsTest(unittest.TestCase):
    def test_sky_and_records_in_one_form(self):
        events = list_events(Moment.parse("1066-01-01T00:00:00+00:00"), Moment.parse("1067-01-01T00:00:00+00:00"))
        self.assertEqual({event["kind"] for event in events}, set(SOURCES))
        starts = [Moment.parse(event["start_utc"]) for event in events]
        self.assertEqual(starts, sorted(starts))
        self.assertTrue(all(event["precision"] in PRECISIONS for event in events))

    def test_bad_questions(self):
        start, end = Moment.parse("1000-01-01T00:00:00+00:00"), Moment.parse("1100-01-01T00:00:00+00:00")
        for args in ((end, start), (start, end, ["dragon"]), (start, end, ["eclipse"])):
            with self.assertRaises(ValueError):
                list_events(*args)
        self.assertTrue(list_events(start, end, ["comet_perihelion"]))


class CosmogramTest(unittest.TestCase):
    def test_the_chart_itself_does_not_know_about_comets(self):
        moment = Moment.parse("1986-02-09T12:00:00+00:00")
        before = get_cosmogram_snapshot(moment, observer_lat=52.23, observer_lon=21.01)
        comets_at(moment.julian_day)
        self.assertEqual(get_cosmogram_snapshot(moment, observer_lat=52.23, observer_lon=21.01), before)


if __name__ == "__main__":
    unittest.main()
