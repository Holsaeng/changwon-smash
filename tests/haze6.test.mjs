import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

function scene() {
  const g = createContext({ navigator: { maxTouchPoints: 5 }, matchMedia: () => ({ matches: true }) });
  for (const path of ['assets/three.bc138621.min.js', 'src/scene.js']) {
    runInContext(readFileSync(new URL('../' + path, import.meta.url), 'utf8'), g);
    g.T = g.THREE;
    g.V = g.T.Vector3;
  }
  return g;
}

test('overhead camera keeps the city centre clear even in rain without exposing the tile boundary', () => {
  const g = scene();
  const T = g.T;
  const fog = new T.Fog(0);
  const nav = { x: 0, z: 0, dist: 2440, pitch: 0.4, yaw: 0 };
  Object.assign(g, {
    scene: { fog }, camera: new T.PerspectiveCamera(), sun: new T.DirectionalLight(),
    weather: 'rain', shake: false, surface: () => 0, clamp: T.MathUtils.clamp, lerp: T.MathUtils.lerp,
    nav, cam: { ...nav },
  });
  g.updateCamera(0);
  const { near, far } = fog;
  nav.pitch = 1.49;
  g.updateCamera(0);
  assert.ok(near < nav.dist && fog.near > nav.dist && fog.near < fog.far);
  assert.equal(fog.far, far);
});

test('Lambert cloud and height fog hooks compose once and preserve the sky seam', () => {
  const g = scene();
  const mat = new g.T.MeshLambertMaterial();
  const shader = { fragmentShader: g.T.ShaderLib.lambert.fragmentShader, uniforms: {} };
  g.addCloudShade(mat);
  g.addCloudShade(mat);
  mat.onBeforeCompile(shader);
  const src = shader.fragmentShader;
  assert.equal(src.match(/float ridge=/g)?.length, 1);
  assert.match(src, /haze\+=haze\*\(1\.-haze\)/);
  assert.match(src, /skyRadiance\(normalize\(sight\)\)/);
  assert.match(src, /reflectedLight\.directDiffuse=mix\(lit/);
  assert.ok(src.includes('#include <emissivemap_fragment>'));
});
