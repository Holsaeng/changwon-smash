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
const { areas, roads } = JSON.parse(gunzipSync(readFileSync(new URL('../' + city, import.meta.url))));

test('campus decorations match both triangles of a non-planar terrain cell', () => {
  const t = {x: 0, z: 0};
  const pos = {getY: i => [0, 8, 12, 32][i]};
  assert.equal(g.campusMeshHeight(t, pos, 1, 128, 128), 5);
  assert.equal(g.campusMeshHeight(t, pos, 1, 384, 384), 21);
});

test('pack campus geometry is batched once per occupied tile and shared on reload', () => {
  g.indexCampusPond(areas);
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

test('four wider bridge end posts preserve the full walking corridor', () => {
  const posts = [];
  g.addPondDeck((...box) => { if (box[3] === .42) posts.push(box); }, 10);
  assert.equal(posts.length, 4);
  for (const [x, , z, width, , depth, , yaw] of posts) {
    const offset = Math.abs(z - g.deckZ(x));
    const extent = (Math.abs(Math.sin(yaw)) * width + Math.cos(yaw) * depth) / 2;
    assert.ok(offset - extent >= 1.35 + .32);
    assert.ok(g.campusObstacle(x, z));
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

test('Woryeong arch follows the mapped crossing and walkers match each sloped panel', () => {
  const [, path] = roads.find(([kind, p]) => kind === 'footway' && p[0] === -4038.3 && p[2] === -4013.3);
  const panels = [];
  g.addPondDeck((...box) => { if (box[5] === 3.8) panels.push(box); }, 10);
  assert.equal(panels.length, 6);
  const [x0, z0, x1, z1] = path;
  for (let i = 0; i <= 100; i++) {
    const x = x0 + (x1 - x0) * i / 100, z = z0 + (z1 - z0) * i / 100;
    const [cx, cy, , , thickness, , , yaw, tilt] = panels[Math.min(5, Math.floor(i * 6 / 100))];
    assert.ok(Math.abs(g.deckZ(x) - z) < 1e-6);
    const top = cy + (x - cx) / Math.cos(yaw) * Math.tan(tilt) + thickness / (2 * Math.cos(tilt));
    assert.ok(Math.abs(g.campusDeckHeight(x, z, 10) - top) < .002);
  }
  assert.ok(g.campusDeckHeight(-4025.8, g.deckZ(-4025.8), 10) > 10.9);
  assert.equal(g.campusDeckHeight(-4040, g.deckZ(-4040), 10), 10);
  assert.equal(g.campusDeckHeight(-4020, 2145, 10), 10);
});

test('the two-stage spillway stays inside the blocked upper basin', () => {
  g.indexCampusPond(areas);
  const pieces = [];
  g.addPondBanks((...box) => pieces.push(box), 10);
  assert.ok(pieces.length >= 8);
  for (const [x, , z] of pieces) {
    assert.equal(g.campusObstacle(x, z), true);
    assert.ok(z > g.deckZ(x));
  }
});

test('shore stones follow the water mask and ramps match the walking surface', () => {
  g.indexCampusPond(areas);
  const stones = [], ramps = [];
  g.addPondRocks((...box) => stones.push(box), 10, runInContext('campusPond', g));
  assert.ok(stones.length >= 10);
  for (const [x, , z] of stones) {
    assert.ok(g.pondBankDistanceSq(x,z) < 1e-8);
    assert.ok(Math.abs(z-g.deckZ(x)) >= 4);
  }
  g.addPondDeck((...box) => { if (box[5] === 3.76) ramps.push(box); }, 10);
  assert.equal(ramps.length, 2);
  for (const [cx, cy, , , thickness, , , yaw, tilt] of ramps) {
    for (const offset of [-.5, 0, .5]) {
      const x = cx + offset;
      const top = cy + offset / Math.cos(yaw) * Math.tan(tilt) + thickness / (2*Math.cos(tilt));
      assert.ok(Math.abs(g.campusDeckHeight(x,g.deckZ(x),10)-top) < .002);
    }
  }
});

test('pond plantings keep the crossing clear and separate the shrub and blossom layers', () => {
  g.indexCampusPond(areas);
  const plants = [];
  g.campusPlantings({x:-4096,z:2048}, (...args) => plants.push(args));
  assert.ok(plants.some(([, , r, , ratio, lift]) => 2*r*ratio+lift < 1.6));
  assert.ok(plants.some(([, , r, , ratio, lift]) => 2*r*ratio+lift > 7));
  for (const [x,z,r] of plants) {
    assert.equal(g.campusObstacle(x,z), false);
    assert.ok(Math.abs(z-g.deckZ(x)) > r+1.4);
  }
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
