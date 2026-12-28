"""Makes data/ephemeris/stars.json: the named stars of the charts, with their motion through space.

    python tools/build_star_data.py

They are taken from data/hyg.csv (HYG, https://www.astronexus.com/projects/hyg, CC BY-SA 4.0, which the new file keeps), whose places
and motions of bright stars are those of the Hipparcos satellite. A star is found by the letter or number that it has in its constellation.
"""
import csv
import json
import os

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")

# Letter as in HYG (Bayer's, with the number of a component), or Flamsteed's number; and the constellation.
STARS = """
Achernar Alp Eri|Acrab Bet-1 Sco|Aldebaran Alp Tau|Algenib Gam Peg|Algol Bet Per|Algorab Del Crv|Alkaid Eta UMa|Altair Alp Aql
Antares Alp Sco|Arcturus Alp Boo|Betelgeuse Alp Ori|Canopus Alp Car|Capella Alp Aur|Castor Alp Gem|Dabih Bet Cap|Deneb Alp Cyg
Deneb Algedi Del Cap|Denebola Bet Leo|Fomalhaut Alp PsA|Hamal Alp Ari|Markab Alp Peg|Mirach Bet And|Nunki Sig Sgr|Pleiades Eta Tau
Pollux Bet Gem|Procyon Alp CMi|Regulus Alp Leo|Rigel Bet Ori|Sargas The Sco|Scheat Bet Peg|Shaula Lam Sco|Sirius Alp CMa|Spica Alp Vir
Vega Alp Lyr|Vindemiatrix Eps Vir|Zubenelgenubi Alp-2 Lib|Zubeneshamali Bet Lib
Sheratan Bet Ari|Bharani 41 Ari|Mesarthim Gam-2 Ari|Botein Del Ari
Elnath Bet Tau|Tianguan Zet Tau|Chamukuy The-2 Tau|Ain Eps Tau|Prima Hyadum Gam Tau|Secunda Hyadum Del-1 Tau
Alhena Gam Gem|Tejat Mu Gem|Mebsuta Eps Gem|Propus Eta Gem|Alzirr Xi Gem|Wasat Del Gem|Mekbuda Zet Gem
Tarf Bet Cnc|Asellus Australis Del Cnc|Acubens Alp Cnc|Asellus Borealis Gam Cnc|Tegmine Zet-2 Cnc
Algieba Gam-1 Leo|Zosma Del Leo|Ras Elased Australis Eps Leo|Chertan The Leo|Adhafera Zet Leo|Subra Omi Leo|Rasalas Mu Leo|Alterf Lam Leo
Porrima Gam Vir|Heze Zet Vir|Minelauva Del Vir|Zavijava Bet Vir|Zaniah Eta Vir|Syrma Iot Vir|Kang Kap Vir|Khambalia Lam Vir
Brachium Sig Lib|Zubenelhakrabi Gam Lib
Dschubba Del Sco|Larawag Eps Sco|Girtab Kap Sco|Lesath Ups Sco|Paikauhale Tau Sco|Alniyat Sig Sco|Fang Pi Sco|Xamidimura Mu-1 Sco
Pipirima Mu-2 Sco|Iklil Rho Sco|Jabbah Nu Sco
Rasalhague Alp Oph|Sabik Eta Oph|Yed Prior Del Oph|Cebalrai Bet Oph|Yed Posterior Eps Oph|Marfik Lam Oph
Kaus Australis Eps Sgr|Ascella Zet Sgr|Kaus Media Del Sgr|Kaus Borealis Lam Sgr|Albaldah Pi Sgr|Alnasl Gam-2 Sgr|Polis Mu Sgr
Rukbat Alp Sgr|Arkab Prior Bet-1 Sgr|Arkab Posterior Bet-2 Sgr|Terebellum Ome Sgr|Ainalrami Nu-1 Sgr
Algedi Alp-2 Cap|Nashira Gam Cap|Alshat Nu Cap
Sadalsuud Bet Aqr|Sadalmelik Alp Aqr|Skat Del Aqr|Albali Eps Aqr|Sadachbia Gam Aqr|Ancha The Aqr|Situla Kap Aqr
Alpherg Eta Psc|Alrescha Alp Psc|Torcular Omi Psc|Fumalsamakah Bet Psc|Revati Zet Psc
Thuban Alp Dra|Polaris Alp UMi
"""


def main() -> None:
    wanted = {}
    for entry in STARS.replace("\n", "|").split("|"):
        if entry:
            name, letter, constellation = entry.rsplit(" ", 2)
            wanted[letter, constellation] = name
    found = {}
    with open(os.path.join(DATA, "hyg.csv"), encoding="utf-8") as file:
        for row in csv.DictReader(file):
            for key in ((row["bayer"], row["con"]), (row["flam"], row["con"])):
                name = wanted.get(key)
                # Of a double star the brighter one is meant.
                if name and (name not in found or float(row["mag"]) < found[name]["magnitude"]):
                    found[name] = {
                        "hip": int(row["hip"] or 0), "ra": round(float(row["ra"]) * 15.0, 6), "dec": float(row["dec"]),
                        "pm_ra_mas": float(row["pmra"]), "pm_dec_mas": float(row["pmdec"]), "distance_pc": float(row["dist"]),
                        "velocity_km_s": float(row["rv"]), "magnitude": float(row["mag"]),
                    }
    missing = set(wanted.values()) - set(found)
    if missing:
        raise SystemExit(f"Not in HYG: {', '.join(sorted(missing))}")
    # The open cluster M44: its centre, common motion and distance after Gaia (Cantat-Gaudin et al. 2018), and its magnitude as a whole.
    found["Beehive"] = {
        "hip": 0, "ra": 130.054, "dec": 19.621, "pm_ra_mas": -36.05, "pm_dec_mas": -12.92, "distance_pc": 186.0,
        "velocity_km_s": 34.8, "magnitude": 3.7,
    }
    lines = ",\n".join(f"  {json.dumps(name)}: {json.dumps(found[name])}" for name in sorted(found))
    with open(os.path.join(DATA, "ephemeris", "stars.json"), "w", encoding="utf-8") as file:
        file.write('{\n "source": "HYG, https://www.astronexus.com/projects/hyg, CC BY-SA 4.0. Made by tools/build_star_data.py. '
                   'Equator, equinox and epoch J2000; the motion in right ascension is that along the circle.",\n "stars": {\n' + lines + "\n }\n}\n")


if __name__ == "__main__":
    main()
