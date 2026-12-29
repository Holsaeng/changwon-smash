import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

const scripts = ['targeting', 'fusion', 'records', 'fusion-play', 'play', 'save', 'input'].map((name) => {
  const url = new URL(`../src/${name}.js`, import.meta.url);
  return new Script(readFileSync(url, 'utf8'), { filename: url.pathname });
});
const noop = () => {};

// Cast on a one-dimensional street. Roof 0 is struck by the vortex, 190 by
// the meteor and 300 only by the additional 198 m wave centered on x = 120.
function street(active = false) {
  const roofs = [0, 190, 300, 340, 480].map((x) => ({ x, z: 0, dead: false, val: 10 }));
  const g = createContext({
    now: 0,
    clock: 0,
    performance: { now: () => g.now },
    timeAttack: { active, broken: 0, damage: 0, maxCombo: 0, fusions: new Set() },
    challengeSnapshot: null,
    stops: [],
    localStorage: { getItem: () => null, setItem: noop },
    document: { querySelector: () => null },
    $: () => null,
    tool: 'vortex',
    radii: { vortex: 165, meteor: 115, laser: 58, singularity: 185 },
    groundAt: (x, z) => ({ x, z }),
    surface: () => 0,
    nearby: (_x, _z, _r, fn) => roofs.forEach(fn),
    pointIn: () => false,
    destroyTreesInRadius: () => 0,
    styleBuilding: noop,
    toggle: (b, dead) => {
      b.dead = dead;
    },
    addTrauma: noop,
    hideHint: noop,
    night: false,
    updateFusionProgress: noop,
    waves: [],
    strikes: [],
    fx: {
      cast: noop,
      clear: noop,
      fusion: (id) => g.waves.push(id),
      breakBuilding: (b) => g.strikes.push(b.x),
    },
  });
  for (const script of scripts) script.runInContext(g);
  Object.assign(g, { checkMissions: noop, saveState: noop, setCount: noop, floating: noop, shout: noop });
  g.cast = (tool, x, ms, repeated = false) => {
    g.now = ms;
    g.tool = tool;
    g.castAt(x, 0, repeated);
  };
  g.down = () => roofs.filter((b) => b.dead).map((b) => b.x);
  g.free = () => roofs.every((b) => b.pending == null);
  return g;
}

test('undo before landing removes the pending wave and releases its targets', () => {
  const g = street();
  g.cast('vortex', 0, 0);
  g.processActions(2);
  g.cast('meteor', 120, 2900);
  g.processActions(0.2);
  g.undo();
  g.processActions(5);
  assert.deepEqual(g.waves, []);
  assert.deepEqual(g.down(), [0]);
  assert.ok(g.free());
});

test('the second undo entry owns both the direct impact and additional damage', () => {
  const g = street();
  g.cast('vortex', 0, 0);
  g.processActions(2);
  g.cast('meteor', 120, 2900);
  g.processActions(1);
  assert.deepEqual(g.waves, ['firestorm']);
  assert.deepEqual(g.down(), [0, 190, 300]);
  assert.equal(g.strikes.length, 3);
  g.undo();
  assert.deepEqual(g.down(), [0]);
  g.undo();
  assert.deepEqual(g.down(), []);
});

test('a confirmed last-second wave scores once and a stray attack never leaks into the next round', () => {
  const g = street(true);
  g.cast('vortex', 0, 57000);
  g.processActions(2);
  g.cast('meteor', 120, 59900);
  g.cast('laser', 480, 59950);
  g.timeAttack.settling = true;
  assert.ok(g.settleFusions(0.05));
  g.onBossDestroy(340, 0, 25);
  let frames = 0;
  while (g.settleFusions(0.05)) {
    assert.ok(++frames < 40, 'settlement must finish');
    g.processActions(0.05);
  }
  assert.deepEqual(g.waves, ['firestorm']);
  assert.deepEqual(g.down(), [0, 190, 300]);
  assert.equal(g.timeAttack.damage, 30);
  assert.equal(g.timeAttack.broken, 3);
  assert.equal(g.timeAttack.maxCombo, 3);
  assert.deepEqual([...g.timeAttack.fusions], ['firestorm']);
  assert.ok(g.free());
  g.clearFusions();
  g.timeAttack.settling = false;
  g.timeAttack.broken = 0;
  g.processActions(5);
  assert.equal(g.timeAttack.broken, 0);
  assert.equal(g.strikes.length, 3);
});

test('a paused interval does not use up the three seconds and slow motion preserves flight time', () => {
  const g = street();
  g.cast('meteor', 120, 0);
  g.processActions(0.1);
  g.now = 200;
  g.pauseFusionClock(true);
  g.now = 10200;
  g.pauseFusionClock(false);
  g.cast('vortex', 100, 10500);
  g.processActions(0.37);
  assert.deepEqual(g.waves, []);
  g.processActions(0.01);
  assert.deepEqual(g.waves, ['firestorm']);
});

test('held laser pulses do not complete or renew a fusion', () => {
  const g = street();
  g.cast('singularity', 100, 0);
  g.cast('laser', 100, 1000, true);
  g.processActions(1);
  assert.deepEqual(g.waves, []);
  g.cast('laser', 100, 1500);
  g.cast('laser', 100, 1700, true);
  g.cast('singularity', 100, 2000);
  g.processActions(1);
  assert.deepEqual(g.waves, ['collapse']);
});

test('input cannot create a wave at the deadline, even before the next timer tick', () => {
  const g = street(true);
  g.cast('vortex', 0, 59000);
  g.processActions(1);
  g.timeAttack.lastTick = 59950;
  g.timeAttack.left = 0.05;
  g.cast('meteor', 120, 60000);
  g.processActions(1);
  assert.deepEqual(g.waves, []);
  assert.deepEqual(g.down(), [0]);
});

test('daily rounds cannot queue fusions even if a tool selection reaches the game logic', () => {
  const g = street(true);
  g.timeAttack.daily = { kind: 'vortex' };
  g.cast('vortex', 0, 0);
  g.cast('meteor', 120, 300);
  g.processActions(2);
  assert.deepEqual(g.waves, []);
  assert.equal(g.timeAttack.fusions.size, 0);
});
