import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

const scripts = ['play', 'challenge'].map((name) => {
  const url = new URL(`../src/${name}.js`, import.meta.url);
  return new Script(readFileSync(url, 'utf8'), { filename: url.pathname });
});
const midnight = Date.parse('2026-12-13T00:00:00+09:00');
const noop = () => {};

// Only emulate the renderer/DOM boundary. In particular, closing a native
// dialog delivers its close event after the retry handler has returned.
function game() {
  const nodes = new Map();
  function $(selector) {
    if (!nodes.has(selector))
      nodes.set(
        selector,
        Object.assign(new EventTarget(), {
          id: selector.slice(1),
          style: {},
          classList: { add: noop, remove: noop, toggle: noop },
          append: noop,
          prepend: noop,
          remove: noop,
          setAttribute: noop,
          cloneNode: () => $('svg'),
          querySelector: $,
          showModal() {
            this.open = true;
          },
          close() {
            if (!this.open) return;
            this.open = false;
            queueMicrotask(() => this.dispatchEvent(new Event('close')));
          },
        }),
      );
    return nodes.get(selector);
  }
  const buildings = Array.from({ length: 512 }, (_, id) => ({
    id,
    x: id,
    z: id,
    val: 10,
    guIdx: id % 5,
    dead: false,
  }));
  const cam = { x: -21, z: -42 };
  const g = createContext({
    $,
    $$: () => [],
    world: $('#world'),
    buildings,
    cam,
    btoa,
    atob,
    document: Object.assign(new EventTarget(), {
      createElement: $,
      querySelector: () => [...nodes.values()].find((n) => n.open),
    }),
    Date: class extends Date {
      static now() {
        return midnight;
      }
    },
    now: 0,
    performance: { now: () => g.now },
    setTimeout: noop,
    clearTimeout: noop,
    localStorage: {
      getItem: () => g.saved,
      setItem: (_, json) => {
        g.saved = json;
      },
    },
    tools: ['smash', 'meteor', 'vortex', 'restore', 'quake', 'laser', 'singularity', 'kaiju', 'ufo', 'bolt'],
    tool: 'smash',
    radii: {},
    clock: 0,
    fx: { clear: noop, setSound: noop },
    treeDamage: [],
    snapshotTreeDamage: () => structuredClone(g.treeDamage),
    resetAllTrees: (snapshot = []) => {
      g.treeDamage = structuredClone(snapshot);
    },
    guBroken: Array(5).fill(0),
    guRealBroken: Array(5).fill(0),
    sfx: false,
    tags: true,
    night: false,
    shake: false,
    stops: Array.from({ length: 18 }, (_, i) => ({ x: i, z: i, name: String(i) })),
    goTo: ({ x, z }) => Object.assign(cam, { x, z }),
    zone: () => ({ name: '창원' }),
    expandToolTray: noop,
    showHint: noop,
    syncOptions: noop,
    applyWeather: noop,
    showTimeAttackResult: () => $('#taResult').showModal(),
    toggle: (building, dead) => {
      building.dead = dead;
    },
    clamp: (v, min, max) => Math.min(max, Math.max(min, v)),
    infillReady: Promise.resolve(),
  });
  for (const script of scripts) script.runInContext(g);
  new Script(
    'Object.assign(globalThis, { timeAttack, dailyRecord, stats, broken, historyTurns, getPower: () => power })',
  ).runInContext(g);
  g.smash = (id) => {
    g.toggle(buildings[id], true);
    g.trackBreak(buildings[id], { tool: g.tool });
  };
  return g;
}

test('the daily location and tool rotate at Korean midnight', () => {
  const g = game();
  assert.equal(g.dailyChallenge(midnight - 1).day + 1, g.dailyChallenge(midnight).day);
  const pairs = new Set();
  for (let d = 0; d < 66; d++) {
    const { kind, stopIdx } = g.dailyChallenge(midnight + d * 86400000);
    assert.ok(g.stops[stopIdx]);
    assert.ok(g.tools.includes(kind));
    pairs.add(kind + '/' + stopIdx);
  }
  assert.equal(pairs.size, 66);
});

test('one win per day, with a fresh streak after a missed day', () => {
  const g = game();
  const { day } = g.dailyChallenge();
  assert.ok(g.registerDailyResult(day, 500, 10, 10));
  assert.equal(g.registerDailyResult(day, 400, 11, 10), false);
  assert.equal(g.dailyRecord.score, 500);
  assert.equal(g.dailyRecord.broken, 11);
  assert.equal(g.dailyRecord.wins, 1);
  g.registerDailyResult(day + 1, 200, 10, 10);
  assert.equal(g.dailyRecord.streak, 2);
  g.registerDailyResult(day + 2, 100, 9, 10);
  g.registerDailyResult(day + 3, 200, 10, 10);
  assert.equal(g.dailyRecord.wins, 3);
  assert.equal(g.dailyRecord.streak, 1);
});

test('daily retries preserve the saved free-play city, tool, undo history and camera', async () => {
  const g = game();
  g.smash(511);
  g.treeDamage = [[42, 'forest']];
  g.historyTurns.push({ id: 1 });
  g.modifyPower(0);
  const bits = g.encodeBrokenBits();
  const daily = g.dailyChallenge();
  g.$('#modes').showModal();
  await g.startDaily(daily);
  assert.equal(g.treeDamage.length, 0);
  g.treeDamage = [[93, 'round']];
  assert.equal(g.broken.size, 0);
  g.selectTool(3);
  g.modifyPower(0);
  assert.equal(g.tool, daily.kind);
  assert.equal(g.getPower(), daily.size);
  g.advanceChallenge();
  for (let i = 0; i < daily.targets[0]; i++) g.smash(i);
  g.flushSave();
  assert.equal(JSON.parse(g.saved).bits, bits);
  assert.deepEqual(JSON.parse(g.saved).treeDamage, [[42, 'forest']]);
  g.now = 30000;
  g.advanceChallenge();
  assert.equal(g.timeAttack.active, false);
  assert.equal(g.stats.timeAttackBest, 0);
  assert.equal(JSON.parse(g.saved).daily.wins, 1);
  await g.startDaily(daily);
  assert.equal(g.timeAttack.active, true);
  assert.equal(g.broken.size, 0);
  g.smash(17);
  g.stopTimeAttack(true);
  assert.deepEqual(g.treeDamage, [[42, 'forest']]);
  assert.equal(g.encodeBrokenBits(), bits);
  assert.equal(g.guBroken[1], 1);
  assert.equal(g.historyTurns[0].id, 1);
  assert.deepEqual(g.cam, { x: -21, z: -42 });
  assert.equal(g.tool, 'smash');
  assert.equal(JSON.parse(g.saved).s.power, 0);
  assert.equal(g.dailyRecord.wins, 1);
});

test('60-second attack uses foreground wall time and blocks undo and reset', () => {
  const g = game();
  g.startTimeAttack();
  g.advanceChallenge();
  g.now = 9000;
  g.advanceChallenge();
  assert.equal(g.timeAttack.left, 51);
  g.$('#settings').showModal();
  assert.ok(g.challengePaused());
  g.now += 70000;
  g.$('#settings').close();
  assert.equal(g.challengePaused(), false);
  g.advanceChallenge();
  assert.equal(g.timeAttack.left, 51);
  g.smash(42);
  g.historyTurns.push({ changes: [g.buildings[42]], restore: false });
  g.undo();
  g.resetCity();
  assert.equal(g.historyTurns.length, 1);
  assert.equal(g.broken.size, 1);
  g.now += 51000;
  g.advanceChallenge();
  assert.equal(g.stats.timeAttackBest, 110);
  assert.equal(g.dailyRecord.score, 0);
});

test('late building data does not overwrite repairs made during startup', () => {
  const g = game();
  g.smash(7);
  g.smash(499);
  g.flushSave();
  const next = game();
  next.saved = g.saved;
  const tail = next.buildings.splice(250);
  next.loadSavedState();
  assert.equal(next.buildings[7].dead, true);
  next.toggle(next.buildings[7], false);
  next.trackRestore(next.buildings[7]);
  next.buildings.push(...tail);
  next.onInfillMerged();
  assert.equal(next.buildings[7].dead, false);
  assert.equal(next.buildings[499].dead, true);
});
