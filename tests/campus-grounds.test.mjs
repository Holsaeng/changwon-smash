import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { gunzipSync } from 'node:zlib';

const g = createContext({document: {querySelector: () => null}, window: {}});
for (const file of ['assets/three.bc138621.min.js', 'src/city.js', 'src/campus-grounds.js']) {
  runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), g);
}
const { city } = JSON.parse(readFileSync(new URL('../src/pack.json', import.meta.url)));
const { areas } = JSON.parse(gunzipSync(readFileSync(new URL('../' + city, import.meta.url))));

test('campus decorations match both triangles of a non-planar terrain cell', () => {
  const t = {x: 0, z: 0};
  const pos = {getY: i => [0, 8, 12, 32][i]};
  assert.equal(g.campusMeshHeight(t, pos, 1, 128, 128), 5);
  assert.equal(g.campusMeshHeight(t, pos, 1, 384, 384), 21);
});

test('pack campus geometry is batched once per occupied tile and shared on reload', () => {
  const as = areas.filter(a => a[1] === '경남대학교');
  assert.equal(as.length, 1);
  const meshes = [];
  for (const i of [-9, -8]) for (const j of [3, 4]) {
    const t = {x: i * 512, z: j * 512, as, group: new g.THREE.Group()};
    g.addCampusGrounds(t, {getY: k => k / 100}, 40);
    assert.ok(t.group.children.length <= 1);
    meshes.push(...t.group.children);
  }
  assert.equal(meshes.length, 2);
  for (const m of meshes) {
    assert.equal(m.geometry, meshes[0].geometry);
    assert.equal(m.material, meshes[0].material);
    assert.ok(m.count <= 90);
    assert.ok(m.instanceMatrix.array.every(Number.isFinite));
  }
});
