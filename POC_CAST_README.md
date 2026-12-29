# PS1 Third-Person Cast POC

This branch (`poc/ps1-third-person-cast`) is a proof-of-concept workspace for experimenting with the 3D third-person board/arena refactor and mapping the 2D Google Flow character art onto chunky low-poly 3D stand-ins.

## Where to Place the Images

Drop the six Google Flow character renders here:

- `public/poc-cast/7263.jpg` — Beaked/bird-skull mask with antlers, tattered dark cloak, round amulet, bark-like limbs
- `public/poc-cast/7264.jpg` — Fox-like cracked mask with glowing eyes, ragged mantle, bushy tail, balance scale charm
- `public/poc-cast/7265.jpg` — Kiln/chimney-pot rock golem with terracotta mask, steaming vents, glowing core, lantern
- `public/poc-cast/7266.jpg` — Faceted/crystalline bat-skull mask with antlers, mossy bark body, jagged leaf cloak, pendant
- `public/poc-cast/7267.jpg` — Carved wood mask with antlers and acorn cap, moth-patterned fur cape, pinecone charm, lantern
- `public/poc-cast/7268.jpg` — Bone/shell-masked amphibian with rope bindings, ragged kelp/leaf mantle, lantern

When served by Vite, these will be available at `/poc-cast/7263.jpg` through `/poc-cast/7268.jpg`.

## Quick Local Check

```bash
git fetch origin
git checkout poc/ps1-third-person-cast
```

Add the `.jpg` files under `public/poc-cast/`, then start your dev server to test texture loading (`NearestFilter` / PS1-style shading) on low-poly stand-in meshes.
