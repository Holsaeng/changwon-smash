import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';

const scripts = ['targeting', 'fusion'].map((name) => {
  const file = new URL(`../src/${name}.js`, import.meta.url);
  return readFileSync(file, 'utf8');
});
const load = new Script([...scripts, '({ fusionInput, fusionTargets })'].join('\n;\n'));

test('every recipe works in both orders and spends both inputs', () => {
  const { fusionInput } = load.runInNewContext();
  const recipes = [
    ['vortex', 'meteor', 'firestorm', '화염 폭풍'],
    ['singularity', 'laser', 'collapse', '광선 붕괴'],
    ['kaiju', 'ufo', 'collision', '거대 충돌'],
    ['quake', 'meteor', 'fracture', '연쇄 균열'],
  ];
  for (const [a, b, id, name] of recipes) {
    for (const [first, second] of [
      [a, b],
      [b, a],
    ]) {
      assert.equal(fusionInput.cast(first, -30, 80, 165, 10), null);
      const hit = fusionInput.cast(second, -40, 99, 115, 11);
      assert.equal(hit.id, id);
      assert.equal(hit.name, name);
      assert.equal(hit.x, -40);
      assert.equal(hit.z, 99);
      assert.equal(hit.r, 198);
      assert.ok(hit.delay >= 0 && hit.delay <= 0.6);
      assert.equal(fusionInput.pending, null);
      assert.equal(fusionInput.cast(first, -30, 80, 165, 12), null);
      fusionInput.clear();
    }
  }
});

test('the time window and original ground circle are inclusive at the second input', () => {
  for (const [seconds, dx, dz, expected] of [
    [2.99, 3, 4, true],
    [3, 3, 4, true],
    [3.01, 0, 0, false],
    [1, 3, 4.001, false],
    [1, 4, 4, false],
    [-1, 0, 0, false],
  ]) {
    const { fusionInput } = load.runInNewContext();
    fusionInput.cast('vortex', -100, 50, 5, 25);
    const hit = fusionInput.cast('meteor', -100 + dx, 50 + dz, 115, 25 + seconds);
    assert.equal(!!hit, expected);
    if (hit) {
      assert.equal(hit.r, 138);
      assert.equal(hit.delay, 0.48);
    } else {
      assert.equal(fusionInput.pending.tool, 'meteor');
    }
  }
});

test('a meteor cast first does not launch again when the pair completes', () => {
  const { fusionInput } = load.runInNewContext();
  fusionInput.cast('meteor', 0, 0, 115, 10);
  const flying = fusionInput.cast('vortex', 0, 0, 165, 10.3);
  assert.ok(Math.abs(flying.delay - 0.18) < 1e-8);
  fusionInput.cast('meteor', 0, 0, 115, 20);
  const landed = fusionInput.cast('quake', 0, 0, 210, 22);
  assert.equal(landed.delay, 0);
});

test('converting event timestamps to seconds preserves a gap of exactly 3000 ms', () => {
  const { fusionInput } = load.runInNewContext();
  fusionInput.cast('vortex', 0, 0, 165, 119 / 1000);
  assert.equal(fusionInput.cast('meteor', 0, 0, 115, 3119 / 1000).id, 'firestorm');
});

test('a missed attack starts a fresh pair, while unrelated tools and round changes cancel it', () => {
  const { fusionInput } = load.runInNewContext();
  fusionInput.cast('vortex', 0, 0, 165, 1);
  assert.equal(fusionInput.cast('meteor', 300, 0, 115, 2), null);
  assert.equal(fusionInput.cast('quake', 301, 0, 210, 3).id, 'fracture');
  for (const tool of ['restore', 'smash', 'bolt']) {
    fusionInput.cast('vortex', 0, 0, 165, 4);
    assert.equal(fusionInput.cast(tool, 0, 0, 70, 5), null);
    assert.equal(fusionInput.pending, null);
  }
  fusionInput.cast('meteor', 0, 0, 115, 6);
  fusionInput.clear();
  assert.equal(fusionInput.cast('quake', 0, 0, 210, 7), null);
});

test('a wave skips dead and queued targets even after the player switches to a single-target tool', () => {
  const buildings = [
    { x: 0, z: 0, dead: true },
    { x: 1, z: 0, dead: false, pending: true },
    { x: 2, z: 0, dead: true, pending: false },
    { x: 3, z: 0, dead: false, pending: false },
    { x: 4, z: 0, dead: false, pending: null },
    { x: 6, z: 8, dead: false },
    { x: 12, z: 0, dead: false, poly: 'overlap' },
    { x: 13, z: 0, dead: false },
  ];
  const { fusionTargets } = load.runInNewContext({
    tool: 'smash',
    power: 0,
    nearby: (_x, _z, _r, fn) => buildings.forEach(fn),
    pointIn: (_x, _z, poly) => poly === 'overlap',
  });
  const list = fusionTargets(0, 0, 10);
  assert.deepEqual(
    Array.from(list, (v) => v.d),
    [4, 10, 12],
  );
  for (const { b } of list) b.pending = true;
  assert.equal(fusionTargets(0, 0, 10).length, 0);
});
