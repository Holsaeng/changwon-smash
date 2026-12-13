import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

function load(name, globals) {
  runInNewContext(readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8'), globals);
  return globals;
}

test('a viewpoint URL contains only validated camera and weather values', () => {
  const { encodeView, decodeView } = load('views', {
    tau: Math.PI * 2,
    weatherModes: ['day', 'sunset', 'night', 'rain'],
  });
  const encoded = encodeView(
    { x: -4095, z: 2164, dist: 627, yaw: 2 * Math.PI + 0.64, pitch: 0.22, score: 400 },
    'sunset',
  );
  assert.equal(encoded, '-4095,2164,627,0.64,0.22,sunset');
  assert.equal(decodeView(encoded).sky, 'sunset');
  for (const bad of [
    null,
    '',
    '0,0,0,0,.4,day',
    '0,0,300,NaN,1,day',
    '0,0,300,1,1,xx',
    '90000,0,300,1,1,rain',
    encoded + ',42',
  ]) {
    assert.equal(decodeView(bad), null);
  }
});

function targets(rows, tool, power = 1) {
  return load('targeting', {
    tool,
    power,
    nearby: (_x, _z, _r, fn) => rows.forEach(fn),
    pointIn: () => false,
  }).findCastTargets;
}
test('chain lightning starts on the picked roof and cannot jump an empty block', () => {
  const rows = [0, 6, 40, 160].map((x) => ({ x, z: 0, dead: false }));
  const hits = targets(rows, 'bolt')(0, 0, 165, rows[2], false);
  assert.deepEqual(
    Array.from(hits, (v) => v.b.x),
    [40, 6, 0],
  );
});
test('lightning limits apply even in dense areas', () => {
  const rows = Array.from({ length: 40 }, (_, x) => ({ x, z: 0, dead: false }));
  for (const [size, max] of [6, 14, 26].entries()) {
    const hits = targets(rows, 'bolt', size)(0, 0, 165, null, false);
    assert.equal(hits.length, max);
    assert.equal(new Set(hits.map((v) => v.b)).size, max);
  }
});
test('a queued change counts immediately for targeting and restoration', () => {
  const rows = [
    { x: 0, z: 0, dead: false, pending: true },
    { x: 1, z: 0, dead: true, pending: false },
    { x: 2, z: 0, dead: false },
  ];
  const list = (tool, restore) => Array.from(targets(rows, tool)(0, 0, 200, null, restore), (v) => v.b.x);
  assert.deepEqual(list('meteor', false), [1, 2]);
  assert.deepEqual(list('smash', false), [1]);
  assert.deepEqual(list('restore', true), [0]);
});
