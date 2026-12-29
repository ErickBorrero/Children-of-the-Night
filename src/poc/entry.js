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
    'background:rgba(12,18,20,0.82);color:#e7e2c8;border:1px solid rgba(157,179,122,0.5);',
    'padding:10px 12px;font:12px/1.4 monospace;border-radius:4px;max-width:340px;',
  ].join('');

  const exitHref = (() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('poc');
    if (url.hash === '#poc') url.hash = '';
    return url.toString();
  })();

  hud.innerHTML = `
    <div style="font-weight:bold;margin-bottom:4px;">PS1 Third-Person Cast POC</div>
    <div>WASD / Arrows: move · Drag: orbit · 1-6: switch cast</div>
    <div style="margin-top:6px;opacity:0.8;">Cast count: ${POC_CAST.length}</div>
    <div style="margin-top:6px;"><a href="${exitHref}" style="color:#9be564;">Exit POC</a></div>
  `;
  document.body.appendChild(hud);

  const dispose = mountPs1ThirdPersonPoc(root);
  window.addEventListener('beforeunload', () => dispose(), { once: true });
} else {
  import('./main.js');
}
