// The TV: the 3D forest, the lobby with the join code, and the one true game.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import QRCode from 'qrcode';
import { stones, hides, wx, wz, COLORS, ways, strayRays, lightFor, LIGHT_LEVELS } from './board.js';
import { buildForest, makeChild, makeLantern, packGrid } from './world.js';
import { createGame, MIN_CHILDREN, MAX_CHILDREN } from './rules.js';
import { startHost, joinUrl } from './net.js';
import { play, unlockSound, isMuted, setMuted, setPlaying } from './sound.js';

const STEP_MS = 520;
const SAVE_KEY = 'cotn-game';
const SAVE_HOURS = 12; // an older game is left behind, and the TV opens on the setup menu
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function startTV(root) {
  root.innerHTML = `
  <div id="stage"></div>
  <div class="hud top">
    <div class="brand"><h1>Children of the Night</h1><span id="turn"></span></div>
    <div id="room" class="card room"></div>
  </div>
  <div class="hud bottom">
    <div class="die" id="die" aria-live="polite"></div>
    <div class="msg" id="msg" aria-live="polite"></div>
    <div class="ways" id="ways"></div>
    <button id="rollBtn" class="main">Roll</button>
    <div class="cams">
      <button data-cam="table" class="on">Table</button><button data-cam="top">Overhead</button><button data-cam="low">Low</button><button id="mute"></button><button id="fresh"></button>
    </div>
  </div>
  <div id="panel" class="panel"></div>`;

  // ---------- 3D ----------
  const stage = $('stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05080f);
  scene.fog = new THREE.Fog(0x05080f, 18, 36);
  const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 100);
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 4;
  controls.maxDistance = 28;
  scene.add(new THREE.HemisphereLight(0x4a5a8a, 0x0b120c, 0.7));
  const { root: forest, blockers } = buildForest();
  scene.add(forest);
  const lantern = makeLantern();
  scene.add(lantern);
  const kidMeshes = COLORS.map((c) => {
    const m = makeChild(c);
    m.visible = false;
    scene.add(m);
    return m;
  });
  // numbered rings on the stones the lantern could go to
  const markers = [1, 2, 3, 4].map((n) => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffc861 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    g.add(ring);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const x = cv.getContext('2d');
    x.fillStyle = '#ffc861';
    x.beginPath();
    x.arc(64, 64, 56, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#1a1206';
    x.font = 'bold 80px Nunito, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(String(n), 64, 70);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
    sprite.scale.set(0.42, 0.42, 1);
    sprite.position.y = 0.55;
    g.add(sprite);
    g.userData.ring = ring;
    g.visible = false;
    scene.add(g);
    return g;
  });

  const VIEWS = { table: [[0, 10.5, 12.4], [0, 0, 0.7]], top: [[0, 17.5, 0.01], [0, 0, 0]], low: [[-6.5, 1.9, 6.8], [0, 0, 0]] };
  function setView(k) {
    cam.position.set(...VIEWS[k][0]);
    controls.target.set(...VIEWS[k][1]);
    controls.update();
    document.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('on', b.dataset.cam === k));
  }
  document.querySelectorAll('[data-cam]').forEach((b) => (b.onclick = () => setView(b.dataset.cam)));
  setView('table');
  const fit = () => {
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    cam.aspect = stage.clientWidth / stage.clientHeight;
    cam.updateProjectionMatrix();
  };
  new ResizeObserver(fit).observe(stage);
  fit();

  // ---------- game + phones ----------
  const game = createGame(blockers);
  const g = game.g;
  // the lobby's brightness slider, remembered on this computer
  try {
    const saved = +localStorage.getItem('cotn-light');
    if (saved) game.setLight(saved);
  } catch {
    /* private mode */
  }
  // ...and the game itself, so a refresh carries on where it left off
  let lastRoll = null;
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (saved && Date.now() - saved.time < SAVE_HOURS * 3600e3 && game.load(saved.game)) lastRoll = saved.lastRoll ?? null;
  } catch {
    /* private mode, or an unreadable save */
  }
  const saveGame = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ time: Date.now(), lastRoll, game: game.save() }));
    } catch {
      /* private mode */
    }
  };
  const playing = () => g.phase !== 'lobby' && g.phase !== 'over';
  lantern.userData.setLight(lightFor(g.lightLevel));
  const lightName = (l) => (l <= 2 ? 'Very dim' : l <= 4 ? 'Dim' : l <= 6 ? 'Medium' : l <= 8 ? 'Bright' : 'Very bright') + (l === LIGHT_LEVELS.start ? ' (suggested)' : '');
  const lightRow = () => `<div class="row light"><label for="light">Lantern</label>
      <input type="range" id="light" min="${LIGHT_LEVELS.min}" max="${LIGHT_LEVELS.max}" step="1" value="${g.lightLevel}">
      <b id="lightName">${lightName(g.lightLevel)}</b></div>`;
  function bindLight(panel) {
    const input = panel.querySelector('#light');
    if (!input) return;
    input.oninput = () => {
      if (!game.setLight(+input.value)) return;
      lantern.userData.setLight(lightFor(g.lightLevel));
      panel.querySelector('#lightName').textContent = lightName(g.lightLevel);
      try {
        localStorage.setItem('cotn-light', String(g.lightLevel));
      } catch {
        /* private mode */
      }
      host.broadcast();
    };
  }
  let net = { status: 'connecting', code: null, phones: [] };
  let packed = { at: -1, text: '' };
  const gridText = () => {
    if (packed.at !== g.at) packed = { at: g.at, text: packGrid(g.grid) };
    return packed.text;
  };
  const waysNow = () => {
    const c = game.choices();
    return c ? ways(g.at, c) : null;
  };
  const snapshot = (p) => {
    const all = g.phase === 'over' || p.role === 'children';
    return {
      type: 'state',
      phase: g.phase,
      message: g.message,
      count: g.count,
      at: g.at,
      ways: waysNow(),
      pick: g.pick,
      fork: !!g.fork,
      roll: g.roll?.value ?? lastRoll,
      walking: g.walking,
      winner: g.winner,
      turn: g.turn,
      light: g.lightLevel,
      kids: g.kids.map((k, i) => ({
        ...(all || k.frozen ? { i, c: k.c, frozen: k.frozen, x: k.x, y: k.y } : { i, c: k.c, frozen: false }),
        // mine = this phone may move it: its own pick, or a shared extra nobody picked
        mine: p.role === 'children' && (g.owners[i] ? g.owners[i].dev === p.device : true),
        spare: !g.owners[i],
      })),
      // who picked which child (shown on the children's phones while picking)
      team: COLORS.slice(0, g.count).map((c, i) => {
        const dev = Object.keys(g.picks).find((d) => g.picks[d] === i);
        return { i, c, by: dev ? nameOf(dev) : null, mine: !!p.device && dev === p.device };
      }),
      canPick: p.role === 'children' && (g.phase === 'lobby' || g.phase === 'hide' || g.phase === 'over'),
      grid: p.role === 'children' ? gridText() : null,
      you: { name: p.name, role: p.role },
      players: net.phones.map(({ name, role }) => ({ name, role })),
    };
  };
  const nameOf = (dev) => net.phones.find((x) => x.device === dev)?.name || 'a phone';
  const childPhones = () => net.phones.filter((x) => x.role === 'children' && x.device).map((x) => x.device);
  const host = startHost({
    snapshot,
    keepCode: playing(), // phones are coming back to this room
    onChange(s) {
      net = s;
      renderRoom();
      if (g.phase === 'lobby') renderPanel();
      host?.broadcast();
    },
    onMessage(p, m) {
      if (m.type === 'roll' && p.role === 'seeker') doRoll();
      else if (m.type === 'choose' && p.role === 'seeker') doChoose(m.id);
      else if (m.type === 'pick' && p.role === 'children') {
        if (game.pick(p.device, m.i | 0, childPhones())) update();
      } else if (m.type === 'move' && p.role === 'children' && game.controls(p.device, m.kid | 0)) {
        const before = frozenCount();
        const r = game.moveKid(m.kid | 0, m.path);
        if (r === 'frozen' || frozenCount() > before) play('freeze');
        if (r === 'woke') play('wake');
        update();
      } else if (m.type === 'done' && p.role === 'children') {
        if (game.doneHiding()) {
          play('hidden');
          update();
        }
      }
    },
  });
  const frozenCount = () => g.kids.filter((k) => k.frozen).length;

  // ---------- turns ----------
  let walkTimer = null;
  function doRoll() {
    if (!game.roll()) return;
    lastRoll = g.roll.value;
    play('roll');
    update();
    clearTimeout(walkTimer);
    walkTimer = setTimeout(walk, 700);
  }
  function walk() {
    const before = frozenCount();
    const r = game.step();
    if (r === 'moved' || r === 'done') play('step');
    if (frozenCount() > before) play('freeze');
    if (r === 'fork') play('fork');
    if (r === 'moved') walkTimer = setTimeout(walk, STEP_MS);
    if (r === 'again') walkTimer = setTimeout(() => doRoll(), 1300);
    update();
  }
  function doChoose(id) {
    const wasFork = !!g.fork;
    if (!game.choose(id)) return;
    if (wasFork) {
      play('step');
      clearTimeout(walkTimer);
      walkTimer = setTimeout(walk, STEP_MS);
    }
    update();
  }
  function newGame(n) {
    unlockSound();
    clearTimeout(walkTimer);
    lastRoll = null;
    game.newGame(n, childPhones());
    play('start');
    update();
  }
  function startOver() {
    clearTimeout(walkTimer);
    lastRoll = null;
    game.reset();
    update();
  }
  // After a refresh: if the lantern was mid-walk, or owed the extra roll for a 1, set it going again.
  // (At a fork it just waits for the Seeker, as usual.)
  function resumeWalk() {
    if (g.phase !== 'seek' || g.fork) return;
    if (g.walking) walkTimer = setTimeout(walk, 1500);
    else if (g.roll?.bonusFrom === g.turn) walkTimer = setTimeout(doRoll, 1500);
  }

  // ---------- HUD ----------
  const muteBtn = $('mute');
  const showMute = () => (muteBtn.textContent = isMuted() ? 'Sound off' : 'Sound on');
  const toggleMute = () => {
    setMuted(!isMuted());
    unlockSound();
    showMute();
  };
  muteBtn.onclick = toggleMute;
  showMute();
  // "Start over" needs a second tap during a game, so a stray click can't end it
  const freshBtn = $('fresh');
  let sure = null;
  const showFresh = () => {
    freshBtn.hidden = g.phase === 'lobby';
    freshBtn.textContent = sure ? 'Tap again to start over' : 'Start over';
    freshBtn.classList.toggle('on', !!sure);
  };
  const unsure = () => {
    clearTimeout(sure);
    sure = null;
    showFresh();
  };
  freshBtn.onclick = () => {
    if (playing() && !sure) {
      sure = setTimeout(unsure, 4000);
      return showFresh();
    }
    unsure();
    startOver();
  };
  $('rollBtn').onclick = () => {
    unlockSound();
    doRoll();
  };
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,select,textarea')) return;
    if (e.key === 'r' || e.key === 'R') doRoll();
    if (e.key === 'm' || e.key === 'M') toggleMute();
    const w = waysNow()?.find((x) => String(x.n) === e.key);
    if (w) doChoose(w.id);
  });

  function renderRoom() {
    const url = net.code ? joinUrl(net.code) : '';
    const seats = net.phones.filter((p) => p.role);
    const big = g.phase === 'lobby';
    $('room').className = 'card room' + (big ? ' big' : '');
    $('room').innerHTML = net.status === 'error'
      ? `<p class="err">${esc(net.error)}</p>`
      : `<div class="code"><span>Room</span><b>${esc(net.code || '…')}</b></div>
         ${big ? `<canvas id="qr" width="150" height="150"></canvas><p class="url">${esc(url)}</p>` : ''}
         <ul class="who">${seats.map((p) => `<li class="${p.role}">${p.role === 'seeker' ? 'Seeker' : 'Children'}: ${esc(p.name || 'phone')}${p.role === 'children' && g.picks[p.device] != null ? ` · ${COLORS[g.picks[p.device]]}` : ''}</li>`).join('') || '<li class="none">No phones yet</li>'}</ul>`;
    if (big && net.code) QRCode.toCanvas($('qr'), url, { width: 150, margin: 1, color: { dark: '#0d1424', light: '#ece6d4' } }).catch(() => {});
  }

  function renderPanel() {
    const panel = $('panel');
    if (g.phase === 'lobby' || g.phase === 'over') {
      const seekers = net.phones.filter((p) => p.role === 'seeker').length;
      const kids = net.phones.filter((p) => p.role === 'children').length;
      const n = g.count;
      panel.className = 'panel show';
      const html = g.phase === 'over'
        ? `<h2>${g.winner === 'children' ? 'The children win!' : 'The Seeker wins!'}</h2>
           <p>${esc(g.message)}</p>
           ${lightRow()}
           <div class="row"><button class="main" id="again">Play again</button></div>`
        : `<h2>How to play</h2>
           <ol>
             <li>Scan the code. One phone is the <b>Seeker</b>; everyone else joins the <b>Children</b> team.</li>
             <li>The children hide in the shadows. The TV never shows where they are.</li>
             <li>The Seeker rolls and the lantern walks the trails. Any child touched by its light freezes.</li>
             <li>Children win by all meeting under one hiding place. The Seeker wins by freezing them all.</li>
           </ol>
           <div class="row"><span>Children</span>
             ${Array.from({ length: MAX_CHILDREN - MIN_CHILDREN + 1 }, (_, i) => i + MIN_CHILDREN).map((k) => `<button class="num ${k === n ? 'on' : ''}" data-n="${k}">${k}</button>`).join('')}
           </div>
           ${lightRow()}
           <p class="note">${seekers ? '' : 'No Seeker phone yet: the Roll button and keys 1–4 on this computer work too. '}${kids ? '' : 'The children need at least one phone to move.'}</p>
           <div class="row"><button class="main" id="start">Start game</button></div>`;
      if (panel.dataset.html === html) return;
      if (document.activeElement?.id === 'light' && panel.contains(document.activeElement) && panel.dataset.phase === g.phase) return;
      panel.dataset.html = html;
      panel.dataset.phase = g.phase;
      panel.innerHTML = html;
      bindLight(panel);
      panel.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => {
        g.count = +b.dataset.n;
        saveGame();
        renderPanel();
      }));
      const go = panel.querySelector('#start') || panel.querySelector('#again');
      go.onclick = () => newGame(g.count);
    } else {
      panel.className = 'panel';
      panel.dataset.html = '';
    }
  }

  let wasOver = g.phase === 'over'; // a win from before a refresh was already announced
  function update() {
    saveGame();
    // someone just won, on either side's move
    if (g.phase === 'over' && !wasOver) play(g.winner === 'children' ? 'childrenWin' : 'seekerWin');
    wasOver = g.phase === 'over';
    setPlaying(playing());
    showFresh();
    // HUD
    $('msg').textContent = g.message;
    $('turn').textContent = g.turn ? `Turn ${g.turn} · ${frozenCount()} of ${g.kids.length} frozen` : '';
    $('die').textContent = lastRoll ?? '';
    $('die').style.visibility = lastRoll && g.phase !== 'lobby' ? 'visible' : 'hidden';
    const w = waysNow();
    $('ways').innerHTML = w
      ? w.map((x) => `<button class="way ${x.id === g.pick ? 'on' : ''}" data-id="${x.id}"><i style="transform:rotate(${x.deg}deg)">↑</i>${x.n}</button>`).join('')
      : '';
    $('ways').querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => doChoose(+b.dataset.id)));
    $('rollBtn').disabled = g.phase !== 'seek' || g.walking || !!g.fork;
    // 3D: children the Seeker shouldn't see are not drawn at all (and cast no shadows)
    g.kids.forEach((k, i) => {
      const m = kidMeshes[i];
      m.visible = g.phase === 'over' || k.frozen;
      m.position.set(wx(k.x), 0.005, wz(k.y));
      m.userData.setFrozen(k.frozen);
    });
    for (let i = g.kids.length; i < kidMeshes.length; i++) kidMeshes[i].visible = false;
    markers.forEach((m, i) => {
      const x = w?.[i];
      m.visible = !!x;
      if (!x) return;
      const s = stones[x.id];
      m.position.set(wx(s.x), 0, wz(s.y));
      m.userData.ring.material.color.set(x.id === g.pick ? 0xffffff : 0xffc861);
    });
    renderRoom();
    renderPanel();
    host.broadcast();
  }

  // ---------- animation ----------
  const target = new THREE.Vector3();
  let raysAt = -1;
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const s = stones[g.at];
    target.set(wx(s.x), 0, wz(s.y));
    lantern.position.lerp(target, 1 - Math.exp(-dt * 9));
    if (raysAt !== g.at) lantern.userData.setRays(strayRays((raysAt = g.at)));
    lantern.userData.light.intensity = lantern.userData.base * (1 + Math.sin(now / 90) * 0.035 + Math.sin(now / 37) * 0.02);
    markers.forEach((m) => m.visible && (m.userData.ring.scale.setScalar(1 + Math.sin(now / 200) * 0.08)));
    controls.update();
    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  }
  const s0 = stones[g.at];
  lantern.position.set(wx(s0.x), 0, wz(s0.y));
  requestAnimationFrame(frame);
  update();
  resumeWalk();
  // browsers keep the menu music silent until the first click or key press
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, unlockSound, { once: true });
  // for testing in a browser console
  window.__cotn = { game, update, doRoll, doChoose, newGame, startOver, lanternXY: () => [stones[g.at].x, stones[g.at].y], hides };
}
