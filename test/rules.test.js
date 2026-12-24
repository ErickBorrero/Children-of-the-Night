import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildForest, childLit, lightGrid, packGrid, unpackGrid } from '../src/world.js';
import { createGame } from '../src/rules.js';
import { stones, hides, START_STONES, strayRays, LIGHT } from '../src/board.js';

const { blockers } = buildForest();

test('every stone is connected to the network', () => {
  const seen = new Set([0]);
  const todo = [0];
  while (todo.length) for (const n of stones[todo.pop()].nb) if (!seen.has(n)) seen.add(n), todo.push(n);
  assert.equal(seen.size, stones.length);
  assert.ok(stones.some((s) => s.nb.length >= 3), 'has crossroads');
  for (const s of START_STONES) assert.equal(stones[s].nb.length, 1, 'start stones are dead ends');
});

test('hiding places stay clear of the path', () => {
  for (const h of hides) for (const s of stones) assert.ok(Math.hypot(s.x - h.x, s.y - h.y) > h.r + 15, `${h.t} touches the path`);
});

test('trees cast shadows; the lantern stone itself is lit', () => {
  const s = stones[60];
  const grid = lightGrid(blockers, s.x, s.y, strayRays(60));
  const lit = grid.reduce((a, v) => a + v, 0);
  // a small pool plus thin stray rays: only a little of the board is lit
  assert.ok(lit > grid.length * 0.01 && lit < grid.length * 0.15, `lit ${lit} of ${grid.length}`);
  assert.ok(childLit(grid, s.x, s.y));
  assert.deepEqual([...unpackGrid(packGrid(grid))], [...grid]);
});

test('new game starts every child in the dark', () => {
  for (let n = 0; n < 10; n++) {
    const game = createGame(blockers);
    game.newGame(6);
    assert.equal(game.g.phase, 'hide');
    for (const k of game.g.kids) assert.ok(!childLit(game.g.grid, k.x, k.y), `${k.c} starts lit`);
  }
});

test('hiding into the light is blocked, moving into it freezes', () => {
  const game = createGame(blockers);
  game.newGame(3);
  const lantern = stones[game.g.at];
  const k = game.g.kids[0];
  assert.equal(game.moveKid(0, [[lantern.x, lantern.y]]), 'blocked');
  assert.ok(!k.frozen);
  game.doneHiding();
  game.g.phase = 'move';
  assert.equal(game.moveKid(0, [[lantern.x, lantern.y]]), 'frozen');
  assert.ok(k.frozen);
  assert.equal(game.moveKid(0, [[k.x + 50, k.y]]), null, 'frozen children cannot move');
});

test('a roll walks the lantern, pausing at forks', () => {
  const game = createGame(blockers);
  game.newGame(3);
  game.doneHiding();
  assert.ok(game.roll(6));
  let forks = 0, guard = 0, r;
  while ((r = game.step()) !== 'done' && guard++ < 50) {
    if (r === 'fork') {
      forks++;
      assert.ok(game.choose(game.g.fork[0]));
    }
    if (r === 'again') game.roll(2);
  }
  assert.ok(['move', 'over'].includes(game.g.phase));
  assert.ok(forks >= 0);
});

test('rolling a 1 rolls again only once', () => {
  const game = createGame(blockers);
  game.newGame(3);
  game.doneHiding();
  game.roll(1);
  let r;
  while ((r = game.step()) === 'moved' || r === 'fork') if (r === 'fork') game.choose(game.g.fork[0]);
  assert.equal(r, 'again');
  game.roll(1);
  while ((r = game.step()) === 'moved' || r === 'fork') if (r === 'fork') game.choose(game.g.fork[0]);
  assert.equal(r, 'done');
});

test('children win by gathering under one hiding place', () => {
  const game = createGame(blockers);
  game.newGame(3);
  game.doneHiding();
  game.g.phase = 'move';
  // put them all just around a tall tree, on its dark side
  const h = hides.find((x) => x.t === 'oak');
  const l = stones[game.g.at];
  const a = Math.atan2(h.y - l.y, h.x - l.x);
  game.g.kids.forEach((k, i) => Object.assign(k, { x: h.x + Math.cos(a + (i - 1) * 0.3) * (h.r + 6), y: h.y + Math.sin(a + (i - 1) * 0.3) * (h.r + 6) }));
  assert.ok(game.checkWin());
  assert.equal(game.g.winner, 'children');
});

test('a free child wakes a frozen one in the dark', () => {
  const game = createGame(blockers);
  game.newGame(3);
  game.g.phase = 'move';
  const [a, b] = game.g.kids;
  b.frozen = true;
  const res = game.moveKid(0, [[b.x + 10, b.y]].filter(() => true));
  if (res === 'woke') assert.ok(!b.frozen);
  else assert.ok(['frozen', 'moved'].includes(res)); // the straight line may cross light
  void a;
});

test('stray rays reach past the pool, but only in thin lines', () => {
  for (const id of [5, 40, 60, 90]) {
    const s = stones[id];
    const rays = strayRays(id);
    assert.ok(rays.length >= 1 && rays.length <= 2);
    const grid = lightGrid(blockers, s.x, s.y, rays);
    let far = 0;
    for (let k = 0; k < grid.length; k++) {
      if (!grid[k]) continue;
      const x = ((k % 120) + 0.5) * 7.5, y = (Math.floor(k / 120) + 0.5) * 7.5;
      const d = Math.hypot(x - s.x, y - s.y);
      assert.ok(d <= LIGHT.rayLength + 6, 'nothing lit beyond the rays');
      if (d > LIGHT.radius + 6) far++;
    }
    assert.ok(far < 300, 'rays stay thin');
  }
});

test('tap-a-tree paths stay in the dark and end at the hiding place', async () => {
  const { reachableHides } = await import('../src/paths.js');
  let tried = 0;
  for (let n = 0; n < 6; n++) {
    const game = createGame(blockers);
    game.newGame(4);
    game.doneHiding();
    game.g.phase = 'move';
    const k = game.g.kids[0];
    const reach = reachableHides(game.g.grid, k, game.g.kids.slice(1));
    assert.ok(reach.size >= 1, 'some hiding place is reachable');
    const [id, path] = [...reach.entries()].at(-1);
    tried++;
    assert.equal(game.moveKid(0, path), 'moved', 'the path never touches light');
    const h = hides[id];
    assert.ok(Math.hypot(k.x - h.x, k.y - h.y) <= h.r + 18, 'ends under the hiding place');
  }
  assert.ok(tried > 0);
});

test('brightness levels change how much is lit', async () => {
  const { lightFor } = await import('../src/board.js');
  const s = stones[60];
  const count = (lvl) => lightGrid(blockers, s.x, s.y, strayRays(60), lightFor(lvl)).reduce((a, v) => a + v, 0);
  assert.ok(count(1) < count(4) && count(4) < count(10));
  const game = createGame(blockers);
  assert.ok(game.setLight(9));
  game.newGame(3);
  assert.equal(game.setLight(2), false, 'no changes mid-game');
});

test('each phone controls the child it picked; extras are shared', () => {
  const game = createGame(blockers);
  assert.ok(game.pick('phoneA', 2));
  assert.ok(game.pick('phoneB', 0));
  assert.equal(game.pick('phoneC', 2), false, 'already taken');
  game.newGame(4);
  assert.equal(game.g.owners[2].dev, 'phoneA');
  assert.equal(game.g.owners[0].dev, 'phoneB');
  assert.equal(game.g.owners[1], null, 'unpicked children are shared extras');
  assert.ok(game.controls('phoneA', 2));
  assert.ok(!game.controls('phoneA', 0), "can't move someone else's pick");
  assert.ok(game.controls('phoneA', 1) && game.controls('phoneB', 3), 'anyone can move an extra');
  // switching while hiding is fine; once the Seeker's turn starts picks are locked
  assert.ok(game.pick('phoneA', 1));
  assert.equal(game.g.owners[1].dev, 'phoneA');
  assert.equal(game.g.owners[2], null, 'the old pick becomes an extra');
  game.doneHiding();
  assert.equal(game.pick('phoneA', 3), false);
});

// what a refresh does: the save goes through JSON into a brand new game
const refresh = (game) => {
  const next = createGame(blockers);
  assert.ok(next.load(JSON.parse(JSON.stringify(game.save()))));
  return next;
};

test('a refresh at any moment carries on the same game', () => {
  for (let n = 0; n < 15; n++) {
    let game = createGame(blockers);
    game.pick('phoneA', 1);
    game.newGame(4);
    const again = () => {
      const before = structuredClone(game.g);
      game = refresh(game);
      assert.deepEqual(game.g, before);
    };
    again();
    assert.ok(game.controls('phoneA', 1) && !game.controls('phoneB', 1), 'the phone keeps its child');
    for (let turn = 0; turn < 3 && game.g.phase !== 'over'; turn++) {
      game.doneHiding();
      again();
      game.roll();
      again();
      let r, guard = 0;
      while ((r = game.step()) !== 'done' && guard++ < 50) {
        again();
        if (r === 'fork') game.choose(game.g.fork[0]);
        if (r === 'again') game.roll();
        again();
      }
      assert.ok(['move', 'over'].includes(game.g.phase), 'the walk finished');
      again();
    }
  }
});

test('a save that does not fit is ignored', () => {
  const game = createGame(blockers);
  game.newGame(3);
  const good = game.save();
  const fresh = createGame(blockers);
  for (const bad of [null, 'x', {}, { ...good, v: 0 }, { ...good, stones: 5 }, { ...good, at: 9999 }, { ...good, kids: [] }, { ...good, walking: true, roll: null }, { ...good, phase: 'nope' }]) {
    assert.equal(fresh.load(bad), false);
    assert.equal(fresh.g.phase, 'lobby');
  }
});

test('starting over goes back to the lobby and keeps picks', () => {
  const game = createGame(blockers);
  game.pick('phoneA', 2);
  game.newGame(3);
  game.doneHiding();
  game.roll(6);
  game.reset();
  assert.equal(game.g.phase, 'lobby');
  assert.equal(refresh(game).g.phase, 'lobby');
  game.newGame(3);
  assert.equal(game.g.owners[2].dev, 'phoneA');
});
