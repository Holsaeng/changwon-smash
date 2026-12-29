import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, Script } from 'node:vm';
import test from 'node:test';
import { bundleEffects } from '../scripts/effects.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const g = createContext({});
new Script(read('assets/three.bc138621.min.js')).runInContext(g);
new Script(bundleEffects((name) => read('src/' + name))).runInContext(g);
function shot(finish, reducedMotion = false) {
  const camera = new g.THREE.PerspectiveCamera();
  camera.position.set(0, 220, 270);
  const fx = new g.CityFX(new g.THREE.Scene(), camera);
  fx.mobileLoad = 0.3;
  fx.reducedMotion = reducedMotion;
  fx.breakBuilding({ x: 20, y: 0, z: 0, h: 12, w: 16, d: 12, angle: 0, color: 0x998877,
    roof: 0xffaa44, finish }, 'meteor', 0, 0);
  for (const pool of [fx.pieces, fx.puffs, fx.stars]) pool.clear();
  fx.update(0.08);
  return fx;
}

test('glass glints retire under mobile pressure and stay off through recovery', () => {
  const fx = shot('glass');
  assert.equal(fx.flares.mesh.count, 4);
  fx.slowFrames = 6;
  fx.update(0.01);
  assert.equal(fx.flares.mesh.count, 0);
  assert.equal(fx.cubes.mesh.count, 2);
  fx.slowFrames = 0;
  fx.update(0.01);
  assert.equal(fx.flares.mesh.count, 0);
  assert.equal(shot('glass', true).flares.mesh.count, 0);
});

test('concrete lowers its first storey, tiles slide and folded metal sheets share a hinge', () => {
  const plain = shot('plain');
  const slab = shot('concrete');
  assert.ok(slab.panels.mesh.instanceMatrix.array[13] < plain.panels.mesh.instanceMatrix.array[13]);
  const tile = shot('tile');
  assert.ok(tile.cubes.mesh.instanceMatrix.array[12] > plain.cubes.mesh.instanceMatrix.array[12]);
  const metal = shot('metal');
  const m = metal.cubes.mesh.instanceMatrix.array;
  assert.equal(metal.cubes.mesh.count, 2);
  assert.notEqual(m[13], m[29]);
  for (let i = 0; i < 3; i++)
    assert.ok(Math.abs(m[12+i] + m[i]/2 - m[28+i] + m[16+i]/2) < 1e-5);
  assert.equal(shot('metal', true).cubes.mesh.count, 1);
});
