// Phones and the TV talk directly over WebRTC with PeerJS (same setup as the family
// game night repo). PeerJS's free cloud server only introduces them to each other.
import BasePeer from 'peerjs';

const PREFIX = 'fam-cotn-';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, so codes are easy to read

// Optional: your own PeerJS server (VITE_PEER_HOST / _PORT / _PATH / _SECURE in a .env file).
const env = import.meta.env;
const serverOptions = env.VITE_PEER_HOST
  ? { host: env.VITE_PEER_HOST, port: Number(env.VITE_PEER_PORT) || 9000, path: env.VITE_PEER_PATH || '/', secure: env.VITE_PEER_SECURE === 'true' }
  : {};

// Optional relay (TURN) servers for networks that block direct connections:
// set VITE_TURN_CREDENTIALS_URL (e.g. in Netlify's environment variables).
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
let iceServers = STUN;
let loading = null;
export function loadRelay() {
  const url = env.VITE_TURN_CREDENTIALS_URL;
  if (!url) return Promise.resolve();
  loading ??= fetch(url)
    .then((r) => (r.ok ? r.json() : []))
    .then((servers) => {
      if (Array.isArray(servers) && servers.length) iceServers = [...STUN, ...servers];
    })
    .catch(() => {});
  return loading;
}

export class Peer extends BasePeer {
  constructor(id) {
    super(id ?? undefined, { ...serverOptions, config: { iceServers } });
  }
}

export const peerIdFor = (code) => PREFIX + code.toLowerCase();
export const PING_MS = 4000;
export const STALE_MS = 15000;
const CONNECT_MS = 12000; // a phone gives up on one attempt after this and tries again

export function deviceId() {
  try {
    let id = localStorage.getItem('cotn-device');
    if (!id) localStorage.setItem('cotn-device', (id = Math.random().toString(36).slice(2) + Date.now().toString(36)));
    return id;
  } catch {
    return 'x' + Math.random().toString(36).slice(2);
  }
}

export function newRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  return code;
}

// Addresses phones can use. When running locally, phones need this computer's Wi-Fi address.
export function joinUrl(code) {
  const { protocol, hostname, port, origin } = window.location;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  // eslint-disable-next-line no-undef
  const lan = typeof __LAN_HOSTS__ !== 'undefined' ? __LAN_HOSTS__ : [];
  const base = local && lan.length ? `${protocol}//${lan[0]}${port ? `:${port}` : ''}` : origin;
  return `${base}/?room=${code}`;
}

// ---------------- TV side ----------------
// startHost({ onChange, onMessage, snapshot, keepCode }) — snapshot(phone) builds what one phone should see.
// keepCode: a game is being resumed, so hold out for the same room code much longer before taking a new one.
export function startHost({ onChange, onMessage, snapshot, keepCode = false }) {
  const phones = new Map(); // connectionId -> { conn, id, name, role, device, seen }
  let peer = null;
  let code = null;
  let status = 'connecting';
  let error = null;

  const list = () => [...phones.values()].map(({ id, name, role, device }) => ({ id, name, role, device }));
  const changed = () => onChange?.({ status, code, error, phones: list() });
  const send = (p) => p.conn.open && p.conn.send(snapshot(p));
  const drop = (id) => {
    const p = phones.get(id);
    if (!p) return;
    phones.delete(id);
    try {
      p.conn.close();
    } catch {
      /* already gone */
    }
    changed();
  };

  function handle(id, msg) {
    const p = phones.get(id);
    if (!p || !msg || typeof msg !== 'object') return;
    p.seen = Date.now();
    if (msg.type === 'ping') return p.conn.open && p.conn.send({ type: 'pong' });
    if (msg.type === 'hello') {
      // the same browser again (refresh, retry): the new connection replaces the old one
      p.device = typeof msg.device === 'string' ? msg.device.slice(0, 40) : null;
      if (p.device)
        phones.forEach((o, oid) => {
          if (oid !== id && o.device === p.device) {
            if (o.conn.open) o.conn.send({ type: 'replaced' });
            phones.delete(oid);
            setTimeout(() => o.conn.close(), 300);
          }
        });
      return changed();
    }
    if (msg.type === 'join') {
      p.name = typeof msg.name === 'string' ? msg.name.trim().slice(0, 16) : '';
      p.role = msg.role === 'seeker' || msg.role === 'children' ? msg.role : null;
      changed();
      return send(p);
    }
    onMessage?.(p, msg);
  }

  function connect(c, attempt) {
    code = c;
    status = 'connecting';
    changed();
    const pr = new Peer(peerIdFor(c));
    peer = pr;
    pr.on('open', () => {
      try {
        localStorage.setItem('cotn-room', c);
      } catch {
        /* private mode */
      }
      status = 'ready';
      changed();
    });
    pr.on('connection', (conn) => {
      const id = conn.connectionId;
      conn.on('open', () => {
        phones.set(id, { conn, id, name: '', role: null, seen: Date.now() });
        changed();
        send(phones.get(id));
      });
      conn.on('data', (m) => handle(id, m));
      const gone = () => phones.get(id)?.conn === conn && drop(id);
      conn.on('close', gone);
      conn.on('error', gone);
    });
    pr.on('disconnected', () => !pr.destroyed && pr.reconnect());
    pr.on('error', (err) => {
      if (peer !== pr) return;
      if (err.type === 'unavailable-id') {
        pr.destroy();
        peer = null;
        // right after a refresh the phone server may still think the old page has this code
        if (attempt < (keepCode ? 40 : 3)) setTimeout(() => peer === null && connect(c, attempt + 1), 2500);
        else connect(newRoomCode(), 0);
      } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(err.type)) {
        status = 'error';
        error = "Can't reach the phone server. Check this computer's internet connection.";
        changed();
      }
    });
  }

  setInterval(() => {
    const now = Date.now();
    phones.forEach((p, id) => {
      const pc = p.conn.peerConnection;
      const broken = pc && ['failed', 'closed'].includes(pc.connectionState ?? pc.iceConnectionState);
      if (broken || now - p.seen > STALE_MS) drop(id);
    });
  }, 3000);

  let saved = null;
  try {
    saved = localStorage.getItem('cotn-room');
  } catch {
    /* private mode */
  }
  loadRelay().then(() => connect(saved || newRoomCode(), 0));
  return { broadcast: () => phones.forEach(send), list };
}

// ---------------- phone side ----------------
// joinRoom(code, { onState, onStatus }) → { send(msg), setJoin({ name, role }) }
export function joinRoom(code, { onState, onStatus }) {
  let peer = null, conn = null, join = null, stopPing = null, retry = null, gone = false;
  const status = (s) => onStatus?.(s);

  function open() {
    clearTimeout(retry);
    stopPing?.();
    const old = peer;
    peer = conn = null; // so the old connection closing isn't mistaken for this one closing
    try {
      old?.destroy();
    } catch {
      /* ignore */
    }
    status('connecting');
    const p = (peer = new Peer());
    const again = () => peer === p && retryLater();
    retry = setTimeout(again, CONNECT_MS); // no answer at all: the TV may be mid-refresh
    p.on('open', () => {
      if (peer !== p) return;
      const c = (conn = p.connect(peerIdFor(code), { reliable: true }));
      c.on('open', () => {
        clearTimeout(retry);
        status('connected');
        let heard = Date.now();
        c.on('data', () => (heard = Date.now()));
        c.send({ type: 'hello', device: deviceId() });
        if (join) c.send({ type: 'join', ...join });
        const timer = setInterval(() => {
          if (!c.open) return;
          if (Date.now() - heard > STALE_MS) {
            clearInterval(timer);
            again();
          } else c.send({ type: 'ping' });
        }, PING_MS);
        stopPing = () => clearInterval(timer);
      });
      c.on('data', (m) => {
        if (m?.type === 'state') onState?.(m);
        else if (m?.type === 'replaced') {
          gone = true;
          status('replaced');
          p.destroy();
        }
      });
      c.on('close', again);
      c.on('error', again);
    });
    p.on('error', (e) => {
      if (peer !== p) return;
      status(e.type === 'peer-unavailable' ? 'no-room' : 'error');
      again();
    });
  }
  function retryLater() {
    if (gone) return;
    stopPing?.();
    clearTimeout(retry);
    retry = setTimeout(open, 2500);
    status('reconnecting');
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !gone && !conn?.open) open();
  });
  loadRelay().then(open);
  return {
    send: (m) => conn?.open && conn.send(m),
    setJoin(j) {
      join = j;
      if (conn?.open) conn.send({ type: 'join', ...j });
    },
  };
}
