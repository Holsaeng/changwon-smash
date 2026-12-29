import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

function fixture() {
  const sounds = [];
  const noop = () => {};
  const group = (key, val) => {
    const item = { id: 0, x: 1, y: 2, z: 3, val, dead: false };
    return {
      [key]: [item],
      hit() {
        if (item.dead) return [];
        item.dead = true;
        return [item];
      },
      restore() {
        if (!item.dead) return [];
        item.dead = false;
        return [item];
      },
    };
  };
  const g = createContext({
    stops: [], clock: 0, challengeSnapshot: null, timeAttack: { active: false }, sfx: true,
    fx: { clear: noop, setSound: (on) => sounds.push(on) },
    machangBridge: group('zones', 530), landmarkProps: group('items', 145),
  });
  for (const name of ['play', 'save']) {
    runInContext(readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8'), g);
  }
  Object.assign(g, {
    floating: noop, setCount: noop, shout: noop, showCallout: noop,
    saveState: noop, checkMissions: noop, updateUndoBtn: noop,
  });
  const state = () => Array.from(runInContext('[encodeBridgeMask(), encodePropMask(), totalDamage, realDamage]', g));
  return { g, sounds, state };
}

test('one undo reverses a combined bridge and prop change, including undo of a repair', () => {
  const { g, state, sounds } = fixture();
  const turn = (tool) => ({ tool, restore: tool === 'restore', changes: [], specialHits: [] });
  assert.equal(g.applySpecialHit(1, 3, 40, 'smash', turn('smash')), 2);
  assert.deepEqual(state(), [1, 1, 675, 675]);
  assert.equal(g.applySpecialRestore(1, 3, 40, 40, false, turn('restore')), 2);
  assert.deepEqual(state(), [0, 0, 0, 0]);
  g.undo();
  assert.deepEqual(state(), [1, 1, 675, 675]);
  assert.deepEqual(sounds, [false, true]);
  g.undo();
  assert.deepEqual(state(), [0, 0, 0, 0]);
});

test('loading masks twice counts each structure once and preserves the sound preference', () => {
  const { g, state, sounds } = fixture();
  g.sfx = false;
  g.restoreSpecialMasks({ bridgeMask: 1 });
  assert.deepEqual(state(), [1, 0, 530, 530]);
  g.restoreSpecialMasks({ bridgeMask: 1, propMask: 1 });
  assert.deepEqual(state(), [1, 1, 675, 675]);
  assert.deepEqual(sounds, [false, false, false, false]);
});
