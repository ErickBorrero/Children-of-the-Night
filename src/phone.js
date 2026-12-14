// The phone controller: join as the Seeker or on the Children team.
import { W, H, stones, trails, hides, COLORS, CHILD_R } from './board.js';
import { unpackGrid, childLit, GW, GH, CELL } from './grid.js';
import { joinRoom } from './net.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = {
  get: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};

export function startPhone(root, code) {
  let st = null; // latest state from the TV
  let status = 'connecting';
  let name = store.get('cotn-name') || '';
  let role = store.get('cotn-role');
  const room = joinRoom(code, {
    onState(s) {
      st = s;
      if (s.grid && s.grid !== gridText) {
        gridText = s.grid;
        grid = unpackGrid(s.grid);
        shadowLayer = null;
      }
      render();
    },
    onStatus(s) {
      status = s;
      render();
    },
  });
  if (name && role) room.setJoin({ name, role });

  // ---------- screens ----------
  let screen = null;
  function render() {
    const want = !role || !name ? 'join' : role;
    if (want !== screen) {
      screen = want;
      root.innerHTML = '';
      (want === 'join' ? joinScreen : want === 'seeker' ? seekerScreen : childrenScreen)();
    }
    refresh?.();
  }
  let refresh = null;

  function statusLine() {
    return {
      connecting: `Connecting to room ${esc(code)}…`,
      reconnecting: 'Reconnecting…',
      'no-room': `Can't find room ${esc(code)}. Check the code on the TV.`,
      error: 'Connection trouble, retrying…',
      replaced: 'This game is open in another tab.',
    }[status] || '';
  }

  function joinScreen() {
    root.innerHTML = `<main class="phone join">
      <h1>Children of the Night</h1>
      <p class="status" id="status"></p>
      <label>Your name<input id="name" maxlength="16" autocomplete="nickname" value="${esc(name)}"></label>
      <p>Pick your side:</p>
      <button class="side seeker" data-r="seeker"><b>The Seeker</b><span>Carry the lantern and find the children.</span></button>
      <button class="side children" data-r="children"><b>The Children</b><span>Hide in the shadows. Everyone else joins this team.</span></button>
    </main>`;
    const input = root.querySelector('#name');
    root.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => {
      name = input.value.trim() || (b.dataset.r === 'seeker' ? 'Seeker' : 'Child');
      role = b.dataset.r;
      store.set('cotn-name', name);
      store.set('cotn-role', role);
      room.setJoin({ name, role });
      render();
    }));
    refresh = () => (root.querySelector('#status').innerHTML = statusLine());
  }

  const switchBtn = () => `<button class="link" id="switch">Switch side</button>`;
  function bindSwitch() {
    root.querySelector('#switch').onclick = () => {
      role = null;
      store.set('cotn-role', '');
      render();
    };
  }

  // ---------- Seeker ----------
  function seekerScreen() {
    root.innerHTML = `<main class="phone seeker">
      <header><b>Seeker</b> · ${esc(name)} ${switchBtn()}</header>
      <p class="status" id="status"></p>
      <p class="msg" id="msg"></p>
      <div class="die big" id="die"></div>
      <button class="main huge" id="roll">Roll</button>
      <div class="ways" id="ways"></div>
      <p class="hint" id="hint"></p>
      <div class="frozen" id="frozen"></div>
    </main>`;
    bindSwitch();
    root.querySelector('#roll').onclick = () => room.send({ type: 'roll' });
    refresh = () => {
      root.querySelector('#status').innerHTML = statusLine();
      if (!st) return;
      root.querySelector('#msg').textContent = phaseText(st) || st.message;
      root.querySelector('#die').textContent = st.roll ?? '';
      const canRoll = st.phase === 'seek' && !st.walking && !st.fork;
      const rb = root.querySelector('#roll');
      rb.disabled = !canRoll;
      rb.textContent = st.walking ? 'Walking…' : 'Roll';
      const w = st.ways || [];
      root.querySelector('#ways').innerHTML = w
        .map((x) => `<button class="way ${x.id === st.pick ? 'on' : ''}" data-id="${x.id}"><i style="transform:rotate(${x.deg}deg)">↑</i><span>${x.n}</span></button>`)
        .join('');
      root.querySelectorAll('#ways [data-id]').forEach((b) => (b.onclick = () => room.send({ type: 'choose', id: +b.dataset.id })));
      root.querySelector('#hint').textContent = st.fork
        ? 'Fork in the path: pick a number (it matches the TV).'
        : w.length ? 'On a mossy stone you may pick a way first, or just roll to keep going.' : '';
      const fz = st.kids.filter((k) => k.frozen);
      root.querySelector('#frozen').innerHTML = st.kids.length
        ? `<span>Frozen ${fz.length} of ${st.kids.length}</span>${st.kids.map((k) => `<img src="/art/child-${k.c}${k.frozen ? '-frozen' : ''}.svg" alt="" class="${k.frozen || st.phase === 'over' ? '' : 'unknown'}">`).join('')}`
        : '';
    };
  }

  function phaseText(s) {
    if (s.phase === 'lobby') return 'Waiting for the TV to start the game.';
    if (s.phase === 'hide') return s.you?.role === 'seeker' ? 'The children are hiding…' : null;
    if (s.phase === 'move' && s.you?.role === 'seeker') return 'The children are sneaking through the shadows…';
    return null;
  }

  // ---------- Children ----------
  let grid = null, gridText = null, shadowLayer = null;
  const img = {};
  ['oak', 'pine', 'pine-small', 'stump', 'boulder', 'mushrooms', 'lantern', ...COLORS.flatMap((c) => [`child-${c}`, `child-${c}-frozen`])].forEach((k) => {
    const i = new Image();
    i.onload = () => refresh?.();
    i.src = `/art/${k}.svg`;
    img[k] = i;
  });

  function childrenScreen() {
    root.innerHTML = `<main class="phone kids">
      <header><b>Children</b> · ${esc(name)} ${switchBtn()}</header>
      <p class="status" id="status"></p>
      <p class="msg" id="msg"></p>
      <div class="mapbox"><canvas id="map" width="900" height="600"></canvas></div>
      <button class="main" id="done"></button>
      <p class="hint" id="hint"></p>
    </main>`;
    bindSwitch();
    const cv = root.querySelector('#map');
    const ctx = cv.getContext('2d');
    const dpr = Math.min(2, devicePixelRatio || 1);
    // Held upright, the map turns a quarter so it fills the screen; the TV's far side is then on the right.
    let tall = false, LW = W, LH = H;
    const toScreen = (x, y) => (tall ? [H - y, x] : [x, y]);
    const fromScreen = (a, b) => (tall ? [b, H - a] : [a, b]);
    function layout() {
      tall = innerHeight > innerWidth * 1.1;
      [LW, LH] = tall ? [H, W] : [W, H];
      cv.width = LW * dpr;
      cv.height = LH * dpr;
      root.querySelector('#hint').textContent = tall
        ? 'Drag a child to move it. The far side of the TV is on the right of this map.'
        : 'Drag a child to move it.';
      draw();
    }
    addEventListener('resize', layout);
    root.querySelector('#done').onclick = () => room.send({ type: 'done' });

    // the map's fixed parts, drawn once
    const base = document.createElement('canvas');
    base.width = W * dpr;
    base.height = H * dpr;
    const bx = base.getContext('2d');
    bx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let baseDone = false;
    function drawBase() {
      bx.fillStyle = '#2c4a37';
      bx.fillRect(0, 0, W, H);
      bx.lineCap = 'round';
      for (const [w, c] of [[30, '#3b3324'], [22, '#6b5639']]) {
        bx.strokeStyle = c;
        bx.lineWidth = w;
        for (const [p, q, r] of trails) {
          bx.beginPath();
          bx.moveTo(p[0], p[1]);
          bx.quadraticCurveTo(q[0], q[1], r[0], r[1]);
          bx.stroke();
        }
      }
      for (const s of stones) {
        bx.fillStyle = s.t === 'moss' ? '#6f9a56' : s.t === 'start' ? '#b3473d' : '#9a9ea6';
        bx.beginPath();
        bx.arc(s.x, s.y, 9, 0, Math.PI * 2);
        bx.fill();
      }
      baseDone = true;
    }
    function drawShadows() {
      // dark where the grid says shadow, a warm wash where it's lit
      shadowLayer = document.createElement('canvas');
      shadowLayer.width = GW;
      shadowLayer.height = GH;
      const sx = shadowLayer.getContext('2d');
      const data = sx.createImageData(GW, GH);
      for (let k = 0; k < GW * GH; k++) {
        const lit = grid[k];
        data.data.set(lit ? [255, 205, 120, 70] : [4, 8, 18, 175], k * 4);
      }
      sx.putImageData(data, 0, 0);
    }

    // dragging: the child follows the finger; touching light during "move" stops it there
    let drag = null;
    const screenPt = (e) => {
      const r = cv.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * LW, ((e.clientY - r.top) / r.height) * LH];
    };
    const toBoard = (e) => fromScreen(...screenPt(e));
    const canMove = () => st && (st.phase === 'hide' || st.phase === 'move');
    cv.addEventListener('pointerdown', (e) => {
      if (!canMove() || !grid) return;
      const [x, y] = toBoard(e);
      const [px, py] = screenPt(e);
      let best = null, bd = 34;
      st.kids.forEach((k) => {
        if (k.frozen || k.x == null) return;
        const [kx, ky] = toScreen(k.x, k.y);
        const d = Math.hypot(kx - px, ky - 10 - py);
        if (d < bd) (bd = d), (best = k);
      });
      if (!best) return;
      drag = { k: best, path: [], stopped: false, ox: best.x - x, oy: best.y - y };
      cv.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drag || drag.stopped) return;
      const [x0, y0] = toBoard(e);
      const x = Math.max(8, Math.min(W - 8, x0 + drag.ox)), y = Math.max(8, Math.min(H - 8, y0 + drag.oy));
      const k = drag.k;
      // walk in small steps so we notice the first bit of light
      const n = Math.max(1, Math.ceil(Math.hypot(x - k.x, y - k.y) / 4));
      const sx = k.x, sy = k.y;
      for (let t = 1; t <= n; t++) {
        const px = sx + ((x - sx) * t) / n, py = sy + ((y - sy) * t) / n;
        if (childLit(grid, px, py)) {
          drag.stopped = true;
          if (st.phase === 'move') {
            k.x = px;
            k.y = py;
            k.frozen = true; // the TV will confirm
            drag.path.push([px, py]);
          }
          flash(st.phase === 'move' ? 'Frozen! That was the light.' : 'Stay in the dark while hiding.');
          finish();
          return;
        }
        k.x = px;
        k.y = py;
      }
      const last = drag.path[drag.path.length - 1];
      if (!last || Math.hypot(last[0] - k.x, last[1] - k.y) > 5) drag.path.push([k.x, k.y]);
      draw();
    });
    const finish = () => {
      if (!drag) return;
      const { k, path } = drag;
      if (path.length) room.send({ type: 'move', kid: k.i, path });
      drag = null;
      draw();
    };
    cv.addEventListener('pointerup', finish);
    cv.addEventListener('pointercancel', finish);
    let flashTimer = null;
    function flash(t) {
      const m = root.querySelector('#msg');
      m.textContent = t;
      m.classList.add('alert');
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        m.classList.remove('alert');
        refresh();
      }, 1800);
    }

    function draw() {
      if (!baseDone) drawBase();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.save();
      if (tall) {
        ctx.translate(H, 0);
        ctx.rotate(Math.PI / 2);
      }
      ctx.drawImage(base, 0, 0, W, H);
      if (grid) {
        if (!shadowLayer) drawShadows();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(shadowLayer, 0, 0, GW * CELL, GH * CELL);
      }
      for (const h of hides) {
        const s = h.r * 2.3;
        if (img[h.t]?.complete) ctx.drawImage(img[h.t], h.x - s / 2, h.y - s / 2, s, s);
      }
      ctx.restore();
      // figures stay upright whichever way the map is turned
      if (st) {
        const [lx, ly] = toScreen(stones[st.at].x, stones[st.at].y);
        if (img.lantern.complete) ctx.drawImage(img.lantern, lx - 18, ly - 36, 36, 40);
        for (const k of st.kids) {
          if (k.x == null) continue;
          const [x, y] = toScreen(k.x, k.y);
          const im = img[`child-${k.c}${k.frozen ? '-frozen' : ''}`];
          const sz = 32;
          if (drag?.k === k) {
            ctx.fillStyle = 'rgba(255,255,255,.18)';
            ctx.beginPath();
            ctx.arc(x, y - 10, 26, 0, Math.PI * 2);
            ctx.fill();
          }
          if (im?.complete) ctx.drawImage(im, x - sz / 2, y - sz * 1.05, sz, sz * 1.2);
        }
      }
    }

    refresh = () => {
      root.querySelector('#status').innerHTML = statusLine();
      if (!st) return draw();
      if (!root.querySelector('#msg').classList.contains('alert')) root.querySelector('#msg').textContent = phaseText(st) || st.message;
      const done = root.querySelector('#done');
      done.textContent = st.phase === 'hide' ? 'We’re hidden' : 'Done moving';
      done.style.visibility = st.phase === 'hide' || st.phase === 'move' ? 'visible' : 'hidden';
      // keep the child we're dragging where the finger is
      if (drag) {
        const mine = st.kids.find((k) => k.i === drag.k.i);
        if (mine) Object.assign(mine, { x: drag.k.x, y: drag.k.y, frozen: drag.k.frozen }), (drag.k = mine);
      }
      draw();
    };
    layout();
  }

  render();
}

export { CHILD_R };
