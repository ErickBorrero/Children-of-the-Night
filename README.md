# Children of the Night

A family hide-and-seek game played by lantern light, inspired by the play-in-the-dark board game genre.
The TV shows a 3D forest. One phone is the **Seeker**, who carries the lantern; everyone else is on the
**Children** team and hides the little night creatures in the shadows. Any child the light touches freezes.

## How to play

1. Open the site on the TV computer. Scan the QR code with each phone.
2. One phone picks **The Seeker**; the rest pick **The Children**.
3. Pick how many children (3–6) on the TV and press **Start game**.
4. **Hide:** the children's phones show a map with the shadows. Drag the children into the dark, then tap **We're hidden**.
   The TV never shows where they are (only frozen children appear on it).
5. **Seeker's turn:** tap **Roll**. The lantern walks the trails one stone at a time.
   - It keeps going forward. At a fork, the Seeker picks a numbered way (the numbers match the rings on the TV).
   - On a mossy crossroads stone (or a red start stone), the Seeker may pick a way *before* rolling.
   - Rolling a 1 moves one stone and rolls again (once per turn).
   - Red start stones are dead ends: the lantern turns around.
6. **Children's turn:** drag children through the shadows. Touching the light freezes a child where it stands.
   Dragging a free child onto a frozen one that's back in the dark wakes it up. Tap **Done moving**.
7. **Children win** when every child is free and they all meet under one hiding place.
   **The Seeker wins** by freezing every child.

If the TV page is refreshed or closed, open it again in the same browser within 12 hours and the game carries on where
it left off; the phones rejoin by themselves. **Start over** on the TV (tap it twice) goes back to the setup menu.

TV shortcuts: **R** rolls, **1–4** pick a way (handy without a Seeker phone). Camera buttons: Table, Overhead, Low;
drag to rotate, scroll to zoom.

## Running it

```bash
npm install
npm run dev      # TV at http://localhost:5173; phones on the same Wi-Fi use the QR code
npm test         # rules tests
npm run build    # production build in dist/
```

## Netlify

Connect the repo in Netlify; `netlify.toml` already sets the build (`npm run build`, publish `dist`, Node 20).

Phones connect to the TV over WebRTC with PeerJS, the same way as the family game night games. The free PeerJS cloud
server only introduces them. Optional environment variables:

- `VITE_TURN_CREDENTIALS_URL` — a relay (TURN) credentials URL, for networks that block direct connections.
- `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`, `VITE_PEER_SECURE` — use your own PeerJS server.

## How it works

- `src/board.js` — the map: trail network (stones and neighbours), hiding places, numbering of ways.
- `src/world.js` — the 3D meshes (Three.js) and the light check: rays from the lantern to a grid of points on the
  board decide what is lit, using the same meshes the TV draws, so the rules always match the picture.
- `src/grid.js` — the lit/dark grid, shared with the phones (which don't load the 3D engine).
- `src/rules.js` — the game rules (phases, rolling, forks, freezing, waking, winning).
- `src/tv.js` — the TV screen and the game host. `src/phone.js` — the phone controller. `src/net.js` — PeerJS.
- `public/art/` — the 2D art used on the phones (original placeholder SVGs).
