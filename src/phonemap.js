// The children's phone map in 3D: the same forest as the TV, seen from above.
// Drag a child with a finger; the lit/dark grid from the TV decides where light is.
import * as THREE from 'three';
import { buildForest, makeChild, makeLantern } from './world.js';
import { W, H, SC, wx, wz, stones, hides, COLORS, strayRays, lightFor } from './board.js';
import { GW, GH, CELL } from './grid.js';

const toBoardX = (x) => x / SC + W / 2;
const toBoardY = (z) => z / SC + H / 2;

// opts: { canDrag(): bool, litAt(x, y): bool (a child there would be lit), onMove(kid, path), onFlash(text),
//         onSelect(kid), onTree(hideId) }
export function createMap3D(box, opts) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  box.appendChild(renderer.domElement);
  const cv = renderer.domElement;
  cv.style.touchAction = 'none';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05080f);
  // brighter than the TV so the dark parts of the map are still easy to read
  scene.add(new THREE.HemisphereLight(0x8a9ac8, 0x2a3a28, 2.4));
  const moon = new THREE.DirectionalLight(0xb8c8ff, 1.4);
  moon.position.set(-3, 8, 4);
  scene.add(moon);
  const { root } = buildForest();
  scene.add(root);
  const lantern = makeLantern();
  scene.add(lantern);
  const kids = COLORS.map((c) => {
    const m = makeChild(c);
    m.scale.setScalar(3); // bigger than on the TV so fingers can find them
    m.visible = false;
    // a coloured ring under each child, brighter while it's being dragged
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.15, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    m.add(ring);
    m.userData.ring = ring;
    scene.add(m);
    return m;
  });

  // glowing rings on the hiding places the selected child can sneak to
  const treeRings = hides.map((h) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(h.r * SC * 1.05, h.r * SC * 1.05 + 0.07, 40),
      new THREE.MeshBasicMaterial({ color: 0x9fe3b0, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(wx(h.x), 0.02, wz(h.y));
    ring.visible = false;
    scene.add(ring);
    return ring;
  });

  // the exact lit area from the rules, as a soft warm glow on the ground
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = GW * 4;
  glowCanvas.height = GH * 4;
  const small = document.createElement('canvas');
  small.width = GW;
  small.height = GH;
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(GW * CELL * SC, GH * CELL * SC),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(wx((GW * CELL) / 2), 0.012, wz((GH * CELL) / 2));
  scene.add(glow);

  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  let tall = false;
  function fit() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    tall = h > w;
    // tilted a little so the trees read as 3D; held upright the board turns to fill the screen
    // (the TV's far side is then on the right)
    const across = tall ? H * SC : W * SC, down = tall ? W * SC : H * SC;
    const t = Math.tan(((cam.fov / 2) * Math.PI) / 180);
    const dist = Math.max(down / 2 / t, across / 2 / (t * cam.aspect)) * 1.12 + 0.4;
    const tilt = 0.42; // radians from straight down
    cam.up.set(0, 1, 0);
    if (tall) cam.position.set(Math.sin(tilt) * dist, Math.cos(tilt) * dist, 0);
    else cam.position.set(0, Math.cos(tilt) * dist, Math.sin(tilt) * dist);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    dirty = true;
  }

  let st = null, grid = null, dirty = true, drag = null, sel = null, lightLevel = null;
  const isMine = (i) => !!st?.kids.find((k) => k.i === i)?.mine;
  function showSelection() {
    // rings only under this phone's own children; brightest under the one being moved
    kids.forEach((m, i) => (m.userData.ring.material.opacity = i === sel ? 0.95 : isMine(i) ? 0.45 : 0));
    dirty = true;
  }
  function select(i) {
    if (i != null && !isMine(i)) return;
    sel = i;
    showSelection();
    opts.onSelect?.(i);
  }
  const target = new THREE.Vector3();

  function setGrid(g) {
    grid = g;
    const sx = small.getContext('2d');
    const data = sx.createImageData(GW, GH);
    for (let k = 0; k < GW * GH; k++) if (g[k]) data.data.set([255, 190, 100, 255], k * 4);
    sx.putImageData(data, 0, 0);
    // scale up with a little blur so the light's edge is soft, not blocky
    const x = glowCanvas.getContext('2d');
    x.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    x.imageSmoothingQuality = 'high';
    x.filter = 'blur(3px)';
    x.drawImage(small, 0, 0, glowCanvas.width, glowCanvas.height);
    x.filter = 'none';
    glowTex.needsUpdate = true;
    dirty = true;
  }

  function setState(s) {
    st = s;
    s.kids.forEach((k, i) => {
      const m = kids[i];
      if (drag?.i === k.i) return; // the finger owns it
      m.visible = k.x != null;
      if (k.x == null) return;
      m.position.set(wx(k.x), 0.005, wz(k.y));
      m.userData.setFrozen(k.frozen);
    });
    // keep a free child selected
    const mine = s.kids.filter((k) => k.mine && k.x != null).sort((a, b) => a.spare - b.spare); // own child first
    const free = mine.filter((k) => !k.frozen);
    if (!free.some((k) => k.i === sel)) {
      if (free.length) select(free[0].i);
      else if (!mine.some((k) => k.i === sel)) select(mine[0]?.i ?? null);
      else showSelection();
    } else showSelection();
    if (s.light !== lightLevel) lantern.userData.setLight(lightFor((lightLevel = s.light)));
    for (let i = s.kids.length; i < kids.length; i++) kids[i].visible = false;
    if (lantern.userData.at !== s.at) {
      lantern.userData.setRays(strayRays(s.at));
      if (lantern.userData.at == null) {
        const l = stones[s.at];
        lantern.position.set(wx(l.x), 0, wz(l.y));
      }
      lantern.userData.at = s.at;
    }
    dirty = true;
  }

  // ---- dragging ----
  const ray = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  function boardPoint(e) {
    const r = cv.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
    if (!ray.ray.intersectPlane(ground, hit)) return null;
    return [toBoardX(hit.x), toBoardY(hit.z)];
  }
  cv.addEventListener('pointerdown', (e) => {
    if (!st || !grid || !opts.canDrag() || drag) return;
    const p = boardPoint(e);
    if (!p) return;
    let best = null, bd = 36;
    st.kids.forEach((k) => {
      if (k.frozen || k.x == null || !k.mine) return;
      const d = Math.hypot(k.x - p[0], k.y - p[1]);
      if (d < bd) (bd = d), (best = k);
    });
    if (!best) {
      const h = hides.find((x) => Math.hypot(x.x - p[0], x.y - p[1]) < x.r + 14);
      if (h) opts.onTree?.(h.id);
      return;
    }
    select(best.i);
    drag = { i: best.i, k: { ...best }, path: [], stopped: false, ox: best.x - p[0], oy: best.y - p[1] };
    cv.setPointerCapture(e.pointerId);
    e.preventDefault();
    dirty = true;
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag || drag.stopped || drag.pad) return;
    const p = boardPoint(e);
    if (!p) return;
    walkTo(p[0] + drag.ox, p[1] + drag.oy);
  });
  // Move the dragged child toward (x, y) in small steps, stopping at the first bit of light.
  function walkTo(x0, y0) {
    const k = drag.k;
    const x = Math.max(8, Math.min(W - 8, x0)), y = Math.max(8, Math.min(H - 8, y0));
    const n = Math.max(1, Math.ceil(Math.hypot(x - k.x, y - k.y) / 4));
    const sx = k.x, sy = k.y;
    for (let t = 1; t <= n; t++) {
      const px = sx + ((x - sx) * t) / n, py = sy + ((y - sy) * t) / n;
      if (opts.litAt(px, py)) {
        drag.stopped = true;
        if (st.phase === 'move') {
          Object.assign(k, { x: px, y: py, frozen: true }); // the TV will confirm
          drag.path.push([px, py]);
          kids[drag.i].userData.setFrozen(true);
        }
        opts.onFlash(st.phase === 'move' ? 'Frozen! That was the light.' : 'Stay in the dark while hiding.');
        place();
        finish();
        return;
      }
      k.x = px;
      k.y = py;
    }
    const last = drag.path[drag.path.length - 1];
    if (!last || Math.hypot(last[0] - k.x, last[1] - k.y) > 5) drag.path.push([k.x, k.y]);
    place();
  }
  function place() {
    kids[drag.i].position.set(wx(drag.k.x), 0.005, wz(drag.k.y));
    dirty = true;
  }
  function finish() {
    if (!drag) return;
    const { i, path, k } = drag;
    if (path.length && Math.hypot(path[path.length - 1][0] - k.x, path[path.length - 1][1] - k.y) > 0.5) path.push([k.x, k.y]);
    if (path.length) opts.onMove(i, path);
    drag = null;
    dirty = true;
  }
  cv.addEventListener('pointerup', finish);
  cv.addEventListener('pointercancel', finish);

  // ---- drawing (only when something changed, to save battery) ----
  const ro = new ResizeObserver(fit);
  ro.observe(box);
  let alive = true;
  function frame() {
    if (!alive) return;
    if (st) {
      const l = stones[st.at];
      target.set(wx(l.x), 0, wz(l.y));
      if (lantern.position.distanceTo(target) > 0.002) {
        lantern.position.lerp(target, 0.18);
        dirty = true;
      }
    }
    if (dirty) {
      dirty = false;
      renderer.render(scene, cam);
    }
    requestAnimationFrame(frame);
  }
  fit();
  requestAnimationFrame(frame);
  return {
    setState,
    setGrid,
    dragging: () => drag?.i ?? null,
    selected: () => sel,
    select,
    // Arrow pad: move the selected child one step in a screen direction (up/down/left/right).
    nudge(dir) {
      if (!st || !grid || sel == null || !opts.canDrag()) return;
      const k = st.kids.find((c) => c.i === sel);
      if (!k || k.frozen || !k.mine) return;
      if (!drag) drag = { i: sel, k: { ...k }, path: [], stopped: false, pad: true };
      if (drag.stopped) return;
      // held upright the map is turned: screen-up is the board's left (-x)
      const v = tall
        ? { up: [-1, 0], down: [1, 0], left: [0, 1], right: [0, -1] }[dir]
        : { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
      walkTo(drag.k.x + v[0] * 9, drag.k.y + v[1] * 9);
    },
    endNudge: () => drag?.pad && finish(),
    // A whole path at once (tap a tree): show the child at the end, send the path to the TV.
    sendPath(i, path) {
      const end = path[path.length - 1];
      kids[i].position.set(wx(end[0]), 0.005, wz(end[1]));
      dirty = true;
      opts.onMove(i, path);
    },
    setValidTrees(ids) {
      treeRings.forEach((r, i) => (r.visible = ids.has(i)));
      dirty = true;
    },
    // screen position (CSS px) of a board point, for tests
    project(x, y) {
      const v = new THREE.Vector3(wx(x), 0, wz(y)).project(cam);
      const r = cv.getBoundingClientRect();
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
    },
    destroy() {
      alive = false;
      ro.disconnect();
      renderer.dispose();
    },
  };
}
