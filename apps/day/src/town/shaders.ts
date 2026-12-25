/**
 * The town is drawn twice. The first pass has no colours: every pixel holds how much of each of four inks it wants
 * (r blue, g pink, b yellow, a teal). The second pass, the press, turns those amounts into dots of ink on paper.
 */

const NOISE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

export const plateVertex = /* glsl */ `
attribute vec4 aInk;
attribute vec4 aMeta; // surface, seed, unused, own (this copy wrote it)
varying vec4 vInk;
varying vec4 vMeta;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vFace;
varying vec3 vScale;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 world = m * vec4(position, 1.0);
  vInk = aInk;
  vMeta = aMeta;
  vLocal = position;
  vWorld = world.xyz;
  vScale = vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz));
  vFace = normalize(mat3(m) * (normal / (vScale * vScale)));
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const plateFragment = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 oInks;
layout(location = 1) out vec4 oOwn;
uniform vec4 uRoad;  // rows, straight, gap between rows, length of an hour
uniform float uStart; // the hour the road starts at
uniform float uTime;
varying vec4 vInk;
varying vec4 vMeta;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vFace;
varying vec3 vScale;
${NOISE}

/** The time of day on the ground: the same clock as the road, blended between its rows. */
float hourInRow(float row, float x) {
  float way = mod(row, 2.0) < 0.5 ? 1.0 : -1.0;
  float lap = uRoad.y + 1.5708 * uRoad.z;
  float along = clamp(way * x + uRoad.y * 0.5, -uRoad.z * 0.3, uRoad.y + uRoad.z * 0.5);
  return uStart + (row * lap + along) / uRoad.w;
}
float hourAt(vec2 g) {
  float row = clamp(g.y / uRoad.z + (uRoad.x - 1.0) * 0.5, 0.0, uRoad.x - 1.0);
  return mix(hourInRow(floor(row), g.x), hourInRow(min(floor(row) + 1.0, uRoad.x - 1.0), g.x), smoothstep(0.15, 0.85, fract(row)));
}

vec4 meadow(vec2 g, float dark, float gold) {
  float field = noise(g * 0.16 + 3.0);
  float tufts = smoothstep(0.80, 0.86, noise(vec2(g.x * 1.6, g.y * 5.0)));
  float rows = smoothstep(0.55, 0.62, field) * step(0.62, fract((g.x * 0.55 + g.y) * 1.7));
  vec4 day = vec4(0.0, 0.0, 0.20 + 0.14 * field, 0.13 + 0.10 * field + 0.16 * tufts + 0.09 * rows);
  day += vec4(0.0, 0.30, 0.22, -0.06) * gold;
  vec4 night = vec4(0.80 - 0.10 * field + 0.12 * tufts, 0.10, 0.0, 0.40 - 0.1 * rows);
  return mix(day, night, dark);
}

void main() {
  int surface = int(vMeta.x + 0.5);
  float seed = vMeta.y;
  vec3 n = normalize(vFace);
  vec4 ink = vInk;
  float hour = hourAt(vWorld.xz);
  float dark = smoothstep(17.6, 20.4, hour) + 1.0 - smoothstep(5.0, 7.2, hour);
  float gold = smoothstep(15.8, 17.8, hour) * (1.0 - smoothstep(18.6, 20.4, hour));
  oOwn = vec4(vMeta.w);

  if (surface == 8) { oInks = meadow(vWorld.xz, dark, gold); return; }
  if (surface == 9) { // a shadow on the grass
    vec4 grass = meadow(vWorld.xz, dark, gold);
    oInks = vec4(min(1.0, grass.r + mix(0.34, 0.14, dark)), grass.gba);
    oOwn = vec4(0.0);
    return;
  }
  if (surface == 10) { // lamplight on the grass
    float near = 1.0 - smoothstep(0.1, 0.5, length(vLocal.xz));
    vec4 grass = meadow(vWorld.xz, dark, gold);
    if (near < 0.02) discard;
    oInks = mix(grass, vec4(0.0, 0.16, 0.72, 0.05), near * dark * 0.9);
    oOwn = vec4(0.0);
    return;
  }

  float sun = clamp(dot(n, normalize(vec3(-0.55, 0.75, 0.42))), 0.0, 1.0);
  float shade = mix(0.36 * (1.0 - smoothstep(0.05, 0.85, sun)), 0.62 - sun * 0.52, dark);
  float glow = 0.0;
  vec2 wall = abs(n.x) > 0.5 ? vec2(vLocal.z * vScale.z, vLocal.y * vScale.y) : vec2(vLocal.x * vScale.x, vLocal.y * vScale.y);
  bool upright = abs(n.y) < 0.5;

  if (surface == 1 && upright) { // walls with windows
    vec2 cell = vec2(wall.x / 0.36 + 0.5, wall.y / 0.44);
    vec2 q = abs(fract(cell) - 0.5);
    float edge = abs(n.x) > 0.5 ? vScale.z : vScale.x;
    bool pane = q.x < 0.27 && q.y < 0.27 && abs(wall.x) < edge * 0.5 - 0.1 && wall.y < vScale.y - 0.1;
    if (pane) {
      bool lit = hash(floor(cell) + seed * 17.0) > 0.35;
      ink = mix(vec4(0.10, 0.0, 0.05, 0.62), lit ? vec4(0.0, 0.18, 0.95, 0.0) : vec4(0.7, 0.1, 0.0, 0.2), dark);
      glow = lit ? dark : 0.0;
    }
  } else if (surface == 2 && upright) { // glass, floor over floor
    float bar = max(step(0.80, fract(wall.y / 0.30)), step(0.86, fract(wall.x / 0.24 + 0.5)));
    bool lit = hash(floor(vec2(wall.x / 0.24 + 0.5, wall.y / 0.30)) + seed * 9.0) > 0.5;
    ink = mix(ink, vec4(0.0), bar * (1.0 - dark * 0.7));
    if (lit && bar < 0.5) { ink = mix(ink, vec4(0.0, 0.2, 0.95, 0.0), dark); glow = dark; }
  } else if (surface == 3) { // roof tiles
    shade += step(0.76, fract(vLocal.y * vScale.y * 6.0)) * 0.16;
  } else if (surface == 4) { // stripes
    float across = vScale.y > max(vScale.x, vScale.z) * 1.6 ? vLocal.y * vScale.y * 2.6 + vLocal.x : vLocal.x * vScale.x * 2.6;
    ink = mix(ink, vec4(0.0, 0.02, 0.04, 0.0), step(0.5, fract(across + 0.25)));
  } else if (surface == 5) { // gives its own light
    glow = 1.0;
    shade *= 0.25;
  } else if (surface == 6) { // leaves
    shade += (noise(vLocal.xz * 7.0 + seed * 9.0) - 0.5) * 0.4;
  } else if (surface == 7) { // water in a pool
    float ripple = noise(vec2(vWorld.x * 2.4 + uTime * 0.3, vWorld.z * 5.0 - uTime * 0.2));
    ink.a *= 0.72 - 0.4 * smoothstep(0.62, 0.68, ripple);
  } else if (surface == 11) { // the road stays light at night, so you can always follow it
    shade *= 0.45;
  }
  shade = clamp(shade, 0.0, 1.0) * (1.0 - glow);
  oInks = clamp(vec4(max(ink.r, shade), ink.g + gold * 0.05, ink.b + gold * 0.10, ink.a), 0.0, 1.0);
}`;

export const pressVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const pressFragment = /* glsl */ `
precision highp float;
uniform sampler2D uPlates;
uniform sampler2D uOwn;
uniform vec2 uRes;
uniform vec2 uGrain;    // moves the paper grain, so no two prints have the same specks
uniform float uDpr;
uniform float uDot;     // size of a dot in css pixels
uniform float uScreen;  // 0 flat ink, 1 all dots
uniform float uSlip;    // how far the plates miss each other
uniform vec3 uInks[4];
uniform vec3 uSolo;     // the one ink of a copy
uniform float uFull;    // 0 one ink, 1 all four
uniform vec3 uFlood;    // full colour spreading from a point: x, y, radius
uniform float uDensity;
uniform float uFade;    // how much of the top edge melts into the page
varying vec2 vUv;
${NOISE}
float dots(vec2 px, float amount, float angle, float size) {
  float c = cos(angle), s = sin(angle);
  vec2 r = mat2(c, -s, s, c) * px / size * 6.28318;
  float t = 0.5 + 0.25 * (cos(r.x) + cos(r.y));
  float soft = 0.9 / size;
  return smoothstep(1.0 - t - soft, 1.0 - t + soft, amount * 1.06 - 0.03);
}
float lay(vec2 px, float amount, float angle, float seed) {
  float screened = mix(amount, dots(px, amount, angle, uDot), uScreen);
  float speck = noise(px * 1.15 + seed * 31.0) * 0.55 + noise(px * 0.055 + seed * 7.0) * 0.45;
  return clamp(screened * (1.0 - 0.17 * smoothstep(0.42, 0.95, speck)), 0.0, 1.0);
}
vec4 plate(vec2 off) { return texture2D(uPlates, vUv + off / uRes); }

void main() {
  vec2 px = vUv * uRes / uDpr;
  vec2 size = uRes / uDpr;
  // the edge of an ink drum is never straight
  float wobble = (noise(px.yx * 0.06 + uGrain) - 0.5) * 3.0 + (noise(px * 0.6) - 0.5) * 1.6;
  vec2 e = min(px, size - px) + wobble;
  float inside = smoothstep(0.6, 1.8, min(e.x, e.y) - 1.4);

  float slip = uSlip * uDpr;
  vec4 here = plate(vec2(0.0));
  float fade = uFade > 0.0 ? smoothstep(0.0, uFade, 1.0 - vUv.y + (noise(px * 0.02) - 0.5) * 0.05) : 1.0;
  vec3 full = mix(vec3(1.0), uInks[0], lay(px, here.r * fade, 0.26, 1.0));
  full *= mix(vec3(1.0), uInks[1], lay(px, plate(vec2(slip, -slip * 0.6)).g * fade, 1.31, 2.0));
  full *= mix(vec3(1.0), uInks[2], lay(px, plate(vec2(-slip * 0.7, slip * 0.4)).b * fade, 0.0, 3.0));
  full *= mix(vec3(1.0), uInks[3], lay(px, plate(vec2(slip * 0.4, slip)).a * fade, 0.78, 4.0));

  float tone = clamp(here.r * 0.86 + here.g * 0.50 * (1.0 - here.b * 0.55) + here.a * 0.46 + here.b * 0.05, 0.0, 1.0);
  vec3 solo = mix(vec3(1.0), uSolo, lay(px, tone * fade, 0.6, 5.0));

  float reach = length(px - uFlood.xy * size) + (noise(px * 0.035) - 0.5) * 70.0;
  float flooded = max(uFull, smoothstep(uFlood.z + 1.5, uFlood.z - 1.5, reach) * step(0.001, uFlood.z));
  // What a copy has changed prints in full colour, with a rim of bare paper around it. The rest is borrowed.
  float own = texture2D(uOwn, vUv).r, rim = own;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    rim = max(rim, texture2D(uOwn, vUv + vec2(cos(a), sin(a)) * 1.5 * uDpr / uRes).r);
  }
  vec3 colour = mix(mix(solo, vec3(1.0), rim * 0.92), full, max(flooded, own));
  gl_FragColor = vec4(mix(vec3(1.0), colour, inside * uDensity), 1.0);
}`;
