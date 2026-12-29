import { mountPs1ThirdPersonPoc } from './ps1ThirdPersonPoc.js';
import { POC_CAST } from './castManifest.js';

const params = new URLSearchParams(window.location.search);
const pocEnabled = params.get('poc') === '1' || window.location.hash === '#poc';

if (pocEnabled) {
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
    'background:rgba(12,18,20,0.86);color:#e7e2c8;border:1px solid rgba(157,179,122,0.5);',
    'padding:10px 12px;font:12px/1.4 monospace;border-radius:4px;max-width:380px;',
  ].join('');

  const exitHref = (() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('poc');
    if (url.hash === '#poc') url.hash = '';
    return url.toString();
  })();

  const titleEl = document.createElement('div');
  titleEl.style.cssText = 'font-weight:bold;margin-bottom:4px;';
  titleEl.textContent = 'PS1 Third-Person Cast POC';

  const activeEl = document.createElement('div');
  activeEl.style.cssText = 'margin-bottom:6px;padding:6px;background:rgba(255,255,255,0.04);border-radius:3px;';

  const controlsEl = document.createElement('div');
  controlsEl.textContent = 'WASD / Arrows: move · Drag: orbit · 1-6: switch cast';

  const switcherEl = document.createElement('div');
  switcherEl.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin-top:8px;';

  const exitWrap = document.createElement('div');
  exitWrap.style.cssText = 'margin-top:8px;';
  const exitLink = document.createElement('a');
  exitLink.href = exitHref;
  exitLink.style.color = '#9be564';
  exitLink.textContent = 'Exit POC';
  exitWrap.appendChild(exitLink);

  hud.append(titleEl, activeEl, controlsEl, switcherEl, exitWrap);
  document.body.appendChild(hud);

  let pocApi = null;

  const buttons = POC_CAST.map((character, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = `${idx + 1}: ${character.name}`;
    btn.style.cssText = [
      'cursor:pointer;font:11px monospace;padding:3px 6px;border-radius:3px;',
      'border:1px solid rgba(231,226,200,0.35);background:#1b2528;color:#e7e2c8;',
    ].join('');
    btn.addEventListener('click', () => {
      pocApi?.setActiveIndex(idx);
    });
    switcherEl.appendChild(btn);
    return btn;
  });

  const renderActiveInfo = (idx, character) => {
    activeEl.innerHTML = `
      <div><strong>[${idx + 1}/${POC_CAST.length}] ${character.name}</strong> <span style="opacity:0.7;">(${character.id})</span></div>
      <div style="opacity:0.85;">${character.mask} · ${character.cloak}</div>
      <div style="opacity:0.7;font-size:11px;word-break:break-all;">${character.file}</div>
    `;
    buttons.forEach((btn, i) => {
      const isSelected = i === idx;
      btn.style.background = isSelected ? '#364a3e' : '#1b2528';
      btn.style.borderColor = isSelected ? '#9be564' : 'rgba(231,226,200,0.35)';
    });
  };

  pocApi = mountPs1ThirdPersonPoc(root, {
    onSelect: renderActiveInfo,
  });

  window.addEventListener('beforeunload', () => pocApi?.dispose(), { once: true });
} else {
  import('./main.js');
}
