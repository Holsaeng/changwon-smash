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

test('walking respects both gateposts, the horse and the mapped Woryeong shoreline', () => {
  g.indexCampusPond(areas);
  for (const [x, z] of [[-3963, 2129.5], [-3957, 2114.5], [-4085, 2129], [-4020, 2145]]) {
    assert.equal(g.campusObstacle(x, z), true);
  }
  assert.equal(g.campusObstacle(-3960, 2122), false);
  for (let x = -4041; x < -4013; x += 0.25) {
    assert.equal(g.campusObstacle(x, g.deckZ(x)), false);
  }
  assert.equal(g.campusObstacle(-4025, g.deckZ(-4025) + 1.8), true);
  assert.equal(g.campusObstacle(-4025, g.deckZ(-4025) - 1.8), true);
});

test('deck elevation matches the rendered planks and blends onto land', () => {
  const t = {x: -4096, z: 2048, as: areas.filter(a => a[1] === '경남대학교'), group: new g.THREE.Group()};
  g.addCampusGrounds(t, {getY: () => 10}, 40);
  assert.ok(Math.abs(g.campusDeckHeight(-4020, g.deckZ(-4020), 10) - 10.41) < 1e-5);
  assert.equal(g.campusDeckHeight(-4040, g.deckZ(-4040), 10), 10);
  assert.equal(g.campusDeckHeight(-4020, 2145, 10), 10);
});

test('Woryeong stays level at both banks, including nearby high-detail triangle vertices', () => {
  runInContext('pondLevel = 24', g);
  try {
    for (const x of [-4039, -4027, -4015]) {
      assert.equal(g.pondSurface(x, g.deckZ(x), x / 100), 24);
    }
    const pond = areas.find(([type, , p]) => type === 'water' && g.pointIn(-4020, 2145, p))[2];
    for (let i = 0; i < pond.length; i += 2) {
      assert.equal(g.pondSurface(pond[i] + 12.8, pond[i + 1] - 12.8, 33), 24);
    }
    assert.equal(g.pondSurface(-4142, 2128, 33), 33);
  } finally {
    runInContext('pondLevel = undefined', g);
  }
});
