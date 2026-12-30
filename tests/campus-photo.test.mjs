import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createContext, runInContext } from 'node:vm';

const read = path => readFileSync(path, 'utf8');
const pack = JSON.parse(read('src/pack.json'));
const bytes = key => gunzipSync(readFileSync(pack[key]));
const g = createContext({
  document: { querySelector: () => ({ classList: { remove() {} } }), dispatchEvent() {} },
  window: {}, CustomEvent: class {}, inTour: () => false, timeAttack: { active: false },
  keys: new Set(), pointers: new Map(), followMode: false, refreshTiles() {},
  elevation: new Int16Array(Uint8Array.from(bytes('dem')).buffer), gridMeta: pack.meta,
});
for (const file of ['assets/three.bc138621.min.js', 'src/city.js', 'src/campus-grounds.js',
  'src/campus-architecture.js', 'src/campus-camera.js', 'src/buildings.js']) {
  runInContext(read(file),g);
}
runInContext(`
  heights = elevation;
  meta = gridMeta;
  meta.x0 = X(meta.west); meta.z0 = Z(meta.north);
  meta.sx = 1 / (91000 * meta.dx); meta.sz = 1 / (111000 * meta.dy);
  camera = new THREE.PerspectiveCamera();
  function updateCamera() { campusPose(surface(cam.x,cam.z)); }
`,g);
const { buildings, areas } = JSON.parse(bytes('city'));
g.indexCampusPond(areas);
const hall = runInContext('hallEntry',g);
const [, type, name, poly] = buildings.find(row => row[2] === '본관' && row[3].some(x => Math.abs(x+4143)<1));
const main = g.styleBuilding({ ...g.bounds(poly), name, type, poly, id:5383 });
const roof = main.y + main.h - hall.roofRoom;
const eye = runInContext('camera',g);
const stairs = g.hallPoint(0,hall.bottom);
const foot = g.surface(...stairs);

test('the apron meets the full width of the first riser and blends back to the DEM', () => {
  for (const r of [-hall.stairHalf,0,hall.stairHalf]) {
    const [x,z] = g.hallPoint(r,hall.bottom);
    assert.ok(Math.abs(g.surface(x,z)-foot)<.002);
  }
  for (const f of [-11,44]) {
    const [x,z] = g.hallPoint(0,f);
    assert.equal(g.surface(x,z),g.demElevation(x,z));
  }
});

function photo(label, width, height) {
  const index = runInContext('campusViews',g).findIndex(row => row[0] === label);
  assert.ok(index >= 0);
  g.visitCampusView(index);
  eye.fov = runInContext('campusLens.fov',g);
  eye.aspect = width/height;
  eye.updateProjectionMatrix();
  eye.updateMatrixWorld();
  return ([x,y,z,u,v]) => {
    const p = new g.THREE.Vector3(x,y,z).project(eye);
    return Math.hypot((1+p.x)*width/2-u,(1-p.y)*height/2-v)/width;
  };
}

// Image measurements are in the displayed photograph, without letterboxing.
// Hold these landmarks out of the fit. They constrain the view, not surveyed coordinates.
test('the two oblique photo views keep the median checkpoint error below 3% of image width', t => {
  const views = [
    ['본관 북동쪽 전경',1105,[
      [-4142.9,main.y,2089,828,515], [-4171.1,53.55,2174.7,486,407],
      [-4142.25,roof,2128.65,616,415], [-4295,76.35,2138.6,758,323],
      [-4080.8,33.55,2198.7,223,480], [-4325.3,92.6,2216.6,672,323],
    ]],
    ['공과대에서 본 캠퍼스',1280,[
      [-4142.25,roof,2128.65,706,334], [-4142.9,main.y,2089,820,398],
      [-4138,main.y+hall.level,2129,716,399], [-4080.8,33.55,2198.7,675,589],
      [-4192,77,1884.2,1013,231], [-4253.6,77,1901.2,879,230],
    ]],
  ];
  for (const [label,w,points] of views) {
    const values = points.map(photo(label,w,720)).sort((a,b) => a-b);
    const n = values.length;
    const median = (values[(n-1)>>1]+values[n>>1])/2;
    t.diagnostic(label+' '+(100*median).toFixed(2)+'%');
    t.diagnostic('max '+(100*values.at(-1)).toFixed(2)+'%');
    assert.ok(n >= 6 && median < .03 && values.at(-1) < .07);
  }
});

test('the close-up keeps the lower stair and canopy ends in frame and restores the normal lens', t => {
  const error = photo('본관 중앙 현관',800,483);
  const project = (r,f,y,u,v) => {
    const [x,z] = g.hallPoint(r,f);
    return error([x,y,z,u,v]);
  };
  const beam = main.y + hall.level + .48 + hall.shaft + .38;
  const residuals = [
    project(-hall.stairHalf,hall.bottom,foot,760,481),
    project(hall.stairHalf,hall.bottom,foot,42,481),
    project(-15.5,5.99,beam,711,176), project(15.5,5.99,beam,76,176),
  ];
  t.diagnostic(residuals.map(r => (r*100).toFixed(2)+'%').join(', '));
  assert.ok(Math.max(...residuals)<.03);
  // Four visible bases and the two ends of the step where the flight narrows.
  const split = foot + (main.y + hall.level - foot) * hall.lowerSteps / hall.steps;
  const check = [
    ...[592,470,341,222].map((u,i) =>
      project(hall.columns[i+1],hall.row,main.y + hall.level,u,321)),
    project(-hall.upperHalf,hall.split,split,641,375),
    project(hall.upperHalf,hall.split,split,175,375),
  ];
  t.diagnostic('entrance checkpoints '+check.map(r => (r*100).toFixed(2)+'%').join(', '));
  assert.ok(Math.max(...check) < .03);
  g.visitCampusView(0);
  assert.equal(runInContext('campusLens.fov',g),68);
  g.setCampusCamera('orbit');
  assert.equal(g.campusCameraMode(),'orbit');
});

test('campus overview retains all 21 mapped targets and garden beds fit their owning tiles', () => {
  // IDs use the same exclusion of degenerate building polygons as the city loader.
  const ids = [];
  const mapped = buildings.filter(row => row[3].length >= 6);
  for (const [id, [,,,outline]] of mapped.entries()) {
    if (g.campusProfile({ name: mapped[id][2], ...g.bounds(outline) })) ids.push(id);
  }
  assert.deepEqual(ids, [
    5375,5376,5378,5379,5380,5381,5382,5383,5384,5385,5386,
    5388,5391,5392,5393,5394,5395,5396,5397,5398,5399,
  ]);
  const plants = new Set();
  for (const z0 of [1536,2048]) {
    const tile = { x:-4608, z:z0 };
    g.campusPlantings(tile,(x,z,r) => {
      assert.ok(x>=tile.x && x<tile.x+512 && z>=tile.z && z<tile.z+512);
      assert.ok(r>0 && r<=4.7);
      assert.ok(!plants.has(x+','+z));
      plants.add(x+','+z);
      assert.equal(g.campusObstacle(x,z),false);
    });
  }
  assert.ok(plants.size > 0 && plants.size <= 48);
});
