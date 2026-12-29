import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';
import { bundleEffects } from '../scripts/effects.mjs';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const three = new Script(read('assets/three.bc138621.min.js'));
const effects = new Script(bundleEffects((name) => read('src/' + name)));
const combinations = ['firestorm', 'collapse', 'collision', 'fracture'];

// Run the same closure as the browser against real Three geometry and materials.
function world(reduced = false, distance = 650) {
  const g = createContext({
    innerHeight: 700,
    matchMedia: () => ({ matches: reduced }),
    BOLT_TIMING: { strike: 0.12, step: 0.055 },
  });
  three.runInContext(g);
  effects.runInContext(g);
  const camera = new g.THREE.PerspectiveCamera(38, 1.6, 1, 6000);
  camera.position.set(0, distance * 0.6, distance * 0.8);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const fx = new g.CityFX(new g.THREE.Scene(), camera);
  fx.ground = (x) => Math.max(0, 10 + x * 0.18);
  return fx;
}

test('meteor over a bridge throws deck debris before the water ring, while open sea splashes immediately', () => {
  const fx = world();
  fx.ground = () => 0;
  const sounds = [];
  fx.audio.play = (name) => sounds.push(name);
  for (const deck of [48, undefined]) {
    fx.clear();
    sounds.length = 0;
    const zone = deck == null ? undefined : { y: deck, dead: true, fallId: 1 };
    fx.cast('meteor', 0, deck ?? 0, 0, 85, undefined, zone);
    for (let i = 0; i < 5; ++i) fx.update(0.1);
    const ring = fx.casts.live.find((c) => c.tool === 'ripple');
    assert.ok(ring);
    assert.equal(ring.t < 0, deck != null);
    assert.equal(sounds.includes('splash'), deck == null);
    assert.ok(fx.puffs.live.length && fx.puffs.live.every((p) => p.y === (deck ?? 1.5)));
    assert.ok(fx.stars.live.length && fx.stars.live.every((p) => p.y === (deck ?? 0.5)));
    for (let i = 0; i < 5; ++i) fx.update(0.1);
    assert.ok(ring.t >= 0);
    checkGeometry(fx);
  }
});

test('repair cancels only the affected fall, including re-damage before the next frame', () => {
  const fx = world();
  const g = createContext({ window: {} });
  three.runInContext(g);
  new Script(read('src/bridge.js')).runInContext(g);
  const bridge = g.window.createMachangBridge(new g.THREE.Scene());
  const [a, b] = bridge.zones.slice(4, 6);
  const rings = () => Array.from(fx.casts.live, (c) => c.deckZone?.id);
  bridge.hit(a.x, a.z, 1500, 'meteor', false);
  for (const zone of [a, b, undefined]) fx.splash(a.x, a.z, 35, zone);
  bridge.restore(a.x, a.z, 1, false);
  bridge.hit(a.x, a.z, 1, 'meteor', false);
  fx.splash(a.x, a.z, 35, a);
  fx.update(0.05);
  assert.deepEqual(rings(), [b.id, undefined, a.id]);
  bridge.restore(a.x, a.z, 1, false);
  for (let i = 0; i < 5; ++i) fx.update(0.1);
  assert.deepEqual(rings(), [b.id, undefined]);
  assert.ok(fx.casts.live.every((c) => c.t > 0));
  bridge.reset();
  fx.update(0.05);
  assert.deepEqual(rings(), [undefined]);
});

function checkGeometry(fx) {
  const s = fx.strips;
  assert.ok(s.n <= s.pos.count && s.n % 2 === 0);
  assert.ok(s.pos.array.subarray(0, s.n * 3).every(Number.isFinite));
  assert.ok(s.rgb.array.subarray(0, s.n * 4).every(Number.isFinite));
  for (const { mesh, max } of fx.batches) {
    assert.ok(mesh.count <= max);
    assert.ok(mesh.instanceMatrix.array.subarray(0, 16 * mesh.count).every(Number.isFinite));
  }
}

test('all fusion visuals are bounded, independent of gameplay callbacks and expire even in reduced motion', () => {
  for (const reduced of [false, true]) {
    const fx = world(reduced, reduced ? 2400 : 98);
    const children = fx.group.children.length;
    fx.onBossStep = fx.onImpact = () => assert.fail('presentation cannot trigger damage or camera kicks');
    for (const id of combinations) {
      fx.fusion(id, 0, 10, 0, 198);
      fx.update(0.1);
      assert.ok(fx.strips.n > 0, id);
      checkGeometry(fx);
      for (let i = 0; i < 11; i++) {
        fx.update(0.1);
        checkGeometry(fx);
      }
      assert.equal(fx.fusions.live.length, 0);
      assert.equal(fx.group.visible, false);
      assert.equal(fx.group.children.length, children);
    }
  }
});

test('all nine tools keep finite geometry and recycle after clearing on land and water', () => {
  const tools = ['smash', 'meteor', 'quake', 'laser', 'singularity', 'vortex', 'kaiju', 'ufo', 'restore'];
  for (const x of [0, -120]) {
    const fx = world(x !== 0);
    for (const tool of tools) {
      const signals = [];
      fx.onImpact = (id) => signals.push(id);
      fx.cast(tool, x, fx.ground(x), 0, 95);
      let peak = 0;
      for (let i = 0; i < 36; i++) {
        fx.update(0.1);
        checkGeometry(fx);
        peak = Math.max(peak, fx.strips.n);
      }
      assert.ok(peak > 0, tool);
      if (tool === 'kaiju') {
        assert.ok(signals.includes('kaiju_step'));
        assert.ok(signals.includes('kaiju_breath'));
      } else if (tool === 'ufo') assert.ok(signals.includes('ufo_beam'));
      else assert.deepEqual(signals, [tool]);
      fx.clear();
      assert.ok(fx.pools.every((pool) => !pool.live.length));
    }
  }
});

test('rapid combinations leave the active boss and cast slots intact', () => {
  const fx = world();
  fx.cast('kaiju', 0, 10, 0, 68);
  for (let frame = 0; frame < 30; frame++) {
    fx.fusion(combinations[frame % 4], frame, 10, 0, 250);
    if (frame % 3 === 0) fx.cast('laser', frame, 10, 0, 58);
    fx.update(0.04);
    assert.equal(fx.getActiveBoss().tool, 'kaiju');
    assert.ok(fx.fusions.live.length <= fx.fusions.max);
    checkGeometry(fx);
  }
  fx.clear();
  assert.equal(fx.strips.n, 0);
  assert.equal(fx.fusions.live.length, 0);
});

test('bolt afterglow drains toward branch tips without duplicating impact callbacks', () => {
  const targets = [{ x: 0, y: 15, z: 0 }, { x: 40, y: 17, z: 4 }, { x: 56, y: 22, z: 8 }];
  for (const reduced of [false, true]) {
    const fx = world(reduced);
    const impacts = [];
    fx.onImpact = (id) => impacts.push(id);
    fx.cast('bolt', 0, 15, 0, 165, targets);
    const path = fx.casts.live[0].forks[0].path;
    if (!reduced) {
      fx.arcRibbon(path, 1, 1, { r: 1, g: 1, b: 1 }, 1, 1);
      assert.equal(fx.strips.rgb.getW(2), 0);
      assert.ok(fx.strips.rgb.getW(fx.strips.n - 3) > 0.8);
    }
    for (let i = 0; i < 25; i++) {
      fx.update(0.04);
      checkGeometry(fx);
    }
    assert.deepEqual(impacts, ['bolt', 'bolt_end']);
    assert.equal(fx.casts.live.length, 0);
  }
});

test('repair success comes only from confirmed gameplay and respects sound settings', () => {
  const fx = world();
  const notes = [];
  fx.audio.ctx = {};
  fx.audio.note = (...args) => notes.push(args);
  fx.cast('restore', 0, 10, 0, 90);
  for (let i = 0; i < 4; i++) fx.update(0.1);
  assert.deepEqual(notes.map(([type]) => type), ['bandpass']);
  fx.repairSuccess(0, 10, 0);
  assert.deepEqual(notes.map(([type]) => type), ['bandpass', 'triangle', 'sine']);
  fx.audio.enabled = false;
  fx.repairSuccess(0, 10, 0);
  fx.fusion('firestorm', 0, 10, 0, 198);
  assert.equal(notes.length, 3);
});

test('crowded mobile impacts retain roof geometry and active tools while bounding secondary debris', () => {
  const fx = world();
  fx.mobileLoad = 1;
  const tri = Object.freeze([Object.freeze([0, 1, 2]), Object.freeze([2, 3, 0])]);
  const building = (x) => ({
    x, y: 10, z: 0, w: 12, d: 10, h: 18, industrial: true, tri,
    poly: [x - 6, -5, x + 6, -5, x + 6, 5, x - 6, 5],
  });
  fx.cast('kaiju', 0, 10, 0, 60);
  fx.cast('meteor', 0, 10, 0, 115);
  fx.fusion('fracture', 0, 10, 0, 252);
  for (let i = 0; i < 260; i++) fx.breakBuilding(building(i), 'quake', 0, 0);
  assert.equal(fx.getActiveBoss().tool, 'kaiju');
  assert.equal(fx.pieces.live.length, fx.debrisLimit());
  assert.ok(fx.puffs.live.length < fx.puffs.max);
  fx.update(0.04);
  assert.ok(fx.panels.mesh.count > 0 && fx.roofs.mesh.count > 0);
  assert.equal(fx.fusions.live.length, 1);
  checkGeometry(fx);
  for (let i = 0; i < 16; i++) fx.update(0.1);
  checkGeometry(fx);
});

test('meteor lands at 480 ms and produces a ripple instead of scorch or fire on water', () => {
  for (const x of [0, -120]) {
    const fx = world();
    let impacts = 0;
    fx.onImpact = () => impacts++;
    fx.cast('meteor', x, fx.ground(x), 0, 115);
    for (let i = 0; i < 4; i++) fx.update(0.1);
    assert.equal(impacts, 0);
    assert.ok(fx.shadows.mesh.count >= 3);
    fx.update(0.08);
    assert.equal(impacts, 1);
    assert.equal(fx.decals.live.length, x === 0 ? 1 : 0);
    assert.equal(fx.casts.live.some((c) => c.tool === 'ripple'), x !== 0);
    fx.update(0.06);
    checkGeometry(fx);
    assert.equal(impacts, 1);
    if (x !== 0) assert.equal(fx.rocks.mesh.count, 0);
  }
});

test('nearby strikes reheat one mark and repair only removes marks in range', () => {
  const fx = world();
  for (let i = 0; i < 40; i++) fx.addDecal(i % 3, 0, 20);
  fx.addDecal(120, 0, 25);
  assert.equal(fx.decals.live.length, 2);
  fx.cast('restore', 0, 10, 0, 50);
  fx.update(0.04);
  assert.equal(fx.decals.live.length, 1);
  assert.equal(fx.decals.live[0].x, 120);
});

test('tree fragments start above high terrain, with distinct leaf and twig profiles', () => {
  const fx = world();
  fx.ground = () => 120;
  fx.spawnTreeDebris(2, 132, 3, 0x5eb66a, 0, 0);
  const [leaf, , twig] = fx.pieces.live;
  assert.ok(twig.y > 120 && twig.y < 132);
  assert.ok(leaf.sy < leaf.sx && twig.sy > twig.sx && leaf.g < twig.g);
  fx.update(0.05);
  checkGeometry(fx);
});
