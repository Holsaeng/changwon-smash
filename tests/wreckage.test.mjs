import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

const g = createContext({
  window: {},
  document: { querySelector: () => null },
  shadowDirty: false,
  showSim: true,
});
for (const file of ['assets/three.bc138621.min.js', 'src/city.js', 'src/buildings.js']) {
  new Script(readFileSync(new URL('../' + file, import.meta.url), 'utf8')).runInContext(g);
}
new Script('facadeMat = new T.MeshBasicMaterial(); globalThis.Batch = Batch;').runInContext(g);
const T = g.THREE;
g.surface = () => 5;

function tile(lod, count = 12) {
  const group = new T.Group();
  const blocks = new T.Mesh(new T.BufferGeometry());
  blocks.geometry.setIndex(new T.BufferAttribute(new Uint16Array(count * 3), 1));
  const t = { lod, group, blocks, bs: [] };
  for (let id = 0; id < count; id++) {
    const x = 2000 + id * 12,
      z = 1000;
    t.bs.push({
      t,
      id,
      x,
      z,
      y: 5,
      w: 10,
      d: 10,
      radius: 7,
      color: 0xcccccc,
      roof: 0xeefabc,
      poly: [x - 5, z - 5, x + 5, z - 5, x + 5, z + 5, x - 5, z + 5],
      tri: [
        [0, 1, 2],
        [0, 2, 3],
      ],
      first: id * 3,
      end: id * 3 + 3,
      dead: false,
    });
  }
  return t;
}

function compare(t) {
  const geo = t.wreck.geometry;
  const original = new g.Batch();
  for (const b of t.wreck.userData.spans.keys()) original.wreck(b, t.lod === 2);
  const ref = original.mesh().geometry;
  assert.equal(geo.drawRange.count, ref.attributes.position.count);
  assert.equal(t.wreck.userData.spans.size, t.bs.filter((b) => b.dead).length);
  for (const [key, attr] of Object.entries(ref.attributes)) {
    const arr = geo.attributes[key].array;
    if (key === 'normal') {
      assert.ok(attr.array.every((v, i) => Math.abs(arr[i] - v) < 1e-6));
    } else assert.deepEqual(arr.subarray(0, attr.array.length), attr.array);
  }
  const v = new T.Vector3();
  for (let i = 0; i < geo.drawRange.count; i++) {
    v.fromBufferAttribute(geo.attributes.position, i);
    assert.ok(geo.boundingSphere.distanceToPoint(v) < 1e-6);
  }
  assert.equal(t.group.children.length, 1);
}

for (const lod of [1, 2])
  test('wreckage keeps all triangles across waves, repairs and undo at LOD ' + lod, () => {
    const t = tile(lod);
    for (const id of [8, 1, 3, 5, 2, 11]) {
      g.toggle(t.bs[id], true);
      g.updateWreckage(t);
      compare(t);
    }
    const mesh = t.wreck,
      geo = mesh.geometry;
    g.toggle(t.bs[1], false);
    g.toggle(t.bs[5], false);
    g.updateWreckage(t);
    compare(t);
    assert.equal(t.wreck.geometry, geo);
    for (const attr of Object.values(geo.attributes)) attr.clearUpdateRanges();
    const prev = geo.drawRange.count;
    g.toggle(t.bs[1], true);
    g.updateWreckage(t);
    compare(t);
    assert.equal(t.wreck, mesh);
    assert.equal(geo.attributes.position.updateRanges[0].start, prev * 3);
    for (const b of t.bs) g.toggle(b, false);
    g.updateWreckage(t);
    assert.equal(t.group.children.length, 0);
    assert.equal(t.wreck, null);
  });

test('culled buildings retain pending GPU index uploads between frames', () => {
  const t = tile(2);
  g.toggle(t.bs[3], true);
  new Script('idxDirty.clear()').runInContext(g);
  g.toggle(t.bs[10], true);
  const ranges = t.blocks.geometry.index.updateRanges;
  assert.equal(ranges.length, 1);
  assert.equal(ranges[0].start, 9);
  assert.equal(ranges[0].count, 24);
});
