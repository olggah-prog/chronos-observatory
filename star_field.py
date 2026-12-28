import json
from pathlib import Path

from astronomy.houses import angles_of_place, horizontal

_STARS = None

def _load_stars():
    global _STARS
    if _STARS is None:
        p = Path(__file__).parent / "data" / "stars_v1.json"
        _STARS = json.loads(p.read_text())
    return _STARS

def get_star_field(jd_ut, lat, lon, mag_limit=5.5):
    stars = _load_stars()
    result = []
    turned = angles_of_place(jd_ut, lat, lon)[3]
    for s in stars:
        if s["mag"] > mag_limit: continue
        if s["name"] == "Sol": continue
        ra_deg = s["ra"] * 15.0
        dec_deg = s["dec"]
        try:
            res = horizontal(ra_deg, dec_deg, lat, turned)
            alt = round(res[1], 2)
            az  = round(res[0], 2)
            result.append({
                "hip":  s["hip"],
                "name": s["name"],
                "ra":   s["ra"],
                "dec":  s["dec"],
                "mag":  s["mag"],
                "con":  s["con"],
                "alt":  alt,
                "az":   az,
            })
        except:
            continue
    return result
