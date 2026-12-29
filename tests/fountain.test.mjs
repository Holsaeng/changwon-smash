import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

function plaza(reducedMotion = false) {
  const g = createContext({
    window: {}, fx: { mobileLoad: 0.3, reducedMotion },
    camera: { position: { x: 7479, y: 150, z: -2924 } },
    surface: () => 3,
  });
  for (const file of ['assets/three.bc138621.min', 'src/landmark-fx', 'src/fountain', 'src/landmarks'])
    new Script(readFileSync(new URL('../' + file + '.js', import.meta.url), 'utf8')).runInContext(g);
  const props = g.window.createLandmarkProps(new g.THREE.Scene());
  const item = props.items.find((it) => it.isFountain);
  const mesh = props.group.children.find((m) => m.material.isMeshBasicMaterial);
  const matrix = new g.THREE.Matrix4();
  const data = (i) => {
    mesh.getMatrixAt(i, matrix);
    return matrix.elements;
  };
  const jets = [], rims = [];
  for (let i = 0; i < mesh.count; i++) {
    const e = data(i);
    if (Math.hypot(e[12] - item.x, e[14] - item.z) > 20) continue;
    if (e[5] > 4 && e[5] < 7) jets.push(i);
    if (e[5] > 0.23 && e[5] < 0.27) rims.push(i);
  }
  assert.equal(jets.length, 16);
  assert.equal(rims.length, 24);
  const radius = (i) => Math.hypot(data(i)[12] - item.x, data(i)[14] - item.z);
  const heights = () => jets.map((i) => data(i)[5]);
  const hit = (tool) => props.hit(item.x - 1, item.z, 2, tool);
  const restore = () => props.restore(item.x, item.z, 2);
  return { props, item, hit, restore, heights, waves: () => rims.map(radius), mesh, g };
}

test('fountain crests and jets reuse existing slots; repairs restart the centre before the rim', () => {
  const { props, item, hit, restore, heights, waves, mesh, g } = plaza();
  new Script('Math.random = () => { throw Error("unexpected gameplay RNG") }').runInContext(g);
  assert.equal(hit('meteor').length, 1);
  assert.equal(item.dead, true);
  assert.equal(hit('meteor').length, 0);
  for (let i = 0; i < 4; i++) props.update(0.1);
  const rings = waves();
  assert.ok(rings[0] > rings[16] && rings[0] < 19 && rings[16] > 4);
  assert.ok(heights().slice(8).every((h) => h > 0));
  assert.equal(restore().length, 1);
  assert.equal(item.dead, false);
  props.update(0.1);
  props.update(0.1);
  assert.ok(heights().slice(0, 8).every((h) => h === 0));
  assert.ok(heights().slice(8).every((h) => h > 0));
  for (let i = 0; i < 14; i++) props.update(0.1);
  assert.ok(heights().every((h) => h > 0));
  assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
});

test('slow frames spare centre jets and allow a complete repair', () => {
  const { props, hit, heights, restore, g } = plaza();
  g.fx.slowFrames = 6;
  hit('meteor');
  props.update(0.1);
  assert.ok(heights().slice(0, 8).every((h) => h === 0));
  assert.ok(heights().slice(8).every((h) => h > 0));
  restore();
  for (let i = 0; i < 15; i++) props.update(0.1);
  assert.ok(heights().every((h) => h > 0));
});

test('reduced motion fountain and cancellation do not leave detached jets', () => {
  const { props, hit, heights, g } = plaza(true);
  hit('bolt');
  props.update(0.1);
  assert.ok(heights().every((h) => h === 0));
  g.clearLandmarkFx();
  props.update(0.1);
  assert.ok(heights().every((h) => h === 0));
  props.reset();
  props.update(0.1);
  assert.ok(heights().every((h) => h > 0));
});
