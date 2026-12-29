import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

function stadium(reducedMotion = false) {
  const ctx = createContext({
    window: {}, fx: { reducedMotion, mobileLoad: 1 }, weather: 'night',
    camera: { position: { x: -1600, y: 250, z: -2500 } },
  });
  for (const path of ['assets/three.bc138621.min.js', 'src/landmark-fx.js', 'src/landmarks.js']) {
    new Script(readFileSync(new URL('../' + path, import.meta.url), 'utf8')).runInContext(ctx);
  }
  const props = ctx.window.createLandmarkProps(new ctx.THREE.Scene());
  return { props, active: new Script('landmarkAnimations').runInContext(ctx), clear: ctx.clearLandmarkFx };
}

test('tower blackout keeps the hit state, then cancel and silent load discard transient matrices', () => {
  const { props, active, clear } = stadium();
  const [steel, , lights] = props.group.children;
  const { x, z } = props.items[0];
  const original = steel.instanceMatrix.array.slice(0, 16);
  assert.equal(props.hit(x, z, 1, 'bolt').length, 1);
  assert.equal(props.hit(x, z, 1, 'meteor').length, 0);
  props.update(0.15);
  assert.equal(lights.instanceMatrix.array[0], 0);
  assert.notEqual(lights.instanceMatrix.array[4 * 16], 0);
  props.update(0.45);
  assert.notDeepEqual(steel.instanceMatrix.array.slice(0, 16), original);
  assert.equal(props.brokenCount(), 1);
  clear();
  assert.equal(steel.instanceMatrix.array[0], 0);
  props.restore(x, z, 1);
  props.update(0.14);
  assert.equal(props.brokenCount(), 0);
  assert.equal(active.size, 1);
  props.hit(x, z, 1, 'smash', false);
  props.update(2);
  assert.equal(active.size, 0);
  assert.equal(steel.instanceMatrix.array[0], 0);
  props.restore(x, z, 1, false);
  assert.deepEqual(steel.instanceMatrix.array.slice(0, 16), original);
});

test('scoreboard separates without changing gameplay, mobile cap excludes distant structures', () => {
  for (const reduced of [true, false]) {
    const { props, active } = stadium(reduced);
    const { x, z } = props.items.find((p) => p.board);
    const steel = props.group.children[0].instanceMatrix.array;
    const initial = steel.slice();
    assert.equal(props.hit(x, z, 1, 'collapse').length, 1);
    props.update(0.33);
    if (reduced) assert.deepEqual(steel, initial);
    else assert.notDeepEqual(steel, initial);
    props.hit(x, z, 500, 'meteor');
    assert.equal(active.size, 2);
    assert.equal(props.brokenCount(), 9);
    props.reset();
    assert.equal(active.size, 0);
    assert.deepEqual(steel, initial);
  }
});
