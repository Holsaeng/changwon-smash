import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, Script } from 'node:vm';
import { bundleEffects } from '../scripts/effects.mjs';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const three = new Script(read('assets/three.bc138621.min.js'));
const effects = new Script(bundleEffects((name) => read('src/' + name)));

function shards(finish) {
  const g = createContext({});
  three.runInContext(g);
  effects.runInContext(g);
  const camera = new g.THREE.PerspectiveCamera();
  camera.position.set(0, 600, 440);
  const fx = new g.CityFX(new g.THREE.Scene(), camera);
  fx.shardSun = new g.THREE.Vector3(0, 1, 0);
  fx.mobileLoad = 0.3;
  new Script('Math.random = () => .38').runInContext(g);
  fx.breakBuilding({ x: 0, y: 2, z: 0, w: 14, d: 14, h: 22, angle: 0, finish }, 'meteor', 30, 0);
  fx.collapses.clear();
  fx.update(0.1);
  return fx;
}

test('facade shard dimensions differ without changing budgets or bounce paths', () => {
  const plain = shards('plain');
  const path = (fx) => Array.from(fx.pieces.live, p => [p.x, p.y, p.z, p.hits]);
  for (const kind of ['glass', 'concrete', 'tile', 'metal']) {
    const fx = shards(kind);
    const key = kind === 'glass' || kind === 'concrete' ? 'panels' : 'roofs';
    assert.deepEqual(path(fx), path(plain));
    assert.equal(fx[key].mesh.count, plain[key].mesh.count);
    assert.notDeepEqual(fx[key].mesh.instanceMatrix.array, plain[key].mesh.instanceMatrix.array);
    assert.ok(fx[key].mesh.instanceMatrix.array.every(Number.isFinite));
  }
});

test('glass specular cuts remain latched as mobile recovers', () => {
  const fx = shards('glass');
  const panel = fx.pieces.live.find(p => p.mesh === fx.panels);
  assert.equal(panel.glintOff, false);
  fx.slowFrames = 3;
  fx.update(0.04);
  fx.slowFrames = 0;
  fx.update(0.04);
  assert.equal(panel.glintOff, true);
});
