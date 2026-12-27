"""The Jyotish chart: the Lahiri zodiac, the nine grahas and the beginning of the Vimshottari periods."""
import pathlib
import sys

import pytest
import swisseph as swe
from fastapi.testclient import TestClient

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from jyotish import DASHA_YEARS, NAKSHATRA, YEAR, dasha_beginning, grahas_at, jyotish_chart
from main import app
from moments import Moment
from sky_engine import get_cosmogram_snapshot

client = TestClient(app)
BIRTH = {"dt": "1990-05-20T14:30:00+02:00", "lat": 54.35, "lon": 18.65}


def test_lahiri_is_the_ayanamsha_of_the_indian_calendar_reform():
    # The Indian Astronomical Ephemeris: 23°15'00.658" on 21 March 1956, the equinox at which the reform fixed it.
    chart = jyotish_chart(Moment.parse("1956-03-21T00:00:00+00:00"), 0, 0)
    assert chart["ayanamsha"] == pytest.approx(23 + 15 / 60 + 0.658 / 3600, abs=0.006)


def test_the_chart_is_the_one_of_the_wheel_moved_by_the_difference_of_the_zodiacs():
    moment = Moment.parse(BIRTH["dt"])
    chart = jyotish_chart(moment, BIRTH["lat"], BIRTH["lon"])
    wheel = get_cosmogram_snapshot(moment, BIRTH["lat"], BIRTH["lon"])
    difference = chart["behind_fagan_bradley"]
    assert difference == pytest.approx(0.8832, abs=0.0001)
    places = {planet["name"]: planet["longitude"] for planet in wheel["planets"]}
    assert len(chart["grahas"]) == 9
    for graha in chart["grahas"]:
        assert (places[graha["name"]] + difference - graha["longitude"] + 180) % 360 - 180 == pytest.approx(0, abs=0.0001)
    assert (wheel["angles"]["asc"] + difference - chart["ascendant"] + 180) % 360 - 180 == pytest.approx(0, abs=0.0001)


def test_other_answers_keep_fagan_bradley():
    before = client.get("/api/cosmogram", params=BIRTH).json()["planets"]
    client.get("/api/jyotish", params=BIRTH)
    assert client.get("/api/cosmogram", params=BIRTH).json()["planets"] == before
    jyotish_chart(Moment.parse(BIRTH["dt"]), 0, 0)
    assert swe.get_ayanamsa_ut(2451545.0) == pytest.approx(24.7403, abs=0.0001)


def test_periods():
    assert sum(years for _, years in DASHA_YEARS) == 120
    assert dasha_beginning(0.0) == {"lord": "SNode", "began_days_before": 0.0}
    # The middle of Bharani, the nakshatra of Venus, whose period has 20 years.
    middle = dasha_beginning(1.5 * NAKSHATRA)
    assert middle["lord"] == "Venus" and middle["began_days_before"] == pytest.approx(10 * YEAR)
    # Rohini belongs to the Moon, Pushya to Saturn, and Revati, the last one, to Mercury.
    assert [dasha_beginning((number - 0.5) * NAKSHATRA)["lord"] for number in (4, 8, 27)] == ["Moon", "Saturn", "Mercury"]


def test_day_by_day():
    answer = client.get("/api/jyotish/days", params={"dt": BIRTH["dt"], "days": 40}).json()
    assert len(answer["days"]) == len(answer["backwards"]) == 40
    later = grahas_at(Moment.parse("1990-06-20T14:30:00+02:00").julian_day)
    assert answer["names"] == [name for name, _, _ in later]
    assert answer["days"][31] == pytest.approx([place for _, place, _ in later], abs=0.001)


def test_near_the_pole_and_long_ago():
    for dt, lat in (("2026-06-21T00:00:00+00:00", 89.0), ("-001000-01-01T00:00:00+00:00", 25.3)):
        assert client.get("/api/jyotish", params={"dt": dt, "lat": lat, "lon": 83.0}).status_code == 200
