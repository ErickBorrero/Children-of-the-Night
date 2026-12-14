// The 3D forest: trees, rocks, trail stones, the lantern and the children.
// The same meshes are used to decide who is in the light (rays from the lantern),
// so what the TV shows and what the rules decide always agree.
import * as THREE from 'three';
import { W, H, SC, wx, wz, stones, hides, LANTERN_HEIGHT, COLOR_HEX, LIGHT } from './board.js';
import { CELL, GW, GH } from './grid.js';
export { CELL, GW, GH, cellLit, childLit, packGrid, unpackGrid } from './grid.js';

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...o });

function mesh(geo, mat, x, y, z, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// One hiding place as a group of meshes, sized from its footprint radius r (board units).
function hidingPlace(h, mats) {
  const g = new THREE.Group();
  g.position.set(wx(h.x), 0, wz(h.y));
  const r = h.r * SC;
  if (h.t === 'pine' || h.t === 'pine-small') {
    const s = h.tall / 2.5;
    mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.5 * s, 6), mats.bark, 0, 0.25 * s, 0, g);
    [[1, 0.9, 0.55], [0.78, 0.8, 1.15], [0.55, 0.7, 1.7]].forEach(([w, hh, y], i) =>
      mesh(new THREE.ConeGeometry(r * 1.05 * w, hh * s * 1.4, 9), mats.leaf[i], 0, y * s * 1.15, 0, g));
  } else if (h.t === 'oak') {
    mesh(new THREE.CylinderGeometry(0.12, 0.17, 1, 7), mats.bark, 0, 0.5, 0, g);
    [[0, 1.35, 0, 0.75], [0.35, 1.15, 0.2, 0.5], [-0.35, 1.2, -0.15, 0.55], [0.1, 1.2, -0.4, 0.5], [-0.15, 1.05, 0.38, 0.45]].forEach(
      ([x, y, z, s], i) => mesh(new THREE.IcosahedronGeometry(r * s * 1.25, 1), mats.oak[i % 2], x * r * 1.6, y, z * r * 1.6, g));
  } else if (h.t === 'boulder') {
    const b = mesh(new THREE.DodecahedronGeometry(r * 0.95, 0), mats.rock, 0, 0, 0, g);
    b.scale.set(1, h.tall / (r * 0.95 * 2) * 1.1, 0.9);
    b.position.y = h.tall / 2;
    b.rotation.y = h.x;
  } else if (h.t === 'stump') {
    mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.95, h.tall, 10), mats.bark, 0, h.tall / 2, 0, g);
    mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.01, 10), mats.wood, 0, h.tall + 0.005, 0, g);
  } else {
    [[0, 0, 0.22, h.tall], [0.22, 0.12, 0.15, h.tall * 0.7], [-0.16, 0.18, 0.12, h.tall * 0.55]].forEach(([x, z, s, y]) => {
      mesh(new THREE.CylinderGeometry(s * 0.3, s * 0.35, y, 6), mats.stem, x, y / 2, z, g);
      mesh(new THREE.SphereGeometry(s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.cap, x, y, z, g);
    });
  }
  return g;
}

export function buildForest() {
  const root = new THREE.Group();
  const mats = {
    bark: M(0x5a3c25), wood: M(0xa3713f), leaf: [M(0x244f3a), M(0x2f6a48), M(0x3e7e4f)], oak: [M(0x3f7a3f), M(0x4f8f45)],
    rock: M(0x7d8590), cap: M(0xc2453a), stem: M(0xf0e2cc),
  };
  // board slab and forest floor
  mesh(new THREE.BoxGeometry(W * SC + 0.6, 0.4, H * SC + 0.6), M(0x2a1c12), 0, -0.2, 0, root);
  const floor = mesh(new THREE.PlaneGeometry(W * SC, H * SC), M(0x2f5a3a, { flatShading: false }), 0, 0.001, 0, root);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  // dirt under the stones, then the stones (instanced: there are a lot of them)
  const dummy = new THREE.Object3D();
  const dirt = new THREE.InstancedMesh(new THREE.CircleGeometry(0.34, 12), M(0x6b5639, { flatShading: false }), stones.length);
  stones.forEach((s, i) => {
    dummy.position.set(wx(s.x), 0.004, wz(s.y));
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    dirt.setMatrixAt(i, dummy.matrix);
  });
  dirt.receiveShadow = true;
  root.add(dirt);
  const kinds = { stone: 0x9a9ea6, moss: 0x6f9a56, start: 0xb3473d };
  for (const k in kinds) {
    const list = stones.filter((s) => s.t === k);
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.25, 0.08, 7), M(kinds[k]), list.length);
    list.forEach((s, i) => {
      dummy.position.set(wx(s.x), 0.04, wz(s.y));
      dummy.rotation.set(0, (s.x * 7 + s.y) % 6, 0);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.castShadow = im.receiveShadow = true;
    root.add(im);
  }
  const blockers = [];
  for (const h of hides) {
    const g = hidingPlace(h, mats);
    root.add(g);
    g.traverse((o) => o.isMesh && blockers.push(o));
  }
  root.updateMatrixWorld(true);
  return { root, blockers };
}

// ---- who is in the light ----
// The board is split into small cells (see grid.js); a cell is lit if a ray from the lantern
// reaches it (at a child's height) without hitting a tree, rock or stump.
const ray = new THREE.Raycaster();
const from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3();
const SAMPLE_H = 0.16; // world units: about a child's middle

// rays: the stray rays' directions (see strayRays in board.js).
export function lightGrid(blockers, lx, ly, rays = [], light = LIGHT) {
  const grid = new Uint8Array(GW * GH);
  const half = (light.rayHalfDeg * Math.PI) / 180;
  from.set(wx(lx), LANTERN_HEIGHT, wz(ly));
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) {
      const cx = (i + 0.5) * CELL - lx, cy = (j + 0.5) * CELL - ly, dist = Math.hypot(cx, cy);
      const inPool = dist <= light.radius;
      const inRay = !inPool && dist <= light.rayLength && rays.some((a) => {
        let diff = Math.abs(Math.atan2(cy, cx) - a) % (Math.PI * 2);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        return diff <= half;
      });
      if (!inPool && !inRay) continue; // dark: out of the lantern's reach
      to.set(wx((i + 0.5) * CELL), SAMPLE_H, wz((j + 0.5) * CELL));
      dir.subVectors(to, from);
      const d = dir.length();
      dir.divideScalar(d);
      ray.set(from, dir);
      ray.far = d;
      grid[j * GW + i] = ray.intersectObjects(blockers, false).length ? 0 : 1;
    }
  return grid;
}

// ---- the children: little hooded figures with glowing eyes ----
const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe27a });
const faceMat = new THREE.MeshBasicMaterial({ color: 0x07090f });
const frozenMat = M(0xc9d6e8, { emissive: 0x4a6280, emissiveIntensity: 0.9 });
export function makeChild(color) {
  const g = new THREE.Group();
  const mat = M(COLOR_HEX[color]);
  const body = new THREE.Group();
  g.add(body);
  const parts = [
    mesh(new THREE.ConeGeometry(0.13, 0.3, 10), mat, 0, 0.15, 0, body),
    mesh(new THREE.SphereGeometry(0.1, 12, 10), mat, 0, 0.31, 0, body),
    mesh(new THREE.ConeGeometry(0.04, 0.11, 8), mat, -0.015, 0.42, -0.02, body),
  ];
  parts[2].rotation.z = 0.5;
  const face = mesh(new THREE.CircleGeometry(0.066, 14), faceMat, 0, 0.305, 0.082, body);
  face.castShadow = false;
  const eyes = [-0.027, 0.027].map((x) => {
    const e = mesh(new THREE.SphereGeometry(0.015, 8, 6), eyeMat, x, 0.312, 0.092, body);
    e.castShadow = false;
    return e;
  });
  g.userData = {
    setFrozen(f) {
      parts.forEach((p) => (p.material = f ? frozenMat : mat));
      eyes.forEach((e) => (e.visible = !f));
    },
  };
  g.scale.setScalar(1.35);
  return g;
}

export function makeLantern() {
  const g = new THREE.Group();
  // a small pool of light (fades out right around LIGHT.radius)...
  const light = new THREE.PointLight(0xffb45e, 7, LIGHT.radius * SC * 1.2, 1.2);
  light.position.y = LANTERN_HEIGHT;
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -0.004;
  light.shadow.radius = 3;
  g.add(light);
  // ...and up to two thin stray rays that reach much farther
  const rays = [0, 1].map(() => {
    const spot = new THREE.SpotLight(0xffc27a, 30, LIGHT.rayLength * SC * 1.05, ((LIGHT.rayHalfDeg * Math.PI) / 180) * 1.25, 0.35, 1);
    spot.position.y = LANTERN_HEIGHT;
    spot.castShadow = true;
    spot.shadow.mapSize.set(512, 512);
    spot.shadow.bias = -0.004;
    spot.visible = false;
    g.add(spot, spot.target);
    return spot;
  });
  // brightness from the lobby slider: how far the pool and the rays reach
  g.userData.setLight = (l) => {
    light.distance = l.radius * SC * 1.2;
    g.userData.base = 7 * (l.radius / 110) ** 0.8;
    light.intensity = g.userData.base;
    rays.forEach((spot) => (spot.distance = l.rayLength * SC * 1.05));
  };
  g.userData.setRays = (angles) =>
    rays.forEach((spot, i) => {
      const a = angles[i];
      spot.visible = a != null;
      if (a != null) spot.target.position.set(Math.cos(a) * 3, 0, Math.sin(a) * 3);
    });
  const add = (geo, mat, y) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(0.16, 0.22, 0.16), new THREE.MeshBasicMaterial({ color: 0xffd38a }), LANTERN_HEIGHT - 0.05);
  add(new THREE.ConeGeometry(0.14, 0.1, 4), M(0x2b2f3a), LANTERN_HEIGHT + 0.11);
  add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 8), M(0x2b2f3a), LANTERN_HEIGHT - 0.18);
  add(new THREE.CylinderGeometry(0.02, 0.02, LANTERN_HEIGHT - 0.2, 5), M(0x2b2f3a), (LANTERN_HEIGHT - 0.2) / 2);
  add(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 8), M(0x2b2f3a), 0.02);
  const glow = add(new THREE.SphereGeometry(0.32, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb45e, transparent: true, opacity: 0.16, depthWrite: false }), LANTERN_HEIGHT - 0.05);
  g.userData.light = light;
  g.userData.base = 7;
  g.userData.glow = glow;
  return g;
}
