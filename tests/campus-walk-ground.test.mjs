import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createContext, runInContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const pack = JSON.parse(read('src/pack.json'));
const g = createContext({
  document: {querySelector: () => null}, window: {}, navigator: {maxTouchPoints: 5},
  matchMedia: () => ({matches: true}), gridMeta: pack.meta,
  elevation: new Int16Array(Uint8Array.from(gunzipSync(read(pack.dem))).buffer),
});
for (const file of ['assets/three.bc138621.min.js', 'src/city.js', 'src/campus-grounds.js',
  'src/terrain.js', 'src/campus-architecture.js', 'src/campus-camera.js', 'src/scene.js']) {
  runInContext(read(file).toString(), g);
}
// Keep the game's real DEM, pond, terrain triangulation and camera. Skip canvas painting.
const { nav, camera } = runInContext(`
  heights = elevation;
  meta = gridMeta;
  meta.x0 = X(meta.west); meta.z0 = Z(meta.north);
  meta.sx = 1 / (91000 * meta.dx); meta.sz = 1 / (111000 * meta.dy);
  paint = () => null;
  streetLights = () => [];
  camera = new T.PerspectiveCamera();
  sun = new T.DirectionalLight();
  scene = { fog: new T.Fog(0) };
  ({ nav, camera })
`, g);
g.indexCampusPond(JSON.parse(gunzipSync(read(pack.city))).areas);

function height(x, z) {
  Object.assign(nav, { x, z });
  g.updateCamera(0);
  return camera.position.y;
}

test('engineering approach follows the loaded terrain in both LODs, even after a tile reload', () => {
  const tile = g.tile(-8, 4);
  const T = g.THREE;
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
  runInContext("campusLens = { mode: 'walk', height: 1.8, tilt: .27 }", g);
  const route = [[-4077, 2182], [-4077, 2184], [-4077, 2186], [-4077, 2193], [-4070, 2204]];
  for (const detailed of [true, false, true]) {
    tile.group = new T.Group();
    g.makeGround(tile, detailed);
    for (const [x, z] of route) {
      ray.ray.origin.set(x, 1000, z);
      const [hit] = ray.intersectObject(tile.ground);
      const clearance = height(x, z) - hit.point.y;
      assert.ok(Math.abs(clearance - 1.8) < .001, `clearance ${clearance} at ${x}, ${z}`);
    }
    tile.ground = null;
    assert.equal(height(-4077, 2184), g.surface(-4077, 2184) + 1.8);
  }
});

test('walking crosses the snapped edge between coarse and detailed tiles continuously', () => {
  runInContext("campusLens = { mode: 'walk', height: 1.8, tilt: 0 }", g);
  for (const i of [-9, -8]) {
    const tile = g.tile(i, 4);
    tile.group = new g.THREE.Group();
    g.makeGround(tile, i === -8);
  }
  for (const z of [2182, 2186, 2193, 2204]) {
    const seam = height(-4096, z);
    for (const dx of [-.001, .001]) assert.ok(Math.abs(height(-4096 + dx, z) - seam) < .002);
  }
});

test('flight stays relative to the elevation field over the same slope', () => {
  const tile = g.tile(-8, 4);
  tile.group = new g.THREE.Group();
  g.makeGround(tile, true);
  runInContext("campusLens = { mode: 'fly', height: 12, tilt: 0 }", g);
  assert.equal(height(-4077, 2184), g.surface(-4077, 2184) + 12);
});
