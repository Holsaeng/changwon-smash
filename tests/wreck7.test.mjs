import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

const g = createContext({ window: {}, document: { querySelector: () => null } });
for (const path of ['assets/three.bc138621.min.js', 'src/city.js', 'src/buildings.js'])
  runInContext(readFileSync(new URL('../' + path, import.meta.url), 'utf8'), g);
const Batch = runInContext('Batch', g);
g.surface = () => 5;
runInContext('Math.random = () => { throw Error("gameplay RNG") }', g);

test('finish follows the generated facade and roof', () => {
  const found = new Set();
  for (const type of ['house', 'industrial', 'office', 'apartments']) {
    for (let x = 0; x < 24; x++) {
      const b = g.styleBuilding({ type, x, z: 0, h: 10, poly: [x-5,-4,x+5,-4,x+5,4,x-5,4] });
      assert.equal(b.finish, b.hip ? 'tile' : b.industrial ? 'metal' : b.mode === 3 ? 'glass' :
        type === 'house' ? 'plain' : 'concrete');
      found.add(b.finish);
    }
  }
  assert.equal(found.size, 5);
});

test('wreckage stays within a concave lot and shares major pieces across LODs', () => {
  const b = g.styleBuilding({ id: 82, type: 'office', x: 6, z: 7,
    poly: [0,0,20,0,20,9,13,9,13,6,10,6,10,15,0,15] });
  const shapes = new Set();
  for (const finish of ['tile', 'metal', 'concrete', 'glass', 'plain']) {
    b.finish = finish;
    const far = new Batch(), near = new Batch();
    far.wreck(b, false);
    near.wreck(b, true);
    for (const attr of ['pos', 'cl', 'uv'])
      assert.deepEqual(near[attr].slice(0, far[attr].length), far[attr]);
    shapes.add(JSON.stringify(far.pos));
    const start = b.tri.length * 9;
    assert.ok(far.pos.length > start);
    for (let i = start; i < near.pos.length; i += 3) {
      assert.ok(g.pointIn(near.pos[i], near.pos[i + 2], b.poly));
      assert.ok(near.pos[i + 1] >= b.y + .15);
    }
  }
  assert.equal(shapes.size, 5);
});
