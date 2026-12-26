// Each toy is modelled upright in its own metre, with the pivot at the sole.
// One fixed projection keeps hour alignment identical in every size.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const sheets = {};

const ivory = 0xfff6df,
  white = 0xfffefd,
  blue = 0x497cc1,
  slate = 0x314866,
  glass = 0x42617a,
  sky = 0x93d9f7,
  teal = 0x349691,
  red = 0xea4931,
  coral = 0xfe6a4b,
  yellow = 0xffba2e,
  leaf = 0x8cbe53,
  pine = 0x409268,
  mint = 0x57b78b,
  wood = 0xae6948,
  ink = 0x293347,
  peach = 0xf9ad77;
const pi = Math.PI;
let root;
function add(g, c, x, y, z, rx = 0, ry = 0, rz = 0) {
  const o = new T.Mesh(g, new T.MeshLambertMaterial({ color: c }));
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  root.add(o);
  return o;
}
const box = (c, x, y, z, w, h, d, r = 0.025, ...rot) =>
  add(new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z, ...rot);
const ball = (c, x, y, z, w, h = w, d = w) => {
  const o = add(new T.SphereGeometry(1, 24, 16), c, x, y, z);
  o.scale.set(w, h, d);
  return o;
};
const tube = (c, x, y, z, r, h, b = r, rx = 0) => add(new T.CylinderGeometry(r, b, h, 26), c, x, y, z, rx);
function ring(c, x, y, z, r, b, rx = 0) {
  return add(new T.TorusGeometry(r, b, 12, 36), c, x, y, z, rx);
}
function toy(key, angle, fn, unit = 146) {
  sheets[key] = {
    file: key + ".webp",
    width: 3 * unit,
    height: 12 * unit,
    unit,
    frame: 3 * unit,
    anchor: [unit * 1.5, 2 * unit],
    paint: 0,
    plaster: 3 * unit,
    broken: 6 * unit,
    light: 9 * unit,
  };
  if (process.argv.length > 2 && !process.argv.slice(2).includes(key)) return;
  root = new T.Group();
  root.rotation.y = angle;
  fn();
  root.updateMatrixWorld();
  const out = [];
  for (const o of root.children) {
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry).applyMatrix4(o.matrixWorld);
    const p = g.attributes.position.array,
      n = g.attributes.normal.array,
      c = o.material.color.clone().convertLinearToSRGB();
    for (let i = 0; i < p.length; i += 9) {
      for (let k = i; k < i + 9; k += 3) out.push(p[k], p[k + 1], p[k + 2], n[k], n[k + 1], n[k + 2]);
      out.push(
        c.r,
        c.g,
        c.b,
        [glass, sky, 0xffe18a, 0xffde90, 0x93c8e8].includes(o.material.color.getHex()) ? 1 : 0,
      );
    }
  }
  const input = Buffer.from(new Float32Array(out).buffer);
  const r = spawnSync(process.env.RENDERER, ["public/toys/" + key + ".webp", unit], { input });
  if (r.status !== 0) throw new Error(String(r.stderr));
  console.log(key);
}
function windowAt(x, y, z, w = 0.14, h = 0.18, c = glass) {
  box(ivory, x, y, z, w + 0.044, h + 0.044, 0.045, 0.014);
  box(c, x, y, z + 0.018, w, h, 0.033, 0.012);
  box(white, x, y - h / 2 - 0.023, z + 0.022, w + 0.065, 0.032, 0.082);
  box(sky, x, y + h * 0.22, z + 0.036, w * 0.79, h * 0.28, 0.008);
}
function door(c, x, z, h = 0.34) {
  box(ivory, x, h * 0.5, z, 0.26, h + 0.036, 0.07);
  box(c, x, h * 0.5, z + 0.03, 0.2, h, 0.055);
  box(glass, x, h * 0.72, z + 0.057, 0.138, h * 0.29, 0.015);
  ball(yellow, x + 0.067, h * 0.4, z + 0.066, 0.016);
  box(0xdedbca, x, 0.023, z + 0.09, 0.35, 0.046, 0.22);
}
function gable(w, y, d, h, c, roof) {
  const s = new T.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  add(
    new T.ExtrudeGeometry(s, { depth: d - 0.03, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3 }),
    c,
    0,
    y,
    -d / 2 + 0.015,
  );
  const a = Math.atan2(h, w / 2);
  for (const side of [-1, 1]) {
    box(
      roof,
      (side * w) / 4,
      y + h * 0.5 + 0.04,
      0,
      Math.hypot(h, w / 2) + 0.15,
      0.09,
      d + 0.14,
      0.032,
      0,
      0,
      -side * a,
    );
    for (let i = 0; i < 6; i++)
      box(
        roof,
        (side * w) / 4,
        y + h * 0.5 + 0.08,
        ((i - 2.5) * d) / 5,
        Math.hypot(h, w / 2) + 0.15,
        0.026,
        0.023,
        0.011,
        0,
        0,
        -side * a,
      );
  }
}
function bushes(x, z, c = leaf) {
  ball(c, x, 0.08, z, 0.112, 0.113, 0.091);
  ball(pine, x + 0.116, 0.055, z + 0.023, 0.082, 0.072, 0.073);
}
toy("school", -0.37, () => {
  box(0xf8b74b, 0, 0.335, 0, 1.12, 0.67, 0.64, 0.052);
  box(red, 0, 0.675, 0, 1.19, 0.105, 0.715);
  box(coral, 0, 0.75, 0, 1.12, 0.08, 0.64);
  box(ivory, 0, 0.43, 0, 1.144, 0.046, 0.659);
  for (let i of [-1, 1]) {
    for (let y of [0.22, 0.54]) for (let x of [0.285, 0.465]) windowAt(x * i, y, 0.315, 0.104, 0.131);
    for (let z of [-0.17, 0.06, 0.21]) box(glass, i * 0.562, 0.257, z, 0.018, 0.19, 0.082);
  }
  box(0xffce63, 0, 0.438, 0.15, 0.38, 0.876, 0.583);
  gable(0.385, 0.87, 0.65, 0.175, ivory, red);
  box(0xffc757, 0, 0.947, 0.371, 0.16, 0.11, 0.141);
  door(teal, 0, 0.442, 0.398);
  tube(slate, 0, 0.69, 0.46, 0.152, 0.061, 0.152, pi / 2);
  tube(ivory, 0, 0.69, 0.5, 0.126, 0.026, 0.126, pi / 2);
  box(ink, 0, 0.73, 0.522, 0.017, 0.089, 0.01);
  box(ink, 0.036, 0.69, 0.522, 0.084, 0.017, 0.01);
  tube(wood, 0, 1.205, 0, 0.012, 0.41);
  box(red, 0.125, 1.342, 0, 0.25, 0.13, 0.025);
  ball(yellow, 0, 1.42, 0, 0.027);
  bushes(0.32, 0.424);
});
toy("home", 0.38, () => {
  box(0xffda86, 0, 0.285, 0, 0.882, 0.57, 0.75, 0.038);
  gable(0.875, 0.553, 0.745, 0.36, ivory, red);
  box(wood, 0.236, 0.88, -0.168, 0.14, 0.322, 0.153);
  box(coral, 0.236, 1.03, -0.168, 0.176, 0.065, 0.172);
  for (let z of [-0.179, 0.105]) box(glass, -0.441, 0.33, z, 0.028, 0.186, 0.121);
  ring(red, 0, 0.708, 0.39, 0.074, 0.019);
  tube(glass, 0, 0.708, 0.385, 0.063, 0.042, 0.063, pi / 2);
  door(teal, 0.127, 0.376, 0.385);
  windowAt(-0.207, 0.325, 0.374, 0.208, 0.169);
  box(white, -0.207, 0.325, 0.415, 0.017, 0.18, 0.011);
  box(coral, 0.1, 0.477, 0.457, 0.435, 0.067, 0.225, 0.018, 0.179);
  bushes(-0.42, 0.387);
  bushes(0.335, 0.39, mint);
});
toy("clinic", -0.337, () => {
  box(ivory, 0, 0.393, 0, 0.864, 0.786, 0.752, 0.069);
  box(teal, 0, 0.782, 0, 0.924, 0.118, 0.813, 0.047);
  box(0x78d4cc, 0, 0.859, 0, 0.824, 0.093, 0.702, 0.031);
  for (let i of [-1, 1]) {
    for (let y of [0.239, 0.556]) windowAt(i * 0.279, y, 0.38, 0.126, 0.159);
    for (let y of [0.239, 0.556])
      for (let z of [-0.16, 0.086]) box(glass, i * 0.432, y, z, 0.019, 0.175, 0.14);
  }
  door(blue, 0, 0.385, 0.39);
  box(teal, 0, 0.457, 0.462, 0.389, 0.062, 0.223);
  box(white, 0, 0.885, 0.274, 0.445, 0.446, 0.216, 0.089);
  box(red, 0, 0.9, 0.395, 0.313, 0.112, 0.035);
  box(red, 0, 0.9, 0.397, 0.112, 0.313, 0.035);
  bushes(0.319, 0.42);
});
toy("office", 0.42, () => {
  box(0x7099c9, 0, 0.72, -0.024, 0.716, 1.44, 0.663, 0.046);
  for (let j = 0; j < 5; j++) {
    const y = 0.381 + j * 0.218;
    box(0x97c5f3, 0, y, 0, 0.747, 0.058, 0.728);
    for (let i = -1; i <= 1; i++) {
      box(j === 3 && i === 0 ? 0xffde90 : glass, i * 0.2, y + 0.109, 0.313, 0.149, 0.127, 0.036);
      box(0x93c8e8, i * 0.2, y + 0.137, 0.331, 0.132, 0.037, 0.007);
      box(slate, -0.356, y + 0.112, 0.189 * i, 0.022, 0.128, 0.141);
    }
  }
  box(0xb4d5e9, 0, 1.494, 0, 0.788, 0.106, 0.748);
  box(0x6b8195, 0, 1.561, 0, 0.645, 0.037, 0.604);
  box(white, -0.107, 1.612, 0.057, 0.3, 0.143, 0.213);
  tube(slate, 0.208, 1.684, -0.153, 0.017, 0.291);
  ball(red, 0.208, 1.833, -0.153, 0.027);
  box(glass, 0, 0.165, 0.312, 0.452, 0.33, 0.046);
  for (let x of [-0.2, 0, 0.2]) box(white, x, 0.159, 0.337, 0.022, 0.318, 0.044);
  box(yellow, 0, 0.32, 0.439, 0.581, 0.062, 0.311);
  bushes(-0.367, 0.36);
});
toy("online", -0.36, () => {
  box(slate, 0, 0.053, 0.018, 1.075, 0.105, 0.807, 0.049);
  box(0x819ebb, 0, 0.106, 0.026, 0.993, 0.04, 0.748);
  box(ink, 0, 0.486, -0.264, 1.071, 0.81, 0.095, 0.047, -0.142);
  box(sky, 0, 0.49, -0.216, 0.97, 0.696, 0.05, 0.024, -0.142);
  ball(peach, -0.04, 0.573, -0.171, 0.12);
  ball(wood, -0.05, 0.63, -0.189, 0.132, 0.105, 0.12);
  ball(blue, -0.043, 0.315, -0.14, 0.23, 0.142, 0.077);
  for (let i = 0; i < 3; i++)
    for (let j = -4; j < 5; j++) box(slate, j * 0.093, 0.144, -0.052 + i * 0.088, 0.081, 0.036, 0.065);
  box(ivory, 0, 0.145, 0.221, 0.274, 0.023, 0.104);
});
function cafe(stripe, wall) {
  box(wall, 0, 0.386, 0, 1.036, 0.772, 0.753, 0.053);
  box(ivory, 0, 0.793, 0, 1.141, 0.099, 0.837);
  box(stripe, 0, 0.873, 0, 1.042, 0.083, 0.748);
  door(wood, -0.27, 0.401, 0.39);
  box(glass, 0.186, 0.286, 0.38, 0.471, 0.281, 0.048);
  box(ivory, 0.186, 0.126, 0.412, 0.547, 0.042, 0.113);
  for (let i of [0, 1]) box(ivory, 0.094 + i * 0.168, 0.276, 0.405, 0.022, 0.278, 0.015);
  for (let i = 0; i < 9; i++) {
    const c = i % 2 === 0 ? stripe : ivory;
    box(c, (i - 4) * 0.124, 0.621, 0.444, 0.126, 0.069, 0.394, 0.028, 0.52);
    ball(c, (i - 4) * 0.124, 0.493, 0.605, 0.063, 0.077, 0.046);
  }
  for (let z of [-0.16, 0.105]) box(glass, 0.518, 0.321, z, 0.029, 0.286, 0.168);
  bushes(0.388, 0.477);
}
toy("cafe", -0.414, () => {
  cafe(red, 0xf9ba7c);
  tube(ivory, 0, 0.991, 0, 0.134, 0.2, 0.096);
  ring(ivory, 0.123, 0.98, 0.019, 0.064, 0.014);
  tube(wood, 0, 1.091, 0, 0.104, 0.012);
});
toy("party", 0.332, () => {
  cafe(teal, 0xffbf82);
  tube(0xf08e93, 0, 0.983, 0.075, 0.232, 0.196);
  tube(ivory, 0, 1.066, 0.075, 0.239, 0.048);
  for (let i = -1; i <= 1; i++) {
    tube(coral, i * 0.119, 1.15, 0.075, 0.02, 0.127);
    ball(yellow, i * 0.119, 1.251, 0.075, 0.027, 0.046, 0.027);
  }
});
toy("pool", 0.37, () => {
  box(white, 0, 0.103, 0, 1.26, 0.206, 0.926, 0.081);
  box(0x28accb, 0, 0.212, 0, 1.139, 0.04, 0.789);
  box(0x52d9ee, 0, 0.229, 0, 1.067, 0.039, 0.724);
  for (let i of [-1, 1]) box(white, 0.015, 0.251, i * 0.114, 0.976, 0.006, 0.018);
  ring(red, 0.228, 0.289, 0.157, 0.138, 0.044, pi / 2);
  for (let i = 0; i < 4; i++)
    ball(ivory, 0.228 + 0.138 * Math.sin((i * pi) / 2), 0.29, 0.157 + 0.138 * Math.cos((i * pi) / 2), 0.045);
  for (let z of [-0.26, -0.089]) ring(slate, 0.499, 0.31, z, 0.121, 0.017);
  tube(wood, -0.458, 0.443, -0.298, 0.017, 0.738);
  tube(coral, -0.458, 0.815, -0.298, 0.021, 0.166, 0.316);
  ball(yellow, -0.458, 0.912, -0.298, 0.033);
  for (let i = 0; i < 4; i++)
    ball(
      ivory,
      -0.458 + 0.304 * Math.cos((i * pi) / 2),
      0.736,
      -0.298 + 0.304 * Math.sin((i * pi) / 2),
      0.034,
    );
});
for (const [i, shade] of [leaf, mint, 0xf7ab3e, pine, 0x98c853].entries())
  toy(
    "tree" + i,
    -0.26,
    () => {
      const slim = i === 1 || i === 3;
      tube(wood, 0, 0.343, 0, 0.039, 0.686, 0.068);
      if (slim) {
        for (let j = 0; j < 3; j++) {
          const s = 0.338 - 0.061 * j;
          tube(shade, 0, 0.636 + j * 0.232, 0, 0.081, 0.44, s);
          ball(shade, 0, 0.414 + j * 0.232, 0, s, 0.083, s);
        }
        ball(shade, 0, 1.28, 0, 0.099, 0.129, 0.099);
      } else {
        ball(shade, 0, 0.776, 0, 0.363, 0.464, 0.351);
        ball(shade, 0.171, 0.672, 0.05, 0.243, 0.294, 0.286);
        ball(shade, -0.218, 0.724, 0.079, 0.227, 0.296, 0.244);
        box(wood, 0.048, 0.33, 0.087, 0.04, 0.26, 0.04, 0.017, 0.7, 0.1, -0.6);
      }
    },
    90,
  );
toy(
  "hedge",
  0.16,
  () => {
    bushes(-0.061, 0);
    ball(leaf, 0.082, 0.075, -0.066, 0.144, 0.12, 0.087);
    ball(mint, -0.194, 0.056, -0.025, 0.108, 0.074, 0.1);
  },
  58,
);
toy(
  "lamp",
  0.4,
  () => {
    tube(slate, 0, 0.41, 0, 0.023, 0.82, 0.035);
    tube(slate, 0, 0.082, 0, 0.046, 0.164, 0.082);
    tube(slate, 0, 0.847, 0, 0.103, 0.052, 0.094);
    ball(0xffe18a, 0, 0.953, 0, 0.121, 0.14, 0.121);
    tube(slate, 0, 1.107, 0, 0.043, 0.104, 0.15);
    ball(slate, 0, 1.183, 0, 0.035);
  },
  74,
);
toy(
  "bench",
  -0.25,
  () => {
    for (const x of [-0.29, 0.29]) {
      box(ink, x, 0.178, -0.113, 0.052, 0.361, 0.056);
      box(ink, x, 0.085, 0.108, 0.051, 0.175, 0.051);
    }
    for (const z of [-0.101, 0, 0.101]) box(wood, 0, 0.175, z, 0.754, 0.062, 0.088);
    for (const y of [0.287, 0.397]) box(wood, 0, y, -0.105, 0.754, 0.095, 0.044);
  },
  72,
);
for (const [i, body] of [yellow, 0x80cfe3, red].entries())
  toy(
    "car" + i,
    -0.128,
    () => {
      box(body, 0, 0.205, 0, 0.998, 0.268, 0.482, 0.089);
      box(0xfdf3e6, -0.044, 0.364, 0, 0.601, 0.29, 0.443, 0.091);
      box(glass, -0.042, 0.405, 0, 0.542, 0.157, 0.451, 0.054);
      box(glass, -0.042, 0.421, 0, 0.619, 0.13, 0.317, 0.044);
      box(white, -0.044, 0.409, 0, 0.034, 0.2, 0.46);
      for (const x of [-0.299, 0.299]) {
        tube(ink, x, 0.124, 0, 0.119, 0.501, 0.119, pi / 2);
        tube(ivory, x, 0.124, 0, 0.059, 0.516, 0.059, pi / 2);
      }
      ball(ivory, 0.477, 0.232, 0.146, 0.034, 0.048, 0.055);
    },
    74,
  );
for (const [i, shirt] of [0x366ce0, yellow, 0xc8539c, 0x158370, 0x9c56c5, 0xf07f2c, 0x2b9db4].entries()) {
  toy(
    "person" + i,
    i % 2 ? -0.425 : 0.38,
    () => {
      const skin = [peach, 0xedaf7c, 0xa96247, 0xedaf7c, 0x994d32, 0xc98a5a, 0xf6c79b][i];
      const hair = [0x4a3328, 0x6b4127, 0x2e2425, 0xb1ac9e, 0x402b28, 0x2b211f, 0xb5502a][i];
      for (const d of [-1, 1]) {
        box(slate, d * 0.082, 0.151, 0, 0.131, 0.286, 0.15, 0.064);
        box(ink, d * 0.082, 0.057, 0.031, 0.141, 0.115, 0.21, 0.054);
        ball(skin, d * 0.204, 0.313, 0.04, 0.061, 0.069, 0.061);
        box(shirt, d * 0.187, 0.425, 0, 0.125, 0.233, 0.153, 0.061, -0.18, 0, d * 0.22);
      }
      box(shirt, 0, 0.392, 0, 0.335, 0.394, 0.283, 0.125);
      ball(skin, 0, 0.726, 0, 0.245, 0.245, 0.232);
      ball(hair, 0, 0.835, -0.057, 0.249, 0.172, 0.237);
      for (const d of [-1, 1]) {
        ball(skin, d * 0.225, 0.707, 0.01, 0.057, 0.064, 0.057);
        ball(ink, d * 0.092, 0.721, 0.212, 0.021, 0.029, 0.021);
      }
      if (i === 3) {
        for (const d of [-1, 1]) {
          ring(ink, d * 0.095, 0.714, 0.218, 0.079, 0.013);
          box(hair, d * 0.092, 0.791, 0.222, 0.092, 0.02, 0.021);
        }
        box(ink, 0, 0.717, 0.222, 0.043, 0.018, 0.019);
        ball(hair, 0, 0.628, 0.216, 0.072, 0.022, 0.021);
      }
      if (i === 2 || i === 4) ball(hair, 0, 0.99, -0.174, 0.151, 0.151, 0.15);
      if (i === 6) for (const d of [-1, 1]) ball(hair, d * 0.2, 0.7, -0.09, 0.1, 0.2, 0.13);
      if (i === 1 || i === 0 || i === 5) {
        ball(shirt, 0, 0.864, -0.021, 0.253, 0.171, 0.253);
        ball(shirt, 0, 0.845, 0.189, 0.219, 0.043, 0.18);
      }
    },
    88,
  );
}
toy("food", -0.32, () => {
  cafe(0xce5534, 0xffbf79);
  tube(ivory, 0, 1.017, 0, 0.262, 0.214, 0.116);
  tube(0xf99136, 0, 1.127, 0, 0.234, 0.014);
  for (const i of [-1, 1]) box(wood, 0.16 + i * 0.048, 1.228, 0.014, 0.026, 0.348, 0.026, 0.01, 0, 0, -0.58);
  for (let j = 0; j < 4; j++) ball(leaf, -0.119 + 0.058 * j, 1.16, 0.066 * j - 0.11, 0.04);
});
toy("shop", 0.346, () => {
  cafe(mint, 0xffcf6c);
  box(ivory, 0, 1.006, 0.265, 0.618, 0.242, 0.126, 0.032);
  for (const i of [-1, 0, 1]) ball([red, yellow, pine][i + 1], i * 0.136, 1.01, 0.339, 0.057);
  for (let i = 0; i < 2; i++) {
    box(wood, 0.11 + 0.215 * i, 0.115, 0.516, 0.2, 0.198, 0.203);
    for (let j = 0; j < 4; j++)
      ball(
        i ? yellow : red,
        0.067 + 0.215 * i + (j % 2) * 0.085,
        0.217,
        0.482 + Math.floor(j / 2) * 0.081,
        0.047,
      );
  }
});
toy("gym", -0.348, () => {
  box(0x91c4ea, 0, 0.382, 0, 0.981, 0.764, 0.744, 0.091);
  box(blue, 0, 0.777, 0, 1.064, 0.154, 0.817, 0.058);
  door(slate, 0, 0.367, 0.401);
  for (let x of [-0.324, 0.324]) windowAt(x, 0.284, 0.372, 0.156, 0.241);
  box(white, 0, 0.793, 0.365, 0.769, 0.369, 0.165, 0.06);
  box(ink, 0, 0.797, 0.454, 0.546, 0.045, 0.055);
  for (let i of [-1, 1]) {
    box(slate, i * 0.189, 0.797, 0.464, 0.087, 0.249, 0.101);
    box(slate, i * 0.271, 0.797, 0.464, 0.058, 0.162, 0.089);
  }
});
toy("park", 0.304, () => {
  box(leaf, 0, 0.041, 0, 1.164, 0.082, 0.835, 0.039);
  tube(wood, -0.286, 0.453, -0.151, 0.056, 0.769);
  ball(pine, -0.276, 0.833, -0.137, 0.327, 0.511, 0.31);
  tube(white, 0.206, 0.143, 0.159, 0.312, 0.144);
  tube(0x58cdf3, 0.206, 0.216, 0.159, 0.274, 0.028);
  tube(ivory, 0.206, 0.418, 0.159, 0.051, 0.408, 0.1);
  tube(ivory, 0.206, 0.622, 0.159, 0.187, 0.102, 0.088);
  tube(0x58cdf3, 0.206, 0.69, 0.159, 0.162, 0.05);
  ball(sky, 0.206, 0.778, 0.159, 0.064, 0.105, 0.064);
  bushes(-0.441, 0.226);
});
toy("airport", 0.376, () => {
  box(0x9ac1dc, 0, 0.205, 0, 1.102, 0.41, 0.636, 0.064);
  box(glass, 0, 0.234, 0.321, 1.061, 0.137, 0.063);
  for (let i = -2; i <= 2; i++) box(ivory, 0.196 * i, 0.232, 0.357, 0.034, 0.178, 0.014);
  box(white, 0, 0.409, 0, 1.18, 0.091, 0.692);
  tube(ivory, 0.374, 0.731, -0.16, 0.082, 0.671, 0.134);
  tube(slate, 0.374, 1.04, -0.16, 0.22, 0.176, 0.166);
  tube(white, 0.374, 1.157, -0.16, 0.24, 0.081);
  ball(red, 0.371, 1.22, -0.16, 0.054);
  // A swept wing and cabin on the roof.
  ball(ivory, -0.109, 0.683, 0.187, 0.549, 0.105, 0.123);
  box(blue, -0.152, 0.67, 0.189, 0.161, 0.055, 0.979, 0.024, 0, -0.079);
  box(blue, -0.501, 0.78, 0.187, 0.121, 0.294, 0.049, 0.024, 0, 0, 0.34);
  for (let i = -2; i < 3; i++) ball(slate, i * 0.101 - 0.09, 0.701, 0.297, 0.025);
});
toy("station", -0.34, () => {
  box(slate, 0, 0.081, 0, 0.954, 0.13, 1.121);
  for (let i of [-1, 1]) box(0xb5b7b3, i * 0.294, 0.159, 0, 0.08, 0.038, 1.14);
  box(blue, 0, 0.588, 0, 0.817, 0.888, 0.942, 0.145);
  box(ivory, 0, 0.686, 0, 0.84, 0.473, 0.974, 0.122);
  box(glass, 0, 0.689, 0.472, 0.701, 0.29, 0.092, 0.041);
  box(ivory, 0, 0.687, 0.517, 0.037, 0.309, 0.021);
  box(yellow, 0, 0.332, 0.463, 0.748, 0.067, 0.057);
  for (let i of [-1, 1]) {
    tube(ivory, i * 0.271, 0.424, 0.478, 0.059, 0.06, 0.059, pi / 2);
    box(glass, 0.415, 0.704, i * 0.193, 0.036, 0.201, 0.272);
  }
  box(slate, 0, 1.055, -0.096, 0.581, 0.083, 0.508);
});
toy("salon", 0.348, () => {
  cafe(0xe887af, 0xffddae);
  box(ivory, 0, 1.038, 0.232, 0.667, 0.397, 0.123);
  for (let d of [-1, 1]) {
    ring(0xd05380, d * 0.098, 0.951, 0.312, 0.059, 0.019);
    box(slate, -d * 0.031, 1.077, 0.316, 0.039, 0.242, 0.029, 0.014, 0, 0, -d * 0.767);
  }
});
toy("garage", -0.418, () => {
  box(0x9fbad3, 0, 0.4, 0, 1.12, 0.8, 0.754);
  box(blue, 0, 0.794, 0, 1.192, 0.124, 0.812);
  box(slate, 0, 0.313, 0.378, 0.914, 0.648, 0.047);
  for (let i = 0; i < 3; i++) box(ivory, 0, 0.613 - 0.067 * i, 0.407, 0.895, 0.056, 0.048);
  box(red, 0, 0.196, 0.478, 0.682, 0.212, 0.444, 0.075);
  box(glass, 0, 0.344, 0.446, 0.554, 0.15, 0.321, 0.051);
  for (let i of [-1, 1]) {
    box(ink, i * 0.219, 0.084, 0.511, 0.115, 0.168, 0.232);
    ball(yellow, i * 0.202, 0.219, 0.691, 0.052, 0.054, 0.029);
  }
  ring(ink, 0, 0.889, 0.217, 0.146, 0.069);
});
toy("stage", 0.34, () => {
  box(wood, 0, 0.079, 0, 1.197, 0.159, 0.752);
  box(0x483858, 0, 0.574, -0.265, 1.098, 0.918, 0.18);
  for (let d of [-1, 1])
    for (let i = 0; i < 3; i++)
      tube(d === 1 ? 0xb93649 : 0xcd4452, d * (0.348 + 0.082 * i), 0.587, -0.031, 0.081, 0.921);
  box(0xba3446, 0, 1.037, -0.022, 1.16, 0.179, 0.42, 0.051);
  for (let i = -3; i <= 3; i++) ball(yellow, i * 0.15, 1.044, 0.188, 0.042);
  tube(ink, 0, 0.427, 0.122, 0.02, 0.571);
  tube(ink, 0, 0.178, 0.122, 0.104, 0.04);
  ball(slate, 0, 0.723, 0.122, 0.069);
});
toy("hotel", -0.363, () => {
  box(0xf1c79b, 0, 0.667, 0, 0.938, 1.333, 0.728, 0.046);
  box(teal, 0, 1.332, 0, 1.022, 0.113, 0.795);
  for (let y of [0.581, 0.865, 1.148]) {
    for (let x of [-0.282, 0, 0.282]) windowAt(x, y, 0.365, 0.16, 0.132);
    box(white, 0, y - 0.101, 0.397, 0.966, 0.048, 0.109);
    for (let z of [-0.122, 0.131]) box(glass, 0.476, y, z, 0.034, 0.17, 0.122);
  }
  door(0x163d56, 0, 0.358, 0.376);
  box(teal, 0, 0.42, 0.445, 0.668, 0.08, 0.271, 0.027);
  box(white, 0, 1.443, 0.284, 0.32, 0.295, 0.157, 0.032);
  for (let x of [-0.067, 0.067]) box(blue, x, 1.453, 0.378, 0.04, 0.178, 0.032);
  box(blue, 0, 1.453, 0.378, 0.155, 0.04, 0.03);
  bushes(0.296, 0.434);
});
toy("worship", 0.36, () => {
  box(ivory, 0, 0.36, 0, 0.916, 0.721, 0.743);
  box(0xedaf50, 0, 0.733, 0, 0.979, 0.081, 0.812);
  ball(teal, 0, 0.761, -0.023, 0.375, 0.368, 0.366);
  tube(yellow, 0, 1.135, 0, 0.017, 0.194, 0.038);
  ball(yellow, 0, 1.237, 0, 0.044);
  for (let x of [-0.368, -0.207, 0.207, 0.368]) {
    tube(white, x, 0.331, 0.426, 0.048, 0.579, 0.056);
    box(white, x, 0.612, 0.426, 0.139, 0.081, 0.133);
  }
  door(wood, 0, 0.373, 0.456);
  box(ivory, 0, 0.662, 0.46, 1.03, 0.103, 0.261);
  box(white, 0, 0.05, 0.502, 1.045, 0.101, 0.36);
});
function unclassified() {
  box(0xe5c595, 0, 0.074, 0, 0.844, 0.146, 0.652, 0.063);
  tube(slate, 0, 0.454, 0, 0.029, 0.667);
  tube(blue, 0, 0.89, 0, 0.354, 0.171, 0.354, pi / 2);
  tube(white, 0, 0.89, 0.084, 0.196, 0.053, 0.196, pi / 2);
  tube(slate, 0, 0.89, 0.115, 0.102, 0.04, 0.102, pi / 2);
  bushes(0.158, 0.221);
}
toy("other", -0.378, unclassified);
toy("unknown", -0.378, unclassified);
writeFileSync("public/toys/sheets.json", JSON.stringify(sheets, null, 2) + "\n");
