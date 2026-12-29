import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

const read = (path) => new Script(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const three = read('assets/three.bc138621.min.js');
const scene = read('src/scene.js');
function street(reducedMotion = false) {
  const g = createContext({
    navigator: { maxTouchPoints: 5 },
    matchMedia: () => ({ matches: false }),
    fx: { reducedMotion, isWater: () => true, fusions: { live: [{ id: 'collapse' }] } },
    pier: { x: 100, z: 0, isPylon: true, dead: false },
  });
  three.runInContext(g);
  g.T = g.THREE;
  g.clamp = g.T.MathUtils.clamp;
  g.V = g.T.Vector3;
  g.front = new g.T.Vector4();
  g.light = new g.T.Vector4();
  g.wake = new g.T.Vector4();
  scene.runInContext(g);
  new Script(`
    skyUni = { uStreetFront: {value:front}, uStreetLight: {value:light}, uPierWake: {value:wake} };
    machangBridge = {zones:[pier]};
  `).runInContext(g);
  return g;
}

test('a collapse contracts then expands and survives overlapping tool impacts', () => {
  const g = street();
  g.startStreetWave('fusion', 0, 0, 120);
  g.updateStreetWave(0.05);
  const start = g.front.w;
  g.startStreetWave('laser', 80, 30, 20);
  assert.equal(g.front.x, 0);
  g.updateStreetWave(0.167);
  assert.ok(g.front.w < start && g.front.w < 0.01);
  g.updateStreetWave(0.4);
  assert.ok(g.front.w > start);
  g.updateStreetWave(0.15);
  assert.equal(g.front.z, 0);
  assert.equal(g.light.length(), 0);
  assert.equal(g.wake.length(), 0);
});

test('foam reaches an intact pier, disappears when destroyed and respects motion preferences', () => {
  for (const reduced of [false, true]) {
    const g = street(reduced);
    g.startStreetWave('meteor', 0, 0, 100);
    g.updateStreetWave(0.04);
    assert.equal(g.wake.length(), 0);
    g.updateStreetWave(0.2);
    assert.equal(g.wake.x, reduced ? 0 : g.pier.x);
    assert.equal(g.light.w > 0, !reduced);
    g.pier.dead = true;
    g.updateStreetWave(0.01);
    assert.equal(g.wake.length(), 0);
    g.startStreetWave('restore', 12, 0, 40);
    assert.equal(g.front.z, 0);
  }
});
