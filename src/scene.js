const active = new Set(),
  raycaster = new T.Raycaster(),
  frustum = new T.Frustum(),
  vp = new T.Matrix4();
const _ndc = new T.Vector2(),
  _box = new T.Box3(),
  _minV = new V(),
  _maxV = new V(),
  _projV = new V(),
  _rainMat = new T.Matrix4();
let prev = 0,
  clock = 0,
  lastGrid = '',
  work = [],
  lastEstimate = -1,
  impulse = 0,
  shadowDirty = true,
  hover,
  aimRing,
  traffic;
let trauma = 0,
  hitstop = 0,
  fovBoost = 0,
  skyDome,
  skyUni,
  rainMesh,
  rainData,
  lightningTimer = 9,
  lightningFlash = 0;
let machangBridge = null,
  landmarkProps = null,
  followMode = false,
  blossomTimer = 0;
let impactLights;
const sunOffset = { x: -1410, y: 2180, z: 910 };
const WEATHER_PRESETS = {
  day: {
    sunHex: 0xffedcb,
    sunInt: 2.84,
    ambSky: 0xd4efff,
    ambGnd: 0xf2e1d8,
    ambInt: 1.57,
    bg: 0xb5e2f3,
    zenith: 0x328adf,
    horizon: 0xb5e2f3,
    sunGlow: 0xfff2cf,
    stars: 0,
    win: 0,
    sea: 0x43bfda,
    seaDeep: 0x1a7fa6,
    seaShallow: 0x4bcbe0,
    seaGlint: 0xfff5d6,
    off: [-1620, 1960, 760],
    shade: 0.4,
    fog: 1,
  },
  sunset: {
    sunHex: 0xff995c,
    sunInt: 3.28,
    ambSky: 0xf5c2bf,
    ambGnd: 0x9d84ae,
    ambInt: 1.33,
    bg: 0xffb583,
    zenith: 0x554893,
    horizon: 0xffb583,
    sunGlow: 0xffbe6b,
    stars: 0.22,
    win: 0.6,
    sea: 0x3c7d99,
    seaDeep: 0x24466b,
    seaShallow: 0x4b7f96,
    seaGlint: 0xffb366,
    off: [-2480, 780, 1220],
    shade: 0.3,
    fog: 0.96,
  },
  night: {
    sunHex: 0x91caff,
    sunInt: 1.06,
    ambSky: 0x819ee0,
    ambGnd: 0x674f9c,
    ambInt: 0.81,
    bg: 0x263863,
    zenith: 0x081533,
    horizon: 0x263863,
    sunGlow: 0xc9dcff,
    stars: 1,
    win: 1,
    sea: 0x1c4566,
    seaDeep: 0x0c1e38,
    seaShallow: 0x1b4266,
    seaGlint: 0x9ec4ff,
    off: [1220, 2080, -1120],
    shade: 0,
    fog: 1,
  },
  rain: {
    sunHex: 0xbcd0e2,
    sunInt: 1.24,
    ambSky: 0x9fbadd,
    ambGnd: 0x70799d,
    ambInt: 1.22,
    bg: 0x889ebc,
    zenith: 0x4d6275,
    horizon: 0x889ebc,
    sunGlow: 0xb4c6d6,
    stars: 0,
    win: 0.45,
    sea: 0x36697d,
    seaDeep: 0x244959,
    seaShallow: 0x427282,
    seaGlint: 0x9eb8cc,
    off: [-920, 2380, 620],
    shade: 0.5,
    fog: 0.86,
  },
};
function setFollowMode(on) {
  followMode = !!on;
  const btn = typeof $ === 'function' ? $('#followBtn') : null;
  if (btn) {
    btn.classList.toggle('on', followMode);
    btn.setAttribute('aria-pressed', followMode);
  }
}
function curWeather() {
  return typeof weather !== 'undefined' ? weather : night ? 'night' : 'day';
}
function setWeatherVar(m) {
  if (typeof weather !== 'undefined') weather = m;
  else globalThis.weather = m;
}
const qualityProfiles = {
  eco: { pixels: 1050000, ratio: 1, shadow: 1024 },
  auto: { pixels: 3600000, ratio: 1.8, shadow: 2048 },
  high: { pixels: 6400000, ratio: 2.5, shadow: 3072 },
};
const qualityStorageKey = 'changwon_smash_quality';
let renderQuality = 'auto',
  resolutionScale = 1,
  sampleTime = 0,
  sampleFrames = 0;
try {
  const saved = localStorage.getItem(qualityStorageKey);
  if (Object.hasOwn(qualityProfiles, saved)) renderQuality = saved;
} catch {}
function getRenderQuality() {
  return renderQuality;
}
function setRenderQuality(value) {
  if (!Object.hasOwn(qualityProfiles, value) || value === renderQuality) return;
  renderQuality = value;
  try {
    localStorage.setItem(qualityStorageKey, value);
  } catch {}
  resolutionScale = 1;
  sampleTime = sampleFrames = 0;
  if (renderer) {
    applyPixelRatio();
    applyShadowResolution();
    lastGrid = '';
  }
}
function applyPixelRatio() {
  const profile = qualityProfiles[renderQuality];
  const limit = Math.sqrt(profile.pixels / Math.max(1, W() * H()));
  const density = renderQuality === 'high' ? Math.max(devicePixelRatio, 1.35) : devicePixelRatio;
  const ratio = Math.min(density, profile.ratio, limit) * resolutionScale;
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
}
function applyShadowResolution() {
  const shadow = sun.shadow;
  const size = Math.min(renderer.capabilities.maxTextureSize, qualityProfiles[renderQuality].shadow);
  if (shadow.mapSize.x === size) return;
  shadow.map?.dispose();
  shadow.map = null;
  shadow.mapSize.set(size, size);
  shadowDirty = true;
}
// Measure stable play only. Skip initial tile uploads and busy camera jumps.
function adaptResolution(dt) {
  // Avoid reallocating the framebuffer in the middle of a mobile combo.
  if (mobileBurst && mobileBurstAge < 1.5) return;
  if (renderQuality !== 'auto' || clock < 2 || work.length || document.hidden) return;
  sampleTime += dt;
  sampleFrames++;
  if (sampleTime < 2.5) return;
  const fps = sampleFrames / sampleTime;
  sampleTime = sampleFrames = 0;
  // On severely limited touch devices, avoid repeatedly reallocating the
  // framebuffer through two intermediate sizes. Keep the same quality floor
  // and gradual recovery. Manual settings are handled above.
  const next = touchRenderer && fx?.limitDetails && fps < 20
    ? 0.7
    : clamp(resolutionScale + (fps < 33 ? -0.12 : fps > 55 ? 0.06 : 0), 0.7, 1);
  if (Math.abs(next - resolutionScale) > 0.01) {
    resolutionScale = next;
    applyPixelRatio();
  }
}

// Tileable, seeded noise. Sky and cast shadows share the same wind and density.
function makeCloudMap() {
  const size = 128,
    rand = rng(2405),
    pixels = new Uint8Array(size * size * 4);
  const layers = [5, 10, 20, 40].map((n) => {
    const grid = Float32Array.from({ length: n * n }, rand);
    const at = (x, y) => grid[(y % n) * n + (x % n)];
    const smooth = (t) => t * t * (3 - 2 * t);
    return (u, v) => {
      const x = u * n,
        y = v * n,
        i = Math.floor(x),
        j = Math.floor(y),
        a = smooth(x - i);
      return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), smooth(y - j));
    };
  });
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let i = 0; i < layers.length; i++) sum += layers[i](x / size, y / size) / (2 << i);
      const offset = (y * size + x) * 4;
      pixels.fill(Math.round(sum * 255), offset, offset + 4);
    }
  const texture = new T.DataTexture(pixels, size, size);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
// Fully fogged hills must blend into the exact same pixel as the sky dome.
const skyPalette = `
 uniform vec3 uZenith,uHorizon,uDiskDirection,uSunColor;
 uniform float uStars,uTime;
 uniform sampler2D uCloudMap;
 uniform vec2 uSkyWind;
 vec3 skyRadiance(vec3 d){
 float h=clamp(d.y,0.,1.);
 vec3 col=mix(uHorizon,uZenith,pow(min(1.0,h*4.),.65));
 vec3 diskDir=normalize(vec3(uDiskDirection.x,.055,uDiskDirection.z));
 float sd=max(dot(d,diskDir),0.);
 col+=uSunColor*(pow(sd,21.)*.21+pow(sd,138.)*.38+smoothstep(.99962,.99978,sd)*1.4)*smoothstep(0.,.034,h);
 if(uStars>.01&&h>.01){
  vec3 cell=d*228.;vec3 p=floor(cell);float r=fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);
  float tw=.65+.35*sin(uTime*2.2+r*62.83);
  float st=smoothstep(.968,.994,r)*smoothstep(.01,.08,h)*tw*(1.-smoothstep(.03,.34,length(fract(cell)-.5)));
  col+=vec3(.88,.93,1.)*st*uStars;
 }
 if(h>.005){
  vec2 cloudUV=d.xz*.085/(h+.05)+uSkyWind;
  float clouds=texture2D(uCloudMap,cloudUV).r;
  vec3 cloudColor=mix(uHorizon,uSunColor,smoothstep(.49,.75,clouds))*(1.-uStars*.79);
  col=mix(col,cloudColor,smoothstep(.50,.65,clouds)*smoothstep(.005,.06,h)*.82);
 }
  return col;
 }
`;
const shadedMaterials = new WeakSet();
function addCloudShade(material) {
  if (!material?.isMeshLambertMaterial || shadedMaterials.has(material)) return;
  shadedMaterials.add(material);
  // Preserve the building and sea shader hooks, including their distinct cache keys.
  const original = material.onBeforeCompile,
    programKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => programKey + '-cloud';
  material.onBeforeCompile = function (shader, gl) {
    original.call(this, shader, gl);
    Object.assign(shader.uniforms, skyUni);
    shader.fragmentShader =
      skyPalette +
      `
   uniform float uCloudShade;
   uniform vec4 uStreetFront, uStreetLight;
   float streetReflection(vec2 p){
     vec2 d=(p-uStreetFront.xy)*uStreetFront.z;
     float gap=abs(length(d)-uStreetFront.w);
     return (1.-smoothstep(.012,.14,gap))*(1.-smoothstep(.72,1.,uStreetFront.w));
   }
  ` +
      shader.fragmentShader
        .replace(
          '#include <lights_fragment_end>',
          `
   #include <lights_fragment_end>
   if(uCloudShade>0.0){
    vec3 cloudWorld=cameraPosition-vViewPosition*mat3(viewMatrix);
    float density=texture2D(uCloudMap,cloudWorld.xz/1280.0+uSkyWind).r;
    // Soften the penumbra and mute the sunlit colour under the cloud.
    // Keep window lights, glints and other emissive details untouched.
    float shade=uCloudShade*smoothstep(.44,.71,density);
    vec3 lit=reflectedLight.directDiffuse;
    float grey=dot(lit,vec3(.2126,.7152,.0722));
    reflectedLight.directDiffuse=mix(lit,vec3(grey),shade*.45)*(1.-shade);
   }
  `,
        )
        .replace(
          '#include <fog_fragment>',
          `
   #ifdef USE_FOG
    float haze=smoothstep(fogNear,fogFar,vFogDepth);
    vec3 atmosphere=fogColor;
    if(haze>0.){
     vec3 sight=-vViewPosition*mat3(viewMatrix);
     // Mist pools in low ground and leaves ridges clearer at equal depth.
     // Both ends of the fog ramp stay fixed, including the sea/sky seam.
     float ridge=smoothstep(18.,205.,cameraPosition.y+sight.y);
     haze+=haze*(1.-haze)*mix(.38,-.55,ridge);
     if(sight.y>0.)atmosphere=linearToOutputTexel(vec4(skyRadiance(normalize(sight)),1.)).rgb;
    }
    gl_FragColor.rgb=mix(gl_FragColor.rgb,atmosphere,haze);
   #endif
  `,
        );
  };
}
function makeSkyDome() {
  skyUni = {
    uZenith: { value: new T.Color(0x4ea5e2) },
    uHorizon: { value: new T.Color(0xb6e2f0) },
    uDiskDirection: { value: new V(-1410, 2180, 910).normalize() },
    uSunColor: { value: new T.Color(0xfff2cf) },
    uStars: { value: 0 },
    uCloudMap: { value: makeCloudMap() },
    uSkyWind: { value: new T.Vector2() },
    uCloudShade: { value: 0 },
    uSunset: { value: 0 },
    uRainFilm: { value: 0 },
    uFallingLight: { value: new T.Vector4(0, 0, 0, 0) },
    uStreetFront: { value: new T.Vector4(0, 0, 0, 0) },
    uStreetLight: { value: new T.Vector4(0, 0, 0, 0) },
    uPierWake: { value: new T.Vector4(0, 0, 0, 0) },
    uTime: { value: 0 },
  };
  const mat = new T.ShaderMaterial({
    uniforms: skyUni,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader:
      'varying vec3 vDir;\nvoid main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:
      skyPalette +
      `
   varying vec3 vDir;
   void main(){
    gl_FragColor=vec4(skyRadiance(normalize(vDir)),1.);
    #include <colorspace_fragment>
   }
  `,
  });
  skyDome = new T.Mesh(new T.SphereGeometry(8500, 20, 12), mat);
  // Draw behind the opaque city, allowing depth rejection of hidden sky fragments.
  skyDome.frustumCulled = false;
  skyDome.raycast = () => {};
  skyDome.renderOrder = 100;
  scene.add(skyDome);
}
function makeRain() {
  const count = 540,
    geo = new T.BoxGeometry(0.22, 10, 0.22);
  const mat = new T.MeshBasicMaterial({
    color: 0xd2e7ff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  rainMesh = new T.InstancedMesh(geo, mat, count);
  rainMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  rainMesh.frustumCulled = false;
  rainMesh.raycast = () => {};
  rainMesh.visible = false;
  rainMesh.renderOrder = 8;
  rainData = Array.from({ length: count }, () => ({
    ox: (Math.random() - 0.5) * 460,
    oy: Math.random() * 280,
    oz: (Math.random() - 0.5) * 460,
    spd: 230 + Math.random() * 110,
  }));
  scene.add(rainMesh);
}
function updateRain(dt) {
  if (!rainMesh || !rainMesh.visible) return;
  const cx = (camera.position.x + cam.x) * 0.5,
    cy = camera.position.y,
    cz = (camera.position.z + cam.z) * 0.5;
  const span = clamp(cam.dist * 0.95, 240, 680),
    hSpan = Math.max(200, span * 0.68);
  rainMesh.count = renderQuality === 'eco' ? 240 : rainData.length;
  for (let i = 0; i < rainMesh.count; i++) {
    const d = rainData[i];
    d.oy -= d.spd * dt;
    d.ox += 26 * dt;
    if (d.oy < 0) {
      d.oy += hSpan;
      d.ox = (Math.random() - 0.5) * span;
      d.oz = (Math.random() - 0.5) * span;
    }
    const rx = cx + ((((d.ox + span * 0.5) % span) + span) % span) - span * 0.5;
    const rz = cz + ((((d.oz + span * 0.5) % span) + span) % span) - span * 0.5;
    const ry = Math.max(0, (cy + surface(cam.x, cam.z)) * 0.5 - hSpan * 0.4) + d.oy;
    _rainMat.makeRotationZ(0.09);
    _rainMat.setPosition(rx, ry, rz);
    rainMesh.setMatrixAt(i, _rainMat);
  }
  rainMesh.instanceMatrix.needsUpdate = true;
}
function updateFlashes(dt, gameTime) {
  impactLights.update(gameTime, fx.slowFrames || 0, fx.reducedMotion);
  if (curWeather() === 'rain') {
    lightningTimer -= dt;
    if (lightningTimer <= 0) {
      lightningTimer = 7 + Math.random() * 9;
      lightningFlash = fx?.reducedMotion ? 0 : 0.55;
    }
    if (lightningFlash > 0) {
      lightningFlash = Math.max(0, lightningFlash - dt * 4.5);
      const p = WEATHER_PRESETS.rain;
      ambient.intensity = p.ambInt + lightningFlash * 1.65;
      skyUni.uHorizon.value.setHex(p.horizon).offsetHSL(0, 0, lightningFlash * 0.28);
      if (typeof seaUniforms !== 'undefined' && seaUniforms)
        seaUniforms.uSeaHorizon.value.copy(skyUni.uHorizon.value);
    }
  } else if (lightningFlash > 0) {
    lightningFlash = 0;
  }
}
function addTrauma(amount, hitstopSec = 0, fovKick = 0) {
  trauma = clamp(trauma + amount, 0, 1);
  if (hitstopSec > 0) hitstop = Math.max(hitstop, hitstopSec);
  if (fovKick) fovBoost = clamp(fovBoost + fovKick, -4, 7);
}
function captureCanvasDataURL() {
  const ringVisible = aimRing.visible;
  const roofVisible = selectedShape?.visible;
  const comboVisible = fusionRing?.visible;
  if (fusionRing) fusionRing.visible = false;
  aimRing.visible = false;
  if (selectedShape) selectedShape.visible = false;
  try {
    cullCityMeshes();
    renderer.render(scene, camera);
    return world.toDataURL('image/png');
  } finally {
    aimRing.visible = ringVisible;
    if (fusionRing) fusionRing.visible = comboVisible;
    if (selectedShape) selectedShape.visible = roofVisible;
  }
}
function applyAtmosphere(mode) {
  const p = WEATHER_PRESETS[mode] || WEATHER_PRESETS.day;
  sunOffset.x = p.off[0];
  sunOffset.y = p.off[1];
  sunOffset.z = p.off[2];
  sun.color.setHex(p.sunHex);
  sun.intensity = p.sunInt;
  ambient.intensity = p.ambInt;
  ambient.color.setHex(p.ambSky);
  ambient.groundColor.setHex(p.ambGnd);
  scene.background.setHex(p.bg);
  scene.fog.color.setHex(p.bg);
  windowNight.value = p.win;
  if (skyUni) {
    skyUni.uZenith.value.setHex(p.zenith);
    skyUni.uHorizon.value.setHex(p.horizon);
    skyUni.uSunColor.value.setHex(p.sunGlow);
    skyUni.uDiskDirection.value.set(sunOffset.x, sunOffset.y, sunOffset.z).normalize();
    skyUni.uStars.value = p.stars;
    skyUni.uSunset.value = mode === 'sunset' ? 1 : 0;
    skyUni.uRainFilm.value = mode === 'rain' ? 1 : 0;
  }
  if (typeof seaMat !== 'undefined' && seaMat) seaMat.color.setHex(p.sea);
  if (typeof seaUniforms !== 'undefined' && seaUniforms) {
    seaUniforms.uSeaDeep.value.setHex(p.seaDeep ?? p.sea);
    seaUniforms.uSeaShallow.value.setHex(p.seaShallow ?? p.sea);
    seaUniforms.uSeaHorizon.value.setHex(p.horizon);
    seaUniforms.uSeaGlint.value.setHex(p.seaGlint ?? p.sunGlow);
    seaUniforms.uSunDir.value.set(sunOffset.x, sunOffset.y, sunOffset.z).normalize();
  }
  if (rainMesh) {
    rainMesh.visible = mode === 'rain';
    if (mode === 'rain') updateRain(0);
  }
  if (fx) {
    fx.raining = mode === 'rain';
    fx.setNight?.(mode === 'night' || fx.raining);
  }
  const y = typeof heights !== 'undefined' && heights ? surface(cam.x, cam.z) : 0;
  sun.position.set(cam.x + sunOffset.x, sunOffset.y + y, cam.z + sunOffset.z);
  sun.target.position.set(cam.x, y, cam.z);
  shadowDirty = true;
}
function setWeather(mode) {
  if (!WEATHER_PRESETS[mode]) mode = 'day';
  setWeatherVar(mode);
  night = mode === 'night';
  applyAtmosphere(mode);
}
// A single wave in the existing city passes. It never moves game objects or
// writes to instance buffers. Give a combo priority over its delayed tool hits.
const streetWave = { age: 0, duration: 0, pinch: false, combo: false, pier: null };
function clearStreet() {
  streetWave.duration = 0;
  streetWave.pier = null;
  skyUni.uStreetFront.value.z = 0;
  skyUni.uStreetLight.value.set(0, 0, 0, 0);
  skyUni.uPierWake.value.set(0, 0, 0, 0);
}
function startStreetWave(tool, x, z, r) {
  const w = streetWave;
  const combo = tool === 'fusion';
  if (tool === 'restore') {
    const front = skyUni.uStreetFront.value;
    if (Math.hypot(x - front.x, z - front.y) <= r) clearStreet();
    return;
  }
  if (!combo && w.combo && w.duration) return;
  if (!(r > 0) || !Number.isFinite(x + z + r)) return;
  clearStreet();
  w.age = 0;
  w.combo = combo;
  w.pinch = combo && fx.fusions.live.at(-1)?.id === 'collapse';
  w.duration = w.pinch ? 0.73 : combo ? 0.68 : 0.52;
  const range = clamp(r * 1.72, 65, 560);
  skyUni.uStreetFront.value.set(x, z, 1 / range, 0);
  const cool = w.pinch || tool === 'bolt' || tool === 'bolt_end' || tool === 'laser' || tool === 'ufo_beam';
  const light = skyUni.uStreetLight.value;
  if (cool) light.set(0.27, 0.72, 1, 0);
  else light.set(1, 0.51, 0.15, 0);
  if (fx.reducedMotion) light.multiplyScalar(0.22);
  if (!fx.reducedMotion && fx.isWater(x, z)) {
    let nearest = range;
    for (const p of machangBridge.zones) {
      if (!p.isPylon || p.dead) continue;
      const distance = Math.hypot(p.x - x, p.z - z);
      if (distance < nearest) {
        nearest = distance;
        w.pier = p;
      }
    }
  }
}
function updateStreetWave(dt) {
  const w = streetWave;
  if (!w.duration) return;
  w.age += dt;
  if (w.age >= w.duration) return clearStreet();
  const u = w.age / w.duration;
  const front = skyUni.uStreetFront.value;
  front.w = w.pinch ? (u < 0.297 ? 0.8 * (1 - u / 0.297) : (u - 0.297) / 0.703) : u * (1.42 - 0.42 * u);
  const light = skyUni.uStreetLight.value;
  light.w = fx.reducedMotion ? 0 : 1 - u * u;
  if (w.pier) {
    const p = w.pier;
    const d = Math.hypot(p.x - front.x, p.z - front.y);
    const wake = skyUni.uPierWake.value;
    if (p.dead || front.w / front.z < d - 28) wake.set(0, 0, 0, 0);
    else wake.set(p.x, p.z, (p.x - front.x) / Math.max(1, d), (p.z - front.y) / Math.max(1, d));
  }
}
function initScene() {
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(38, W() / H(), 1, 10000);
  renderer = new T.WebGLRenderer({
    canvas: world,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  applyPixelRatio();
  renderer.setSize(W(), H(), false);
  scene.background = new T.Color(0xb6e2f0);
  scene.fog = new T.Fog(0xb6e2f0, 1000, 2500);
  sun = new T.DirectionalLight(0xfff3d5, 2.25);
  sun.castShadow = true;
  applyShadowResolution();
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 6200;
  sun.shadow.bias = -0.000075;
  sun.shadow.normalBias = 0.43;
  sun.shadow.radius = 2;
  ambient = new T.HemisphereLight(0xe0f1ff, 0xffeee2, 1.82);
  scene.add(ambient, sun, sun.target);
  impactLights = createImpactLights(T, scene, touchRenderer);
  makeSkyDome();
  makeRain();
  makeSea();
  impactLights.attachSea(seaMat);
  addCloudShade(seaMat);
  machangBridge = createMachangBridge(scene);
  landmarkProps = typeof createLandmarkProps === 'function' ? createLandmarkProps(scene) : null;
  traffic = new MiniTraffic(scene);
  fx = new CityFX(scene, camera);
  fx.shardSun = seaUniforms.uSunDir.value;
  fx.clearStreet = () => {
    clearStreet();
    impactLights.clear();
  };
  fx.ground = surface;
  fx.mobileLoad = touchRenderer ? 0.3 : 0;
  fx.setSound(sfx);
  let lastBoltKick = -Infinity;
  let lastKick = -Infinity;
  fx.onImpact = (t, x, y, z, r) => {
    if (t === 'restore') impactLights.clear();
    if (timeAttack.settling && t !== 'fusion') return;
    startStreetWave(t, x, z, r);
    if (t === 'bolt' || t === 'bolt_end') {
      const first = t === 'bolt';
      // Keep light on the struck block. Cap camera kicks during overlapping chains.
      if (clock - lastBoltKick > 0.28) {
        lastBoltKick = clock;
        if (shake && !fx.reducedMotion) addTrauma(first ? 0.61 : 0.37, first ? 0.032 : 0, first ? 1.9 : 0.95);
        if (first) vibrateImpact('bolt');
      }
      const strength = (first ? 4100 : 2600) * (fx.reducedMotion ? 0.36 : 1);
      impactLights.pulse(x, y + 27, z, first ? 0xb9eaff : 0xc8a6ff, strength, 155,
        first ? 0.38 : 0.32, fx.reducedMotion, t);
      return;
    }
    // One impulse per impact, independent of building density. Rapid taps
    // still light every contact, with a short cooldown on motion and haptics.
    const kick = clock - lastKick > 0.16 || t === 'fusion' || t === 'singularity';
    const pulse = (col, height, intensity, duration, amount, stop, fov) => {
      impactLights.pulse(
        x,
        y + height,
        z,
        col,
        intensity * (fx.reducedMotion ? 0.36 : 1),
        Math.max(130, r * 2.6),
        duration,
        fx.reducedMotion,
        t,
      );
      if (!kick || !amount) return;
      lastKick = clock;
      if (shake && !fx.reducedMotion) addTrauma(amount, stop, fov);
      vibrateImpact(t);
    };
    switch (t) {
      case 'smash':
        pulse(0xffcc51, 18, 2100, 0.23, r > 30 ? 0.55 : 0.4, 0.012, r > 30 ? 1.25 : 0.75);
        break;
      case 'meteor':
        pulse(y <= 0.3 && fx.isWater(x, z) ? 0x82ddff : 0xff842a, 32, 6400, 0.37, 0.91, 0.045, 3.1);
        break;
      case 'quake':
        pulse(0xffa838, 21, 3600, 0.44, 0.78, 0.028, 1.75);
        break;
      case 'vortex':
        pulse(0x94deff, 30, 3200, 0.55, 0.46, 0, -0.85);
        break;
      case 'laser':
        pulse(0x4ef4ff, 26, 3900, 0.25, 0.46, 0.012, 1.45);
        break;
      case 'singularity':
        pulse(0xd480ff, 37, 7100, 0.54, 0.92, 0.05, 3.8);
        break;
      case 'fusion':
        pulse(0xffefba, 33, 6200, 0.44, 0.88, 0.045, 3.4);
        break;
      case 'restore':
        pulse(0x64ffca, 26, 2300, 0.68, 0, 0, 0);
        break;
      case 'kaiju_step':
        pulse(0xff9640, 18, 2400, 0.29, 0.49, 0.012, 0.95);
        break;
      case 'kaiju_breath':
        pulse(0x6cf0ff, 5, 3800, 0.42, 0.56, 0, 1.4);
        break;
      case 'ufo_beam':
        pulse(0x36f4c9, 6, 2900, 0.31, 0.24, 0, -0.52);
        break;
    }
  };
  fx.onBossStep = onBossDestroy;
  aimRing = makeAimRing();
  scene.add(aimRing);
  applyAtmosphere(curWeather());
  addEventListener('resize', () => {
    applyPixelRatio();
    renderer.setSize(W(), H(), false);
    camera.aspect = W() / H();
    camera.updateProjectionMatrix();
    lastGrid = '';
    expandToolTray(false);
  });
}
function lighting() {
  const w = curWeather();
  if (night && w !== 'night') setWeatherVar('night');
  else if (!night && w === 'night') setWeatherVar('day');
  applyAtmosphere(curWeather());
}
function updateCamera(dt) {
  if (followMode) {
    let dragging = false;
    if (typeof pointers !== 'undefined' && pointers.size > 0) {
      for (let p of pointers.values())
        if (p.moved) {
          dragging = true;
          break;
        }
    }
    if (dragging) {
      setFollowMode(false);
    } else {
      const tgt =
        (fx && typeof fx.getActiveBoss === 'function' && fx.getActiveBoss()) ||
        (traffic && typeof traffic.getTrainTarget === 'function' && traffic.getTrainTarget());
      if (tgt && Number.isFinite(tgt.x) && Number.isFinite(tgt.z)) {
        const fa = dt === 0 ? 1 : 1 - Math.exp(-dt * 4.5);
        nav.x = lerp(nav.x, tgt.x, fa);
        nav.z = lerp(nav.z, tgt.z, fa);
      } else setFollowMode(false);
    }
  }
  nav.pitch = clamp(nav.pitch, 0.22, 1.49);
  const exploring = typeof campusLens !== 'undefined' && campusLens;
  const minZoom = typeof campusZoomLimit === 'function' ? campusZoomLimit(nav.x, nav.z) : 98;
  nav.dist = clamp(nav.dist, minZoom, 2440);
  nav.x = clamp(nav.x, -22700, 22100);
  nav.z = clamp(nav.z, -21400, 18300);
  const a = dt === 0 ? 1 : 1 - Math.exp(-dt * 14);
  for (let k in cam) cam[k] = lerp(cam[k], nav[k], a);
  const effTrauma = Math.min(1, Math.max(trauma, impulse * 0.45));
  trauma = Math.max(0, trauma - 1.75 * dt);
  impulse = Math.max(0, impulse - 3.8 * dt);
  fovBoost *= dt ? Math.exp(-dt * 9) : 0;
  // The reference lenses are for landscape. Allow more room in portrait.
  const explorationFov = exploring && camera.aspect >= 1 ? campusLens.fov ?? 68 : 68;
  const targetFov = exploring ? explorationFov : 38 + (shake ? fovBoost : 0);
  // Keep the sea and shallow seabed (only 0.76 m apart) in distinct
  // depth bins at overview distances, retaining close inspection at street level.
  const near = exploring ? 0.18 : clamp(Math.floor(cam.dist / 120), 1, 18);
  if (Math.abs(camera.fov - targetFov) > 0.015 || camera.near !== near) {
    camera.near = near;
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }
  const s2 = shake ? effTrauma * effTrauma : 0;
  const amp = s2 * cam.dist * 0.014;
  const sx = amp * (Math.sin(clock * 47.3) * 0.6 + Math.sin(clock * 89.1) * 0.4);
  const sy = amp * (Math.cos(clock * 53.7) * 0.6 + Math.sin(clock * 97.4) * 0.4);
  const sz = amp * (Math.sin(clock * 41.9) * 0.5 + Math.cos(clock * 73.2) * 0.5);
  const y = exploring?.mode === 'walk' ? campusWalkGround(cam.x, cam.z) : surface(cam.x, cam.z);
  if (exploring) campusPose(y);
  else {
    const h = cam.dist * Math.cos(cam.pitch),
      dy = cam.dist * Math.sin(cam.pitch),
      x = cam.x + h * Math.sin(cam.yaw),
      z = cam.z + h * Math.cos(cam.yaw);
    camera.position.set(x + sx, Math.max(y + dy, surface(x, z) + 25) + sy, z + sz);
    camera.lookAt(cam.x + sx * 0.35, y + sy * 0.2, cam.z + sz * 0.35);
    if (s2 > 0.001) camera.rotateZ(s2 * 0.032 * Math.sin(clock * 61.5));
  }
  camera.updateMatrixWorld();
  if (skyDome) skyDome.position.copy(camera.position);
  const haze = WEATHER_PRESETS[curWeather()].fog;
  // Delay the onset of fog when looking straight down, especially in rain.
  // Keep fog.far pinned to the existing tile visibility budget.
  const overhead = T.MathUtils.smoothstep(cam.pitch, 0.75, 1.4);
  scene.fog.near = Math.max(310, cam.dist * (1.04 + 0.25 * overhead)) * haze;
  scene.fog.far = Math.max(950, cam.dist * 2.12) * haze;
  const span = Math.min(1570, Math.max(190, cam.dist * 0.88 * clamp(camera.aspect / 1.65, 0.85, 1.4)));
  if (
    Math.hypot(sun.target.position.x - cam.x, sun.target.position.z - cam.z) > span * 0.12 ||
    Math.abs(sun.shadow.camera.right - span) > span * 0.15 ||
    !dt
  ) {
    let c = sun.shadow.camera;
    c.left = c.bottom = -span;
    c.right = c.top = span;
    c.updateProjectionMatrix();
    shadowDeadline = 0;
    sun.position.set(cam.x + sunOffset.x, sunOffset.y + y, cam.z + sunOffset.z);
    sun.target.position.set(cam.x, y, cam.z);
    shadowDirty = true;
  }
  frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}
function discard(t) {
  if (!t.group) return;
  for (let m of t.group.children) {
    if (m.isInstancedMesh) {
      m.dispose();
      continue;
    }
    if (m.userData.terrain) {
      m.material.map.dispose();
      m.material.dispose();
    }
    m.geometry.dispose();
  }
  scene.remove(t.group);
  t.group = t.ground = t.blocks = t.wreck = t.caps = t.trunks = t.treeData = null;
  t.lod = 0;
  active.delete(t);
  debrisDirty.delete(t);
  if (typeof idxDirty !== 'undefined') idxDirty.delete(t);
}
function loadTile(t, lod) {
  if (t.lod) discard(t);
  t.group = new T.Group();
  let hi = lod === 2;
  t.lod = lod;
  active.add(t);
  scene.add(t.group);
  makeGround(t, hi);
  makeBlocks(t, hi);
  forest(t, hi);
  for (const child of t.group.children) {
    addCloudShade(child.material);
    if (child === t.caps || child === t.trunks) continue;
    const source = child.isInstancedMesh ? child : child.geometry;
    source.computeBoundingBox();
    child.userData.cityBounds = source.boundingBox;
  }
  if (t.treeData) {
    // Include fallen and temporarily hidden trees so repairs can reappear.
    const bounds = new T.Box3();
    for (const tree of t.treeData) {
      const reach = tree.h + tree.r * 2 + 2;
      bounds.expandByPoint(_minV.set(tree.x - reach, tree.y - reach, tree.z - reach));
      bounds.expandByPoint(_maxV.set(tree.x + reach, tree.y + reach, tree.z + reach));
    }
    t.caps.userData.cityBounds = bounds;
    if (t.trunks) t.trunks.userData.cityBounds = bounds;
  }
  shadowDirty = true;
}

// Three's bounding spheres span the full tile diagonal. At steep and narrow
// camera angles they often include whole city blocks behind the camera.
// These meshes are in world coordinates. Never clip a pending shadow pass.
function cullCityMeshes() {
  const shadows = renderer.shadowMap.needsUpdate || sun.shadow.needsUpdate;
  for (const t of active) for (const mesh of t.group.children) {
    const bounds = mesh.userData.cityBounds;
    if (bounds) mesh.visible = (shadows && mesh.castShadow) || frustum.intersectsBox(bounds);
  }
}
function refreshTiles(instant = false) {
  let factor = Math.max(36, cam.dist * 0.07);
  const key = [
    Math.floor(cam.x / factor),
    Math.floor(cam.z / factor),
    Math.floor(cam.yaw * 12),
    Math.floor((typeof campusLens !== 'undefined' && campusLens ? campusLens.tilt : cam.pitch) * 15),
    typeof campusLens !== 'undefined' && campusLens ? Math.floor(campusLens.height / 15) : -1,
    Math.round(cam.dist / 30),
  ].join(':');
  if (key !== lastGrid || instant) {
    lastGrid = key;
    const r = Math.max(840, Math.min(cam.dist * 1.8, 3970));
    work = [];
    const keep = new Set();
    between(
      cam.x - r,
      cam.z - r,
      cam.x + r,
      cam.z + r,
      (t) => {
        let dx = t.x + 256 - cam.x,
          dz = t.z + 256 - cam.z,
          d = Math.hypot(dx, dz);
        if (d > r + 290) return;
        let y = surface(t.x + 256, t.z + 256);
        _box.set(_minV.set(t.x - 35, y - 255, t.z - 35), _maxV.set(t.x + 547, y + 268, t.z + 547));
        let inView = frustum.intersectsBox(_box);
        if (!inView && d > 600) return;
        const eco = renderQuality === 'eco';
        const near = Math.min(eco ? 760 : 1140, Math.max(460, cam.dist * (eco ? 0.48 : 0.7) + 256));
        let lod = d <= near && cam.dist < (eco ? 1550 : 1950) ? 2 : 1;
        keep.add(t);
        if (t.lod !== lod) work.push({ t, lod, d: d + (t.lod ? 260 : 0) });
      },
      true,
    );
    work.sort((a, b) => b.d - a.d);
    for (let t of active)
      if (
        !keep.has(t) &&
        (Math.hypot(t.x + 256 - cam.x, t.z + 256 - cam.z) > r + 520 || active.size > keep.size + 10)
      )
        discard(t);
  }
  const tileBudget = mobileBurst ? 2 : 7;
  let begin = performance.now();
  while (work.length) {
    let { t, lod } = work.pop();
    loadTile(t, lod);
    if (!instant && performance.now() - begin > tileBudget) break;
    if (instant && work.length && work[work.length - 1].d > Math.max(730, cam.dist * 0.94)) break;
  }
}
function project(x, y, z) {
  _projV.set(x, y, z).project(camera);
  return {
    x: (_projV.x * 0.5 + 0.5) * W(),
    y: (0.5 - _projV.y * 0.5) * H(),
    clip: _projV.z > 1 || _projV.z < -1,
  };
}
function groundAt(px, pz, objects = true) {
  _ndc.set((2 * px) / W() - 1, 1 - (2 * pz) / H());
  raycaster.setFromCamera(_ndc, camera);
  let meshes = [];
  const ray = raycaster.ray;
  for (let t of active) {
    const y0 = (t.minY !== undefined ? t.minY : -30) - 20,
      y1 = (t.maxY !== undefined ? t.maxY : 600) + 260;
    _box.set(_minV.set(t.x - 90, y0, t.z - 90), _maxV.set(t.x + tileSize + 90, y1, t.z + tileSize + 90));
    if (!ray.intersectsBox(_box)) continue;
    if (t.ground) meshes.push(t.ground);
    if (objects && t.blocks) meshes.push(t.blocks);
  }
  let is = raycaster.intersectObjects(meshes, false),
    hit = is[0];
  if (objects) {
    let sp = null,
      spDist = Infinity;
    for (const src of [machangBridge, landmarkProps]) {
      if (!src || typeof src.pick !== 'function') continue;
      const cand = src.pick(ray);
      if (!cand || !Number.isFinite(cand.x) || !Number.isFinite(cand.y) || !Number.isFinite(cand.z)) continue;
      const d = Number.isFinite(cand.dist)
        ? cand.dist
        : Number.isFinite(cand.distance)
          ? cand.distance
          : Math.hypot(cand.x - ray.origin.x, cand.y - ray.origin.y, cand.z - ray.origin.z);
      if (d < spDist) {
        spDist = d;
        sp = cand;
      }
    }
    if (sp && (!hit || spDist < hit.distance)) {
      return { x: sp.x, y: sp.y, z: sp.z, b: null, special: sp };
    }
  }
  if (!hit) return null;
  let tile = hit.object.userData.tile,
    point = hit.point,
    b = null;
  if (tile) b = tile.bs.find((q) => q.first <= hit.faceIndex * 3 && q.end > hit.faceIndex * 3 && !q.dead);
  return { x: point.x, y: point.y, z: point.z, b };
}
// One transparent pass for range, pips, and the center marker. Pixel space
// edge widths keep even small tools readable when zoomed out.
function makeAimRing(countdown = false) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    uniforms: { uTint: { value: new T.Color() }, uTime: skyUni.uTime, uRemaining: { value: 1 } },
    vertexShader: `
   varying vec2 offset;
   void main(){
    offset=position.xy;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
   }
  `,
    fragmentShader: `
   varying vec2 offset;
   uniform vec3 uTint;
   uniform float uRemaining;
   uniform float uTime;
   void main(){
    float r=length(offset);
    float px=clamp(fwidth(r),.001,.065);
    float rim=abs(r-1.);
    float edge=1.-smoothstep(px*.9,px*1.9,rim);
    float stroke=1.-smoothstep(px*1.8,px*3.1,rim);
    float dash=step(0.,sin(atan(offset.y,offset.x+.00001)*24.+uTime*1.3));
    float inner=1.-smoothstep(.44*px,px*1.35,abs(r-.935));
    float tick=(1.-smoothstep(.012,.024,min(abs(offset.x),abs(offset.y))))
                *smoothstep(.82,.85,r)*(1.-smoothstep(1.05,1.07,r));
    float spot=(1.-smoothstep(.6*px,2.2*px,r));
    float fill=(.055+.12*smoothstep(.68,1.,r))*(1.-smoothstep(.99,1.,r));
    ${
      countdown
        ? `float phase=fract(atan(offset.x,offset.y+.00001)/6.2831853+1.);
    edge*=step(phase,uRemaining);
    dash=step(phase,uRemaining);
    fill*=.45;
    spot=0.;`
        : ''
    }
    float light=max(spot,max(tick,dash*inner));
    vec3 color=mix(uTint,vec3(.009,.016,.04),max(0.,stroke-edge));
    color=mix(color,vec3(1.),light*.85);
    gl_FragColor=vec4(color,max(fill,max(stroke*.95,light*.86)));
    #include <colorspace_fragment>
   }
  `,
  });
  const ring = new T.Mesh(new T.PlaneGeometry(2.4, 2.4), material);
  ring.rotation.x = -pi / 2;
  ring.visible = false;
  ring.renderOrder = 20;
  return ring;
}

let selectedB,
  selectedShape,
  lastPickKey = '';
const selectedMat = new T.MeshBasicMaterial({
  color: 0xffce29,
  side: T.DoubleSide,
  transparent: true,
  opacity: 0.53,
  depthTest: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -3,
  toneMapped: false,
});
const selectedEdge = new T.LineBasicMaterial({
  color: 0xfff5ba,
  transparent: true,
  opacity: 0.98,
  depthWrite: false,
  toneMapped: false,
});
function outlineTarget(b) {
  if (selectedB === b) return;
  if (selectedShape) {
    scene.remove(selectedShape);
    selectedShape.traverse((part) => part.geometry.dispose());
    selectedShape = null;
  }
  selectedB = b;
  if (!b) return;
  const pos = [],
    p = b.poly,
    top = b.y + b.h + 0.42;
  const tris = b.tri.flat(),
    n = p.length / 2;
  for (let i = 0; i < p.length; i += 2) pos.push(p[i], top, p[i + 1]);
  const border = new T.BufferGeometry();
  border.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  for (let i = 0; i < n; i++) {
    pos.push(p[i * 2], b.low, p[i * 2 + 1]);
    const j = (i + 1) % n;
    tris.push(i, i + n, j, j, i + n, j + n);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(tris);
  selectedShape = new T.Mesh(g, selectedMat);
  selectedShape.renderOrder = 16;
  const edge = new T.LineLoop(border, selectedEdge);
  edge.renderOrder = 17;
  selectedShape.add(edge);
  scene.add(selectedShape);
}
function updateAim() {
  const label = $('#hoverName');
  if (!hover || pointers.size || document.querySelector('dialog[open]') || $('#hud').hidden) {
    aimRing.visible = false;
    outlineTarget(null);
    lastPickKey = '';
    if (label.textContent) label.textContent = '';
    return;
  }
  if (clock - lastEstimate < 0.032 && !selectedB?.dead) return;
  lastEstimate = clock;
  // The city meshes can have many thousands of triangles. Do not raycast
  // again until the camera, pointer, tool, or targets actually change.
  const pickKey = [
    hover.x,
    hover.y,
    tool,
    power,
    tags,
    W(),
    H(),
    cam.x.toFixed(2),
    cam.z.toFixed(2),
    cam.dist.toFixed(2),
    cam.yaw.toFixed(4),
    cam.pitch.toFixed(4),
    broken.size,
    queue.length,
  ].join('/');
  if (pickKey === lastPickKey && !selectedB?.dead && trauma === 0 && !work.length) return;
  lastPickKey = trauma || work.length ? '' : pickKey;
  const hit = groundAt(hover.x, hover.y, tool !== 'restore');
  const single = tool === 'smash' && power !== 2;
  outlineTarget(single && hit?.b ? hit.b : null);
  aimRing.visible = !!hit && !selectedB;
  label.textContent = '';
  if (!hit) return;
  const { b, special } = hit;
  const snap = b && tool === 'smash';
  const x = snap ? b.x : hit.x,
    z = snap ? b.z : hit.z;
  const r = radii[tool];
  if (aimRing.visible) {
    aimRing.scale.setScalar(r);
    aimRing.material.uniforms.uTint.value.setHex(toolColors[tools.indexOf(tool)] ?? 0xffcf31);
    aimRing.position.set(x, (snap ? b.y + b.h : hit.y) + 1.5, z);
  }
  const name = tags && (special?.name || selectedB?.name);
  if (name) label.textContent = name;
  if (!single && tool !== 'kaiju' && tool !== 'ufo') {
    const count = findCastTargets(x, z, r, b, tool === 'restore').length;
    if (count)
      label.textContent =
        tool === 'bolt'
          ? '연쇄 번개 · ' + count + '동'
          : (name ? name + ' · ' : '') + '반경 ' + Math.round(r) + 'm · ' + count + '동';
  }
  if (!label.textContent) return;
  label.style.left = clamp(hover.x + 19, 8, W() - label.offsetWidth - 10) + 'px';
  label.style.top = (hover.y < 44 ? hover.y + 20 : hover.y - 39) + 'px';
}
const touchRenderer = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
let mobileBurst = false,
  mobileBurstAge = 0,
  shadowDeadline = 0;
function updateMobileLoad(dt) {
  if (!touchRenderer) return;
  // A large queue alone does not mean the device is struggling. Wait for
  // sustained slow frames before thinning out secondary effects.
  fx.slowFrames = clamp((fx.slowFrames || 0) + (dt > 0.045 ? 1 : -1), 0, 12);
  fx.limitDetails = fx.slowFrames >= 6;
  mobileBurst = fusionWaves.length > 0 || fx.fusions.live.length > 0 || queue.length > 35;
  mobileBurstAge = mobileBurst ? mobileBurstAge + dt : 0;
  // Anticipate large impacts, then follow sustained frame pressure. Decay
  // slowly to avoid oscillation. This only changes the secondary FX budget.
  const pressure = mobileBurst ? Math.max(queue.length / 200, (dt - 0.018) / 0.02) : 0;
  fx.mobileLoad = clamp(Math.max(pressure, fx.mobileLoad - dt * 1.4), 0.3, 1);
  if (fx.slowFrames >= 3 && typeof updateLandmarkBudget === 'function') updateLandmarkBudget();
}

function tick(now) {
  const paused = challengePaused();
  pauseFusionClock(paused || document.hidden || !!document.querySelector('dialog[open]'));
  if (paused) {
    prev = now;
    requestAnimationFrame(tick);
    return;
  }
  const dt = clamp((now - prev) / 1000, 0.001, 0.1);
  prev = now;
  clock += dt;
  updateMobileLoad(dt);
  adaptResolution(dt);
  advanceInput(dt);
  updateCamera(dt);
  refreshTiles();
  const stopped = Math.min(dt, hitstop);
  hitstop -= stopped;
  const gameTime = timeAttack.settling ? dt : (dt - stopped) * (slow ? 0.28 : 1);
  processActions(gameTime);
  if (typeof advanceTrees === 'function') advanceTrees(gameTime);
  fx.update(gameTime);
  updateRepairFronts(fx);
  updateStreetWave(gameTime);
  if (skyUni.uRainFilm.value) updateRoadReflection(fx.casts.live, skyUni.uFallingLight.value);
  traffic.update(gameTime);
  if (
    fx &&
    fx.spawnBlossom &&
    Math.abs(cam.x - 5480) < 950 &&
    Math.abs(cam.z - 4750) < 1150 &&
    cam.dist < 1400
  ) {
    blossomTimer += gameTime;
    if (blossomTimer >= 0.12) {
      blossomTimer = 0;
      fx.spawnBlossom(cam.x, cam.z, cam.dist);
    }
  }
  if (machangBridge && machangBridge.update) machangBridge.update(gameTime, clock);
  if (landmarkProps && landmarkProps.update) landmarkProps.update(gameTime, clock);
  if (fx && fx.updateAmbient)
    fx.updateAmbient(cam.dist, surface(cam.x, cam.z) <= 2, night, trauma > 0.08 || impulse > 0.08);
  updateFlashes(dt, gameTime);
  updateRain(dt);
  skyUni.uTime.value = clock;
  skyUni.uSkyWind.value.set(-clock * 0.006, clock * 0.002);
  skyUni.uCloudShade.value = renderQuality === 'eco' ? 0 : WEATHER_PRESETS[curWeather()].shade;
  flushSceneChanges();
  waterTime.value = clock;
  updateAim();
  updateFusionIndicator();
  if (tour.stage || tourPins.length) updateTourPins();
  showLabels();
  adjustHUD();
  cullCityMeshes();
  renderer.render(scene, camera);
  if (typeof idxDirty !== 'undefined') idxDirty.clear();
  requestAnimationFrame(tick);
}

function flushSceneChanges() {
  if (debrisDirty.size) {
    const busy = queue.length > 0;
    for (const t of debrisDirty) {
      if (!busy || clock - (t.wreckAt || -1) >= 0.12) {
        updateWreckage(t);
        t.wreckAt = clock;
        debrisDirty.delete(t);
      }
    }
  }
  if (!shadowDirty) return;
  lastPickKey = '';
  // Keep the full-size map. Merge intermediate shadow passes while the city
  // changes, but refresh immediately on camera jumps and after the burst.
  if (mobileBurst && clock < shadowDeadline) return;
  renderer.shadowMap.needsUpdate = true;
  shadowDirty = false;
  shadowDeadline = mobileBurst ? clock + (fx.limitDetails ? 0.17 : 0.045 + 0.06 * fx.mobileLoad) : 0;
}
