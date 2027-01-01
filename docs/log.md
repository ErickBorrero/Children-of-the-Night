# Children of the Night (first version): log and roadmap

**This repo is the first version.** On 2026-12-30 and 31 the game was rebuilt inside the family game night repo (`jeopardy`, under `games/night/`), and that version has been live since 2026-12-31. New work and its log are there, in `games/night/log.md`. Erick plans to delete this repo himself.

This is the one log for this repo; new entries go at the top of the work log. It was moved here from Claude's memory on 2027-01-01.

This copy was never checked against the log file in the game's claude.ai Project (`children-of-the-night-log.md`), because that Project could no longer be opened. It was put together from Claude's memory notes and this repo's commits, so something written only in that file may be missing here.

## Where things stand

- The last game change here is f625047 (2026-12-24), on `main`. Nothing newer is planned in this repo.

## Still open

From the notes of 2026-12-14 and 12-15. Nothing in the notes or commits says these were finished:

- Play-test with real phones: the light amount, the 3D phone map, the arrow pad, tapping a hiding place, picking a child, and the lantern brightness slider.
- Check the forest music's volume on the TV.
- The flat 2D fallback map has no arrow pad or hiding-place taps.
- Some open areas of the forest were still sparse (noted 2026-12-13); more hiding places could be added.
- The copy on the Windows PC was one commit behind, with the original 61-minute song still in `public/sounds` to move or delete. It must not be committed.

Closed since those notes: the missing win sound, fixed on 2026-12-24 (206c3ef).

## Roadmap

Nothing planned (as of 2026-12-24). Anything new goes in the family game night repo.

## Work log

### From the commits (2026-12-15 to 12-24)

Taken from git on 2027-01-01, not written at the time. Claude's memory notes stop on 2026-12-15.

- 2026-12-24 (f625047): Refreshing the TV now carries on the game in progress, and there is a Start over. The TV saves the game in the browser after every change and restores it on load, including in the middle of a walk, at a fork, and when an extra roll is owed. It keeps the same room code for longer so phones can rejoin. Phones now give up on a connection attempt that gets no answer, and try again.
- 2026-12-24 (d2459e0): Real sounds for every slot, tuned to the forest song, with their sources listed (in `public/sounds/README.txt`).
- 2026-12-24 (206c3ef): The win sound plays when the game ends on either side's move. Added a menu music slot.
- 2026-12-15 (373a320): Forest music while a game is being played: it loops until someone wins, then fades out. The older notes below cover this one in more detail.

## Older notes, kept whole

From Claude's memory. Where they differ from the sections above, the sections above win.

### game-children-of-the-night.md

#### Log
- 2026-12-13: Kicked off the project: picked the title, asked for placeholder artwork to start
- 2026-12-13: Made the starter art set as SVGs: 6 hooded "children" (moss/ember/plum/river/amber/rose) with frozen versions, a lantern, top-down hiding places (oak, tall pine, small pine, boulder, stump, mushrooms) and path stones (plain/moss/start). Also built a canvas prototype page: drag children, roll to move the lantern around a stone loop, 2D shadow casting, freeze/unfreeze, win checks, Seeker view. Published as the "Children of the Night" artifact and sent a zip. Why: a visual starting point, and proof the shadow mechanic works in the browser. Left off: no repo yet; next is deciding 2D canvas vs Three.js 3D, creating the repo, then the TV board plus PeerJS phone controls for the Seeker and the children's team.
- 2026-12-13: Reworked the board per feedback: the path is now a connected network of trails crossing through the forest (junctions, forks, dead-end start stubs at the edges) instead of a loop around it, with the hiding places in the spaces between trails (auto-placed clear of the path). The lantern follows the network: it keeps going forward, turns around at dead ends, pauses at forks for a tap on a glowing stone, and on a mossy crossroads stone the player can pick the heading before rolling. Why: the user wants the forest to live within a connected path with intersections. Left off: some open areas are still sparse (could add more hiding places); repo still not created.
- 2026-12-13: Built a 3D preview of the same map (Three.js r128 + OrbitControls, published as the "Children of the Night 3D preview" artifact): low-poly pines/oaks/boulders/stump/mushrooms, instanced path stones, hooded child figures with glowing eyes, and the lantern as a shadow-casting point light that wanders the trail network on its own. Camera presets (table, overhead, down low), plus pause. Why: the user wanted to see what 3D would look like before choosing 2D vs 3D. Left off: user still deciding 2D vs 3D; no repo yet. Note: the 3D shadows are visual only; rules would still need a lit check (raycasts or the 2D shadow math).
- 2026-12-13: User chose 3D and asked for the full build. Built the game as its own project (vanilla JS + Vite + three r170 + PeerJS + qrcode, netlify.toml), 2 local commits (50f24ff, 82300a0). TV: 3D forest, room code + QR lobby (pick 3–6 children), Roll button and keys R/1–4, numbered rings on fork stones, camera presets; the TV only shows frozen children (hidden ones aren't drawn, so they cast no shadows). Phones: join as Seeker (Roll, numbered arrow buttons matching the TV) or Children team (2D map with the lit/dark grid; drag children; "We're hidden" / "Done moving"; the map turns upright in portrait). Rules: the lit grid comes from raycasts against the same 3D meshes; freeze on touching light, wake by dragging a free child onto a frozen one in the dark, rolling a 1 moves 1 and rolls again once, dead ends turn around; children win by all gathering under one hiding place, Seeker by freezing all. Tested: 9 rules unit tests and browser end-to-end (TV + Seeker + Children phones on a local PeerJS server). Why: start the real game. Left off: GitHub repo Children-of-the-Night doesn't exist yet (session can't create repos); user was asked to create it empty so it can be pushed and connected to Netlify. Zip of the project sent meanwhile. Next: push, connect Netlify, play-test with real phones.
- 2026-12-13: User created the repo; pushed main (50f24ff, 82300a0) to Children-of-the-Night. Left off: user to connect the repo in Netlify, then play-test with real phones.
- 2026-12-14: User reports the phone connection works fine (no relay/TURN setup needed). Left off: waiting on gameplay feedback.
- 2026-12-14: First real play: the light was far too bright (everyone found after 3 steps). User asked to cut it to near-minimum but keep the odd stray ray that can cut off a path. Changed: light = small pool (LIGHT.radius 110 board units) + 1–2 thin stray rays (330 units, ±4°) whose directions are fixed per stone (strayRays in board.js); TV point light + spotlights match the rules grid. User also called the phone map a crude mock vs the TV's 3D: children's phones now render the same 3D forest (tilted overhead, upright in portrait, TV's far side on the right) with the exact lit area as a soft glow; flat map kept as fallback without WebGL. Also added custom sound support like the other games: game/config.json "sounds" (ambience loop, start, hidden, roll, step, fork, freeze, wake, childrenWin, seekerWin; #t=START,END supported), public/sounds/README.txt, TV Sound on/off button (M). Tests 10 pass; browser-tested drag/freeze on the 3D phone map. Pushed to main as e61b768 with the user's OK (Netlify deploy). Left off: re-test the light amount and the 3D phone map with real phones.
- 2026-12-14: Family found dragging pieces on the phones hard. Added to the children's 3D phone screen: child picker chips, an on-screen arrow pad (tap = one step, hold = keep walking; directions follow the turned map), and tap-a-hiding-place: hiding places the selected child can reach through the dark get a green ring, and tapping one sends the child there along a dark-only path (src/paths.js, BFS on the light grid, straight steps only). Also a Lantern brightness slider in the TV lobby and end screen (levels 1–10, default 4 = the current light; radius 30+20×level, rays 3× that), remembered on the TV computer and sent to phones. Tests 12 pass; browser-tested slider, held arrow and tree tap. Committed locally (one commit); left off: waiting for the user's OK to push (Netlify deploy). The flat 2D fallback map doesn't have the pad or tree taps.
- 2026-12-14: User wants each children's phone to pick one child at setup and control only that one all game (not switch any time). Built: phones pick from colour chips in the lobby or while hiding (taken ones show who has them; the TV player list shows each phone's colour); locked once the Seeker's turn starts; the host only accepts moves for a phone's own child(ren). User decided: unpicked "extra" children (more children than phones) are shared — any children's phone can switch to and move them; each player's own pick stays locked to them. Phones list their own child first, then extras. Tests 13 pass; browser-tested with 2 phones, 4 children. Pushed to main (f2706b1, 135d517, 5bb94af) with the user's OK (Netlify deploy). Left off: play-test the arrow pad, tree taps, picking and the brightness slider with real phones.
- 2026-12-14 User asked for a local copy: cloned the repo to Documents/Local Code/Children-of-the-Night on the Windows PC at 5bb94af (same as GitHub). npm install still has to be run there. No code changes.
- 2026-12-15 User added a song for while the game is playing (Dark Forest Ambience and Music, Martia's Muses) and asked to wire it up. The original is 61 min / 60 MB and very quiet, so made public/sounds/forest-music.mp3: first 15 min, 12 dB louder, end blended into the start, 14 MB. Hooked up as "ambience"; new "musicVolume" in game/config.json (0.6). Code change (sound.js, tv.js): the music plays only during a game (hiding to the win), then fades out in 2 seconds; before, the lobby's sound button could start it and nothing stopped it. Tests 13 pass, browser-tested. On the Windows PC only (Documents/Local Code/Children-of-the-Night, from 5bb94af), NOT committed or pushed. Left off: user to listen, then OK the push; the original song is still in public/sounds and must not be committed. Found, not fixed: no win sound when the game ends during the children's move (so never for a children's win); asked the user whether to fix it or put it on the roadmap.
- 2026-12-15 Pushed the forest music to main as 373a320 with the user's OK (Netlify deploy). The 61-min original was not pushed. Left off: check the music volume on the TV; the missing win sound is still open (the user hasn't said fix now or roadmap). The Windows PC has the same files but its git is one commit behind (5bb94af), with the original song still in public/sounds to move or delete.

### roadmap-children-of-the-night.md

Nothing planned right now.
