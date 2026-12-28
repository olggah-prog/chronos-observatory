
## Local Development

```bash
# One command to start everything:
./dev.sh
```

This starts:
- **Backend** (FastAPI and our own astronomical calculation) on `http://localhost:8000`
- **Frontend** (React + Vite) on `http://localhost:3000`

Stop with `Ctrl+C`.

### Claude Code
Use Claude Code for editing and assistance only.
The servers are managed by `./dev.sh` — not by Claude Code.

# Synchro Observatory

A FastAPI backend for real-time and historical planetary positions.

Everything is calculated by our own code in `astronomy`, from the ephemeris DE441 of NASA's
[Jet Propulsion Laboratory](https://ssd.jpl.nasa.gov/doc/de440_de441.html), whose data are free for any use. `tools/build_ephemeris.py` makes the
files in `data/ephemeris` from it. Precession, nutation and aberration come from [ERFA](https://github.com/liberfa/erfa) (BSD licence).

## Requirements

- Python 3.9+
- See `requirements.txt`

## Setup

```bash
pip install -r requirements.txt
```

## Run

```bash
uvicorn main:app --reload
```

The API will be available at `http://localhost:8000`.

## Endpoints

### `GET /`

Health check.

```json
{"service": "Synchro Observatory", "version": "1.0.0"}
```

### `GET /sky`

Returns current planetary positions (Sun, Moon, and all planets).

**Query parameters:**

| Parameter | Type   | Required | Description                                        |
|-----------|--------|----------|----------------------------------------------------|
| `dt`      | string | No       | UTC datetime in ISO 8601 (e.g. `2026-05-20T12:00:00`). Defaults to now. |

**Example request:**

```
GET /sky
GET /sky?dt=2026-05-20T12:00:00
```

**Example response:**

```json
{
  "timestamp_utc": "2026-05-20T12:00:00+00:00",
  "julian_day": 2461182.0,
  "planets": [
    {
      "name": "Sun",
      "longitude": 59.1234,
      "latitude": 0.0001,
      "distance_au": 1.011,
      "speed_deg_per_day": 0.9653,
      "zodiac_sign": "Taurus",
      "retrograde": false
    }
  ]
}
```

### Comets and other events

| Address | What it gives |
|---------|---------------|
| `GET /api/comets` | The catalogue in short, with all passages by the Sun |
| `GET /api/comets/at?dt=…&zodiac=sidereal` | Where the comets stand at that moment |
| `GET /api/comets/perihelion?dt=…&backwards=false` | The nearest passage of a bright comet |
| `GET /api/comets/records` | Historical records, names in the sources, the 28 lunar mansions |
| `GET /api/comet?comet=1P` | All about one comet |
| `GET /api/comet/track?comet=1P&start=…&end=…` | Its way around the Sun, for drawing |
| `GET /api/events?start=…&end=…&kinds=…` | Comets, records and eclipses in one form |
| `GET /api/event-kinds` | The kinds of events, and how complete each is |

`/api/cosmogram` also has `comets` and `comet_conjunctions`. Orbits come from [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/)
and the JPL Small-Body Database, magnitudes from there and the [Minor Planet Center](https://www.minorplanetcenter.net/).
They are kept in `data/comets`, so the site asks nobody while it runs; `python tools/build_comet_data.py` gets them anew.

### `GET /api/real-sky?dt=2026-08-12T00:00:00Z`

The Sun, Moon, planets and bright comets for 24 hours, from which the page draws the sky above any place (the Real Sky window
on the cosmogram). Its stars come from `data/hyg.csv` ([HYG](https://www.astronexus.com/projects/hyg), CC BY-SA 4.0),
and the lines of its constellations are those of [Stellarium](https://github.com/Stellarium/stellarium/tree/master/skycultures/modern), CC BY-SA 4.0, less two in
Canis Major whose stars are too faint. `python tools/build_sky_data.py` builds the files for the page, which keep that licence. The Milky Way and the face of the Moon are drawn by a formula.

### `GET /api/chinese-sky?dt=2026-01-01T00:00:00Z`

The Sun, Moon, five planets and bright comets day by day for a year, for the Chinese star map (the Chinese Sky window on the cosmogram).
Its constellations are by Yang Boshun from [Stellarium](https://github.com/Stellarium/stellarium/tree/master/skycultures/chinese_chenzhuo), CC BY-SA 4.0;
`tools/build_chinese_sky.py` builds the file for the page. The Babylonian Sky window takes the same days; its constellations
are built by `tools/build_babylonian_sky.py`.

### `GET /api/chinese-years?first=1984`

When the sixty Chinese years from a year of the Wood Rat begin, by the New Year (days from 1 January 1970) and by the start of spring (seconds),
and Jupiter's place in its twelve stations for every tenth day. For the Year Animals window on the cosmogram.
The drawings of the animals are from [OpenMoji](https://openmoji.org), CC BY-SA 4.0, and the dragon from Noto Emoji, SIL OFL 1.1.

### `GET /api/planet-cycle?dt=2026-12-27T12:00:00Z&body=Venus&zodiac=sidereal`

Where a planet stands as seen from the Earth, with its distance, step by step through one whole cycle around the given moment:
8 years and 5 loops for Venus. The page draws the figure in the card of the planet from it.

### `GET /api/weather?day=1961-04-12&start=-275194800&end=-275108400&lat=55.75&lon=37.62`

The weather of a local day (`start` and `end` in seconds of UTC): `calculated` by a weather model since 1806 and for 15 days ahead, and `measured` at the nearest stations,
the oldest since 1706. Sources and licences: ARCHITECTURE.md, "The weather of the day". `tools/build_weather_data.py` and `tools/build_old_stations.py` make the files of the stations.

### `GET /api/cities?q=Моск`

Places whose name starts with `q`, in Latin or Cyrillic letters, with coordinates and IANA time zone.

### `GET /api/current-city?tz=Europe/Warsaw` or `?lat=54.35&lon=18.65`

The city to start from: the largest in the time zone, or the one at the given point.

### `GET /api/local-offset?dt=1985-07-01T14:30&tz=Europe/Moscow`

UTC offsets in force at that local time: one normally, two when clocks were put back over it, none when they skipped it.

City data comes from [GeoNames](https://www.geonames.org/) (CC BY 4.0). `data/cities.tsv.gz` is regenerated with
`tools/build_city_data.py`; the search index `data/cities.sqlite` is built from it automatically.

## Interactive Docs

FastAPI auto-generates docs at `http://localhost:8000/docs`.
