import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';
import { bundleEffects } from '../scripts/effects.mjs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const three = new Script(read('assets/three.bc138621.min.js'));
const effects = new Script(bundleEffects((file) => read('src/' + file)));

function replay(raining, reduced = false, water = false) {
  const g = createContext({ innerHeight: 844, matchMedia: () => ({ matches: reduced }) });
  three.runInContext(g);
  effects.runInContext(g);
  const camera = new g.THREE.PerspectiveCamera(38, 0.46, 1, 6000);
  camera.position.set(0, 380, 480);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const fx = new g.CityFX(new g.THREE.Scene(), camera);
  fx.raining = raining;
  fx.ground = () => water ? 0 : 10;
  fx.mobileLoad = 1;
  const impacts = [];
  fx.onImpact = (tool) => impacts.push(tool);
  new Script('let calls = 0; Math.random = () => (++calls * 0.61803) % 1').runInContext(g);
  fx.cast('smash', 0, fx.ground(), 0, 30);
  fx.update(0.08);
  const flares = fx.flares.mesh.count;
  fx.clear();
  for (const id of ['firestorm', 'collapse', 'collision', 'fracture']) {
    fx.fusion(id, 0, fx.ground(), 0, 150);
    assert.equal(fx.fusions.live[0].id, id);
    for (let i = 0; i < 12; i++) fx.update(0.1);
    assert.equal(fx.fusions.live.length, 0);
  }
  assert.deepEqual(impacts, ['smash']);
  return { flares, calls: new Script('calls').runInContext(g) };
}

test('rain adds bounded droplet glints on land without changing the random sequence', () => {
  const dry = replay(false), wet = replay(true);
  assert.equal(wet.calls, dry.calls);
  assert.equal(wet.flares - dry.flares, 2);
  assert.deepEqual(replay(true, true), replay(false, true));
  assert.deepEqual(replay(true, false, true), replay(false, false, true));
});
