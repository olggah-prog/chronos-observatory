"""Build frontend/src/data/maya_glyphs.json from the Maya font.

Usage: python tools/build_maya_glyphs.py path/to/Maya_hint.ttf   (needs fonttools)

The font is by George Douros, version 4.17, from the package fonts-ancient-scripts 2.60 of Debian and Ubuntu. Its licence is in
frontend/public/licenses/maya-font.txt. Each sign becomes an SVG path, 100 units high or wide, with its middle at 0,0 and y down.
"""
import json
import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

DAYS = range(0xF67D0, 0xF67E4)  # Imix to Ajaw
MONTHS = range(0xF67E4, 0xF67F7)  # Pop to Wayeb
SHELL = 0xF67FB  # the nought of the codices
OUTPUT = Path(__file__).parent.parent / 'frontend/src/data/maya_glyphs.json'

font = TTFont(sys.argv[1])
glyphs = font.getGlyphSet()
names = font.getBestCmap()


def outline(character):
    glyph = glyphs[names[character]]
    bounds = BoundsPen(glyphs)
    glyph.draw(bounds)
    left, bottom, right, top = bounds.bounds
    size = 100 / max(right - left, top - bottom)
    path = SVGPathPen(glyphs, ntos=lambda value: f'{value:.1f}'.rstrip('0').rstrip('.'))
    glyph.draw(TransformPen(path, (size, 0, 0, -size, -(left + right) / 2 * size, (bottom + top) / 2 * size)))
    return path.getCommands()


OUTPUT.write_text(json.dumps({'days': [outline(c) for c in DAYS], 'months': [outline(c) for c in MONTHS], 'shell': outline(SHELL)}, indent=1) + '\n')
