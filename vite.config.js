import os from 'node:os';
import { defineConfig } from 'vite';

// This computer's Wi-Fi / network addresses, best guess first, so the phone
// QR code works while testing locally. (Ignored once deployed.)
function lanHosts() {
  if (process.env.LAN_HOST) return [process.env.LAN_HOST];
  const skip = /vethernet|virtual|vmware|vbox|wsl|hyper-v|docker|cisco|anyconnect|vpn|tap|tun|loopback|bluetooth/i;
  const found = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
      let score = skip.test(name) ? 0 : 2;
      if (/wi-?fi|wlan|wireless/i.test(name)) score += 2;
      if (a.address.startsWith('192.168.')) score += 1;
      found.push({ address: a.address, score });
    }
  }
  return found.sort((x, y) => y.score - x.score).map((f) => f.address);
}

export default defineConfig(({ command }) => ({
  // Listen on the network too so phones can open the controller page while testing.
  server: { host: true },
  preview: { host: true },
  define: {
    __LAN_HOSTS__: JSON.stringify(command === 'serve' ? lanHosts() : []),
  },
}));
