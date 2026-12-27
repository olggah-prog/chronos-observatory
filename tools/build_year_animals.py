"""Build frontend/src/data/year_animals.json: line drawings of the twelve animals of the Chinese years.

Usage: python tools/build_year_animals.py path/to/openmoji/black/svg path/to/noto-emoji-emoji-300-normal.woff2
(npm packages openmoji 17 and @fontsource/noto-emoji 6; needs fonttools and brotli)

The animals are from OpenMoji, CC BY-SA 4.0, but the dragon there is a western one. The Chinese dragon is from
Noto Emoji by Google, SIL Open Font License 1.1 (frontend/public/licenses/noto-emoji-OFL.txt).
Each has `box`, the [x, y, width, height] of the drawing, and either `lines`, paths to be stroked, or `shape`, a path to be filled.
"""
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont

OPENMOJI = {
    'Rat': '1F400', 'Ox': '1F402', 'Tiger': '1F405', 'Rabbit': '1F407', 'Snake': '1F40D', 'Horse': '1F40E',
    'Goat': '1F410', 'Monkey': '1F412', 'Rooster': '1F413', 'Dog': '1F415', 'Pig': '1F416',
}
DRAGON = 0x1F409
OUTPUT = Path(__file__).parent.parent / 'frontend/src/data/year_animals.json'


def number(value):
    return f'{value:.2f}'.rstrip('0').rstrip('.')


def path_of(element):
    kind = element.tag.split('}')[1]
    if kind == 'path':
        return element.get('d')
    if kind == 'line':
        return 'M{x1},{y1}L{x2},{y2}'.format(**element.attrib)
    if kind == 'polyline':
        return 'M' + 'L'.join(' '.join(pair) for pair in zip(*[iter(element.get('points').replace(',', ' ').split())] * 2))
    return None


def box_of(recording):
    pen = BoundsPen(None)
    recording.replay(pen)
    left, top, right, bottom = pen.bounds
    return [round(value, 2) for value in (left, top, right - left, bottom - top)]


animals = {}
for name, code in OPENMOJI.items():
    lines = [path for element in ET.parse(Path(sys.argv[1]) / f'{code}.svg').iter() if (path := path_of(element))]
    recording = RecordingPen()
    for line in lines:
        parse_path(line, recording)
    animals[name] = {'box': box_of(recording), 'lines': lines}

font = TTFont(sys.argv[2])
glyphs = font.getGlyphSet()
scale = 72 / font['head'].unitsPerEm
recording = RecordingPen()
glyphs[font.getBestCmap()[DRAGON]].draw(TransformPen(recording, (scale, 0, 0, -scale, 0, 0)))
path = SVGPathPen(None, ntos=number)
recording.replay(path)
animals['Dragon'] = {'box': box_of(recording), 'shape': path.getCommands()}
OUTPUT.write_text(json.dumps(animals, indent=1) + '\n')
