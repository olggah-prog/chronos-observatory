"""Build frontend/src/data/astro_glyphs.json from the Astronomicon font.

Usage: python tools/build_glyphs.py path/to/Astronomicon.ttf   (needs fonttools)

The font is by Roberto Corona, SIL Open Font License 1.1; the licence text is in
frontend/public/licenses/astronomicon-OFL.txt and must stay with the outlines.
Each glyph becomes an SVG path in font units (1000 per em, y down), moved so
that the centre of its outline is at 0,0. Selena is drawn here, as the font does not have it.
"""
import json
import math
import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

CHARACTERS = {
    'Aries': 'A', 'Taurus': 'B', 'Gemini': 'C', 'Cancer': 'D', 'Leo': 'E', 'Virgo': 'F',
    'Libra': 'G', 'Scorpio': 'H', 'Sagittarius': 'I', 'Capricorn': 'J', 'Aquarius': 'K', 'Pisces': 'L',
    'Sun': 'Q', 'Moon': 'R', 'Mercury': 'S', 'Venus': 'T', 'Mars': 'U', 'Jupiter': 'V',
    'Saturn': 'W', 'Uranus': 'X', 'Neptune': 'Y', 'Pluto': '_', 'NNode': 'g', 'SNode': 'i',
    'conjunction': '!', 'opposition': '"', 'square': '#', 'trine': '$', 'sextile': '%',
    'quincunx': '&', 'semisextile': "'", 'semisquare': '(', 'sesquiquadrate': ')',
    'biquintile': '*', 'quintile': '+', 'parallel': '/', 'contraparallel': '-',
    'Lilith': 'z', 'Fortune': '?', 'Spirit': '@', 'Vertex': 'k',
}
OUTPUT = Path(__file__).parent.parent / 'frontend/src/data/astro_glyphs.json'

font = TTFont(sys.argv[1])
assert font['head'].unitsPerEm == 1000
glyphs = font.getGlyphSet()
names = font.getBestCmap()
result = {}


def white_moon():
    """Selena, which the font does not have: its Lilith with a hollow crescent, in the same place."""
    line = 42
    (x1, y1, r1), (x2, y2, r2) = (23, -176, 236), (125, -199, 189)  # the two circles of the crescent

    def crescent(outer, bite, hole):
        apart = math.hypot(x2 - x1, y2 - y1)
        along = (apart**2 + outer**2 - bite**2) / (2 * apart)
        aside = math.sqrt(outer**2 - along**2)
        (ux, uy) = ((x2 - x1) / apart, (y2 - y1) / apart)
        (ax, ay), (bx, by) = [(x1 + along * ux - side * aside * uy, y1 + along * uy + side * aside * ux) for side in (-1, 1)]
        # From the upper tip round the outer side to the lower tip and back; a hole goes the other way.
        long1, long2 = int(along > 0), int(along > apart)
        if hole:
            return f'M{bx:.1f} {by:.1f}A{outer} {outer} 0 {long1} 1 {ax:.1f} {ay:.1f}A{bite} {bite} 0 {long2} 0 {bx:.1f} {by:.1f}Z'
        return f'M{ax:.1f} {ay:.1f}A{outer} {outer} 0 {long1} 0 {bx:.1f} {by:.1f}A{bite} {bite} 0 {long2} 1 {ax:.1f} {ay:.1f}Z'

    cross = 'M-4.5 50V204.2H-138.8V259.2H-4.5V417.2H50.5V259.2H156.2V204.2H50.5V50Z'
    return crescent(r1, r2, False) + crescent(r1 - line, r2 + line, True) + cross


for body, character in CHARACTERS.items():
    glyph = glyphs[names[ord(character)]]
    bounds = BoundsPen(glyphs)
    glyph.draw(bounds)
    left, bottom, right, top = bounds.bounds
    path = SVGPathPen(glyphs, ntos=lambda value: f'{value:.1f}'.rstrip('0').rstrip('.'))
    glyph.draw(TransformPen(path, (1, 0, 0, -1, -(left + right) / 2, (bottom + top) / 2)))
    result[body] = path.getCommands()
result['Selena'] = white_moon()
OUTPUT.write_text(json.dumps(result, indent=1) + '\n')
