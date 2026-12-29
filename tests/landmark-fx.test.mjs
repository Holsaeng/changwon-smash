import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import test from 'node:test';

test('bridge and city props share the closest two mobile slots and retire on camera reset', () => {
  const g = createContext({ camera: { position: { x: 0, y: 100, z: 0 } }, fx: { mobileLoad: 0.3 } });
  runInContext(readFileSync(new URL('../src/landmark-fx.js', import.meta.url), 'utf8'), g);
  const bridge = {}, board = {}, flood = {};
  const stopped = [];
  const start = (key, x, label) => g.beginLandmarkFx(key, x, 0, {
    cancel() { stopped.push(label); },
  });
  assert.equal(start(bridge, 2000, 'far'), false);
  assert.ok(start(bridge, 700, 'bridge'));
  assert.ok(start(board, 450, 'board'));
  assert.equal(start(flood, 750, 'distant tower'), false);
  assert.ok(start(flood, 250, 'tower'));
  assert.deepEqual(stopped, ['bridge']);
  assert.ok(start(board, 450, 'repair'));
  g.endLandmarkFx(board);
  g.clearLandmarkFx();
  g.clearLandmarkFx();
  assert.deepEqual(stopped, ['bridge', 'board', 'tower']);
});
