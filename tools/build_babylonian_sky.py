#!/usr/bin/env python3
"""Builds the constellations of the Babylonian Sky window: frontend/src/data/babylonian_sky.json.

    python tools/build_babylonian_sky.py

FIGURES below holds the constellations that the tablets MUL.APIN name and whose stars can be told with some confidence. The names,
gods, paths and days of rising are those of the text: https://oracc.museum.upenn.edu/cams/gkab/Q002715/html. The stars follow the
identifications of H. Hunger and D. Pingree (Astral Sciences in Mesopotamia, 1999) and H. Hunger and J. Steele (The Babylonian
Astronomical Compendium MUL.APIN, 2019), as collected in https://xing.fmi.uni-jena.de/mediawiki. The tablets have no drawings:
the lines between the stars are our own. Where scholars do not agree, `unsure` says what else was proposed;
`note` is about the name.

The places and motions of the stars are those of data/hyg.csv, J2000. The output has `stars` as [right ascension, declination, yearly
motions in milliarcseconds, magnitude], and `figures` with chains of star indices.
"""
import csv
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# `moon` is the place in the list of the path of the Moon. `rises` is [month, day] of the first rising at dawn.
# Stars are written as in data/hyg.csv: letter and constellation, or a number of the Hipparcos catalogue.
FIGURES = [
    dict(moon=1, name="Stars", old="Mul-mul", god="the Seven, great gods", path="Anu", rises=[2, 1], sky="The Pleiades", lines=["17847 17702 17608 17573 17499 17702"]),
    dict(moon=2, name="Bull of Heaven", old="Gu-an-na", god="its jaw is the crown of Anu", path="Anu", rises=[2, 20], sky="Taurus", lines=["Bet-Tau Eps-Tau Del-1-Tau Gam-Tau The-2-Tau Alp-Tau Zet-Tau", "Gam-Tau Lam-Tau"]),
    dict(moon=3, name="True Shepherd of Anu", old="Sipa-zi-an-na", god="Papsukkal, minister of Anu and Ishtar", path="Anu", rises=[3, 10], sky="Orion", lines=["Alp-Ori Lam-Ori Gam-Ori Del-Ori Eps-Ori Zet-Ori Alp-Ori", "Zet-Ori Kap-Ori Bet-Ori Del-Ori"]),
    dict(moon=4, name="Old Man", old="Shu-gi", god="Enmesharra", path="Enlil", rises=[12, 15], sky="Perseus", lines=["Eta-Per Gam-Per Alp-Per Del-Per Eps-Per Xi-Per Zet-Per Omi-Per", "Alp-Per Kap-Per Bet-Per Rho-Per"]),
    dict(moon=5, name="Crook", old="Gam", god="Gamlu", path="Enlil", rises=[1, 20], sky="Auriga", lines=["Iot-Aur Eps-Aur Alp-Aur Bet-Aur The-Aur"]),
    dict(moon=6, name="Great Twins", old="Mash-tab-ba-gal-gal", god="Lugalirra and Meslamtaea", path="Enlil", rises=[3, 10], sky="Gemini", lines=["Alp-Gem Tau-Gem Eps-Gem Mu-Gem", "Alp-Gem Bet-Gem Ups-Gem Del-Gem"]),
    dict(moon=7, name="Turtle", old="Al-lul", god="the seat of Anu", path="Enlil", rises=[4, 5], sky="Cancer", note="The name can mean a crab or a snapping turtle. The old boundary stones often show a turtle, and no crab has been found on them, so it is a turtle here (G. White, Babylonian Star-Lore). Most translations of the text say Crab.", lines=["Iot-Cnc Gam-Cnc Del-Cnc Alp-Cnc", "Del-Cnc Bet-Cnc"]),
    dict(moon=8, name="Lion", old="Ur-gu-la", god="Latarak", path="Enlil", rises=[4, 15], sky="Leo. The star in its breast, Regulus, is called the King", lines=["Eps-Leo Mu-Leo Zet-Leo Gam-1-Leo Eta-Leo Alp-Leo The-Leo Bet-Leo Del-Leo Gam-1-Leo", "The-Leo Del-Leo"]),
    dict(moon=9, name="Furrow", old="Ab-sin", god="Shala, the ear of grain", path="Anu", rises=[6, 25], sky="Virgo, with Spica as the ear of grain", lines=["Alp-Vir Gam-Vir Eta-Vir Bet-Vir"]),
    dict(moon=10, name="Scorpion's Claws", old="Zi-ba-an-na", path="Anu", rises=[7, 15], sky="Libra", note="The text says “the Scales, the horn of the Scorpion”, so it has both names for the same stars. Arabic still calls its two bright stars the southern and the northern claw.", lines=["Bet-1-Sco Gam-Lib Bet-Lib", "Pi-Sco Iot-1-Lib Alp-2-Lib"]),
    dict(moon=11, name="Scorpion", old="Gir-tab", god="Ishhara, lady of the inhabited world", path="Ea", rises=[8, 5], sky="Scorpius. Its breast, Antares, is the god Lisi", lines=["Bet-1-Sco Del-Sco Pi-Sco", "Del-Sco Sig-Sco Alp-Sco Tau-Sco Eps-Sco Mu-1-Sco Zet-2-Sco Eta-Sco The-Sco Iot-1-Sco Kap-Sco Lam-Sco Ups-Sco"]),
    dict(moon=12, name="Pabilsag", old="Pa-bil-sag", god="the god Pabilsag", path="Ea", rises=[9, 15], sky="Sagittarius", lines=["Gam-2-Sgr Del-Sgr Eps-Sgr Gam-2-Sgr", "Eps-Sgr Zet-Sgr Tau-Sgr Sig-Sgr Phi-Sgr Del-Sgr Lam-Sgr Phi-Sgr Zet-Sgr", "Lam-Sgr Mu-Sgr"]),
    dict(moon=13, name="Goat-Fish", old="Suhur-mash", path="Ea", sky="Capricorn", lines=["Alp-2-Cap Bet-Cap Psi-Cap Ome-Cap Zet-Cap Del-Cap Gam-Cap Iot-Cap The-Cap Bet-Cap"]),
    dict(moon=14, name="Great One", old="Gu-la", god="Ea", path="Ea", rises=[11, 5], sky="Aquarius", lines=["Eps-Aqr Bet-Aqr Alp-Aqr Gam-Aqr Zet-1-Aqr Eta-Aqr", "Alp-Aqr The-Aqr Lam-Aqr Tau-2-Aqr Del-Aqr 114341"]),
    dict(moon=15, name="Tails", old="Kun-mesh", sky="The cords of Pisces, where the tails of the Swallow and of Anunitu meet", unsure="It may be no constellation of its own but only “the tails of the Swallow”. This is why some count 18 constellations here and others 17.", lines=["Iot-Psc Del-Psc Eps-Psc Mu-Psc Alp-Psc Omi-Psc Eta-Psc"]),
    dict(moon=16, name="Swallow", old="Sim-mah", path="Anu", rises=[10, 15], sky="The western fish of Pisces and the head of Pegasus", lines=["Alp-Equ Eps-Peg The-Peg Zet-Peg", "The-Peg Gam-Psc The-Psc Iot-Psc Lam-Psc Gam-Psc"]),
    dict(moon=17, name="Anunitu", old="A-nu-ni-tu", god="the goddess Anunitu", path="Anu", rises=[11, 25], sky="The eastern fish of Pisces", lines=["Eta-Psc Chi-Psc Phi-Psc Ups-Psc Tau-Psc Chi-Psc"]),
    dict(moon=18, name="Hired Man", old="Lu-hun-ga", god="Dumuzi", path="Anu", rises=[1, 1], sky="Aries. How the Hired Man became a Ram is not known", lines=["Gam-2-Ari Bet-Ari Alp-Ari 13209"]),

    dict(name="Plough", old="Apin", god="Enlil", path="Enlil", sky="Triangulum with a star of Andromeda", unsure="A newer proposal is Cassiopeia. The whole text is named after this constellation, because its list begins with it.", lines=["Gam-1-And Bet-Tri Alp-Tri"]),
    dict(name="Little Twins", old="Mash-tab-ba-tur-tur", god="Alammush and Ningublaga", path="Enlil", rises=[4, 5], sky="Two stars of Gemini", unsure="Others look for them in Canis Minor.", lines=["Zet-Gem Lam-Gem"]),
    dict(name="Frond of Erua", old="A-edin", god="Zarpanitu", path="Enlil", sky="Coma Berenices, the faint stars in the tail of the Lion", lines=["Alp-Com Bet-Com Gam-Com"]),
    dict(name="Shupa", old="Shu-pa", god="Enlil, who decides the fate of the land", path="Enlil", rises=[6, 15], sky="Bootes, with Arcturus", lines=["Alp-Boo Eps-Boo Del-Boo Bet-Boo Gam-Boo Rho-Boo Alp-Boo"]),
    dict(name="Dignity", old="Bal-tesh-a", god="a minister of Tishpak", path="Enlil", sky="Corona Borealis", lines=["The-CrB Bet-CrB Alp-CrB Gam-CrB Del-CrB Eps-CrB"]),
    dict(name="Wagon", old="Mar-gid-da", god="Ninlil", path="Enlil", sky="The Big Dipper in Ursa Major", lines=["Eta-UMa Zet-UMa Eps-UMa Del-UMa Gam-UMa Bet-UMa Alp-UMa Del-UMa"]),
    dict(name="Wagon of Heaven", old="Mar-gid-da-an-na", god="Damkianna", path="Enlil", sky="Ursa Minor", lines=["Alp-UMi Del-UMi Eps-UMi Zet-UMi Bet-UMi Gam-UMi Eta-UMi Zet-UMi"]),
    dict(name="She-Goat", old="Uz", god="Gula", path="Enlil", rises=[8, 15], sky="Lyra. Its bright star is Vega", lines=["Alp-Lyr Zet-1-Lyr Bet-Lyr Gam-Lyr Del-2-Lyr Zet-1-Lyr"]),
    dict(name="Dog", old="Ur-gi", path="Enlil", rises=[7, 15], sky="A part of Hercules", lines=["Gam-Her Bet-Her Zet-Her Eps-Her Del-Her Bet-Her"]),
    dict(name="Panther", old="U-ka-du-a", god="Nergal", path="Enlil", rises=[9, 15], sky="Cygnus and a part of Cepheus", lines=["Alp-Cyg Gam-Cyg Eta-Cyg Bet-1-Cyg", "Eps-Cyg Gam-Cyg Del-Cyg"]),

    dict(name="Field", old="Iku", god="the seat of Ea", path="Anu", rises=[11, 5], sky="The great square of Pegasus", lines=["Alp-And Bet-Peg Alp-Peg Gam-Peg Alp-And"]),
    dict(name="Rooster", old="Dar-lugal", path="Anu", sky="Lepus", unsure="Some have proposed Canis Minor.", lines=["Eps-Lep Bet-Lep Alp-Lep Mu-Lep Eps-Lep", "Alp-Lep Zet-Lep Eta-Lep"]),
    dict(name="Arrow", old="Kak-si-sa", god="Ninurta, the great hero", path="Anu", rises=[4, 15], sky="Sirius, perhaps with stars near it", lines=["Alp-CMa"]),
    dict(name="Bow", old="Ban", god="Ishtar of Elam, daughter of Enlil", path="Anu", rises=[5, 5], sky="The southern stars of Canis Major", lines=["Eps-CMa Sig-CMa Del-CMa Ome-CMa"]),
    dict(name="Snake", old="Mush", god="Ningishzida, lord of the underworld", path="Anu", rises=[4, 15], sky="Hydra", lines=["Sig-Hya Del-Hya Eps-Hya Zet-Hya The-Hya Iot-Hya Alp-Hya Ups-1-Hya Lam-Hya Mu-Hya Nu-Hya Xi-Hya Bet-Hya Gam-Hya Pi-Hya"]),
    dict(name="Raven", old="Uga", god="Adad", path="Anu", rises=[6, 10], sky="Corvus", lines=["Alp-Crv Eps-Crv Gam-Crv Del-Crv Bet-Crv Eps-Crv"]),
    dict(name="Zababa", old="Za-ba-ba", god="the god Zababa", path="Anu", sky="Ophiuchus", unsure="Its place is only known from its neighbours.", lines=["Alp-Oph Bet-Oph Eta-Oph Zet-Oph Del-Oph Kap-Oph Alp-Oph"]),
    dict(name="Eagle", old="Te", path="Anu", rises=[9, 15], sky="Aquila", lines=["Gam-Aql Alp-Aql Bet-Aql", "Zet-Aql Del-Aql Lam-Aql", "Alp-Aql Del-Aql The-Aql"]),
    dict(name="Dead Man", old="Ad", path="Anu", sky="Delphinus", unsure="The text only says that it is beside the Eagle.", lines=["Eps-Del Bet-Del Alp-Del Gam-2-Del Del-Del Bet-Del"]),

    dict(name="Fish", old="Ku", god="Ea", path="Ea", rises=[12, 15], sky="Piscis Austrinus, with Fomalhaut", lines=["Alp-PsA Eps-PsA Mu-PsA Iot-PsA Bet-PsA Gam-PsA Alp-PsA"]),
    dict(name="Eridu", old="Nun-ki", god="Ea", path="Ea", rises=[6, 10], sky="Canopus", unsure="Others look for it in Vela or Puppis.", lines=["Alp-Car"]),
    dict(name="Mouse", old="En-te-na-bar-hum", god="Ningirsu", path="Ea", rises=[7, 15], sky="Centaurus", unsure="A newer proposal is Eridanus.", lines=["Iot-Cen The-Cen Nu-Cen Zet-Cen Eps-Cen", "Zet-Cen Gam-Cen Del-Cen"]),
    dict(name="Harrow", old="Gan-ur", god="the weapon of Mar-biti", path="Ea", sky="Vela", unsure="Others take the western part of Centaurus.", lines=["Gam-2-Vel Lam-Vel Mu-Vel Phi-Vel Del-Vel Gam-2-Vel"]),
    dict(name="Wild Dog", old="Ur-idim", god="Kusu", path="Ea", rises=[7, 15], sky="Lupus", lines=["Alp-Lup Bet-Lup Del-Lup Gam-Lup Eta-Lup"]),
    dict(name="Barge", old="Ma-gur", path="Ea", sky="Corona Australis", unsure="Others draw it through the stars of Sagittarius.", lines=["Gam-CrA Alp-CrA Bet-CrA Del-CrA"]),
]


def main():
    by_name = {}
    with open(os.path.join(ROOT, "data", "hyg.csv"), encoding="utf-8") as file:
        for row in csv.DictReader(file):
            if row["hip"]:
                by_name[row["hip"]] = row
                key = f"{row['bayer']}-{row['con']}"
                if row["bayer"] and (key not in by_name or float(row["mag"]) < float(by_name[key]["mag"])):
                    by_name[key] = row

    stars, index_of = [], {}

    def index(name):
        row = by_name[name]
        if row["hip"] not in index_of:
            index_of[row["hip"]] = len(stars)
            stars.append([round(float(row["ra"]) * 15, 3), round(float(row["dec"]), 3), round(float(row["pmra"] or 0)), round(float(row["pmdec"] or 0)), round(float(row["mag"]), 1)])
        return index_of[row["hip"]]

    figures = [{**figure, "lines": [[index(name) for name in chain.split()] for chain in figure["lines"]]} for figure in FIGURES]
    with open(os.path.join(ROOT, "frontend", "src", "data", "babylonian_sky.json"), "w", encoding="utf-8") as file:
        json.dump({"stars": stars, "figures": figures}, file, ensure_ascii=False, separators=(",", ":"))
    print(len(stars), "stars,", len(figures), "constellations")


if __name__ == "__main__":
    main()
