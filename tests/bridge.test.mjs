import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

const scripts = ['assets/three.bc138621.min', 'src/bridge', 'src/landmark-fx'].map((file) =>
  new Script(readFileSync(new URL('../' + file + '.js', import.meta.url), 'utf8')),
);

function setup(reducedMotion = false) {
  const g = createContext({
    window: {},
    fx: { mobileLoad: 1, reducedMotion },
    camera: { position: { x: -560, y: 410, z: 4100 } },
    surface: () => 0,
  });
  for (const script of scripts) script.runInContext(g);
  const bridge = g.window.createMachangBridge(new g.THREE.Scene());
  const [deck, lights, cables] = bridge.group.children.map((m) => m.instanceMatrix.array);
  const count = () => new Script('landmarkAnimations.size').runInContext(g);
  return { bridge, deck, lights, cables, count, clear: g.clearLandmarkFx, g };
}

test('mobile pressure trims joint dust, then paired spray, then distant falls without changing hits', () => {
  for (const [frames, dust, spray, active] of [[0,24,24,2], [3,12,24,2], [6,12,12,2], [10,6,6,1]]) {
    const { bridge, lights, count, g } = setup();
    const visible = () => {
      let n = 0;
      for (let i = lights.length - 16 * 12 * bridge.zones.length; i < lights.length; i += 16)
        if (lights[i] || lights[i + 5] || lights[i + 10]) n++;
      return n;
    };
    bridge.hit(-560, 4100, 3000, 'fracture');
    bridge.update(0.1);
    g.fx.slowFrames = frames;
    g.updateLandmarkBudget();
    bridge.update(0.05);
    assert.equal(count(), active);
    assert.equal(visible(), dust);
    g.fx.slowFrames = 0;
    g.updateLandmarkBudget();
    bridge.update(0.6);
    assert.equal(visible(), spray);
    assert.ok(bridge.zones.every((q) => q.dead));
    bridge.reset();
    assert.equal(visible(), 0);
    bridge.hit(-560, 4100, 3000, 'fracture');
    assert.equal(count(), 2);
  }
});

test('bridge damage commits immediately while temporary deck, cables and water effects expire independently', () => {
  const { bridge, deck, lights, cables, count, clear } = setup();
  const originals = [deck.slice(), lights.slice(), cables.slice()];
  const zone = bridge.zones[4], mid = (zone.d0 + zone.d1) / 2;
  assert.equal(bridge.hit(zone.x, zone.z, 1, 'meteor').length, 1);
  assert.equal(bridge.sampleDeck(mid).intact, false);
  assert.ok(bridge.zones.every((z) => z.dead === (z === zone)));
  assert.equal(count(), 1);
  const onImpact = deck.slice();
  bridge.update(0.28);
  assert.notDeepEqual(deck, onImpact);
  assert.notDeepEqual(cables, originals[2]);
  bridge.update(0.39);
  const spray = lights.slice();
  bridge.update(0.68);
  assert.equal(count(), 0);
  assert.notDeepEqual(lights, spray);
  const wreck = deck.slice();
  bridge.reset();
  bridge.hit(zone.x, zone.z, 1, 'smash', false);
  assert.equal(count(), 0);
  assert.deepEqual(deck, wreck);
  bridge.restore(zone.x, zone.z, 1);
  assert.equal(bridge.sampleDeck(mid).intact, true);
  assert.equal(count(), 1);
  clear();
  assert.deepEqual([deck, lights, cables], originals);
});

test('all bridge sections, simultaneous hits, rapid repairs and reduced motion preserve structural masks', () => {
  for (const reduced of [false, true]) {
    const { bridge, deck, lights, cables, count } = setup(reduced);
    const originals = [deck.slice(), lights.slice(), cables.slice()];
    for (const z of bridge.zones) {
      bridge.hit(z.x, z.z, 1, 'bolt');
      assert.equal(bridge.brokenCount(), 1);
      const first = deck.slice();
      bridge.update(0.3);
      if (reduced) assert.deepEqual(deck, first);
      assert.ok([deck, lights, cables].every((arr) => arr.every(Number.isFinite)));
      bridge.restore(z.x, z.z, 1, false);
      assert.equal(count(), 0);
      assert.deepEqual([deck, lights, cables], originals);
    }
    bridge.hit(-560, 4100, 3000, 'fracture');
    assert.equal(bridge.brokenCount(), 10);
    assert.ok(count() <= 2);
    bridge.update(0.16);
    bridge.reset();
    assert.equal(count(), 0);
    assert.deepEqual([deck, lights, cables], originals);
  }
});
