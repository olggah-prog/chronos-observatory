
## Local Development

```bash
# One command to start everything:
./dev.sh
```

This starts:
- **Backend** (FastAPI + Swiss Ephemeris) on `http://localhost:8000`
- **Frontend** (React + Vite) on `http://localhost:3000`

Stop with `Ctrl+C`.

### Claude Code
Use Claude Code for editing and assistance only.
The servers are managed by `./dev.sh` — not by Claude Code.

# Synchro Observatory

A FastAPI backend for real-time and historical planetary positions using the Swiss Ephemeris.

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
