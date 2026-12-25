import * as THREE from "three";

/** Flat shaded geometry from triangles, sitting on y = 0. */
function solid(tris: number[][]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.computeVertexNormals();
  return g;
}
const quad = (a: number[], b: number[], c: number[], d: number[]) => [a, b, c, a, c, d];
const lift = (g: THREE.BufferGeometry, y: number) => { g.translate(0, y, 0); return g.index ? g.toNonIndexed() : g; };

export const box = () => lift(new THREE.BoxGeometry(1, 1, 1), 0.5);
export const ball = () => { const g = lift(new THREE.IcosahedronGeometry(0.5, 1), 0.5); g.computeVertexNormals(); return g; };
export const lamp = () => lift(new THREE.IcosahedronGeometry(0.5, 1), 0);
export const pin = () => { const g = lift(new THREE.ConeGeometry(0.5, 1, 4), 0); g.rotateX(Math.PI); g.translate(0, 0.5, 0); g.computeVertexNormals(); return g; };
/** Gable roof, ridge along x. */
export const roof = () => {
  const h = 0.5, a = [-h, 0, -h], b = [h, 0, -h], c = [h, 0, h], d = [-h, 0, h], e = [-h, 1, 0], f = [h, 1, 0];
  return solid([...quad(d, c, f, e), ...quad(b, a, e, f), a, d, e, c, b, f]);
};
/** A sloped cloth, high at the back (-z) and low at the front. */
export const awning = () => {
  const h = 0.5, back = 1, front = 0.45, t = 0.1;
  return solid([...quad([-h, front, h], [h, front, h], [h, back, -h], [-h, back, -h]), ...quad([-h, front - t, h], [h, front - t, h], [h, front, h], [-h, front, h]),
    ...quad([h, front - t, h], [h, back - t, -h], [h, back, -h], [h, front, h]), ...quad([-h, back - t, -h], [-h, front - t, h], [-h, front, h], [-h, back, -h])]);
};
/** A flat bottomed boat, bow towards +x. */
export const boat = () => {
  const y = 1, l = 0.5, w = 0.5;
  const s1 = [-l, y, -w], s2 = [-l, y, w], m1 = [l * 0.4, y, -w], m2 = [l * 0.4, y, w], bow = [l, y * 1.25, 0];
  const k1 = [-l * 0.9, 0, -w * 0.6], k2 = [-l * 0.9, 0, w * 0.6], k3 = [l * 0.7, 0, 0];
  return solid([...quad(s1, s2, m2, m1), m1, m2, bow, ...quad(k2, k3, m2, s2), k3, bow, m2, ...quad(k3, k1, s1, m1), k3, m1, bow, ...quad(k1, k2, s2, s1)]);
};
