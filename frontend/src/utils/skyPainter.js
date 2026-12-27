// Draws the light of the sky with WebGL: the air lit by the Sun, the Milky Way, stars, the Sun and the Moon.
// Lines, symbols and words are drawn over it in RealSkyWindow.jsx.

import { cross, dot, fromScreen, heightOf, onEcliptic, pixelsAt, toScreen, unit } from './realSky'

const FULL = `#version 300 es
in vec2 corner; out vec2 uv;
void main() { uv = corner * 0.5 + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`

const NOISE = `
float hash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float cloud(vec3 p) { float sum = 0.0, part = 0.5; for (int i = 0; i < 6; i++) { sum += part * noise(p); p = p * 2.03 + 7.1; part *= 0.5; } return sum; }`

// The Milky Way in its own longitude and latitude. Its course, width, bright middle, the dark rift and the two
// Magellanic Clouds are where they are in the sky; the fine grain of it is noise.
const GALAXY = `#version 300 es
precision highp float; in vec2 uv; out vec4 color;
${NOISE}
float spot(vec3 d, vec2 at, float size) {
  at = radians(at); vec3 c = vec3(cos(at.y) * cos(at.x), cos(at.y) * sin(at.x), sin(at.y));
  float a = degrees(acos(clamp(dot(d, c), -1.0, 1.0))) / size; return exp(-a * a);
}
void main() {
  float l = (uv.x - 0.5) * 6.2831853, b = (uv.y - 0.5) * 3.1415927;
  vec3 d = vec3(cos(b) * cos(l), cos(b) * sin(l), sin(b));
  float inner = 0.5 + 0.5 * cos(l);
  float big = cloud(d * 5.0) - 0.5, fine = cloud(d * 16.0 + 3.0) - 0.5;
  float bent = degrees(b) + big * 9.0;
  float width = mix(6.5, 10.5, inner * inner);
  float band = exp(-pow(abs(bent) / width, 1.5)) * mix(0.26, 0.8, pow(inner, 1.5));
  float bulge = exp(-pow(length(vec2(degrees(l) / 17.0, degrees(b) / 9.0)), 1.6)) * 0.6;
  float light = (band + bulge) * (1.0 + 1.1 * big + 1.2 * fine);
  float along = smoothstep(-1.9, -0.2, l) * (1.0 - smoothstep(0.9, 1.75, l));
  float rift = exp(-pow((degrees(b) - 1.5 - 5.0 * sin(l * 2.2) * along + 11.0 * big + 7.0 * fine) / 3.4, 2.0)) * (0.25 + 0.75 * along);
  float coal = 0.8 * spot(d, vec2(-57.0, -1.0), 3.2);
  light *= 1.0 - clamp(0.86 * rift + coal, 0.0, 0.93);
  light += 0.075 * exp(-abs(degrees(b)) / 26.0) * (0.4 + inner);
  float clouds = spot(d, vec2(-79.5, -32.9), 3.2) * (0.6 + 1.3 * fine + 0.4) * 0.55 + spot(d, vec2(-57.2, -44.3), 1.5) * 0.36;
  light = 0.72 * (1.0 - exp(-1.5 * max(0.0, light))) + clouds;
  vec3 warm = vec3(1.0, 0.84, 0.68), cool = vec3(0.68, 0.8, 1.0);
  vec3 tint = mix(cool, warm, clamp(bulge * 1.7 + 0.55 * rift + 0.2 * inner, 0.0, 1.0));
  color = vec4(sqrt(clamp(mix(vec3(0.86), tint, 0.75) * light, 0.0, 1.0)), 1.0);
}`

// The air: sunlight scattered once on the way to the eye, with ozone, which makes the blue of dusk.
// Across: the angle from the Sun along the horizon, 0 to 180°. Up: the height, with more room near the horizon.
const AIR = `#version 300 es
precision highp float; in vec2 uv; out vec4 color; uniform float sunHeight; uniform float exposure;
const float R = 6371.0, TOP = 6471.0;
const vec3 RAYLEIGH = vec3(5.802e-3, 13.558e-3, 33.1e-3), OZONE = vec3(0.65e-3, 1.881e-3, 0.085e-3);
const float MIE = 3.4e-3;
float leave(vec3 p, vec3 d, float r) { float b = dot(p, d), h = b * b - dot(p, p) + r * r; return h < 0.0 ? -1.0 : -b + sqrt(h); }
vec3 density(float h) { return vec3(exp(-h / 8.0), exp(-h / 1.2), max(0.0, 1.0 - abs(h - 25.0) / 15.0)); }
vec3 dimmed(vec3 amount) { return exp(-(RAYLEIGH * amount.x + MIE * 1.1 * amount.y + OZONE * amount.z)); }
void main() {
  float azimuth = uv.x * 3.1415927, height = uv.y * uv.y * 1.5707963;
  vec3 d = vec3(cos(height) * cos(azimuth), cos(height) * sin(azimuth), sin(height));
  vec3 s = vec3(cos(sunHeight), 0.0, sin(sunHeight)), eye = vec3(0.0, 0.0, R + 0.2);
  float far = leave(eye, d, TOP), before = 0.0; vec3 passed = vec3(0.0), blue = vec3(0.0), haze = vec3(0.0), all = vec3(0.0);
  for (int i = 0; i < 28; i++) {
    float t = far * pow((float(i) + 0.5) / 28.0, 1.7), next = far * pow((float(i) + 1.0) / 28.0, 1.7), step = next - before; before = next;
    vec3 p = eye + d * t; vec3 here = density(length(p) - R) * step; passed += here * 0.5;
    float b = dot(p, s), miss = sqrt(max(0.0, dot(p, p) - b * b));
    float lit = b > 0.0 ? 1.0 : smoothstep(R - 3.0, R + 3.0, miss);
    if (lit > 0.0) {
      float away = leave(p, s, TOP) / 10.0; vec3 through = vec3(0.0);
      for (int j = 0; j < 10; j++) through += density(max(0.0, length(p + s * away * (float(j) + 0.5)) - R)) * away;
      vec3 light = dimmed(passed + through) * lit;
      blue += light * here.x; haze += light * here.y;
    }
    all += dimmed(passed) * here.x * exp(-max(0.0, -degrees(sunHeight)) * 0.55) * smoothstep(-0.32, 0.12, sunHeight);
    passed += here * 0.5;
  }
  float mu = dot(d, s), g = 0.78;
  float rayleigh = 0.0596831 * (1.0 + mu * mu);
  float mie = 0.1193662 * (1.0 - g * g) * (1.0 + mu * mu) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  vec3 light = 20.0 * (blue * RAYLEIGH * rayleigh + haze * MIE * mie + all * RAYLEIGH * 0.018);
  light = 1.0 - exp(-light * exposure);
  color = vec4(pow(light, vec3(1.0 / 2.2)), 1.0);
}`

const SKY = `#version 300 es
precision highp float; in vec2 uv; out vec4 color;
uniform sampler2D air, galaxy; uniform vec2 size; uniform vec3 right, up, front, sun, moon; uniform float scale, dark, day, dim, total, moonlight;
uniform mat3 toGalaxy;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec2 q = (uv - 0.5) * size / scale; float r = dot(q, q);
  vec3 d = (2.0 * q.x * right + 2.0 * q.y * up + (1.0 - r) * front) / (1.0 + r);
  float height = asin(clamp(d.z, -1.0, 1.0)), above = smoothstep(-0.0012, 0.0012, height);
  vec2 a = normalize(d.xy + 1e-6), b = normalize(sun.xy + 1e-6);
  float azimuth = acos(clamp(dot(a, b), -1.0, 1.0));
  vec3 lit = texture(air, vec2(azimuth / 3.1415927, sqrt(max(0.0, height) / 1.5707963))).rgb;
  float low = exp(-max(0.0, height) * 7.0);
  vec3 sky = lit * day * dim;
  sky += total * (vec3(0.02, 0.032, 0.06) + vec3(0.42, 0.24, 0.12) * exp(-max(0.0, height) * 9.0));
  vec3 night = vec3(0.010, 0.017, 0.034) + vec3(0.022, 0.034, 0.05) * low;
  night += moonlight * (vec3(0.028, 0.05, 0.092) + vec3(0.03, 0.04, 0.05) * low + 0.09 * exp(-acos(clamp(dot(d, moon), -1.0, 1.0)) * 3.5));
  sky = max(sky, night) + 0.35 * min(sky, night);
  vec3 g = toGalaxy * d;
  vec3 way = texture(galaxy, vec2(atan(g.y, g.x) / 6.2831853 + 0.5, asin(clamp(g.z, -1.0, 1.0)) / 3.1415927 + 0.5)).rgb;
  way = way * way;
  float seen = dark * (1.0 - 0.7 * moonlight) * mix(0.3, 1.0, smoothstep(0.0, 0.35, height));
  sky += way * vec3(0.8, 0.83, 0.93) * seen;
  // Below the horizon the ground is as dark glass: what is under it can still be made out.
  vec3 ground = vec3(0.011, 0.016, 0.024) + vec3(0.03, 0.036, 0.042) * day * dim * lit.b + vec3(0.02, 0.026, 0.034) * exp(height * 9.0) * (0.4 + day);
  ground += way * 0.05 * dark;
  color = vec4(mix(ground, sky, above) + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`

const STARS = `#version 300 es
in vec3 place; in vec3 tint; in float magnitude;
uniform mat3 turn; uniform vec3 right, up, front; uniform vec2 size; uniform float scale, ratio, limit, near, time, least; out vec3 hue; out float halo;
void main() {
  vec3 d = turn * place; float depth = dot(d, front);
  if (depth < -0.8) { gl_Position = vec4(2.0); gl_PointSize = 0.0; return; }
  vec2 p = scale / (1.0 + depth) * vec2(dot(d, right), dot(d, up)) * 2.0 / size;
  float height = d.z, below = step(height, 0.0);
  float mag = magnitude + (1.0 - below) * 0.16 * min(9.0, 1.0 / (max(0.0, height) + 0.06) - 0.94);
  float strength = clamp((limit + 0.4 - mag) / 2.2, 0.0, 1.0); strength = max(least, strength) * mix(1.0, 0.3, below);
  float air = exp(-max(0.0, height) * 4.0) * (1.0 - below);
  float phase = place.x * 913.0 + place.y * 717.0;
  strength *= 1.0 + air * 0.32 * sin(time * 7.0 + phase) * sin(time * 4.3 + phase * 1.7);
  float radius = (0.72 + 1.95 * pow(10.0, -0.15 * max(mag, -2.2))) * near;
  halo = smoothstep(2.4, -1.5, mag);
  hue = tint * strength;
  gl_PointSize = max(2.0, radius * ratio * (4.0 + 6.0 * halo));
  gl_Position = vec4(p, 0.0, 1.0);
  if (strength < 0.01) gl_Position = vec4(2.0);
}`

const STAR = `#version 300 es
precision highp float; in vec3 hue; in float halo; out vec4 color;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0, reach = 4.0 + 6.0 * halo, a = r * reach * 0.5;
  float core = exp(-a * a * 1.5), glow = halo * 0.34 * exp(-a * 1.15) * (1.0 - r);
  color = vec4(mix(hue, vec3(max(hue.r, max(hue.g, hue.b))), core * 0.3) * core * 1.15 + hue * max(0.0, glow), 0.0);
}`

const DISC = `#version 300 es
in vec2 corner; uniform vec2 at, size; uniform float reach; out vec2 p;
void main() { p = corner * reach; gl_Position = vec4((at + p) * 2.0 / size, 0.0, 1.0); }`

// `p` is in pixels from the middle of the Sun; the Moon is a black disc in front of it.
const SUN = `#version 300 es
precision highp float; in vec2 p; out vec4 color; uniform float radius, moonRadius, hidden, strength; uniform vec2 moonAt; uniform vec3 tint;
${NOISE}
void main() {
  float r = length(p) / radius, soft = 1.2 / radius, m = (length(p - moonAt) - moonRadius);
  float free = smoothstep(-0.7, 0.7, m), disc = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, r);
  float limb = 0.95 + 0.05 * sqrt(max(0.0, 1.0 - r * r));
  float total = smoothstep(0.985, 1.0, hidden) * strength;
  float shine = pow(1.0 - hidden, 0.6);
  vec3 light = mix(tint, vec3(1.0), 0.6) * disc * limb * free;
  float out1 = max(0.0, r - 1.0);
  light += tint * shine * strength * (0.55 * exp(-out1 * 1.6) + 0.2 * exp(-out1 * 0.42)) * (1.0 - disc) * mix(1.0, free, total);
  vec2 u = p / max(length(p), 0.001); float rays = 0.55 + 0.9 * noise(vec3(u * 2.6, 3.0)) * noise(vec3(u * 9.0, 1.0)) * 1.8;
  float from = max(0.0, length(p - moonAt) / moonRadius - 1.0);
  light += total * free * vec3(0.9, 0.95, 1.0) * (0.95 * exp(-from * 7.0) + 0.5 * rays * exp(-from * 2.1 / rays));
  float cover = max(disc * free, total * (1.0 - free));
  float edge = 1.0 - smoothstep(0.75, 1.0, length(p) / (radius * 12.0));
  color = vec4(light * edge * mix(0.35, 1.0, strength), cover * mix(0.5, 1.0, strength));
}`

// The Moon as a ball, lit from where the Sun is, with its seas where they are.
const MOON = `#version 300 es
precision highp float; in vec2 p; out vec4 color;
uniform float radius, strength, day, lit, umbra, penumbra; uniform vec3 across, upward, away, sun, pole, east, face, shadow, tint;
${NOISE}
vec3 at(float lon, float lat) { lon = radians(lon); lat = radians(lat); return vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)); }
float sea(vec3 n, float lon, float lat, float size, float edge) { return 1.0 - smoothstep(size * 0.55, size * 1.3, degrees(acos(clamp(dot(n, at(lon, lat)), -1.0, 1.0))) + edge); }
void main() {
  vec2 q = p / radius; float r = length(q), soft = 1.1 / radius;
  float glow = strength * lit * lit * 0.26 * exp(-max(0.0, r - 1.0) * 0.95) * (1.0 - smoothstep(4.5, 6.0, r)) * (1.0 - 0.75 * day);
  if (r > 1.0 + soft) { color = vec4(tint * vec3(0.8, 0.88, 1.0) * glow, 0.0); return; }
  float disc = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, r); q /= max(1.0, r + 0.001);
  vec3 n = q.x * across + q.y * upward - sqrt(max(0.0, 1.0 - dot(q, q))) * away;
  vec3 s = vec3(dot(n, face), dot(n, east), dot(n, pole));
  float e = (cloud(s * 6.0) - 0.5) * 16.0, f = cloud(s * 19.0) - 0.5;
  float dark = max(sea(s, -16.0, 33.0, 19.0, e), sea(s, 17.0, 27.0, 11.0, e * 0.6));
  dark = max(dark, max(sea(s, 30.0, 9.0, 13.5, e * 0.8), sea(s, 59.0, 17.0, 7.5, e * 0.2)));
  dark = max(dark, max(sea(s, 51.0, -6.0, 10.0, e * 0.7), sea(s, 35.0, -15.0, 6.0, e * 0.3)));
  dark = max(dark, max(sea(s, -16.0, -20.0, 12.0, e), sea(s, -39.0, -24.0, 6.5, e * 0.3)));
  dark = max(dark, max(sea(s, -52.0, 14.0, 19.0, e * 1.2), sea(s, -30.0, -2.0, 15.0, e * 1.2)));
  dark = max(dark, 0.7 * max(sea(s, -14.0, 57.0, 5.5, e * 0.4), max(sea(s, 4.0, 56.0, 6.0, e * 0.4), sea(s, 3.0, 13.0, 6.5, e * 0.5))));
  float ground = 0.9 + 0.3 * f - 0.36 * dark;
  vec3 tycho = at(-11.0, -43.0); float far = degrees(acos(clamp(dot(s, tycho), -1.0, 1.0)));
  vec3 side = normalize(cross(tycho, vec3(0.0, 0.0, 1.0))), other = cross(tycho, side); float turn = atan(dot(s, other), dot(s, side));
  ground += 0.2 * exp(-far / 2.6) + 0.13 * exp(-far / 26.0) * smoothstep(0.55, 0.9, noise(vec3(cos(turn) * 5.0, sin(turn) * 5.0, 4.0)));
  ground += 0.2 * sea(s, -20.0, 10.0, 3.6, e * 0.2) + 0.14 * sea(s, -38.0, 8.0, 2.4, 0.0) + 0.2 * sea(s, -47.5, 23.7, 1.8, 0.0);
  float light = pow(max(0.0, dot(n, sun)), 0.55);
  // The shadow of the Earth, as wide as it is there.
  float axis = length(shadow - n - dot(shadow - n, sun) * sun);
  float full = 1.0 - smoothstep(umbra - 0.035, umbra + 0.035, axis), half1 = 1.0 - smoothstep(umbra, penumbra, axis);
  if (umbra < 0.0) { full = 0.0; half1 = 0.0; }
  vec3 shone = vec3(1.0, 0.985, 0.95) * ground * light * (1.0 - 0.72 * half1);
  float deep = clamp(axis / max(umbra, 0.01), 0.0, 1.0);
  vec3 red = mix(vec3(0.36, 0.075, 0.03), vec3(0.72, 0.24, 0.12), deep * deep) * ground * max(light, 0.0);
  shone = mix(shone, red, full);
  vec3 earthshine = vec3(0.085, 0.105, 0.14) * ground * (1.0 - lit) * (1.0 - full);
  vec3 seen = shone * tint * mix(1.0, 0.72, day) + earthshine * (1.0 - day);
  color = vec4(seen * disc * mix(0.35, 1.0, strength) + tint * glow * 0.6 * (1.0 - disc), disc * (1.0 - day) * mix(0.6, 1.0, strength));
}`

// Rows of the rotation from the equator of J2000 to the plane of the Milky Way.
const GALACTIC = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]]

const PLANET_LIGHT = { Mercury: [235, 222, 205], Venus: [255, 250, 232], Mars: [255, 156, 104], Jupiter: [255, 236, 208], Saturn: [255, 226, 160], Uranus: [176, 238, 246], Neptune: [130, 168, 255], Pluto: [220, 205, 200] }

const smooth = (from, to, value) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t) }
const columns = rows => [0, 1, 2].flatMap(i => rows.map(row => row[i]))

/** How light the sky is: `day` is 1 by day and 0 in full night, `limit` the magnitude of the faintest stars seen. */
export function lightOf(sky, daylight) {
  const height = heightOf(sky.bodies.Sun.direction)
  const total = daylight && height > -4 ? smooth(0.988, 1, sky.hidden) : 0
  const moonHeight = heightOf(sky.bodies.Moon.direction)
  const shaded = sky.shadow.umbra > 0 ? 1 - smooth(sky.shadow.umbra + 1, sky.shadow.umbra - 1, Math.hypot(...sky.shadow.offset)) : 1
  const moonlight = daylight ? smooth(-2, 25, moonHeight) * sky.moonLit ** 2.2 * smooth(-4, -12, height) * shaded : 0
  const day = daylight ? smooth(-17, -5, height) : 0
  const points = [[-18, 6.6], [-12, 5], [-6, 1.4], [0, -2.6], [8, -4.6]]
  let limit = height <= -18 || !daylight ? 6.6 : height >= 8 ? -4.6 : 0
  points.forEach(([from, a], i) => {
    const [to, b] = points[i + 1] || []
    if (daylight && height > from && height < to) limit = a + (b - a) * (height - from) / (to - from)
  })
  return { height, day, total, moonlight, dark: daylight ? smooth(-8, -17, height) : 1, limit: Math.max(limit - 1.3 * moonlight, 1.6 * total - 4.6 * (1 - total)) }
}

/**
 * How large the Sun and Moon are drawn, in pixels. In a wide view they would be a few pixels, so they are drawn larger;
 * near each other their distance grows as much, so that an eclipse begins and looks as it does.
 */
export function discsOf(view, sky, least) {
  const { Sun: sun, Moon: moon } = sky.bodies
  const [sunAt, moonAt] = [toScreen(view, sun.direction), toScreen(view, moon.direction)]
  const by = Math.max(1, least / (pixelsAt(view, 1) * sun.radius))
  const near = sun.radius + moon.radius
  const discs = {
    sun: { ...sunAt, radius: sun.radius * by * pixelsAt(view, sunAt.depth) },
    moon: { ...moonAt, radius: moon.radius * by * pixelsAt(view, moonAt.depth) },
  }
  if (sky.apart < near * by) {
    const shown = Math.min(near * by, sky.apart * by) / sky.apart
    discs.moon.x = sunAt.x + (moonAt.x - sunAt.x) * shown
    discs.moon.y = sunAt.y + (moonAt.y - sunAt.y) * shown
  }
  return discs
}

function program(gl, vertex, fragment) {
  const made = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(made, shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader))
  }
  gl.bindAttribLocation(made, 0, vertex === STARS ? 'place' : 'corner')
  gl.linkProgram(made)
  const places = {}
  return {
    use: values => {
      gl.useProgram(made)
      for (const [name, value] of Object.entries(values)) {
        const place = places[name] ??= gl.getUniformLocation(made, name)
        if (typeof value === 'number') gl.uniform1f(place, value)
        else if (value.texture !== undefined) gl.uniform1i(place, value.texture)
        else if (value.length === 2) gl.uniform2f(place, ...value)
        else if (value.length === 3) gl.uniform3f(place, ...value)
        else gl.uniformMatrix3fv(place, false, value)
      }
    },
    attribute: name => gl.getAttribLocation(made, name),
  }
}

/** Throws when the browser has no WebGL 2. `stars` are from readStars(). */
export function createPainter(canvas, stars) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' })
  if (!gl) throw new Error('No WebGL')
  const programs = {
    galaxy: program(gl, FULL, GALAXY), air: program(gl, FULL, AIR), sky: program(gl, FULL, SKY),
    stars: program(gl, STARS, STAR), sun: program(gl, DISC, SUN), moon: program(gl, DISC, MOON),
  }
  const buffer = (data, use = gl.STATIC_DRAW) => {
    const made = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, made)
    gl.bufferData(gl.ARRAY_BUFFER, data, use)
    return made
  }
  const square = gl.createVertexArray()
  gl.bindVertexArray(square)
  buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]))
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const field = (places, colors, magnitudes) => {
    const array = gl.createVertexArray()
    gl.bindVertexArray(array)
    const made = {}
    for (const [name, data, size, type, normal] of [['place', places, 3, gl.FLOAT, false], ['tint', colors, 3, gl.UNSIGNED_BYTE, true], ['magnitude', magnitudes, 1, gl.FLOAT, false]]) {
      made[name] = buffer(data, gl.DYNAMIC_DRAW)
      const at = programs.stars.attribute(name)
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, size, type, normal, 0, 0)
    }
    return { array, ...made }
  }
  const starField = field(stars.places, stars.colors, stars.magnitudes)
  const planets = Object.keys(PLANET_LIGHT)
  const planetField = field(new Float32Array(planets.length * 3), new Uint8Array(Object.values(PLANET_LIGHT).flat()), new Float32Array(planets.length))
  const refill = (target, data) => { gl.bindBuffer(gl.ARRAY_BUFFER, target); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data) }

  const target = (width, height, wrap) => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const frame = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    return { texture, frame, width, height }
  }
  const fill = (to, painter, values) => {
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame)
    gl.viewport(0, 0, to.width, to.height)
    painter.use(values)
    gl.bindVertexArray(square)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  const galaxy = target(2048, 1024, gl.REPEAT)
  fill(galaxy, programs.galaxy, {})
  const air = target(128, 128, gl.CLAMP_TO_EDGE)
  let airFor = null

  return {
    setStars: places => refill(starField.place, places),
    setMagnitudes: magnitudes => refill(planetField.magnitude, new Float32Array(planets.map(name => magnitudes[name]))),
    /** `time` in seconds is for the twinkling of the stars. */
    paint({ view, sky, discs, light, daylight, ratio, field: degrees, time }) {
      const { Sun: sun, Moon: moon } = sky.bodies
      const height = Math.round(light.height * 20) / 20
      if (daylight && height > -19 && airFor !== height) {
        airFor = height
        // The eye gets used to the dark.
        const exposure = 0.27 + 0.35 * smooth(9, 0, height) + 6.9 * smooth(0.5, -6, height) + 34 * smooth(-3, -10, height)
        fill(air, programs.air, { sunHeight: height * Math.PI / 180, exposure })
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, air.texture)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, galaxy.texture)

      const { right, up, front, scale } = view
      const size = [view.width, view.tall]
      const back = sky.stars // rows: its transpose goes back to J2000
      const toGalaxy = GALACTIC.map(row => [0, 1, 2].map(i => dot(row, back[i])))
      gl.disable(gl.BLEND)
      gl.bindVertexArray(square)
      const free = 1 - sky.hidden
      programs.sky.use({
        air: { texture: 0 }, galaxy: { texture: 1 }, size, right, up, front, scale, sun: sun.direction, moon: moon.direction, toGalaxy: columns(toGalaxy),
        dark: light.dark, day: light.day, dim: Math.max(0.05, free ** 0.32), total: light.total, moonlight: light.moonlight,
      })
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      const nearer = Math.log2(110 / degrees)
      const common = { right, up, front, size, scale, ratio, time }
      programs.stars.use({ ...common, turn: columns(sky.stars), limit: light.limit + Math.max(0, nearer) * 0.7, near: 1 + Math.max(0, nearer) * 0.16, least: 0 })
      gl.bindVertexArray(starField.array)
      gl.drawArrays(gl.POINTS, 0, stars.count)
      refill(planetField.place, new Float32Array(planets.flatMap(name => sky.bodies[name].direction)))
      // By day the planets are still there, so a trace of them is left.
      programs.stars.use({ ...common, turn: [1, 0, 0, 0, 1, 0, 0, 0, 1], limit: Math.max(light.limit + 1, 0), near: 1, least: 0.45, time: 0 })
      gl.bindVertexArray(planetField.array)
      gl.drawArrays(gl.POINTS, 0, planets.length)

      gl.bindVertexArray(square)
      const inPlace = disc => [disc.x - view.x, view.y - disc.y]
      const reddened = v => {
        const airMass = 1 / (Math.max(0, v[2]) + 0.03)
        return [0.012, 0.028, 0.062].map(value => Math.exp(-value * (airMass - 1) * 0.75))
      }
      const strength = v => smooth(-1, 0.3, heightOf(v))
      if (discs.sun.depth > -0.6) {
        const at = inPlace(discs.sun)
        const other = inPlace(discs.moon)
        programs.sun.use({
          at, size, reach: discs.sun.radius * 12, radius: discs.sun.radius, moonRadius: discs.moon.radius, moonAt: [other[0] - at[0], other[1] - at[1]],
          hidden: sky.hidden, strength: strength(sun.direction) * (daylight ? 1 : 0.75), tint: daylight ? reddened(sun.direction) : [1, 0.76, 0.3],
        })
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      if (discs.moon.depth > -0.6) {
        // The directions on the screen at that place, so that the Moon leans as it does in the sky.
        const step = 1
        const { x, y } = toScreen(view, moon.direction)
        const across = unit(fromScreen(view, x + step, y).map((value, i) => value - moon.direction[i]))
        const upward = cross(across, moon.direction)
        const pole = onEcliptic(sky.ecliptic, 0, 90)
        const to = unit(moon.from.map(value => -value))
        const east = unit(cross(pole, to))
        programs.moon.use({
          at: inPlace(discs.moon), size, reach: discs.moon.radius * 6, radius: discs.moon.radius, across, upward, away: moon.direction, pole, east, face: cross(east, pole),
          sun: unit(sun.from.map((value, i) => value - moon.from[i])), lit: sky.moonLit, shadow: sky.shadow.offset, umbra: sky.shadow.umbra, penumbra: sky.shadow.penumbra,
          strength: strength(moon.direction), day: light.total > 0 ? 1 : light.day * smooth(-10, 0, light.height), tint: reddened(moon.direction),
        })
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
    },
    close: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
