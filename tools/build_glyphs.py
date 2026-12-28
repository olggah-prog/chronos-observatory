"""Build frontend/src/data/astro_glyphs.json, the symbols of Synchro Observatory.

Usage: python tools/build_glyphs.py   (needs fonttools and skia-pathops)

The symbols are our own: every one is described here, as lines and arcs of one width with round ends,
from the traditional form of the sign. No font or drawing of anybody else was traced, so the site owes nobody
a credit for them. Keep it so: to add a symbol, write its lines here.

Coordinates: about 1000 units per em, y down. `line` is an SVG path followed by the pen, `solid` is a filled one.
The pen lines are turned into outlines, and each symbol is moved so that the centre of its outline is at 0,0.
"""
import json
import math
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from pathops import LineCap, LineJoin, Path as Outline, PathOp, op

PEN = 50
OUTPUT = Path(__file__).parent.parent / 'frontend/src/data/astro_glyphs.json'


def circle(x, y, r):
    return f'M{x - r} {y}A{r} {r} 0 1 1 {x + r} {y}A{r} {r} 0 1 1 {x - r} {y}Z'


def pentagon(r, y):
    corners = [math.radians(72 * i - 90) for i in range(5)]
    return 'M' + 'L'.join(f'{r * math.cos(a):.1f} {y + r * math.sin(a):.1f}' for a in corners) + 'Z'


SCORPIO_VIRGO = 'M-290 230V-150A80 80 0 0 1 -130 -150V230M-130 -150A80 80 0 0 1 30 -150'
CRESCENT_CROSS = 'V400M-140 215H140'
PARALLEL = 'M-125 230L5 -230M-5 230L125 -230'

LINES = {
    'Aries': 'M0 300V-150A125 125 0 0 0 -250 -150Q-250 -80 -195 -40M0 -150A125 125 0 0 1 250 -150Q250 -80 195 -40',
    'Taurus': circle(0, 110, 200) + 'M-230 -300A230 210 0 0 0 230 -300',
    'Gemini': 'M-230 -300Q0 -160 230 -300M-230 300Q0 160 230 300M-105 -245V245M105 -245V245',
    'Cancer': circle(-205, -30, 110) + 'M-315 -30C-315 -200 -60 -260 270 -190'
              + circle(205, 30, 110) + 'M315 30C315 200 60 260 -270 190',
    'Leo': circle(-170, 90, 95) + 'M-75 90C-75 -20 -150 -100 -150 -190A160 160 0 0 1 170 -190C170 -60 60 60 60 220A72 72 0 0 0 200 250',
    'Virgo': SCORPIO_VIRGO + 'V150C30 240 90 300 170 330M30 -90C90 -190 220 -170 220 -40C220 120 90 230 -30 320',
    'Libra': 'M-360 190H360M-360 60H-110A170 170 0 1 1 110 60H360',
    'Scorpio': SCORPIO_VIRGO + 'V130A100 100 0 0 0 130 230H290M210 150L290 230L210 310',
    'Sagittarius': 'M-280 280L280 -280M60 -280H280V-60M-210 10L-10 210',
    'Capricorn': 'M-290 -250C-210 -250 -190 -190 -190 -110V150M-190 -110A110 110 0 0 1 30 -110V190C30 290 -30 330 -110 330' + circle(140, 150, 110),
    'Aquarius': 'M-360 -90q90 -150 180 0t180 0t180 0t180 0M-360 110q90 -150 180 0t180 0t180 0t180 0',
    'Pisces': 'M-220 -310A420 420 0 0 1 -220 310M220 -310A420 420 0 0 0 220 310M-250 0H250',

    'Sun': circle(0, 0, 320),
    'Moon': 'M-100 -300A316 316 0 1 1 -100 300A345 345 0 0 0 -100 -300Z',
    'Mercury': circle(0, -60, 160) + 'M0 100V380M-130 240H130M-160 -380A160 160 0 0 0 160 -380',
    'Venus': circle(0, -160, 185) + 'M0 25V370M-150 195H150',
    'Mars': circle(-80, 80, 225) + 'M79 -79L310 -310M110 -310H310V-110',
    'Jupiter': 'M-250 -240C-220 -330 -110 -350 -40 -310C80 -230 20 -20 -250 140H260M150 -120V340',
    'Saturn': 'M-190 -260H90M-60 -380V260M-60 -10C-20 -110 180 -120 180 30C180 160 70 190 70 290C70 360 130 380 180 340',
    'Uranus': 'M-210 -330V50M210 -330V50M-210 -140H210M0 -330V130' + circle(0, 220, 90),
    'Neptune': 'M-210 -330V-170A210 210 0 0 0 210 -170V-330M0 -330V350M-150 200H150',
    'Pluto': 'M-140 -330H30A135 135 0 0 1 30 -60H-140M-140 -330V330H150',
    'NNode': 'M-129 124A225 225 0 1 1 129 124' + circle(-172, 186, 75) + circle(172, 186, 75),
    'SNode': 'M-129 -124A225 225 0 1 0 129 -124' + circle(-172, -186, 75) + circle(172, -186, 75),

    'conjunction': circle(-60, 60, 150) + 'M46 -46L215 -215',
    'opposition': circle(-135, 135, 90) + circle(135, -135, 90) + 'M-71 71L71 -71',
    'square': 'M-190 -190H190V190H-190Z',
    'trine': 'M0 -215L215 160H-215Z',
    'sextile': 'M0 -215V215M-186 -107.5L186 107.5M-186 107.5L186 -107.5',
    'quincunx': 'M-230 -140H230M-180 150L0 -140L180 150',
    'semisextile': 'M-230 140H230M-180 -150L0 140L180 -150',
    'semisquare': 'M190 -190L-190 170H210',
    'sesquiquadrate': 'M-210 -210H60V60H-210ZM225 -105L60 60H240',
    'biquintile': pentagon(210, -40) + 'M-150 240H150',
    'quintile': pentagon(230, 0),
    'parallel': PARALLEL,
    'contraparallel': PARALLEL + 'M-170 0H170',

    'Lilith': 'M0 0' + CRESCENT_CROSS,
    'Selena': 'M75 -360A190 190 0 1 0 75 -20A180 180 0 0 1 75 -360ZM0 0' + CRESCENT_CROSS,
    'Fortune': circle(0, 0, 240) + 'M-170 -170L170 170M170 -170L-170 170',
    'Spirit': circle(0, 0, 235) + 'M0 -320V320',
    'Vertex': 'M-210 -280L-70 280L70 -280M50 60L210 280M210 60L50 280',
}
SOLIDS = {
    'Sun': circle(0, 0, 50),
    'Lilith': 'M90 -385A215 215 0 1 0 90 5A205 205 0 0 1 90 -385Z',
}


def outline(name):
    result = Outline()
    parse_path(LINES[name], result.getPen(glyphSet=None))
    result.stroke(PEN, LineCap.ROUND_CAP, LineJoin.ROUND_JOIN, 4)
    result.convertConicsToQuads(0.5)
    if name in SOLIDS:
        solid = Outline()
        parse_path(SOLIDS[name], solid.getPen(glyphSet=None))
        solid.convertConicsToQuads(0.5)
        result = op(result, solid, PathOp.UNION)
    result.simplify(fix_winding=True)
    return result


def svg(path):
    left, top, right, bottom = path.bounds
    pen = SVGPathPen(None, ntos=lambda value: f'{round(value, 1) + 0:g}')  # + 0 makes -0 a plain 0
    path.draw(TransformPen(pen, (1, 0, 0, 1, -(left + right) / 2, -(top + bottom) / 2)))
    return pen.getCommands()


if __name__ == '__main__':
    OUTPUT.write_text(json.dumps({name: svg(outline(name)) for name in LINES}, indent=1) + '\n')
