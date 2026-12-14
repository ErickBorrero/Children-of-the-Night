// The phone controller: join as the Seeker or on the Children team.
import { W, H, stones, trails, hides, COLORS, CHILD_R } from './board.js';
import { unpackGrid, childLit, GW, GH, CELL } from './grid.js';
import { joinRoom } from './net.js';
import { reachableHides } from './paths.js';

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
      refresh = null;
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
  let grid = null, gridText = null, shadowLayer = null, redrawBase = null;
  const img = {};
  ['oak', 'pine', 'pine-small', 'stump', 'boulder', 'mushrooms', 'lantern', 'stone', 'stone-moss', 'stone-start', ...COLORS.flatMap((c) => [`child-${c}`, `child-${c}-frozen`])].forEach((k) => {
    const i = new Image();
    i.onload = () => {
      redrawBase?.();
      refresh?.();
    };
    i.src = `/art/${k}.svg`;
    img[k] = i;
  });

  // The children's map is 3D like the TV when the phone can do it; otherwise a flat map.
  function childrenScreen() {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (gl) children3D();
    else children2D();
  }

  function children3D() {
    root.innerHTML = `<main class="phone kids k3d">
      <header><b>Children</b> · ${esc(name)} ${switchBtn()}</header>
      <p class="status" id="status"></p>
      <p class="msg" id="msg"></p>
      <div class="mapbox map3d" id="mapbox"><p class="loading">Loading the forest…</p></div>
      <div class="controls">
        <div class="pickbox"><p class="pick-label" id="pickLabel"></p><div class="chips" id="chips"></div></div>
        <div class="dpad" aria-label="Move the child">
          <button data-d="up" aria-label="Up">▲</button>
          <button data-d="left" aria-label="Left">◀</button>
          <button data-d="right" aria-label="Right">▶</button>
          <button data-d="down" aria-label="Down">▼</button>
        </div>
      </div>
      <button class="main" id="done"></button>
      <p class="hint" id="hint">Move your child with the arrows, by dragging it, or by tapping a green-ringed hiding place to sneak there through the dark.</p>
    </main>`;
    bindSwitch();
    root.querySelector('#done').onclick = () => room.send({ type: 'done' });
    const box = root.querySelector('#mapbox');
    let map = null, shownGrid = null, flashTimer = null, paths = new Map(), pathsKey = '';
    const msgEl = () => root.querySelector('#msg');
    const flash = (t) => {
      msgEl().textContent = t;
      msgEl().classList.add('alert');
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => {
        msgEl()?.classList.remove('alert');
        refresh();
      }, 1800);
    };
    const canMove = () => st && (st.phase === 'hide' || st.phase === 'move');

    // which hiding places the selected child can reach without touching light
    function updateTrees() {
      if (!map) return;
      const sel = map.selected();
      const k = st?.kids.find((c) => c.i === sel);
      const key = [sel, st?.phase, gridText, st?.kids.map((c) => `${c.x | 0},${c.y | 0},${c.frozen}`).join(';')].join('|');
      if (key === pathsKey) return;
      pathsKey = key;
      paths = k && !k.frozen && canMove() && grid ? reachableHides(grid, k, st.kids.filter((c) => c.i !== sel && c.x != null)) : new Map();
      map.setValidTrees(new Set(paths.keys()));
    }

    // arrows: tap for one step, hold to keep walking
    let hold = null;
    const stopHold = () => {
      if (!hold) return;
      clearInterval(hold);
      hold = null;
      map?.endNudge();
    };
    root.querySelectorAll('.dpad button').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!map || !canMove()) return;
        stopHold();
        map.nudge(b.dataset.d);
        hold = setInterval(() => map.nudge(b.dataset.d), 90);
        b.setPointerCapture(e.pointerId);
      });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => b.addEventListener(ev, stopHold));
    });

    import('./phonemap.js').then(({ createMap3D }) => {
      if (screen !== 'children') return;
      box.innerHTML = '';
      map = createMap3D(box, {
        canDrag: canMove,
        litAt: (x, y) => !!grid && childLit(grid, x, y),
        onMove: (kid, path) => room.send({ type: 'move', kid, path }),
        onFlash: flash,
        onSelect: () => {
          drawChips();
          updateTrees();
        },
        onTree(id) {
          if (!canMove()) return;
          const path = paths.get(id);
          if (path) map.sendPath(map.selected(), path);
          else flash('No dark path to that hiding place for this child.');
        },
      });
      window.__cotnMap = map;
      refresh();
    });

    // While setting up, each phone picks its own child; after that the chips only show
    // the children this phone controls (more than one if there are more children than phones).
    function drawChips() {
      const chips = root.querySelector('#chips');
      const label = root.querySelector('#pickLabel');
      if (!st) return;
      if (st.canPick && st.team?.length) {
        const mine = st.team.find((t) => t.mine);
        label.textContent = mine ? `You’re the ${mine.c} child. Tap another to switch.` : 'Pick your child:';
        chips.innerHTML = st.team
          .map((t) => `<button class="chip pick ${t.mine ? 'on' : ''}" data-pick="${t.i}" ${t.by && !t.mine ? 'disabled' : ''} aria-label="${t.c}${t.by ? `, taken by ${esc(t.by)}` : ''}">
            <img src="/art/child-${t.c}.svg" alt=""><small>${t.mine ? 'You' : t.by ? esc(t.by) : ''}</small></button>`)
          .join('');
        chips.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => room.send({ type: 'pick', i: +b.dataset.pick })));
        return;
      }
      const mine = (st.kids || []).filter((k) => k.mine).sort((a, b) => a.spare - b.spare);
      const sel = map?.selected();
      const own = mine.filter((k) => !k.spare).length;
      label.textContent = !mine.length
        ? 'No child for you this game.'
        : mine.length === own
          ? 'Your child:'
          : own
            ? 'Your child, plus the extras anyone can move:'
            : 'Extras anyone on the team can move:';
      chips.innerHTML = mine
        .map((k) => `<button class="chip ${k.i === sel ? 'on' : ''}" data-i="${k.i}" aria-label="${k.c}${k.frozen ? ' (frozen)' : ''}">
          <img src="/art/child-${k.c}${k.frozen ? '-frozen' : ''}.svg" alt=""><small>${k.frozen ? 'Frozen' : k.spare ? 'Extra' : ''}</small></button>`)
        .join('');
      chips.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => map?.select(+b.dataset.i)));
    }

    refresh = () => {
      root.querySelector('#status').innerHTML = statusLine();
      if (!st) return;
      if (!msgEl().classList.contains('alert')) msgEl().textContent = phaseText(st) || st.message;
      const done = root.querySelector('#done');
      done.textContent = st.phase === 'hide' ? 'We’re hidden' : 'Done moving';
      done.style.visibility = canMove() ? 'visible' : 'hidden';
      root.querySelector('.dpad').classList.toggle('off', !canMove());
      if (!map) return;
      if (grid && grid !== shownGrid) map.setGrid((shownGrid = grid));
      map.setState(st);
      drawChips();
      updateTrees();
    };
  }

  function children2D() {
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
    redrawBase = () => (baseDone = false);
    // the forest floor, trails, stones and hiding places (redrawn once the art has loaded)
    function drawBase() {
      let seed = 11;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const g = bx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 560);
      g.addColorStop(0, '#355b42');
      g.addColorStop(1, '#22392b');
      bx.fillStyle = g;
      bx.fillRect(0, 0, W, H);
      for (let i = 0; i < 1400; i++) {
        bx.fillStyle = rnd() < 0.55 ? 'rgba(140,190,120,.16)' : 'rgba(8,20,12,.22)';
        bx.beginPath();
        bx.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 2.6, 0, Math.PI * 2);
        bx.fill();
      }
      bx.lineCap = 'round';
      for (const [w, c] of [[34, 'rgba(30,24,16,.45)'], [26, '#6b5639'], [12, 'rgba(160,135,95,.35)']]) {
        bx.strokeStyle = c;
        bx.lineWidth = w;
        for (const [p, q, r] of trails) {
          bx.beginPath();
          bx.moveTo(p[0], p[1]);
          bx.quadraticCurveTo(q[0], q[1], r[0], r[1]);
          bx.stroke();
        }
      }
      for (const st of stones) {
        const im = img[st.t === 'moss' ? 'stone-moss' : st.t === 'start' ? 'stone-start' : 'stone'];
        if (!im?.complete) continue;
        bx.save();
        bx.translate(st.x, st.y);
        bx.rotate(((st.x * 7 + st.y) % 6) - 3);
        bx.drawImage(im, -12, -12, 24, 24);
        bx.restore();
      }
      for (const h of hides) {
        const sz = h.r * 2.3;
        if (img[h.t]?.complete) bx.drawImage(img[h.t], h.x - sz / 2, h.y - sz / 2, sz, sz);
      }
      baseDone = true;
    }
    // the dark, with soft-edged holes where the lantern's light reaches, and a warm glow there
    function drawShadows() {
      const mask = document.createElement('canvas');
      mask.width = GW;
      mask.height = GH;
      const mx = mask.getContext('2d');
      const data = mx.createImageData(GW, GH);
      for (let k = 0; k < GW * GH; k++) if (grid[k]) data.data.set([255, 196, 110, 255], k * 4);
      mx.putImageData(data, 0, 0);
      shadowLayer = document.createElement('canvas');
      shadowLayer.width = W * dpr;
      shadowLayer.height = H * dpr;
      const sx = shadowLayer.getContext('2d');
      sx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sx.imageSmoothingQuality = 'high';
      sx.fillStyle = 'rgba(4,9,22,.58)';
      sx.fillRect(0, 0, W, H);
      sx.filter = 'blur(3px)';
      sx.globalCompositeOperation = 'destination-out';
      sx.drawImage(mask, 0, 0, GW * CELL, GH * CELL);
      sx.globalCompositeOperation = 'source-over';
      sx.globalAlpha = 0.32;
      sx.drawImage(mask, 0, 0, GW * CELL, GH * CELL);
      sx.filter = 'none';
      sx.globalAlpha = 1;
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
        if (k.frozen || k.x == null || !k.mine) return;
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
        ctx.drawImage(shadowLayer, 0, 0, W, H);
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
