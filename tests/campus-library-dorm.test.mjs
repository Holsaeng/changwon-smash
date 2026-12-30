import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const g = createContext({ window: {}, document: { querySelector: () => null } });
for (const file of ['assets/three.bc138621.min.js', 'src/city.js', 'src/campus-architecture.js', 'src/buildings.js'])
  runInContext(read(file).toString(), g);
const Batch = runInContext('Batch', g);
g.surface = () => 5;
const city = JSON.parse(gunzipSync(read(JSON.parse(read('src/pack.json')).city)));

function meshes(id) {
  const [h, type, name, poly] = city.buildings[id];
  const b = g.styleBuilding({ id, type, name, x: poly[0], z: poly[1], h, poly: [...poly] });
  const near = new Batch(), far = new Batch();
  const footprint = [...b.poly];
  near.build(b, true);
  far.build(b, false);
  assert.deepEqual(b.poly, footprint);
  assert.equal(b.id, id);
  assert.ok(near.pos.length / 9 < 800);
  assert.ok(far.pos.length / 9 < 160);
  for (const mesh of [near, far]) {
    assert.equal(mesh.pos.length, mesh.cl.length);
    assert.equal(mesh.pos.length, mesh.uv.length);
    assert.ok(mesh.pos.every(Number.isFinite));
  }
  return { b, near, far };
}

test('the library retains its inset upper floors at distance and the sign on the crown up close', () => {
  const { b, near, far } = meshes(5376);
  assert.equal(b.name, '중앙도서관');
  for (const mesh of [near, far]) {
    const rows = new Set();
    for (let i = 0; i < mesh.uv.length; i += 3) {
      if (Math.round(mesh.uv[i + 2]) === 1) rows.add(mesh.uv[i + 1]);
      if (mesh.pos[i+1] > b.y + b.h * .5) assert.ok(g.pointIn(mesh.pos[i], mesh.pos[i+2], b.poly));
    }
    assert.deepEqual([...rows].sort(), [0, 4, 6]);
  }
  const sign = near.uv.findIndex((v, i) => i % 3 === 2 && v === g.campusProfile(b).sign);
  assert.ok(near.pos[sign - 1] >= b.y + b.h - 2);
});

test('each dorm stair enclosure sits within its original footprint at both detail levels', () => {
  for (const id of [5379, 5380]) {
    const { b, near, far } = meshes(id);
    assert.equal(b.name, id === 5379 ? '제1한마생활관' : '제2한마생활관');
    for (const mesh of [near, far]) {
      const heights = new Set();
      for (let i = 0; i < mesh.pos.length; i += 3) {
        const x = mesh.pos[i], y = mesh.pos[i+1], z = mesh.pos[i+2];
        if (y <= b.y + b.h + 1) continue;
        assert.ok(g.pointIn(x, z, b.poly), [id, x, z].join(' '));
        heights.add(y);
      }
      assert.ok(heights.size >= (id === 5379 ? 4 : 2));
    }
  }
});
