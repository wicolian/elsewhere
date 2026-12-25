import * as THREE from "three";

/** Every shape stands on y = 0, is one unit big and has flat faces, like folded paper. */
const standing = (g: THREE.BufferGeometry) => {
  g.translate(0, 0.5, 0);
  return flat(g);
};
const flat = (g: THREE.BufferGeometry) => {
  const own = g.index ? g.toNonIndexed() : g;
  own.computeVertexNormals();
  return own;
};

function gable(): THREE.BufferGeometry {
  const h = 0.5;
  const [a, b, c, d] = [
    [-h, 0, -h],
    [h, 0, -h],
    [h, 0, h],
    [-h, 0, h],
  ] as const;
  const [left, right] = [
    [-h, 1, 0],
    [h, 1, 0],
  ] as const;
  const faces = [d, c, right, d, right, left, b, a, left, b, left, right, a, d, left, c, b, right];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(faces.flat(), 3));
  return flat(g);
}

export const SHAPES = {
  box: () => standing(new THREE.BoxGeometry(1, 1, 1)),
  /** ridge along x */
  gable,
  ball: () => standing(new THREE.IcosahedronGeometry(0.5, 1)),
  drum: () => standing(new THREE.CylinderGeometry(0.5, 0.5, 1, 14)),
  cone: () => standing(new THREE.ConeGeometry(0.5, 1, 14)),
  /** a roof with four sides */
  hip: () => standing(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4)),
  /** a coat */
  coat: () => standing(new THREE.CylinderGeometry(0.24, 0.5, 1, 8)),
};
export type Shape = keyof typeof SHAPES;
