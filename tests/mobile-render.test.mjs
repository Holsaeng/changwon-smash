import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

const scripts = ['assets/three.bc138621.min.js', 'src/scene.js'].map(
  (file) => new Script(readFileSync(new URL('../' + file, import.meta.url), 'utf8')),
);
function simulation(touch) {
  const g = createContext({
    navigator: { maxTouchPoints: touch ? 5 : 0 },
    matchMedia: () => ({ matches: false }),
    fusionWaves: [],
    queue: [],
    debrisDirty: new Set(),
    fx: { mobileLoad: touch ? 0.3 : 0, fusions: { live: [] } },
    renderer: { shadowMap: {} },
  });
  scripts[0].runInContext(g);
  g.T = g.THREE;
  g.clamp = g.THREE.MathUtils.clamp;
  g.V = g.T.Vector3;
  scripts[1].runInContext(g);
  new Script(`globalThis.frame = (dt, dirty = true) => {
    clock += dt;
    shadowDirty ||= dirty;
    renderer.shadowMap.needsUpdate = false;
    updateMobileLoad(dt);
    flushSceneChanges();
    return renderer.shadowMap.needsUpdate;
  }`).runInContext(g);
  return g;
}

test('merge mobile shadow updates but immediately draw the first and final dirty states', () => {
  const g = simulation(true);
  g.fusionWaves.push({});
  assert.ok(g.frame(0.045));
  assert.equal(g.fx.mobileLoad, 1);
  assert.equal(g.frame(0.016), false);
  g.fusionWaves.pop();
  assert.equal(g.frame(0.016, false), true);
  assert.equal(g.frame(0.016, false), false);
  for (let i = 0; i < 60; i++) g.frame(0.016, false);
  assert.equal(g.fx.mobileLoad, 0.3);
});

test('rapid hits anticipate crowded scenes, preserve full desktop shadow cadence', () => {
  for (const touch of [true, false]) {
    const g = simulation(touch);
    g.queue.length = 300;
    const updates = Array.from({ length: 60 }, () => g.frame(1 / 60)).filter(Boolean).length;
    assert.equal(g.fx.mobileLoad, touch ? 1 : 0);
    if (touch) assert.ok(updates >= 8 && updates <= 12);
    else assert.equal(updates, 60);
  }
});

test('secondary detail adapts only to sustained slow frames on touch devices', () => {
  const g = simulation(true);
  g.queue.length = 300;
  for (let i = 0; i < 5; i++) g.frame(0.055);
  assert.equal(g.fx.limitDetails, false);
  g.frame(0.055);
  assert.equal(g.fx.limitDetails, true);
  for (let i = 0; i < 10; i++) g.frame(1 / 60);
  assert.equal(g.fx.limitDetails, false);
  const desktop = simulation(false);
  for (let i = 0; i < 12; i++) desktop.frame(0.08);
  assert.ok(!desktop.fx.limitDetails);
});
