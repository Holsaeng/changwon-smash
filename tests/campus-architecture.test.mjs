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
test('recorded floors and dorm wings do not create extra damage targets', () => {
  const profiles = runInContext('campusProfiles', g);
  assert.equal(profiles.size, 21);
  for (const [name, count] of [['중앙도서관', 10], ['제1한마생활관', 7], ['제2한마생활관', 12]]) {
    assert.equal(profiles.get(name).floors, count);
  }
  assert.deepEqual([g.dormWing(-4312, 1743), g.dormWing(-4350, 1770), g.dormWing(-4341, 1814)], [0, 1, 2]);
});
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
  assert.ok(Math.max(47, ...signs) < runInContext('repairStride', g));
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

test('Gowun passage is open at walking height, with solid returns and an overhead floor', () => {
  const city = JSON.parse(gunzipSync(read(JSON.parse(read('src/pack.json')).city)));
  const [h,type,name,poly]=city.buildings[5382];
  const b=g.styleBuilding({id:5382,h,type,name,poly,x:poly[0],z:poly[1]});
  // Geometry UUIDs use Math.random. Keep the gameplay RNG guard above active.
  const rayContext=createContext({});
  runInContext(read('assets/three.bc138621.min.js').toString(),rayContext);
  const T=rayContext.THREE;
  for(const hi of [true,false]){
    const batch=new Batch();
    batch.build(b,hi);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(batch.pos,3));
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}));
    const cast=(x,y,z,dx,dy,dz)=>new T.Raycaster(new T.Vector3(x,y,z),
      new T.Vector3(dx,dy,dz)).intersectObject(mesh);
    for(const x of [-4094,-4091,-4088]) {
      assert.ok(g.inGowunPass(b,x));
      assert.equal(cast(x,6.8,2224,0,0,-1).length,0);
      assert.ok(cast(x,6.8,2207,0,1,0).length);
    }
    for (const x of [-4096,-4086]) {
      assert.ok(!g.inGowunPass(b,x));
      assert.ok(cast(x,6.8,2224,0,0,-1).length);
    }
    assert.ok(!g.inGowunPass({...b,id:5384},-4091));
    assert.equal(batch.uv.some((v,i)=>i%3===2 && v===48),hi);
  }
});

test('both repair scans preserve campus sign and flag indices and clear their tags', () => {
  const attr = new g.THREE.Float32BufferAttribute([0, 0, 32, 0, 0, 47], 3);
  const t = { blocks: { geometry: { attributes: { facade: attr } } } };
  const live = [0, 1].map(i => ({
    t: .2, building: { x: i, z: 0, y: 0, h: 20, t, first: i, end: i + 1 },
  }));
  const fx = { camera: { position: { x: 0, z: 0 } }, scans: { live } };
  g.updateRepairFronts(fx);
  assert.equal(attr.getZ(0), 32 + 64);
  assert.equal(attr.getZ(1), 47 + 128);
  live.length = 0;
  g.updateRepairFronts(fx);
  assert.equal(attr.getZ(0), 32);
  assert.equal(attr.getZ(1), 47);
});
