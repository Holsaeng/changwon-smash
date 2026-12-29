import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

const scripts = ['fusion', 'play', 'save', 'input', 'records', 'challenge'].map((name) => {
  const url = new URL(`../src/${name}.js`, import.meta.url);
  return new Script(readFileSync(url, 'utf8'), { filename: url.pathname });
});
const midnight = Date.parse('2026-12-13T00:00:00+09:00');
const noop = () => {};

// Only emulate the renderer/DOM boundary. In particular, closing a native
// dialog delivers its close event after the retry handler has returned.
function game(storage = new Map()) {
  const nodes = new Map();
  function $(selector) {
    if (!nodes.has(selector))
      nodes.set(
        selector,
        Object.assign(new EventTarget(), {
          id: selector.slice(1),
          style: {},
          classList: { add: noop, remove: noop, toggle: noop },
          append(child) {
            this.lastChild = child;
          },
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
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, json) => storage.set(key, json),
    },
    clearFusions: noop,
    settleFusions: () => false,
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
  Object.defineProperty(g, 'saved', {
    get: () => storage.get('changwon_smash_v2'),
    set: (json) => storage.set('changwon_smash_v2', json),
  });
  for (const script of scripts) script.runInContext(g);
  new Script(
    'Object.assign(globalThis, { timeAttack, dailyRecord, stats, broken, historyTurns, fusionRecords, getPower: () => power })',
  ).runInContext(g);
  g.smash = (id) => {
    g.toggle(buildings[id], true);
    g.trackBreak(buildings[id], { tool: g.tool });
  };
  return g;
}

test('tour retries isolate stats and restore free play even after exceeding par', async () => {
  const g = game();
  const wins = [];
  Object.assign(g, {
    tourSave: (...result) => wins.push(result), tourRefresh: noop,
    camera: { aspect: 0.46 }, lastStopIdx: 0,
  });
  for (const name of ['tour', 'tour-play'])
    new Script(readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')).runInContext(g);
  const round = new Script('tour').runInContext(g);
  g.stops[0].name = '경남대학교';
  Object.assign(g.cam, { dist: 800, yaw: 1, pitch: 0.8 });
  const before = { ...g.cam };
  g.smash(1);
  g.modifyPower(2, true);
  assert.ok(await round.start(0));
  const original = g.saved;
  const nav = {};
  g.restoreTourView(JSON.parse(original).tourView, nav);
  assert.deepEqual(nav, before);
  g.restoreTourView({ ...before, x: null }, nav);
  assert.deepEqual(nav, before);
  assert.equal(g.getPower(), 1);
  g.smash(2);
  g.flushSave();
  assert.equal(g.saved, original);
  for (let i = 0; i < 7; i++) round.count();
  assert.equal(round.done, false);
  round.hit({ id: 'firestorm', x: 0, z: 0, r: 10 });
  assert.deepEqual(wins, [[0, 1, 7]]);
  assert.ok(await round.start(0));
  assert.equal(round.casts, 0);
  assert.equal(g.broken.size, 0);
  round.exit();
  assert.equal(g.getPower(), 2);
  assert.deepEqual([...g.broken].map((b) => b.id), [1]);
  assert.equal(g.stats.totalBrokenEver, 1);
  assert.deepEqual(g.cam, before);
  assert.equal(JSON.parse(g.saved).tourView, undefined);
});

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

test('a confirmed late hit scores once before results and does not leak into a retry', () => {
  const g = game();
  let remaining = 0;
  g.clearFusions = () => {
    remaining = 0;
  };
  g.settleFusions = (dt) => {
    assert.ok(g.timeAttack.settling);
    if (!remaining) return false;
    remaining -= dt;
    if (remaining > 0) return true;
    g.smash(45);
    g.recordFusion('firestorm');
    return false;
  };
  g.startTimeAttack();
  g.advanceChallenge();
  g.now = 59900;
  g.advanceChallenge();
  remaining = 0.48;
  g.now = 60000;
  assert.equal(g.advanceChallenge(), false);
  assert.ok(g.timeAttack.active && g.timeAttack.settling);
  assert.match(g.timeAttack.progress.textContent, /마지막 공격/);
  assert.equal(g.stats.timeAttackBest, 0);
  assert.ok(!g.$('#taResult').open);
  g.now = 60381;
  g.advanceChallenge();
  assert.equal(g.timeAttack.active, false);
  assert.equal(g.timeAttack.settling, false);
  assert.equal(g.timeAttack.broken, 1);
  assert.equal(g.stats.timeAttackBest, 110);
  assert.equal(g.$('#taResult').open, true);
  g.retryChallenge();
  assert.equal(g.timeAttack.broken, 0);
  assert.equal(g.timeAttack.fusions.size, 0);
  assert.equal(remaining, 0);
});

test('fusion mission counts distinct pairs per round and persists completed badges only', () => {
  const storage = new Map();
  const g = game(storage);
  g.initFusionRecords();
  assert.equal(g.recordFusion('unknown'), false);
  assert.equal(g.recordFusion('firestorm'), true);
  g.startTimeAttack();
  assert.match(g.timeAttack.progress.textContent, /0 \/ 2/);
  assert.equal(g.recordFusion('firestorm'), false);
  g.recordFusion('firestorm');
  assert.match(g.timeAttack.progress.textContent, /1 \/ 2/);
  g.recordFusion('collapse');
  assert.match(g.timeAttack.progress.textContent, /성공/);
  g.stopTimeAttack(true);
  assert.equal(g.fusionRecords.badge, false);
  g.startTimeAttack();
  assert.equal(g.timeAttack.fusions.size, 0);
  g.recordFusion('firestorm');
  g.recordFusion('fracture');
  g.stopTimeAttack();
  assert.match(g.$('#taFinalPlace').lastChild.textContent, /조합 마스터/);
  assert.equal(g.stats.timeAttackBest, 0);
  const next = game(storage);
  next.initFusionRecords();
  assert.equal(next.fusionRecords.badge, true);
  assert.deepEqual(Array.from(next.fusionRecords.found), ['firestorm', 'collapse', 'fracture']);
  next.startTimeAttack(1, next.dailyChallenge());
  assert.equal(next.recordFusion('collision'), false);
  assert.equal(next.timeAttack.fusions.size, 0);
  assert.equal(next.timeAttack.progress, null);
});

test('older clients can update the legacy best without losing the new record or discoveries', () => {
  const storage = new Map();
  const g = game(storage);
  g.saved = JSON.stringify({ r: { timeAttackBest: 31000 } });
  g.loadSavedState();
  assert.equal(g.stats.timeAttackBest, 0);
  assert.equal(g.fusionRecords.legacyBest, 31000);
  assert.equal(JSON.parse(storage.get('changwon_smash_fusions_v1')).legacyBest, 31000);
  g.recordFusion('collision');
  g.startTimeAttack();
  g.smash(22);
  g.stopTimeAttack();
  assert.equal(g.stats.timeAttackBest, 110);
  assert.equal(JSON.parse(g.saved).r.timeAttackBest, 31000);
  for (const [legacy, expected] of [
    [31000, 31000],
    [33000, 33000],
    [500, 33000],
  ]) {
    const next = game(storage);
    next.saved = JSON.stringify({ r: { timeAttackBest: legacy } });
    next.loadSavedState();
    assert.equal(next.fusionRecords.legacyBest, expected);
    assert.equal(next.stats.timeAttackBest, 110);
    assert.deepEqual(Array.from(next.fusionRecords.found), ['collision']);
  }
});

test('a late meteor breaks the outer ring once, excludes automatic attacks, and then closes the round', () => {
  const g = game();
  for (const name of ['targeting', 'fusion-play']) {
    new Script(readFileSync(new URL('../src/' + name + '.js', import.meta.url), 'utf8')).runInContext(g);
  }
  const city = g.buildings.slice(0, 3);
  [10, 180, 220].forEach((x, i) => Object.assign(city[i], { x, z: 0 }));
  const effects = [];
  Object.assign(g, {
    styleBuilding: noop,
    surface: () => 0,
    groundAt: () => ({ x: 0, z: 0 }),
    nearby: (x, z, r, visit) => city.forEach(visit),
    pointIn: () => false,
    floating: noop,
    hideHint: noop,
    destroyTreesInRadius: () => 0,
  });
  Object.assign(g.fx, { cast: noop, breakBuilding: noop, fusion: (id) => effects.push(id) });
  g.modifyPower(1, true);
  g.startTimeAttack();
  g.advanceChallenge();
  g.now = 57000;
  g.advanceChallenge();
  g.tool = 'vortex';
  g.castAt(0, 0);
  g.now = 59900;
  g.advanceChallenge();
  g.processActions(2.9);
  assert.deepEqual(
    city.map((b) => b.dead),
    [true, false, false],
  );
  g.tool = 'meteor';
  g.castAt(0, 0);
  for (let i = 0; i < 20 && g.timeAttack.active; i++) {
    g.now += 100;
    g.advanceChallenge();
    if (!g.timeAttack.active) break;
    assert.equal(g.onBossDestroy(220, 0, 50), 0);
    g.processActions(0.1);
  }
  assert.equal(g.timeAttack.active, false);
  assert.deepEqual(effects, ['firestorm']);
  assert.deepEqual(
    city.map((b) => b.dead),
    [true, true, false],
  );
  assert.equal(g.timeAttack.broken, 2);
  assert.equal(g.stats.timeAttackBest, 320);
  g.retryChallenge();
  g.processActions(1);
  assert.equal(g.timeAttack.broken, 0);
  assert.deepEqual(effects, ['firestorm']);
});

test('a full storage quota keeps the existing city and shows a warning', () => {
  const g = game();
  g.saved = 'untouched';
  g.localStorage.setItem = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  g.recordFusion('collision');
  assert.equal(g.saved, 'untouched');
  assert.match(g.$('#toast').textContent, /저장하지 못했어요/);
});
