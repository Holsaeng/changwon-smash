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
  'src/campus-paths.js', 'src/terrain.js', 'src/campus-architecture.js', 'src/buildings.js',
  'src/campus-camera.js', 'src/scene.js']) {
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

test('field stairways follow the loaded terrain and meet the engineering landings', () => {
  runInContext("campusLens = { mode:'walk', height:1.8, tilt:0 }",g);
  const city=JSON.parse(gunzipSync(read(pack.city)));
  const outlines=[5382,5383,5384].map(id=>city.buildings[id][3]);
  for (const i of [-8,-9]) {
    const tile=g.tile(i,4);
    tile.group=new g.THREE.Group();
    g.makeGround(tile,true);
    const mesh=runInContext('new Batch()',g);
    g.buildCampusPaths(mesh,tile);
    assert.ok(mesh.pos.every(Number.isFinite));
    for(const {s,levels} of tile.ground.userData.flights) {
      assert.ok(levels.at(-1)>levels[0]);
      let last;
      for(let k=0;k<=100;k++){
        const x=s.x+(s.u-s.x)*k/100,z=s.z+(s.v-s.z)*k/100;
        assert.ok(x>=tile.x && x<tile.x+512 && z>=tile.z && z<tile.z+512);
        assert.ok(!outlines.some(p=>g.pointIn(x,z,p)), 'entrance cannot run inside a building');
        assert.ok(!g.campusPathBlocked(x,z), 'centre line must be clear');
        const eye=height(x,z);
        if(k) assert.ok(Math.abs(eye-last)<.24, 'unexpected walking step');
        last=eye;
      }
    }
  }
  for (const [x,z,level] of runInContext('campusLandings',g)) {
    assert.ok(Math.abs(height(x,z)-level-1.8)<.001);
  }
  assert.equal(g.campusPathBlocked(-3981,2123),true);
  assert.equal(g.campusPathBlocked(-3960,2122),false);
  assert.equal(g.campusPathBlocked(-4120,2245),true);
});

test('approaches stay clear at the gate arm, hall tile seam and passage ends', () => {
  runInContext("campusLens = { mode:'walk', height:1.8, tilt:0 }", g);
  for (const i of [-8, -9]) {
    const tile = g.tile(i, 4);
    tile.group = new g.THREE.Group();
    g.makeGround(tile, true);
    g.buildCampusPaths(runInContext('new Batch()', g), tile);
  }
  for (const path of [
    [[-3960,2122], [-3979,2115], [-4009,2102]],
    [[-4084,2121], g.hallPoint(0,38), g.hallPoint(0,15)],
    [[-4070,2224], [-4091,2221], [-4091,2192], [-4085,2182]],
  ]) {
    let [x,z] = path[0], previous = height(x,z);
    for (const [u,v] of path.slice(1)) {
      const count = Math.ceil(Math.hypot(u-x,v-z)*10);
      for (let k = 1; k <= count; k++) {
        const a = x+(u-x)*k/count, b = z+(v-z)*k/count;
        assert.ok(!g.campusPathBlocked(a,b), `blocked at ${a}, ${b}`);
        const y = height(a,b);
        assert.ok(Math.abs(y-previous) < .1, `vertical jump at ${a}, ${b}`);
        previous = y;
      }
      x = u;
      z = v;
    }
  }
  for (const [x,z] of [[-4091,2205], [-4118,2244], [-4021,2204], [-4126,2086]]) {
    assert.ok(g.overlapsCampusPath(x,z));
  }
});

test('engineering handrails meet the landings without leaving walkable gaps', () => {
  // Position of the last post and outward normal at each reported drop.
  const ends = [
    [-4104,2255,0,-1], [-4116,2225,0,-1],
    [-4116,2255,1,0], [-4116,2229,1,0],
  ];
  for (const [x,z,nx,nz] of ends) {
    for (let cm = -32; cm <= 32; cm++) {
      const u = x + nz*cm/100, v = z - nx*cm/100;
      assert.ok(g.campusPathBlocked(u,v), `open end at ${u}, ${v}`);
      assert.ok(!g.campusPathBlocked(u-nx,v-nz), 'inside remains walkable');
    }
  }
  // The two bends and the lower entrance must remain open in both directions.
  for (const [x,z] of [[-4100,2227],[-4116,2227],[-4118,2229],[-4118,2255],
    [-4116,2257],[-4104,2257]]) {
    for (const offset of [-1,0,1]) {
      assert.ok(!g.campusPathBlocked(x+offset,z));
      assert.ok(!g.campusPathBlocked(x,z+offset));
    }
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
