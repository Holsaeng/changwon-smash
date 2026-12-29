import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';
import { bundleEffects } from '../scripts/effects.mjs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const three = new Script(read('assets/three.bc138621.min.js'));
const effects = new Script(bundleEffects((file) => read('src/' + file)));

function setup() {
  const g = createContext({});
  three.runInContext(g);
  effects.runInContext(g);
  const camera = new g.THREE.PerspectiveCamera(38, 0.46, 1, 6000);
  camera.position.set(0, 380, 480);
  const fx = new g.CityFX(new g.THREE.Scene(), camera);
  fx.mobileLoad = 0.3;
  fx.ground = () => 10;
  return { g, fx };
}

test('ground dust spreads low while smoke rises downwind and drops rim shading under load', () => {
  const { fx, g } = setup();
  new Script('Math.random = () => { throw Error("unexpected random draw") }').runInContext(g);
  fx.dust(0, 0, 0, 0, 10, 0, 14, 1, fx.smokeColor);
  fx.dust(40, 0, 0, 10, 10, 0, 14, 1, fx.smokeColor, 40, 0, true);
  fx.update(0.1);
  const mesh = fx.puffMesh.mesh;
  const m = mesh.instanceMatrix.array;
  assert.equal(mesh.count, 2);
  assert.ok(m[12] > 0 && m[14] < 0 && m[13] > m[29]);
  assert.ok(m[28] > 41 && m[21] < m[5]);
  assert.ok(m[10] > 2 && m[26] === 1);
  fx.limitDetails = true;
  fx.update(0.1);
  assert.equal(m[10], 1);
  fx.limitDetails = false;
  fx.reducedMotion = true;
  fx.update(0.1);
  assert.equal(m[10], 1);
});

test('local undo retires smoke and fusion afterglow without clearing distant hits', () => {
  const { fx } = setup();
  for (const x of [0, 500]) {
    fx.dust(x, 0, 0, 0, 10, 0, 14, 1, fx.smokeColor);
    fx.fusion('firestorm', x, 0, 0, 60);
  }
  fx.update(0.1);
  fx.clearDust(0, 0, 60);
  fx.update(0.1);
  for (const pool of [fx.puffs, fx.fusions]) {
    assert.equal(pool.live.length, 1);
    assert.equal(pool.live[0].x, 500);
  }
  fx.clear();
  assert.equal(fx.puffMesh.mesh.count, 0);
});

test('overlap caps local smoke opacity without removing distant impacts or changing pool size', () => {
  const { fx } = setup();
  for (let i = 0; i < 20; i++) fx.dust(0, 0, 0, 0, 0, 0, 14, 1, fx.smokeColor);
  fx.dust(500, 0, 0, 0, 0, 0, 14, 1, fx.smokeColor);
  fx.update(0.1);
  const mesh = fx.puffMesh.mesh;
  assert.equal(fx.puffs.live.length, 21);
  assert.ok(mesh.count > 1 && mesh.count < 8);
  const local = mesh.geometry.attributes.fade.array.slice(0, mesh.count - 1);
  assert.ok(local.reduce((n, a) => n + a, 0) <= 0.861);
  fx.fusion('collision', 0, 0, 0, 100);
  assert.ok(fx.puffs.live[0].opacity < 0.5);
  assert.equal(fx.puffs.live.at(-1).opacity, 1);
  fx.clearDust(0, 0, 100);
  fx.update(0.1);
  assert.equal(fx.fusions.live.length, 0);
  assert.equal(fx.puffs.live.length, 1);
  assert.equal(fx.puffs.live[0].x, 500);
});

test('fusion afterglow is local, pressure-sensitive and never reappears during recovery', () => {
  const { fx } = setup();
  fx.fusion('collapse', 0, 0, 0, 100);
  fx.fusion('collision', 500, 0, 0, 100);
  fx.fusion('firestorm', 1, 0, 0, 100);
  const [old, far, latest] = fx.fusions.live;
  fx.update(0.1);
  assert.ok(old.dimmed && !far.dimmed && !latest.dimmed);
  assert.ok(old.trimGlow && !latest.trimGlow);
  fx.slowFrames = 3;
  fx.update(0.1);
  fx.slowFrames = 0;
  fx.update(0.1);
  assert.ok(latest.trimGlow);
  for (let i = 0; i < 10; i++) fx.update(0.1);
  assert.equal(fx.fusions.live.length, 0);
});
