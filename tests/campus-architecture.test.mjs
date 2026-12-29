import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const g = createContext({ window: {}, document: { querySelector: () => null } });
for (const path of ['assets/three.bc138621.min.js', 'src/city.js', 'src/campus-architecture.js', 'src/buildings.js'])
  runInContext(read(path).toString(), g);
const Batch = runInContext('Batch', g);
g.surface = () => 5;
runInContext('Math.random = () => { throw Error("gameplay RNG") }', g);

test('named campus footprints have stable profiles and bounded near-only detail', () => {
  const city = JSON.parse(gunzipSync(read(JSON.parse(read('src/pack.json')).city)));
  const signs = new Set();
  for (const [h, type, name, poly] of city.buildings) {
    const x = poly[0], z = poly[1];
    const profile = g.campusProfile({ x, z, name });
    if (!profile) continue;
    const b = g.styleBuilding({ id: signs.size, type, name, x, z, h, poly });
    assert.equal(b.h, profile.height);
    assert.equal(b.floors, profile.floors);
    const near = new Batch(), far = new Batch(), debris = new Batch();
    near.build(b, true);
    far.build(b, false);
    debris.wreck(b, true);
    const sign = name === '본관' ? 25 : profile.sign;
    const hasSign = batch => batch.uv.some((v,i) => i % 3 === 2 && v === sign);
    assert.ok(hasSign(near), name);
    assert.ok(!hasSign(far) && !hasSign(debris));
    assert.ok(near.pos.every(Number.isFinite));
    if (name === '본관') {
      assert.equal(g.hallWalkHeight(-4142.25, 2128.65, 5), 8.65);
      assert.equal(g.hallWalkHeight(-4097.68, 2134.85, 5), 5);
      b.dead = true;
      assert.equal(g.hallWalkHeight(-4142.25, 2128.65, 5), 5);
    }
    assert.ok((near.pos.length - far.pos.length) / 9 < 1000, name);
    signs.add(profile.sign);
  }
  assert.equal(signs.size, 21);
  assert.ok(Math.max(...signs) < 50);
  assert.equal(g.campusProfile({ name: '본관', x: 0, z: 0 }), null);
});

test('campus DEM preserves local elevation and blends into the regional scale', () => {
  assert.equal(g.terrainScale(-4158 + 500, 2126 - 500), 1);
  assert.equal(g.terrainScale(0, 0), 0.76);
  let prev = 1;
  for (let d = 720; d <= 1400; d++) {
    const scale = g.terrainScale(-4158 + d, 2126);
    assert.ok(scale <= prev && prev - scale < 0.00054);
    prev = scale;
  }
  assert.equal(prev, 0.76);
});
