import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';
import { bundleEffects } from '../scripts/effects.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const three = new Script(read('assets/three.bc138621.min.js'));
const effects = new Script(bundleEffects((name) => read('src/' + name)));

function city() {
  const g = createContext({});
  three.runInContext(g);
  effects.runInContext(g);
  const camera = new g.THREE.PerspectiveCamera(38, 1, 1, 4000);
  camera.position.set(0, 480, 640);
  const fx = new g.CityFX(new g.THREE.Scene(), camera);
  fx.mobileLoad = 1;
  return fx;
}

test('mobile pressure retires small sparks but keeps bright streaks and repair crosses', () => {
  const fx = city();
  const p = { t: 0.1, life: 1, size: 2, vx: 1, vy: 1, vz: 0, x: 0, y: 0, z: 0, g: 1,
    c: fx.flares.mesh.material.color };
  fx.slowFrames = 3;
  assert.equal(fx.drawStar(p), false);
  assert.equal(fx.drawStar({ ...p, plus: true }), true);
  assert.equal(fx.drawStar({ ...p, size: 4 }), true);
  fx.mobileLoad = 0;
  assert.equal(fx.drawStar(p), true);
});

function building(x, h = 12) {
  return { x, y: 5, z: 0, h, w: 12, d: 9, angle: 0, color: 0x998877, roof: 0x44ffaa };
}

// Isolate the silhouette from the normal tumbling debris batches.
function removeDebris(fx) {
  fx.pieces.clear();
  fx.puffs.clear();
  fx.stars.clear();
}

test('mobile keeps six nearest silhouettes, reuses three solid pieces and dims floor lights in sequence', () => {
  const fx = city();
  fx.setNight(true);
  for (let i = 10; i > 0; i--) fx.breakBuilding(building(i * 20), 'meteor', 0, 0);
  assert.deepEqual(Array.from(fx.collapses.live, (p) => p.x).sort((a, b) => a - b), [20, 40, 60, 80, 100, 120]);
  removeDebris(fx);
  fx.update(0.1);
  assert.equal(fx.panels.mesh.count, 12);
  assert.equal(fx.cubes.mesh.count, 6);
  assert.equal(fx.flares.mesh.count, 48);
  fx.update(0.1);
  assert.equal(fx.flares.mesh.count, 24);
  fx.update(0.1);
  fx.update(0.1);
  assert.equal(fx.flares.mesh.count, 0);
  fx.clearCollapse(60, 0, 21);
  assert.equal(fx.collapses.live.length, 3);
  fx.restoreBuilding(building(20));
  assert.equal(fx.collapses.live.length, 2);
  fx.clear();
  assert.equal(fx.collapses.live.length, 0);
});

test('low roof lifts before dropping; high rise settles, reduced motion stays vertical, distant hits skip detail', () => {
  const fx = city();
  fx.breakBuilding(building(2000), 'meteor', 0, 0);
  assert.equal(fx.collapses.live.length, 0);
  fx.breakBuilding(building(20), 'meteor', 0, 0);
  fx.breakBuilding(building(-20, 55), 'meteor', 0, 0);
  removeDebris(fx);
  fx.update(0.12);
  const positions = fx.cubes.mesh.instanceMatrix.array;
  assert.ok(positions[12] > 20 && positions[13] > 17);
  assert.ok(positions[28] < -20 && positions[29] === 60);
  fx.reducedMotion = true;
  fx.update(0.12);
  assert.equal(positions[12], 20);
  assert.equal(positions[28], -20);
  for (let i = 0; i < 6; i++) fx.update(0.1);
  assert.equal(fx.collapses.live.length, 0);
});
