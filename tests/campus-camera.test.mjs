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
  vm.runInContext(readFileSync('src/campus-architecture.js', 'utf8'), ctx);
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

function walkingScene() {
  const ctx = vm.createContext({
    nav: {}, keys: new Set(['KeyW']), pointers: new Map(),
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), nearby() {},
  });
  for (const file of ['campus-grounds', 'campus-architecture', 'campus-camera']) {
    vm.runInContext(readFileSync('src/' + file + '.js', 'utf8'), ctx);
  }
  vm.runInContext("campusLens = {mode:'walk'}; hallSteps = {b:{dead:false}, foot:29, rise:6}", ctx);
  ctx.walk = ([x,z], yaw, dt, n) => {
    Object.assign(ctx.nav, {x,z,yaw});
    for (let i = 0; i < n; i++) ctx.campusMove(dt);
    return [ctx.nav.x, ctx.nav.z];
  };
  return ctx;
}

test('column bases block walkers but each aisle stays open through destruction and repair', () => {
  const g = walkingScene(), yaw = Math.atan2(.9905,.1378);
  const clearance = vm.runInContext('hallEntry.plinth / 2 + walkerRadius',g);
  for (const r of vm.runInContext('hallEntry.columns',g)) {
    const column = g.hallPoint(r,4.45);
    for (const dead of [false,true,false]) {
      vm.runInContext('hallSteps.b.dead = ' + dead, g);
      assert.equal(g.campusBlocked(...column), !dead);
    }
    const [x,z] = g.walk(g.hallPoint(r,1.8), yaw + Math.PI, .5, 2);
    assert.ok(Math.hypot(x-column[0],z-column[1]) >= clearance - .002);
  }
  for (const r of [-10.04,-5.02,0,5.02,10.04]) {
    const [x,z] = g.walk(g.hallPoint(r,17),yaw,1/60,150);
    const [u,v] = g.hallPoint(r,2);
    assert.ok(Math.hypot(x-u,z-v)<.01);
  }
});

test('landing extends beyond stairs and cannot be entered or left through its drop', () => {
  const g = walkingScene(), yaw = Math.atan2(.9905,.1378);
  for (const side of [-1,1]) {
    const top = g.hallPoint(side*14,2);
    assert.equal(g.hallWalkHeight(...top,28),35);
    const end = g.walk(top,yaw+side*Math.PI/2,.08,20);
    assert.equal(g.hallWalkHeight(...end,28),35);
    const outside = g.walk(g.hallPoint(side*18,2),yaw-side*Math.PI/2,.08,20);
    assert.equal(g.hallWalkHeight(...outside,28),28);
  }
  assert.ok(Math.abs(g.hallWalkHeight(...g.hallPoint(0,16),28)-28)<.01);
  vm.runInContext('hallSteps.b.dead = true', g);
  assert.equal(g.hallWalkHeight(...g.hallPoint(0,3),28),28);
});

test('the two flights contain 33 risers and join the same continuous walk surface', () => {
  const g = walkingScene(), h = vm.runInContext('hallEntry',g);
  assert.equal(g.campusProfile({name:'본관', x:h.x, z:h.z}).floors,4);
  assert.deepEqual([h.columns.length, h.shaft, h.diameter],[6, 6.85, .7]);
  const risers = [];
  g.hallStairMesh({
    tri() {},
    face(x,z,u,v,low,high) {
      if (Math.hypot(x-u,z-v) > 20) risers.push({width:Math.hypot(x-u,z-v),high});
    },
  },29,6,true);
  assert.equal(risers.length,33);
  assert.ok(risers[0].width > risers.at(-1).width);
  for (const [i,step] of risers.entries()) {
    const f = h.bottom - (h.bottom - h.top) * (i+1) / risers.length;
    assert.ok(Math.abs(g.hallWalkHeight(...g.hallPoint(0,f),29) - step.high) < .001);
  }
  for (const side of [-1,1]) {
    const approach = g.hallPoint(side*12, h.bottom + 1);
    const end = g.walk(approach, Math.atan2(h.cos,h.sin), .5, 5);
    assert.ok(g.hallWalkHeight(...end,29) < 33);
    assert.ok(g.hallWalkHeight(...end,29) > 30);
  }
});

test('level side walls enclose the bronze bases and preserve both outside aisles', () => {
  const g = walkingScene(), h = vm.runInContext('hallEntry',g);
  const caps = [];
  g.hallStairMesh({
    tri(...vertices) {
      if (vertices[9] === 0xe3e1dc) caps.push([vertices[1], vertices[4], vertices[7]]);
    },
    face() {},
  },29,6,true);
  assert.equal(caps.length,8);
  for (const [index, heights] of caps.entries()) {
    const expected = index < 4 ? 29+6*h.lowerSteps/h.steps+h.lowerLip : 35+h.upperLip;
    assert.ok(heights.every(y => Math.abs(y-expected) < 1e-6));
  }
  for (const side of [-1,1]) {
    const pedestal = g.hallPoint(side*h.pedestal,h.bottom-.8);
    assert.equal(g.campusBlocked(...pedestal),true);
    // The outer column now occupies part of the former pedestal. Its inner edge stays clear.
    assert.equal(g.campusBlocked(...g.hallPoint(side*13.6,5.1)),false);
    let height = 29;
    for (let i=0; i<=140; i++) {
      const p = g.hallPoint(side*10.04,h.bottom-i*.1);
      assert.equal(g.campusBlocked(...p),false);
      const next = g.hallWalkHeight(...p,29);
      assert.ok(next >= height && next-height < .06);
      height = next;
    }
    assert.equal(height,35);
    vm.runInContext('hallSteps.b.dead = true',g);
    assert.equal(g.campusBlocked(...pedestal),false);
    vm.runInContext('hallSteps.b.dead = false',g);
  }
});

test('long and short frames cannot skip benches and lamp poles on either approach', () => {
  const g = walkingScene();
  const obstacles = vm.runInContext('[...campusBenches,...campusLamps]',g);
  assert.equal(obstacles.length,12);
  for (const [x,z] of obstacles) {
    for (const dt of [1/60,.08,.5]) for (const d of [1,-1]) {
      const [end] = g.walk([x-d*2,z],-d*Math.PI/2,dt,Math.ceil(1/dt));
      assert.ok((x-end)*d>.4);
    }
  }
});
