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

test('pressure during a fall keeps the nearest three at the current camera without replay on recovery', () => {
  const fx = city();
  const hit = (x) => fx.breakBuilding(building(x), 'smash', x - 5, 0);
  const visible = () => Array.from(fx.collapses.live, (p) => p.x).sort((a, b) => a - b);
  for (const x of [20, 40, 60, 80, 100, 120]) hit(x);
  removeDebris(fx);
  fx.update(0.03);
  assert.equal(fx.panels.mesh.count, 12);
  fx.camera.position.x = 120;
  fx.limitDetails = true;
  fx.update(0.05);
  assert.deepEqual(visible(), [80, 100, 120]);
  assert.equal(fx.panels.mesh.count, 6);
  assert.ok(fx.collapses.live.every((p) => p.t === 0.08));
  hit(110);
  assert.deepEqual(visible(), [100, 110, 120]);
  fx.limitDetails = false;
  fx.update(0.03);
  assert.deepEqual(visible(), [100, 110, 120]);
  hit(90);
  assert.deepEqual(visible(), [90, 100, 110, 120]);
});

test('repair cleanup follows the source of moving debris and preserves adjacent damage and independent casts', () => {
  for (const radius of [0, 30]) {
    const fx = city();
    const a = { ...building(20), industrial: true }, b = building(100);
    fx.cast('meteor', 20, 5, 0, 60);
    for (const target of [a, b]) fx.breakBuilding(target, 'smash', 0, 0);
    const pieces = fx.pieces.live;
    assert.ok(pieces.some((p) => p.bx === a.x));
    const nearby = pieces.filter((p) => p.bx === b.x);
    assert.ok(nearby.length);
    for (const p of pieces) p.x = p.bx === a.x ? b.x : a.x;
    assert.ok(fx.casts.live.some((c) => c.tool === 'chain'));
    fx.clearBuildingDebris(radius ? 0 : a.x, 0, radius);
    assert.equal(pieces.length, nearby.length);
    assert.ok(pieces.every((p) => p.bx === b.x));
    assert.ok(fx.puffs.live.every((p) => p.bx !== a.x));
    assert.ok(fx.stars.live.every((p) => p.building !== a));
    assert.deepEqual(Array.from(fx.casts.live, (c) => c.tool), ['meteor']);
    assert.deepEqual(Array.from(fx.collapses.live, (p) => p.x), [b.x]);
    fx.breakBuilding(a, 'smash', 0, 0);
    assert.ok(pieces.some((p) => p.bx === a.x));
    fx.restoreBuilding(a);
    fx.update(0.03);
    assert.ok(pieces.every((p) => p.bx === b.x));
    assert.equal(fx.scans.live.length, 1);
  }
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
