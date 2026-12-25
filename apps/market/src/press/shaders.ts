// The scene is not drawn in colours. Every pixel holds how much of each of the four inks it wants
// (r blue, g pink, b yellow, a teal). The press turns those amounts into dots on paper.

export const plateVertex = /* glsl */ `
attribute vec4 aInk;
attribute vec4 aMeta; // kind, seed, lamp, own (this copy wrote it)
varying vec4 vInk; varying vec4 vMeta; varying vec3 vLocal; varying vec3 vWorld; varying vec3 vNormal2; varying vec3 vScale;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vInk = aInk; vMeta = aMeta; vLocal = position; vWorld = w.xyz;
  vScale = vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz));
  vNormal2 = normalize(mat3(m) * (normal / (vScale * vScale)));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const common = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

export const plateFragment = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 oInks; layout(location = 1) out vec4 oOwn;
uniform sampler2D uLamps; uniform vec2 uSize; uniform float uTime; uniform float uStorm; uniform float uFlash;
varying vec4 vInk; varying vec4 vMeta; varying vec3 vLocal; varying vec3 vWorld; varying vec3 vNormal2; varying vec3 vScale;
${common}
float lamps(vec2 p) { return texture2D(uLamps, (p + 0.5) / uSize).r; }
void main() {
  int kind = int(vMeta.x + 0.5); float seed = vMeta.y;
  vec3 n = normalize(vNormal2); vec4 ink = vInk; float glow = vMeta.z;
  vec2 g = vWorld.xz;

  if (kind == 9) { // water
    float ripple = noise(vec2(g.x * 0.9 - g.y * 0.5 + uTime * 0.12, g.y * 2.6 + g.x * 0.8 - uTime * 0.18));
    float line = smoothstep(0.70, 0.76, ripple) * (0.35 + 0.65 * noise(g * 0.16 + 9.0));
    float shine = 0.0;
    for (int i = 1; i <= 7; i++) { float d = float(i) * 0.42;
      shine += lamps(g - vec2(0.5, 0.866) * d + vec2((ripple - 0.5) * 0.9, 0.0)) * (1.0 - d / 3.4); }
    shine = clamp(shine * 0.30, 0.0, 1.0) * smoothstep(0.30, 0.62, ripple);
    float b = 0.93 - line * (0.20 + 0.15 * uStorm) - shine * 0.80 - uFlash * 0.4;
    oInks = vec4(b, 0.10 + shine * 0.42, shine * 0.95, 0.42 * (1.0 - shine) * (1.0 - line * 0.6)); oOwn = vec4(0.0);
    return;
  }

  float moon = clamp(dot(n, normalize(vec3(-0.55, 0.75, 0.35))), 0.0, 1.0);
  float lamp = lamps(g + n.xz * 0.55) * exp(-max(vWorld.y - 0.5, 0.0) * 0.75);
  float shade = 0.74 - moon * 0.62;

  if (kind == 1) { // planks
    float plank = abs(fract(g.x * 3.0 + (hash(floor(g + 0.5)) > 0.5 ? 0.0 : 0.5)) - 0.5);
    shade += n.y > 0.5 ? smoothstep(0.42, 0.5, plank) * 0.22 : 0.25;
  } else if (kind == 2 && abs(n.y) < 0.5) { // walls with windows
    vec2 uv = abs(n.x) > 0.5 ? vec2(vLocal.z * vScale.z, vLocal.y * vScale.y) : vec2(vLocal.x * vScale.x, vLocal.y * vScale.y);
    vec2 size = vec2(0.38, 0.52); vec2 id = floor(vec2(uv.x / size.x + 0.5, uv.y / size.y)); vec2 q = abs(vec2(uv.x / size.x + 0.5, uv.y / size.y) - id - 0.5);
    float lit = step(0.42, hash(id + seed * 17.0 + n.xz * 3.0));
    float pane = step(q.x, 0.31) * step(q.y, 0.30) * step(abs(uv.x), 0.42);
    if (pane > 0.5) { if (lit > 0.5) { ink = vec4(0.0, 0.26, 0.96, 0.0); glow = 1.0; } else shade += 0.28; }
    shade += 0.05;
  } else if (kind == 3) { // roof tiles
    shade += step(0.80, fract(vLocal.y * vScale.y * 7.0)) * 0.15;
  } else if (kind == 4) { // awning stripes
    float s = step(0.5, fract(vLocal.x * 2.5 + 0.25)); ink = mix(ink, vec4(0.0), s);
  } else if (kind == 6) { // leaves
    shade += (noise(vLocal.xz * 7.0 + seed * 9.0) - 0.5) * 0.5;
  }
  shade = clamp(shade - uFlash * 0.5, 0.0, 1.0);
  float blue = max(ink.r, shade * (1.0 - glow)) * (1.0 - lamp * 0.86 * (1.0 - ink.r));
  oOwn = vec4(vMeta.w);
  oInks = clamp(vec4(blue, ink.g + lamp * 0.13 * (1.0 - glow), ink.b + lamp * 0.42 * (1.0 - glow), ink.a), 0.0, 1.0);
}`;

export const pressVertex = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const pressFragment = /* glsl */ `
precision highp float;
uniform sampler2D uPlates; uniform sampler2D uOwn; uniform vec2 uRes; uniform vec2 uOrigin; uniform float uDpr; uniform float uDot;
uniform vec3 uInks[4]; uniform vec3 uSolo; uniform float uFull; uniform vec3 uFlood; uniform float uStorm; uniform float uTime;
uniform float uDensity; uniform float uSlip; uniform float uScreen;
varying vec2 vUv;
${common}
float dots(vec2 px, float amount, float angle, float size) {
  float c = cos(angle), s = sin(angle); vec2 r = mat2(c, -s, s, c) * px / size * 6.28318;
  float t = 0.5 + 0.25 * (cos(r.x) + cos(r.y)); float w = 0.9 * uDpr / (size * uDpr) ;
  return smoothstep(1.0 - t - w, 1.0 - t + w, amount * 1.06 - 0.03);
}
float lay(vec2 px, float amount, float angle, float seed) {
  float screened = mix(amount, dots(px, amount, angle, uDot), uScreen);
  float speck = noise(px * 1.15 + seed * 31.0) * 0.55 + noise(px * 0.055 + seed * 7.0) * 0.45;
  return clamp(screened * (1.0 - 0.17 * smoothstep(0.42, 0.95, speck)), 0.0, 1.0);
}
vec4 plate(vec2 off) { return texture2D(uPlates, vUv + off / uRes); }
void main() {
  vec2 px = vUv * uRes / uDpr;                 // css pixels inside the print
  vec2 size = uRes / uDpr;
  // the edge of an ink drum is never straight
  float wobble = (noise(px.yx * 0.06 + uOrigin) - 0.5) * 3.0 + (noise(px * 0.6) - 0.5) * 1.6;
  vec2 e = min(px, size - px) + wobble; float inside = smoothstep(0.6, 1.8, min(e.x, e.y) - 1.4);
  float rain = 0.0;
  if (uStorm > 0.01) { vec2 r = vec2(px.x + px.y * 0.22, px.y * 0.045 + uTime * 2.2 + hash(vec2(floor((px.x + px.y * 0.22) / 3.0), 1.0)) * 40.0);
    rain = step(0.965, hash(vec2(floor(r.x / 3.0), floor(r.y)))) * step(fract(r.x / 3.0), 0.36) * uStorm; }

  vec3 full = vec3(1.0);
  float slip = uSlip * uDpr;
  float b = lay(px, plate(vec2(0.0)).r * (1.0 - rain * 0.75), 0.26, 1.0);
  float p = lay(px, plate(vec2(slip, -slip * 0.6)).g, 1.31, 2.0);
  float y = lay(px, plate(vec2(-slip * 0.7, slip * 0.4)).b, 0.0, 3.0);
  float t = lay(px, plate(vec2(slip * 0.4, slip)).a, 0.78, 4.0);
  full *= mix(vec3(1.0), uInks[0], b); full *= mix(vec3(1.0), uInks[1], p);
  full *= mix(vec3(1.0), uInks[2], y); full *= mix(vec3(1.0), uInks[3], t);

  vec4 d = plate(vec2(0.0));
  float tone = clamp(d.r * 0.86 + d.g * 0.50 * (1.0 - d.b * 0.55) + d.a * 0.46 + d.b * 0.05, 0.0, 1.0) * (1.0 - rain * 0.75);
  vec3 solo = mix(vec3(1.0), uSolo, lay(px, tone, 0.6, 5.0));

  float reach = length((px - uFlood.xy * size)) + (noise(px * 0.035) - 0.5) * 70.0;
  float flooded = max(uFull, smoothstep(uFlood.z + 1.5, uFlood.z - 1.5, reach) * step(0.001, uFlood.z));
  // What a copy has written prints in full colour, with a rim of bare paper around it. The rest is borrowed.
  float own = texture2D(uOwn, vUv).r, rim = own;
  for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; rim = max(rim, texture2D(uOwn, vUv + vec2(cos(a), sin(a)) * 1.5 * uDpr / uRes).r); }
  vec3 colour = mix(mix(solo, vec3(1.0), rim * 0.92), full, max(flooded, own));
  gl_FragColor = vec4(mix(vec3(1.0), colour, inside * uDensity), 1.0);
}`;
