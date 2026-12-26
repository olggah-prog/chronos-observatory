"""Build frontend/src/data/astro_glyphs.json from the Astronomicon font.

Usage: python tools/build_glyphs.py path/to/Astronomicon.ttf   (needs fonttools)

The font is by Roberto Corona, SIL Open Font License 1.1; the licence text is in
frontend/public/licenses/astronomicon-OFL.txt and must stay with the outlines.
Each glyph becomes an SVG path in font units (1000 per em, y down), moved so
that the centre of its outline is at 0,0.
"""
import json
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
    'biquintile': '*', 'quintile': '+',
}
OUTPUT = Path(__file__).parent.parent / 'frontend/src/data/astro_glyphs.json'

font = TTFont(sys.argv[1])
assert font['head'].unitsPerEm == 1000
glyphs = font.getGlyphSet()
names = font.getBestCmap()
result = {}
for body, character in CHARACTERS.items():
    glyph = glyphs[names[ord(character)]]
    bounds = BoundsPen(glyphs)
    glyph.draw(bounds)
    left, bottom, right, top = bounds.bounds
    path = SVGPathPen(glyphs, ntos=lambda value: f'{value:.1f}'.rstrip('0').rstrip('.'))
    glyph.draw(TransformPen(path, (1, 0, 0, -1, -(left + right) / 2, (bottom + top) / 2)))
    result[body] = path.getCommands()
OUTPUT.write_text(json.dumps(result, indent=1) + '\n')
