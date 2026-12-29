import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('campus inspection, movement, touch, and orbit restoration', () => {
  const ctx = vm.createContext({
    cam: {}, nav: { x: 19, z: 26, dist: 215, yaw: 1, pitch: 0.4 },
    world: { classList: { remove() {} } }, document: { dispatchEvent() {} },
    CustomEvent: class {}, inTour: () => false, timeAttack: { active: false }, followMode: false,
    pointers: new Map(), keys: new Set(), clock: 1,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), nearby() {},
  });
  vm.runInContext(readFileSync('src/campus-grounds.js', 'utf8'), ctx);
  vm.runInContext(readFileSync('src/campus-camera.js', 'utf8'), ctx);
  const before = { ...ctx.nav };
  ctx.setCampusCamera('walk');
  assert.equal(ctx.campusZoomLimit(ctx.nav.x, ctx.nav.z), 38);
  const { x, z } = ctx.nav;
  ctx.pointers.set(1, { time: 0 });
  ctx.campusMove(0.1);
  assert.ok(Math.abs(Math.hypot(ctx.nav.x - x, ctx.nav.z - z) - 0.6) < 1e-8);
  ctx.setCampusCamera('fly');
  ctx.campusLift(999);
  assert.equal(vm.runInContext('campusLens.height', ctx), 360);
  ctx.setCampusCamera('orbit');
  assert.deepEqual(ctx.nav, before);
  assert.equal(ctx.campusZoomLimit(before.x, before.z), 98);
  ctx.timeAttack.active = true;
  ctx.setCampusCamera('walk');
  assert.equal(ctx.campusCameraMode(), 'orbit');
});
