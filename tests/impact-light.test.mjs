import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const g = createContext({ pi: Math.PI });
runInContext(read('assets/three.bc138621.min.js'), g);
const T = g.T = g.THREE;
g.V = T.Vector3;
runInContext(read('src/impact-light.js'), g);
const terrain = read('src/terrain.js');
runInContext(terrain.slice(terrain.indexOf('const waterTime =')), g);

function setup(mobile) {
  const scene = g.scene = new T.Scene();
  const impact = g.createImpactLights(T, scene, mobile);
  const lights = Array.from(scene.children);
  assert.equal(lights.length, mobile ? 1 : 2);
  assert.ok(lights.every((l) => !l.castShadow && l.isPointLight));
  g.makeSea();
  const mat = g.seaMat;
  impact.attachSea(mat);
  const { vertexShader, fragmentShader } = T.ShaderLib.lambert;
  const shader = { vertexShader, fragmentShader, uniforms: {} };
  mat.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /vec3 seaNorm=/);
  assert.match(shader.fragmentShader, /reflect\(-seaView,seaNorm\)/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance\+=seaEmissive/);
  assert.doesNotMatch(T.ShaderLib.lambert.fragmentShader, /uHitOrigin/);
  const hit = (x, power, tool = 'meteor', reduced = false) =>
    impact.pulse(x, 30, 0, 0xff842a, power, 180, 0.3, reduced, tool);
  return { lights, impact, hit, origins: shader.uniforms.uHitOrigin.value };
}

test('mobile keeps the strongest impact, follows chained strikes, and trims specular first', () => {
  const { lights: [light], impact, hit, origins } = setup(true);
  hit(22, 6400);
  hit(233, 2200);
  impact.update(0.01, 0, false);
  assert.equal(light.position.x, 22);
  assert.ok(origins[0].w > 0);
  hit(115, 2000, 'bolt_end');
  impact.update(0.01, 0, false);
  assert.equal(origins[0].x, 115);
  const peak = light.intensity;
  impact.update(0.01, 10, false);
  assert.equal(origins[0].w, 0);
  assert.ok(light.intensity > 0 && light.intensity < peak);
  impact.update(0.4, 0, false);
  assert.equal(light.intensity, 0);
});

test('desktop lights cover separate patches and give fusion priority until cleared', () => {
  const { lights, impact, hit, origins } = setup(false);
  hit(-100, 6400);
  hit(100, 3100);
  impact.update(0.02, 0, false);
  assert.ok(lights.every((l) => l.intensity > 0));
  hit(50, 6200, 'fusion');
  hit(-100, 6400);
  impact.update(0.02, 0, false);
  assert.deepEqual(lights.filter((l) => l.intensity).map((l) => l.position.x), [50]);
  impact.clear();
  assert.ok(lights.every((l) => !l.intensity));
  assert.ok(origins.every((o) => !o.w));
});

test('reduced motion cancels live flashes and suppresses repeated specular highlights', () => {
  const { lights, impact, hit, origins } = setup(false);
  hit(-100, 6400);
  impact.update(0.01, 0, true);
  assert.ok(lights.every((l) => !l.intensity));
  hit(10, 1200, 'bolt', true);
  hit(-100, 1200, 'bolt_end', true);
  impact.update(0.01, 0, true);
  assert.deepEqual(lights.filter((l) => l.intensity).map((l) => l.position.x), [10]);
  assert.ok(origins.every((o) => !o.w));
});
