import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';

const scripts = ['assets/three.bc138621.min', 'src/city', 'src/play', 'src/save', 'src/input', 'src/terrain'].map((name) => {
  const url = new URL('../' + name + '.js', import.meta.url);
  return new Script(readFileSync(url, 'utf8'), { filename: url.pathname });
});

// Use the real instanced meshes and seeded generator on flat forest land.
function makeWorld() {
  const g = createContext({
    active: new Set(),
    window: {},
    document: { querySelector: () => null },
    btoa,
    atob,
  });
  for (const script of scripts) script.runInContext(g);
  g.land = () => 10;
  g.surface = () => 1;
  g.load = (hi, i = 0) => {
    const tile = g.tile(i, 0);
    tile.group = new g.THREE.Group();
    g.active.add(tile);
    g.forest(tile, hi);
    return tile;
  };
  g.unload = (tile) => {
    g.active.delete(tile);
    tile.caps = tile.trunks = tile.treeData = tile.group = null;
  };
  g.finish = () => {
    g.advanceTrees(3);
    g.advanceTrees(3);
  };
  return g;
}

test('tree waves share corners without changing the triangles at either zoom level', () => {
  const g = makeWorld();
  for (const [source, expected] of [
    [new g.THREE.DodecahedronGeometry(1), 20],
    [new g.THREE.IcosahedronGeometry(1), 12],
  ]) {
    const geo = g.indexedCrown(source);
    assert.equal(geo.attributes.position.count, expected);
    assert.equal(geo.index.count, source.attributes.position.count);
    for (let i = 0; i < geo.index.count; i++) {
      const j = geo.index.getX(i);
      for (const axis of ['getX', 'getY', 'getZ']) {
        assert.ok(geo.attributes.position[axis](j) === source.attributes.position[axis](i));
      }
    }
  }
});

function checkTrees(tile, testPoint, dead) {
  let count = 0;
  for (const [index, tree] of tile.treeData.entries()) {
    if (!testPoint(tree)) continue;
    assert.equal(tree.dead, dead);
    assert.equal(tree.falling, false);
    for (const mesh of [tile.caps, tile.trunks]) {
      if (mesh) assert.equal(mesh.instanceMatrix.array[16 * index + 5] === 0, dead);
    }
    count++;
  }
  assert.ok(count > 0);
}
const inner = (p) => Math.hypot(p.x - 256, p.z - 256) < 70;
const outer = (p) => Math.hypot(p.x - 256, p.z - 256) > 130;
const all = () => true;

test('tree damage survives zooming in either direction, including while trees fall', () => {
  const g = makeWorld();
  for (const hi of [true, false]) {
    const tile = g.load(hi);
    g.destroyTreesInRadius(256, 256, 100, 'quake');
    g.advanceTrees(0.06);
    g.unload(tile);
    g.load(!hi);
    g.finish();
    checkTrees(tile, inner, true);
    checkTrees(tile, outer, false);
    g.load(hi);
    checkTrees(tile, inner, true);
    g.resetAllTrees();
    checkTrees(tile, all, false);
  }
});

test('partial repair, undo, and daily snapshot restore retain earlier damage', () => {
  const g = makeWorld();
  const tile = g.load(true);
  const first = {},
    second = {},
    repair = {};
  g.destroyTreesInRadius(256, 256, 100, 'meteor', 0, first);
  g.finish();
  const saved = JSON.parse(JSON.stringify(g.snapshotTreeDamage()));
  assert.equal(saved.length, 1);
  assert.ok(saved[0][1].length < 2048);
  g.destroyTreesInRadius(340, 256, 110, 'meteor', 0, second);
  g.undoTrees(second);
  g.finish();
  checkTrees(tile, inner, true);
  checkTrees(tile, outer, false);
  g.restoreTreesInRadius(256, 256, 80, repair);
  checkTrees(tile, inner, false);
  g.undoTrees(repair);
  checkTrees(tile, inner, true);
  g.undoTrees(first);
  assert.equal(g.snapshotTreeDamage().length, 0);
  checkTrees(tile, all, false);
  g.resetAllTrees([...saved, [99, '!!!'], null]);
  checkTrees(tile, inner, true);
  checkTrees(tile, outer, false);
});

test('saved damage reaches unloaded tiles across a negative tile boundary, and can be repaired before loading', () => {
  const g = makeWorld();
  g.load(true, -1);
  g.destroyTreesInRadius(0, 256, 100);
  const saved = g.snapshotTreeDamage();
  assert.equal(saved.length, 2);
  const next = makeWorld();
  next.resetAllTrees(saved);
  const adjacent = next.load(false);
  checkTrees(adjacent, (p) => Math.hypot(p.x, p.z - 256) < 75, true);
  next.restoreTreesInRadius(0, 256, 120);
  assert.equal(next.snapshotTreeDamage().length, 0);
  checkTrees(next.load(true, -1), all, false);
  checkTrees(adjacent, all, false);
});

test('a fully hidden mesh is visible after restoring all trees and recomputing its bounds', () => {
  const g = makeWorld();
  g.destroyTreesInRadius(256, 256, 370);
  const t = g.load(true);
  checkTrees(t, all, true);
  t.caps.computeBoundingSphere();
  g.resetAllTrees();
  assert.equal(t.caps.boundingSphere, null);
  checkTrees(t, all, false);
});

test('repair during a fall cancels the old motion without cancelling nearby impacts', () => {
  const g = makeWorld();
  const tile = g.load(true);
  g.destroyTreesInRadius(256, 256, 200);
  g.advanceTrees(0.19);
  g.advanceTrees(0.05);
  assert.ok(tile.treeData.some((tree) => inner(tree) && tree.falling));
  g.restoreTreesInRadius(256, 256, 80);
  g.finish();
  const ring = (p) => outer(p) && Math.hypot(p.x - 256, p.z - 256) < 180;
  for (const hi of [true, false]) {
    if (!hi) g.load(false);
    checkTrees(tile, inner, false);
    checkTrees(tile, ring, true);
  }
});

test('fragmented masks use the raw fallback without expanding the save', () => {
  const g = makeWorld();
  const bits = Uint8Array.from({ length: 2048 }, (_, i) => i % 256);
  const encoded = g.packTreeMask(bits);
  assert.equal(atob(encoded).length, bits.length);
  assert.deepEqual(Uint8Array.from(g.unpackTreeMask(encoded)), bits);
});
