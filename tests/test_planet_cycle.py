import unittest
from datetime import datetime, timedelta, timezone

from moments import Moment
from planet_cycle import CYCLES, planet_cycle
from sky_engine import FIRST_MOMENT, LAST_MOMENT, get_cosmogram_snapshot

NOW = datetime(2026, 12, 27, 12, tzinfo=timezone.utc)


def turns_back(places):
    """The points where the planet begins to go backwards: there is one in every loop."""
    ahead = [(b[0] - a[0] + 180) % 360 - 180 > 0 for a, b in zip(places, places[1:])]
    return [i for i in range(1, len(ahead)) if ahead[i - 1] and not ahead[i]]


def between(a, b):
    return abs((a - b + 180) % 360 - 180)


class PlanetCycleTests(unittest.TestCase):
    def test_the_figure_has_its_loops_and_closes(self):
        for body, (years, loops, step) in CYCLES.items():
            with self.subTest(body=body):
                cycle = planet_cycle(NOW, body)
                places = cycle["places"]
                self.assertAlmostEqual((len(places) - 1) * step / 365.2422, years, delta=0.02)
                self.assertAlmostEqual(len(turns_back(places)), loops, delta=1)
                self.assertLess(between(places[0][0], places[-1][0]), 12)

    def test_venus_turns_in_five_places_evenly_around(self):
        places = planet_cycle(NOW, "Venus")["places"]
        turns = sorted(places[i][0] for i in turns_back(places))
        self.assertEqual(len(turns), 5)
        for one, other in zip(turns, turns[1:] + [turns[0] + 360]):
            self.assertAlmostEqual(other - one, 72, delta=5)

    def test_the_planet_stands_where_the_chart_has_it(self):
        for zodiac in ("sidereal", "tropical"):
            for moment in (Moment.of(NOW), Moment.parse("-000043-03-13T11:00:00+00:00")):
                chart = {p["name"]: p for p in get_cosmogram_snapshot(moment, 52.0, 21.0, zodiac=zodiac)["planets"]}
                for body in CYCLES:
                    with self.subTest(zodiac=zodiac, moment=moment.isoformat(), body=body):
                        cycle = planet_cycle(moment, body, zodiac)
                        at = (moment - Moment.parse(cycle["start_utc"])) / timedelta(days=cycle["step_days"])
                        self.assertAlmostEqual(at, (len(cycle["places"]) - 1) / 2, delta=0.01)
                        i = int(at)
                        (one, near), (other, far) = cycle["places"][i:i + 2]
                        longitude = one + (at - i) * ((other - one + 180) % 360 - 180)
                        self.assertLess(between(longitude, chart[body]["longitude"]), 0.03)
                        self.assertAlmostEqual(near + (at - i) * (far - near), chart[body]["distance_au"], delta=0.005)

    def test_stays_within_the_calendar(self):
        for body in ("Mercury", "Pluto"):
            first, last = planet_cycle(FIRST_MOMENT, body), planet_cycle(LAST_MOMENT, body)
            self.assertEqual(Moment.parse(first["start_utc"]), FIRST_MOMENT)
            end = Moment.parse(last["start_utc"]) + timedelta(days=(len(last["places"]) - 1) * last["step_days"])
            self.assertEqual(end, LAST_MOMENT)

    def test_the_sun_and_moon_have_no_such_figure(self):
        for body in ("Sun", "Moon", "Vulcan"):
            with self.assertRaises(ValueError):
                planet_cycle(NOW, body)


if __name__ == "__main__":
    unittest.main()
