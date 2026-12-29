import { mountPs1ThirdPersonPoc } from './ps1ThirdPersonPoc.js';
import { POC_CAST } from './castManifest.js';

const params = new URLSearchParams(window.location.search);
const ADMIN_STORAGE_KEY = 'cotn_poc_admin_override';
const pocEnabled = params.get('poc') === '1' || window.location.hash === '#poc';
const adminRequested =
  params.get('admin') === '1' ||
  params.get('localPlay') === '1' ||
  window.localStorage.getItem(ADMIN_STORAGE_KEY) === '1';

export function maybeMountPoc() {
  if (!pocEnabled) return false;

  document.title = 'POC — PS1 Third-Person Cast';
  document.body.style.margin = '0';
  document.body.style.overflow = 'hidden';
  document.body.style.background = '#12191c';

  const root = document.createElement('div');
  root.id = 'poc-root';
  root.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:9999;';
  document.body.appendChild(root);

  const hud = document.createElement('div');
  hud.style.cssText = [
    'position:fixed;top:12px;left:12px;z-index:10000;',
    'background:rgba(12,18,20,0.88);color:#e7e2c8;border:1px solid rgba(157,179,122,0.5);',
    'padding:10px 12px;font:12px/1.4 monospace;border-radius:4px;max-width:410px;',
  ].join('');

  const exitHref = (() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('poc');
    url.searchParams.delete('admin');
    url.searchParams.delete('localPlay');
    if (url.hash === '#poc') url.hash = '';
    return url.toString();
  })();

  const titleEl = document.createElement('div');
  titleEl.style.cssText = 'font-weight:bold;margin-bottom:4px;display:flex;justify-content:space-between;gap:8px;';
  titleEl.innerHTML = '<span>PS1 Third-Person Cast POC</span><span style="color:#9be564;font-size:11px;">LOCAL PLAY</span>';

  const activeEl = document.createElement('div');
  activeEl.style.cssText = 'margin-bottom:6px;padding:6px;background:rgba(255,255,255,0.04);border-radius:3px;';

  const controlsEl = document.createElement('div');
  controlsEl.textContent = 'WASD/Arrows: move · Space: step · C: cam mode · R: reset · 1-6: cast';

  const switcherEl = document.createElement('div');
  switcherEl.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin-top:8px;';

  const adminBarEl = document.createElement('div');
  adminBarEl.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin-top:8px;padding-top:8px;border-top:1px solid rgba(231,226,200,0.18);';

  const makeBtn = (label, onClick) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText = [
      'cursor:pointer;font:11px monospace;padding:3px 7px;border-radius:3px;',
      'border:1px solid rgba(231,226,200,0.35);background:#1b2528;color:#e7e2c8;',
    ].join('');
    btn.addEventListener('click', onClick);
    return btn;
  };

  let pocApi = null;

  const camBtn = makeBtn('Cam: Follow', () => {
    const next = pocApi?.getState().cameraMode === 'spectator' ? 'follow' : 'spectator';
    pocApi?.setCameraMode(next);
  });
  const stepBtn = makeBtn('Step +1.5', () => pocApi?.stepCharacter(0, 1.5));
  const resetCamBtn = makeBtn('Reset Cam', () => pocApi?.resetCamera());
  const respawnBtn = makeBtn('Respawn All', () => pocApi?.respawnAll());

  const adminToggleBtn = makeBtn('', () => {
    const current = window.localStorage.getItem(ADMIN_STORAGE_KEY) === '1';
    if (current) {
      window.localStorage.removeItem(ADMIN_STORAGE_KEY);
    } else {
      window.localStorage.setItem(ADMIN_STORAGE_KEY, '1');
    }
    syncAdminBadge();
  });

  const syncAdminBadge = () => {
    const persisted = window.localStorage.getItem(ADMIN_STORAGE_KEY) === '1';
    adminToggleBtn.textContent = persisted ? 'Admin Override: ON' : 'Admin Override: OFF';
    adminToggleBtn.style.borderColor = persisted ? '#9be564' : 'rgba(231,226,200,0.35)';
  };
  syncAdminBadge();

  adminBarEl.append(camBtn, stepBtn, resetCamBtn, respawnBtn, adminToggleBtn);

  const exitWrap = document.createElement('div');
  exitWrap.style.cssText = 'margin-top:8px;';
  const exitLink = document.createElement('a');
  exitLink.href = exitHref;
  exitLink.style.color = '#9be564';
  exitLink.textContent = 'Exit POC';
  exitWrap.appendChild(exitLink);

  hud.append(titleEl, activeEl, controlsEl, switcherEl, adminBarEl, exitWrap);
  document.body.appendChild(hud);

  const buttons = POC_CAST.map((character, idx) => {
    const btn = makeBtn(`${idx + 1}: ${character.name}`, () => pocApi?.setActiveIndex(idx));
    switcherEl.appendChild(btn);
    return btn;
  });

  const renderState = (state) => {
    const { activeIndex: idx, character, cameraMode } = state;
    activeEl.innerHTML = `
      <div><strong>[${idx + 1}/${POC_CAST.length}] ${character.name}</strong> <span style="opacity:0.7;">(${character.id})</span></div>
      <div style="opacity:0.85;">${character.mask} · ${character.cloak}</div>
      <div style="opacity:0.7;font-size:11px;word-break:break-all;">${character.file}</div>
    `;
    camBtn.textContent = `Cam: ${cameraMode === 'spectator' ? 'Spectator' : 'Follow'}`;
    buttons.forEach((btn, i) => {
      const isSelected = i === idx;
      btn.style.background = isSelected ? '#364a3e' : '#1b2528';
      btn.style.borderColor = isSelected ? '#9be564' : 'rgba(231,226,200,0.35)';
    });
  };

  pocApi = mountPs1ThirdPersonPoc(root, {
    onStateChange: renderState,
  });

  if (adminRequested) {
    window.localStorage.setItem(ADMIN_STORAGE_KEY, '1');
    syncAdminBadge();
  }

  window.addEventListener('beforeunload', () => pocApi?.dispose(), { once: true });
  return true;
}
