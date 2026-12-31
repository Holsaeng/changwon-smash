const roadW = {
  steps: 2,
  footway: 2.5,
  cycleway: 2.4,
  path: 1.9,
  track: 3,
  service: 4,
  unclassified: 6,
  primary: 16,
  secondary: 13,
  tertiary: 10,
  motorway: 15,
  trunk: 14,
  residential: 6.3,
  pedestrian: 5,
  living_street: 4.8,
  bridge: 11,
  rail: 5,
  river: 26,
  stream: 7,
  canal: 11,
};
const areaFill = {
  university: '#d3dfa6',
  college: '#d9dda8',
  school: '#e5d3af',
  residential: '#dedbcb',
  commercial: '#e5d4c3',
  industrial: '#c9ced0',
  track: '#e48361',
  pitch: '#7bce74',
  square: '#e3d3b5',
  sand: '#ecd9a3',
  farmland: '#c2d472',
  beach: '#ffe1a4',
  stadium: '#b6d683',
  orchard: '#add369',
  golf_course: '#96cf6c',
  grassland: '#a7d773',
  water: '#63cde3',
  riverbank: '#58c3da',
  wetland: '#82c797',
  park: '#85cd70',
  forest: '#53aa71',
  wood: '#58a672',
  grass: '#a2db72',
  scrub: '#71b568',
  meadow: '#b4d974',
  garden: '#90cf68',
  recreation_ground: '#a2d778',
  heath: '#acc678',
  swimming_pool: '#52cbd6',
  fountain: '#73dbe9',
  harbour: '#abbfc5',
  farmyard: '#dcc899',
  playground: '#eba568',
  marketplace: '#e5c19b',
  parking: '#929da9',
  sports_centre: '#b3dd89',
};
const biome = {
  10: '#57a868',
  20: '#80bf6a',
  30: '#a8d970',
  40: '#d7db7c',
  50: '#dedaca',
  60: '#ded4b8',
  80: '#4bbad4',
  90: '#8ac999',
};
const waterWay = (k) => k === 'river' || k === 'stream' || k === 'canal';
function trace(g, p, closed = false) {
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  if (closed) g.closePath();
}
function line(g, p, width, col, dash) {
  trace(g, p);
  g.strokeStyle = col;
  g.lineWidth = width;
  if (dash) g.setLineDash(dash);
  g.stroke();
  if (dash) g.setLineDash([]);
}
function pitch(g, p) {
  let { w, d, angle, x, z } = footprint(p);
  if (d > w) {
    let t = w;
    w = d;
    d = t;
    angle += pi / 2;
  }
  if (d < 8 || w / d > 4) return;
  g.save();
  trace(g, p, true);
  g.clip();
  g.translate(x, z);
  g.rotate(-angle);
  let track = w > 70 && d > 44;
  if (track) {
    g.fillStyle = '#dd7652';
    g.fillRect(-w / 2, -d / 2, w, d);
    for (let i = 0; i < 4; i++) {
      let r = i * 1.45 + 1;
      g.strokeStyle = '#f7be94';
      g.lineWidth = 0.34;
      g.beginPath();
      g.roundRect(-w / 2 + r, -d / 2 + r, w - 2 * r, d - 2 * r, d * 0.31);
      g.stroke();
    }
  }
  let a = w * (track ? 0.375 : 0.42),
    b = d * (track ? 0.36 : 0.41);
  for (let j = 0; j < 10; j++) {
    g.fillStyle = j % 2 ? '#76c861' : '#6fbe5e';
    g.fillRect(-a + a * j * 0.2, -b, a * 0.201, b * 2);
  }
  g.lineWidth = w > 60 ? 0.65 : 0.34;
  g.strokeStyle = '#fffce6';
  g.strokeRect(-a, -b, a * 2, b * 2);
  g.beginPath();
  g.arc(0, 0, b * 0.31, 0, tau);
  g.moveTo(0, -b);
  g.lineTo(0, b);
  g.stroke();
  for (let s of [-1, 1]) {
    g.strokeRect(s * a, -b * 0.56, -s * a * 0.31, b * 1.12);
    g.strokeRect(s * a, -b * 0.25, -s * a * 0.11, b * 0.5);
  }
  g.restore();
}
function paintParking(g, p) {
  const { x, z, w, d, angle } = footprint(p);
  if (w < 9 || d < 6) return;
  g.save();
  trace(g, p, true);
  g.clip();
  g.translate(x, z);
  g.rotate(-angle);
  const rand = rng(Math.floor(x * 18431 + z * 8191));
  const cars = ['#f1f5ef', '#6993bf', '#e87857', '#fff4ca', '#495977', '#e4e5ec'];
  for (let y = -d / 2 + 0.8; y < d / 2 - 3; y += 15) {
    for (let j = 0; j < 2; j++) {
      let row = y + j * 5;
      g.strokeStyle = '#edf0e3';
      g.lineWidth = 0.32;
      g.beginPath();
      g.moveTo(-w / 2, y + 5);
      g.lineTo(w / 2, y + 5);
      for (let u = -w / 2 + 0.7; u < w / 2; u += 3) {
        g.moveTo(u, row);
        g.lineTo(u, row + 5);
        if (rand() > 0.46) continue;
        g.fillStyle = cars[Math.floor(rand() * cars.length)];
        g.fillRect(u + 0.45, row + 0.4, 2.1, 4.2);
        g.fillStyle = '#495c75';
        g.fillRect(u + 0.5, row + 1.15, 2, 0.65);
        g.fillRect(u + 0.5, row + 3.15, 2, 0.5);
      }
      g.stroke();
    }
  }
  g.restore();
}
function paintRoads(g, rs, high) {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (let [k, p] of rs) {
    let w = roadW[k] || 7;
    if (waterWay(k)) {
      line(g, p, w + 6, '#a9d387');
      line(g, p, w, '#68c4d8');
    } else if (k === 'rail') {
      line(g, p, w, '#a19887');
      line(g, p, w + 0.8, '#605e63', [1, 1.7]);
      line(g, p, w - 1.5, '#c2b298');
    } else if (w < 4) {
      if (high) line(g, p, w, k === 'cycleway' ? '#ce9175' : '#f4e6cb');
    } else line(g, p, w + 3.8, '#f5ebd5');
  }
  for (let [k, p] of rs) {
    let w = roadW[k] || 7;
    if (waterWay(k) || k === 'rail' || w < 4) continue;
    line(g, p, w + 0.5, w >= 9 ? '#687789' : '#919ba4');
  }
  if (!high) return;
  g.lineCap = 'butt';
  for (let [k, p] of rs) {
    let w = roadW[k] || 7;
    if (w < 8 || waterWay(k)) continue;
    line(g, p, 0.52, '#ffcf64');
    for (let i = 2; i < p.length; i += 2) {
      let x = p[i - 2],
        z = p[i - 1],
        dx = p[i] - x,
        dz = p[i + 1] - z,
        len = Math.hypot(dx, dz);
      if (len < 1) continue;
      g.save();
      g.translate(x, z);
      g.rotate(Math.atan2(dz, dx));
      for (let s of [-1, 1]) {
        let y = s * w * 0.445;
        line(g, [0, y, len, y], 0.28, '#e2e7dc');
        if (w > 11) line(g, [0, s * w * 0.24, len, s * w * 0.24], 0.25, '#ecefe3', [3, 4]);
      }
      if (
        len > 36 &&
        k !== 'trunk' &&
        k !== 'motorway' &&
        k !== 'bridge' &&
        (i === 2 || i === p.length - 2)
      ) {
        if (i !== 2) {
          g.translate(len, 0);
          g.rotate(pi);
        }
        g.fillStyle = '#fffcec';
        for (let y = -w * 0.41; y < w * 0.4; y += 1.45) g.fillRect(9, y, 4.1, 0.82);
        g.fillRect(15.2, -w * 0.42, 0.72, w * 0.42);
        if (len > 54 && w > 11) {
          const lane = -w * 0.11;
          line(g, [20, lane, 26, lane], 0.57, '#fffcec');
          line(g, [22, lane - 1, 20, lane, 22, lane + 1], 0.57, '#fffcec');
        }
      }
      g.restore();
    }
  }
}
let base40, base40Ctx;
const _nrm = new V(),
  _treeMat = new T.Matrix4(),
  _treeCol = new T.Color(),
  _zeroMat = new T.Matrix4().makeScale(0, 0, 0);
const _treeAxis = new V(),
  _treeQuat = new T.Quaternion(),
  _treePos = new V(),
  _treeScale = new V(),
  _treeYaw = new T.Matrix4();
let treeQueue = [];
function paint(t, hi, lamps) {
  const mobile =
    (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches) || Math.min(W(), H()) < 680;
  const mainCampus = t.x === -4608 && t.z === 2048;
  const n = hi ? (mobile && !mainCampus ? 512 : 1024) : 256;
  if (!base40) {
    base40 = canvas(40);
    base40Ctx = base40.getContext('2d');
  }
  const bg = base40Ctx,
    c = canvas(n),
    g = c.getContext('2d'),
    s = n / tileSize;
  for (let i = 0; i < 40; i++)
    for (let j = 0; j < 40; j++) {
      let x = t.x + (i + 0.5) * 12.8,
        z = t.z + (j + 0.5) * 12.8;
      let cover = land(x, z);
      bg.fillStyle = biome[cover] || '#adce7a';
      bg.fillRect(i, j, 1, 1);
    }
  g.drawImage(base40, 0, 0, n, n);
  g.scale(s, s);
  g.translate(-t.x, -t.z);
  for (const [k, , p] of t.as) {
    const fill = areaFill[k];
    if (!fill) continue;
    trace(g, p, true);
    g.fillStyle = fill;
    g.fill();
    if (k === 'water' || k === 'riverbank') {
      g.lineWidth = 2;
      g.strokeStyle = '#b7e9ce';
      g.stroke();
    }
    if (k === 'pitch' && hi) pitch(g, p);
    if (k === 'parking' && hi) paintParking(g, p);
  }
  if (typeof paintCampusGrounds === 'function') paintCampusGrounds(g, t, hi);
  for (let b of t.bs) {
    trace(g, b.poly, true);
    g.lineJoin = 'round';
    g.strokeStyle = '#756e704d';
    g.lineWidth = 6;
    g.stroke();
    g.fillStyle = '#c4bba7';
    g.fill();
    if (hi) {
      g.strokeStyle = '#49425d55';
      g.lineWidth = 4;
      g.stroke();
      g.strokeStyle = '#352d4770';
      g.lineWidth = 1.55;
      g.stroke();
    }
  }
  if (window.paintBallparks) window.paintBallparks(g, t);
  paintRoads(g, t.rs, hi);
  if (typeof paintCampusPaths === 'function') paintCampusPaths(g,t,hi);
  // Draw the shared apron over service-road borders, before the lamp mask.
  if (t.x === -4608 && t.z === 2048 && typeof paintHallApron === 'function') paintHallApron(g, hi);
  if (hi && t.x === -4096 && t.z === 2048) {
    g.save();
    g.translate(-3972, 2116.7);
    g.rotate(.376);
    g.fillStyle = '#fff9e0';
    for (let stripe = -4; stripe <= 4; stripe++) g.fillRect(-1.8, stripe * .85, 3.6, .43);
    g.fillRect(3.3, -3.6, .42, 7.2);
    g.restore();
  }
  if (hi) {
    for (let [k, p] of t.rs) if (k === 'bridge') line(g, p, 10, '#8e98a1');
    // Ground is opaque. Reuse texture alpha as an emissive mask so every
    // streetlight can illuminate the slope without another light or draw call.
    g.globalCompositeOperation = 'destination-out';
    for (const { x, z } of lamps) {
      const glow = g.createRadialGradient(x, z, 0.25, x, z, 9);
      glow.addColorStop(0, 'rgba(0,0,0,.82)');
      glow.addColorStop(0.48, 'rgba(0,0,0,.34)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = glow;
      g.fillRect(x - 9, z - 9, 18, 18);
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
let lampBox, lampMaterial;
function streetLights(t) {
  const lamps = [];
  // Reuse the pole instances and the baked ground light mask for the plaza.
  if (typeof campusBoundary === 'function' && campusBoundary(t)) {
    for (const [px, pz, nz] of campusLamps) {
      if (px < t.x - 12 || px > t.x + tileSize + 12 || pz < t.z - 12 || pz > t.z + tileSize + 12) continue;
      lamps.push({ x: px, z: pz - 2.6 * nz, px, pz, nx: 0, nz, y: surface(px, pz) });
    }
  }
  for (const [kind, p] of t.rs) {
    const width = roadW[kind];
    if (!['primary', 'secondary', 'tertiary'].includes(kind)) continue;
    // Sample each polyline in metres, independent of road vertex density or
    // tile origin. Neighbouring tiles also paint the falloff at their edges.
    let next = 16,
      side = 1;
    for (let i = 2; i < p.length; i += 2) {
      const x = p[i - 2],
        z = p[i - 1],
        dx = p[i] - x,
        dz = p[i + 1] - z,
        len = Math.hypot(dx, dz);
      if (!len) continue;
      for (; next < len; next += 35, side *= -1) {
        const nx = (-side * dz) / len,
          nz = (side * dx) / len;
        const px = x + (dx * next) / len + nx * (width * 0.5 + 0.9),
          pz = z + (dz * next) / len + nz * (width * 0.5 + 0.9);
        if (px < t.x - 12 || px > t.x + tileSize + 12 || pz < t.z - 12 || pz > t.z + tileSize + 12) continue;
        const y = surface(px, pz);
        if (y < 0.5) continue;
        lamps.push({ x: px - 2.6 * nx, z: pz - 2.6 * nz, px, pz, nx, nz, y });
      }
      next -= len;
    }
  }
  if (!lamps.length) return lamps;
  if (!lampBox) {
    lampBox = new T.BoxGeometry();
    lampMaterial = new T.MeshLambertMaterial();
    lampMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.windowNight = windowNight;
      shader.fragmentShader =
        'uniform float windowNight;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.8,1.12,.41)*windowNight*step(.91,diffuseColor.r);',
        );
    };
  }
  const poles = new T.InstancedMesh(lampBox, lampMaterial, lamps.length * 3);
  const matrix = new T.Matrix4(),
    color = new T.Color(),
    scale = new V();
  let count = 0;
  function box(x, y, z, w, h, d, angle, tint) {
    matrix
      .makeRotationY(angle)
      .scale(scale.set(w, h, d))
      .setPosition(x, y, z);
    poles.setMatrixAt(count, matrix);
    poles.setColorAt(count++, color.setHex(tint));
  }
  for (const { x, z, px, pz, nx, nz, y } of lamps) {
    if (px < t.x || px >= t.x + tileSize || pz < t.z || pz >= t.z + tileSize) continue;
    const angle = Math.atan2(-nz, nx);
    box(px, y + 3, pz, campusPoleWidth, 8, campusPoleWidth, 0, 0x405064);
    box(px - nx * 1.2, y + 7, pz - nz * 1.2, 2.65, 0.23, 0.23, angle, 0x52677a);
    box(x, y + 6.92, z, 1.45, 0.52, 0.78, angle, 0xffedbe);
  }
  poles.count = count;
  if (count) t.group.add(poles);
  return lamps;
}
function makeGround(t, hi) {
  let n = hi ? 40 : 20,
    size = tileSize,
    geo = new T.PlaneGeometry(size, size, n, n);
  geo.rotateX(-pi / 2);
  geo.translate(t.x + size / 2, 0, t.z + size / 2);
  let pos = geo.attributes.position,
    normal = geo.attributes.normal,
    minY = Infinity,
    maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i),
      z = pos.getZ(i),
      y = surface(x, z);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    pos.setY(i, y);
    _nrm.set(surface(x - 8, z) - surface(x + 8, z), 16, surface(x, z - 8) - surface(x, z + 8)).normalize();
    normal.setXYZ(i, _nrm.x, _nrm.y, _nrm.z);
  }
  if (hi) {
    const s = n + 1;
    const snap = (k, a, b) => {
      pos.setY(k, 0.5 * (pos.getY(a) + pos.getY(b)));
      _nrm
        .set(
          normal.getX(a) + normal.getX(b),
          normal.getY(a) + normal.getY(b),
          normal.getZ(a) + normal.getZ(b),
        )
        .normalize();
      normal.setXYZ(k, _nrm.x, _nrm.y, _nrm.z);
    };
    for (let ix = 1; ix < n; ix += 2) {
      snap(ix, ix - 1, ix + 1);
      snap(n * s + ix, n * s + ix - 1, n * s + ix + 1);
    }
    for (let iz = 1; iz < n; iz += 2) {
      snap(iz * s, (iz - 1) * s, (iz + 1) * s);
      snap(iz * s + n, (iz - 1) * s + n, (iz + 1) * s + n);
    }
  }
  t.minY = minY;
  t.maxY = maxY;
  const lamps = hi ? streetLights(t) : [];
  let m = new T.MeshLambertMaterial({ map: paint(t, hi, lamps) });
  if (t.rs.length) m.onBeforeCompile = shadeRoads;
  if (hi && t.x === -4096 && t.z === 2048 && typeof shadePond === 'function') m.onBeforeCompile = shadePond;
  let ground = new T.Mesh(geo, m);
  ground.receiveShadow = true;
  ground.userData.terrain = true;
  t.group.add(ground);
  t.ground = ground;
  if (hi && typeof addCampusGrounds === 'function') addCampusGrounds(t, pos, n);
}
// Reuse the two asphalt palette colours in paintRoads as a soft mask in
// linear RGB. The texture's alpha remains dedicated to the streetlights.
function shadeRoads(shader) {
  shader.uniforms.windowNight = windowNight;
  shader.fragmentShader =
    'uniform float windowNight, uRainFilm; uniform vec4 uFallingLight;\n' +
    shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      float lamp=1.-diffuseColor.a;
      totalEmissiveRadiance+=vec3(.78,.42,.127)*windowNight*lamp;
      if(uRainFilm>0.){
        vec3 a=diffuseColor.rgb-vec3(.1384,.1845,.2502);
        vec3 b=diffuseColor.rgb-vec3(.2831,.3278,.3712);
        float road=1.-smoothstep(.0005,.005,min(dot(a,a),dot(b,b)));
        vec3 eye=vViewPosition*mat3(viewMatrix);
        vec2 p=cameraPosition.xz-eye.xz;
        vec3 dir=normalize(eye);
        float nearFilm=1.-smoothstep(330.,1350.,length(eye));
        float glancing=1.-abs(dir.y);
        float streak=.5+.5*sin(dot(p,vec2(.37,1.51))+sin(p.x*.78));
        float gloss=road*mix(.76,1.,streak*nearFilm);
        diffuseColor.rgb*=1.-road*.36;
        totalEmissiveRadiance+=gloss*(uHorizon*(.09+.68*glancing*glancing)+vec3(.48,.26,.08)*lamp);
        if(uStreetFront.z>0.)
          totalEmissiveRadiance+=uStreetLight.rgb*gloss*streetReflection(p)*.85;
        if(uFallingLight.w>0.){
          vec2 delta=(p-uFallingLight.xy)*uFallingLight.z;
          vec2 axis=dir.xz*inversesqrt(max(.01,dot(dir.xz,dir.xz)));
          float along=dot(delta,axis);
          float across=dot(delta,delta)-along*along;
          float reflected=max(0.,1.-across*2.6-along*along*.22);
          totalEmissiveRadiance+=vec3(1.,.29,.055)*reflected*reflected*uFallingLight.w*gloss;
        }
      }`,
    );
}

// Track one approaching meteor in the existing ground pass, with no point
// light, extra render target or full-screen postprocessing on mobile.
function updateRoadReflection(casts, light) {
  light.w = 0;
  for (const c of casts) {
    if (c.tool !== 'meteor' || c.t >= 0.48 || c.r <= 0) continue;
    const t = c.t / 0.48;
    if (t <= light.w) continue;
    const drift = (1 - t ** 1.33) * c.r;
    light.set(c.x + c.dx * drift, c.z + c.dz * drift, 1 / c.r, t);
  }
}
let canopyGeo, distantCanopyGeo, trunkGeo, leafMat, seaMat;
// The flat-shaded crowns use neither UVs nor per-face vertex normals.
// Share their corners so each instance evaluates the wave once per corner.
function indexedCrown(source) {
  const positions = source.attributes.position.array;
  const vertices = [], indices = [], lookup = new Map();
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    const key = x + ',' + y + ',' + z;
    if (!lookup.has(key)) {
      lookup.set(key, vertices.length / 3);
      vertices.push(x, y, z);
    }
    indices.push(lookup.get(key));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  return geometry;
}
function makeFoliage() {
  canopyGeo = indexedCrown(new T.DodecahedronGeometry(1));
  distantCanopyGeo = indexedCrown(new T.IcosahedronGeometry(1));
  trunkGeo = new T.CylinderGeometry(0.18, 0.31, 1, 5);
  // Baked colour gradients keep the underside cool even when shadow maps
  // are disabled. A lighter distant mesh cuts down the hills' triangle count.
  for (const geometry of [canopyGeo, distantCanopyGeo, trunkGeo]) {
    const pos = geometry.attributes.position;
    const shades = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i),
        top = 0.5 + y * 0.5;
      if (geometry !== trunkGeo) {
        const r = 1.04 - y * 0.19;
        pos.setXYZ(i, pos.getX(i) * r, y, pos.getZ(i) * r);
      }
      shades.setXYZ(i, 0.37 + 0.82 * top, 0.48 + 0.67 * top, 0.73 + 0.29 * top);
    }
    geometry.setAttribute('color', shades);
    geometry.computeVertexNormals();
  }
  leafMat = new T.MeshLambertMaterial({ flatShading: true, vertexColors: true });
  // Deform only visible tree instances. A zero-scale tree stays zero-scale,
  // and no persistent transform changes have to be undone after an impact.
  leafMat.onBeforeCompile = (s) => {
    s.vertexShader =
      'uniform vec4 uStreetFront,uStreetLight;\n' +
      s.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        #ifdef USE_INSTANCING
        if(uStreetLight.w>0. && instanceMatrix[1].y!=0.){
          vec2 delta=instanceMatrix[3].xz-uStreetFront.xy;
          float d2=dot(delta,delta);
          float distanceFromFront=uStreetFront.w-sqrt(d2)*uStreetFront.z;
          if(distanceFromFront>-.12 && distanceFromFront<.42){
            float bend=smoothstep(-.12,.035,distanceFromFront)
                      -1.24*smoothstep(.035,.23,distanceFromFront)
                      +.24*smoothstep(.23,.42,distanceFromFront);
            float tip=clamp(position.y+.5,0.,1.);
            vec2 shift=delta*inversesqrt(max(1.,d2))*(tip*bend*uStreetLight.w*1.9);
            mvPosition.xyz+=mat3(viewMatrix)*vec3(shift.x,0.,shift.y);
            gl_Position=projectionMatrix*mvPosition;
          }
        }
        #endif`);
  };
}
function standTree(caps, trunks, i, tr) {
  if (tr.dead) {
    caps.setMatrixAt(i, _zeroMat);
    if (trunks) trunks.setMatrixAt(i, _zeroMat);
    return;
  }
  _treeMat.makeRotationY(tr.x + tr.z).scale(_treeScale.set(tr.r, tr.h, tr.r));
  _treeMat.setPosition(tr.x, tr.y + tr.h + (tr.lift ?? (trunks ? tr.r * 0.65 : 0)), tr.z);
  caps.setMatrixAt(i, _treeMat);
  if (trunks) {
    const length = tr.lift == null ? tr.h + 2.5 : tr.lift + tr.h + .4;
    _treeMat.makeScale(tr.r * 0.37, length, tr.r * 0.37)
      .setPosition(tr.x, tr.y + (tr.lift == null ? tr.h * .4 : length / 2 - .4), tr.z);
    trunks.setMatrixAt(i, _treeMat);
  }
}

// Near and distant foliage have different counts, coordinates and instance IDs.
// Keep damage in world space instead of retaining a disposed tile's meshes.
// Each affected 512 m tile uses a 128 × 128 grid of 4 m cells (2 KiB).
const treeDamage = new Map();
const treeCell = 4;
const treeSide = tileSize / treeCell;
const treeBytes = (treeSide * treeSide) / 8;
function treeIsDown(bits, t, x, z) {
  if (!bits) return false;
  const cell = Math.floor((z - t.z) / treeCell) * treeSide + Math.floor((x - t.x) / treeCell);
  return !!(bits[cell >> 3] & (1 << (cell & 7)));
}

function changeTreeMask(t, x, z, r, down, turn) {
  const entry = treeDamage.get(t.id);
  if (!entry && !down) return;
  const bits = entry?.bits ?? new Uint8Array(treeBytes);
  const delta = turn && new Uint8Array(treeBytes);
  // Rasterize each scanline at the same cell centers used by both levels of detail.
  const cx = (x - t.x) / treeCell - 0.5;
  const cz = (z - t.z) / treeCell - 0.5;
  const radius = r / treeCell;
  let changed = false;
  for (let row = Math.max(0, Math.ceil(cz - radius)); row <= cz + radius && row < treeSide; row++) {
    const reach = Math.sqrt(Math.max(0, radius * radius - (row - cz) ** 2));
    const first = Math.max(0, Math.ceil(cx - reach));
    const last = Math.min(treeSide - 1, Math.floor(cx + reach));
    for (let col = first; col <= last; col++) {
      const cell = row * treeSide + col,
        i = cell >> 3,
        flag = 1 << (cell & 7);
      if (!!(bits[i] & flag) === down) continue;
      bits[i] ^= flag;
      if (delta) delta[i] |= flag;
      changed = true;
    }
  }
  if (!changed) return;
  if (!down && !bits.some(Boolean)) treeDamage.delete(t.id);
  else treeDamage.set(t.id, { bits });
  if (delta) (turn.treeChanges ??= []).push({ id: t.id, delta, down });
}

// Cache the encoding for untouched tiles. Sparse masks use byte runs, with a
// raw fallback for fragmented tiles. The snapshot never references live arrays.
function packTreeMask(bits) {
  const runs = [];
  for (let i = 0; i < bits.length; ) {
    let end = i + 1;
    while (end < bits.length && end - i < 255 && bits[end] === bits[i]) end++;
    runs.push(end - i, bits[i]);
    if (runs.length >= bits.length) return bytesToBase64(bits);
    i = end;
  }
  return bytesToBase64(Uint8Array.from(runs));
}
function unpackTreeMask(encoded) {
  if (typeof encoded !== 'string' || encoded.length > 4 * Math.ceil(treeBytes / 3)) return;
  const bytes = base64ToBytes(encoded);
  if (bytes.length === treeBytes) return bytes;
  if (bytes.length > treeBytes || bytes.length % 2) return;
  const bits = new Uint8Array(treeBytes);
  let offset = 0;
  for (let i = 0; i < bytes.length; i += 2) {
    const end = offset + bytes[i];
    if (!bytes[i] || end > treeBytes) return;
    bits.fill(bytes[i + 1], offset, end);
    offset = end;
  }
  if (offset === treeBytes) return bits;
}
function snapshotTreeDamage() {
  return Array.from(treeDamage, ([id, state]) => [id, (state.encoded ??= packTreeMask(state.bits))]);
}

function syncTreeDamage(t, settle = false) {
  if (!t?.treeData) return 0;
  const bits = treeDamage.get(t.id)?.bits;
  let count = 0;
  for (let i = 0; i < t.treeData.length; i++) {
    const tr = t.treeData[i];
    const dead = treeIsDown(bits, t, tr.x, tr.z);
    if (tr.falling ? dead && !settle : tr.dead === dead) continue;
    tr.dead = dead;
    tr.falling = false;
    standTree(t.caps, t.trunks, i, tr);
    count++;
  }
  if (count) {
    // A tile may initially contain only zero matrices. Its cached sphere would
    // otherwise continue to cull the restored trees at their actual positions.
    for (const mesh of [t.caps, t.trunks]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null;
    }
    shadowDirty = true;
  }
  return count;
}
function undoTrees(turn) {
  if (!turn.treeChanges) return;
  for (const { id, delta, down } of turn.treeChanges) {
    const bits = treeDamage.get(id)?.bits ?? new Uint8Array(treeBytes);
    for (let i = 0; i < bits.length; i++) {
      if (down) bits[i] &= ~delta[i];
      else bits[i] |= delta[i];
    }
    if (bits.some(Boolean)) treeDamage.set(id, { bits });
    else treeDamage.delete(id);
    syncTreeDamage(tiles.get(id));
  }
  treeQueue = treeQueue.filter(({ tr }) => tr.falling);
}

function forest(t, hi) {
  if (!canopyGeo) makeFoliage();
  let rand = rng(t.id * 87341),
    trees = [];
  const allowed = (x, z) =>
    !t.bs.some(
      (b) => Math.abs(x - b.x) < b.radius + 2 && Math.abs(z - b.z) < b.radius + 2 && pointIn(x, z, b.poly),
    );
  const clear = (x, z) =>
    !t.as.some(
      (a) =>
        ['water', 'pitch', 'parking', 'track', 'playground', 'square'].includes(a[0]) &&
        x >= a.bb.l &&
        x <= a.bb.r &&
        z >= a.bb.u &&
        z <= a.bb.v &&
        pointIn(x, z, a[2]),
    );
  const onRoad = (x, z, r) =>
    t.rs.some((a) => {
      let w = (roadW[a[0]] || 7) * 0.5 + Math.min(2.3, r * 0.4),
        { l, u, v, r: right } = a.bb;
      if (x < l - w || z < u - w || x > right + w || z > v + w) return false;
      let p = a[1];
      for (let i = 2; i < p.length; i += 2) {
        let dx = p[i] - p[i - 2],
          dz = p[i + 1] - p[i - 1],
          f = clamp(((x - p[i - 2]) * dx + (z - p[i - 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        if ((x - p[i - 2] - dx * f) ** 2 + (z - p[i - 1] - dz * f) ** 2 < w * w) return true;
      }
      return false;
    });
  const inside = (x, z) => x >= t.x && x < t.x + tileSize && z >= t.z && z < t.z + tileSize;
  const add = (x, z, r, isPark = false) => {
    if (!inside(x, z) || !clear(x, z) || !allowed(x, z) || onRoad(x, z, r)) return;
    if ((x + 1600) ** 2 + (z + 2492) ** 2 < 10816 || (x + 1722) ** 2 + (z + 2301) ** 2 < 6400) return;
    if (x > -4450 && x < -3900 && z > 1600 && z < 2480) r = Math.min(r, 4.7);
    // Move generated trees off the monument and gate without dropping an
    // instance or consuming a random number (damage masks use tree indices).
    if ((x + 4085) ** 2 + (z - 2129) ** 2 < 12 ** 2 ||
        (Math.abs(x + 3954) < 17 && Math.abs(z - 2122) < 13)) {
      for (const offset of [-16, 16, -25, 25, -33, 33]) {
        const nz = z + offset;
        if (Math.abs(nz - (x < -4000 ? 2129 : 2122)) < 14) continue;
        if (inside(x, nz) && clear(x, nz) && allowed(x, nz) && !onRoad(x, nz, r)) {
          z = nz;
          break;
        }
      }
    }
    // Keep tree indices and the seeded random stream intact on both LODs.
    if (t.z === 2048 && typeof overlapsCampusPath === 'function' && overlapsCampusPath(x,z)) {
      findBed: for (const d of [9,16,23,31,41,53,67]) {
        for (const [dx,dz] of [[0,-d],[-d,0],[d,0],[0,d],[-d,-d],[d,d],[d,-d],[-d,d]]) {
          const u=x+dx,v=z+dz;
          if (!inside(u,v) || overlapsCampusPath(u,v) || Math.abs(v-2164)<9 ||
              (u+4085)**2+(v-2129)**2<144 || (Math.abs(u+3954)<17 && Math.abs(v-2122)<13)) continue;
          if (clear(u,v) && allowed(u,v) && !onRoad(u,v,r)) {
            x=u;
            z=v;
            break findBed;
          }
        }
      }
    }
    let y = surface(x, z);
    if (y < 0.4) return;
    let col = (
      isPark
        ? [0x9ed550, 0x4fc379, 0x91d946, 0x4dbc72, 0xb1d452, 0x6dc34e]
        : [0x43a562, 0x6db947, 0x30866b, 0x67b946, 0x88cd57]
    )[Math.floor(rand() * (isPark ? 6 : 5))];
    if (Math.abs(x - 5450) < 85 && z > 3960 && z < 5550 && rand() < 0.81)
      col = rand() < 0.6 ? 0xffa9bf : 0xffc9d3;
    let shape = rand();
    // Dark pine beds frame the hall. Keep the same trees, masks and RNG.
    if (x > -4146 && x < -4119 && z > 2089 && z < 2168) {
      const lateral = Math.abs((z - 2128.65) * .9905 - (x + 4142.25) * .1378);
      if (lateral > 15.5) {
        col = shape < .55 ? 0x306347 : 0x487549;
        r = Math.max(r, 3.6);
        shape *= .64;
      }
    }
    // Reuse the existing trees and their damage cells. Azaleas near the
    // water, cherry blossoms further back, and pockets of evergreen foliage.
    if (x > -4070 && x < -3969 && z > 2108 && z < 2205 && typeof campusPond !== 'undefined' && campusPond) {
      const distance = pondBankDistanceSq(x, z);
      if (distance <= 4 * 4) {
        r = .65 + shape * .42;
        col = shape < .45 ? 0xc34773 : 0x568347;
        shape *= .22;
      } else if (distance < 14 * 14 && shape < .77) {
        col = shape < .38 ? 0xffd6df : 0xffedf1;
        shape *= .62;
      }
    }
    trees.push([x, y, z, r, col, shape]);
  };
  if (hi)
    for (let [k, p] of t.rs) {
      let w = roadW[k] || 6;
      if (w < 5 || w > 17 || k === 'bridge' || waterWay(k) || k === 'motorway' || k === 'trunk') continue;
      for (let i = 2; i < p.length; i += 2) {
        let dx = p[i] - p[i - 2],
          dz = p[i + 1] - p[i - 1],
          len = Math.hypot(dx, dz);
        if (len < 14) continue;
        for (let f = 7; f < len - 4; f += 14 + rand() * 7) {
          let off = (w * 0.5 + 1.8) * (rand() < 0.5 ? 1 : -1);
          add(
            p[i - 2] + (f * dx - off * dz) / len,
            p[i - 1] + (f * dz + off * dx) / len,
            1.65 + rand() * 1.65,
            true,
          );
        }
      }
    }
  let step = hi ? 10 : 23;
  for (let u = 0; u < tileSize; u += step)
    for (let v = 0; v < tileSize; v += step) {
      let x = t.x + u + rand() * step,
        z = t.z + v + rand() * step,
        k = land(x, z);
      if (k === 10 && rand() < 0.88) add(x, z, (hi ? 4 : 8) + rand() * 4.7);
      else if (hi && (k === 20 || k === 30) && rand() < 0.17) add(x, z, 2.4 + rand() * 2, true);
    }
  if (hi)
    for (let a of t.as)
      if (['park', 'university', 'school', 'garden', 'grass'].includes(a[0])) {
        let { l, u, r, v } = a.bb;
        for (let x = Math.max(l, t.x); x < Math.min(r, t.x + tileSize); x += 11)
          for (let z = Math.max(u, t.z); z < Math.min(v, t.z + tileSize); z += 11) {
            let q = x + rand() * 10,
              w = z + rand() * 10;
            if (rand() < (a[0] === 'university' || a[0] === 'school' ? 0.22 : 0.48) && pointIn(q, w, a[2]))
              add(q, w, 2.1 + rand() * 2.4, true);
          }
      }
  const naturalCount = trees.length;
  if (typeof campusPlantings === 'function') {
    campusPlantings(t, (x,z,r,color,ratio,lift) => {
      if (!inside(x,z) || !allowed(x,z)) return;
      if (t.x === -4096 && (!clear(x,z) || onRoad(x,z,r))) return;
      trees.push([x,surface(x,z),z,r,color,ratio,lift]);
    });
  }
  t.caps = t.trunks = t.treeData = null;
  if (!trees.length) return;
  let caps = new T.InstancedMesh(hi ? canopyGeo : distantCanopyGeo, leafMat, trees.length),
    trunks = hi ? new T.InstancedMesh(trunkGeo, leafMat, trees.length) : null;
  const treeData = new Array(trees.length);
  const bits = treeDamage.get(t.id)?.bits;
  trees.forEach(([x, y, z, r, col, f, lift], i) => {
    const planted = i >= naturalCount;
    const h = r * (planted ? f : .84 + f * .95);
    treeData[i] = { x, y, z, r, h, col, dead: treeIsDown(bits, t, x, z), falling: false };
    if (planted) treeData[i].planted = true;
    if (lift != null) treeData[i].lift = lift;
    standTree(caps, trunks, i, treeData[i]);
    caps.setColorAt(i, _treeCol.set(col));
    if (hi) trunks.setColorAt(i, _treeCol.set(lift != null ? 0x564638 : 0x937253));
  });
  caps.castShadow = hi;
  caps.receiveShadow = hi;
  t.group.add(caps);
  if (trunks) t.group.add(trunks);
  t.caps = caps;
  t.trunks = trunks;
  t.treeData = treeData;
  t.treeHi = hi;
}
function destroyTreesInRadius(x, z, r, tool = 'smash', baseDelay = 0, turn = null) {
  if (!r || r <= 0) return 0;
  const invR = 1 / Math.max(1, r);
  let total = 0;
  between(
    x - r,
    z - r,
    x + r,
    z + r,
    (t) => {
      changeTreeMask(t, x, z, r, true, turn);
      if (!t.caps || !t.treeData) return;
      const bits = treeDamage.get(t.id)?.bits;
      const list = t.treeData;
      for (let i = 0; i < list.length; i++) {
        const tr = list[i];
        if (tr.dead || tr.falling) continue;
        const dx = tr.x - x,
          dz = tr.z - z,
          d2 = dx * dx + dz * dz;
        if (treeIsDown(bits, t, tr.x, tr.z)) {
          const d = Math.sqrt(d2),
            u = clamp(d * invR, 0, 1);
          let delay;
          // Garden plantings never advance the shared attack RNG.
          if (tr.planted) delay = .02 + .16 * u;
          else if (tool === 'quake') delay = 0.08 + 1.15 * u + Math.random() * 0.08;
          else if (tool === 'meteor') delay = 0.48 + 0.26 * u + Math.random() * 0.05;
          else if (tool === 'vortex') delay = 0.12 + 0.72 * u + Math.random() * 0.06;
          else if (tool === 'singularity') delay = 0.25 + 1.3 * u + Math.random() * 0.06;
          else if (tool === 'laser') delay = 0.04 + 0.14 * u;
          else delay = 0.02 + 0.16 * u;
          let nx, nz;
          if (d > 0.001) {
            nx = dx / d;
            nz = dz / d;
          } else {
            const a = (i * 2.399) % tau;
            nx = Math.cos(a);
            nz = Math.sin(a);
          }
          tr.falling = true;
          treeQueue.push({ t, idx: i, tr, delay: baseDelay + delay, fallT: 0, ox: x, oz: z, dx, dz, nx, nz });
          total++;
        }
      }
    },
    true,
  );
  return total;
}
function advanceTrees(dt) {
  if (!treeQueue.length || dt <= 0) return;
  const dirtyTiles = new Set();
  let n = 0,
    debrisCount = 0;
  for (let i = 0; i < treeQueue.length; i++) {
    const item = treeQueue[i],
      { t, idx, tr } = item;
    if (!t.caps || !t.treeData || t.treeData[idx] !== tr || tr.dead || !tr.falling) continue;
    if (item.delay > 0) {
      item.delay -= dt;
      treeQueue[n++] = item;
      continue;
    }
    item.fallT += dt / 0.2;
    const caps = t.caps,
      trunks = t.trunks,
      hi = t.treeHi;
    if (item.fallT < 1) {
      const theta = item.fallT * item.fallT * 1.0123;
      const sinT = Math.sin(theta),
        cosT = Math.cos(theta);
      _treeAxis.set(item.nz, 0, -item.nx);
      _treeQuat.setFromAxisAngle(_treeAxis, theta);
      const capOff = tr.h + (tr.lift ?? (hi ? tr.r * 0.65 : 0));
      _treePos.set(tr.x + item.nx * sinT * capOff, tr.y + cosT * capOff, tr.z + item.nz * sinT * capOff);
      _treeScale.set(tr.r, tr.h, tr.r);
      _treeMat.compose(_treePos, _treeQuat, _treeScale).multiply(_treeYaw.makeRotationY(tr.x + tr.z));
      caps.setMatrixAt(idx, _treeMat);
      if (trunks) {
        const length = tr.lift == null ? tr.h + 2.5 : tr.lift + tr.h + .4;
        const trkOff = tr.lift == null ? tr.h * .4 : length / 2 - .4;
        _treePos.set(tr.x + item.nx * sinT * trkOff, tr.y + cosT * trkOff, tr.z + item.nz * sinT * trkOff);
        _treeScale.set(tr.r * 0.37, length, tr.r * 0.37);
        _treeMat.compose(_treePos, _treeQuat, _treeScale);
        trunks.setMatrixAt(idx, _treeMat);
      }
      dirtyTiles.add(t);
      treeQueue[n++] = item;
    } else {
      tr.dead = true;
      tr.falling = false;
      caps.setMatrixAt(idx, _zeroMat);
      if (trunks) trunks.setMatrixAt(idx, _zeroMat);
      dirtyTiles.add(t);
      if (!tr.planted && fx && fx.spawnTreeDebris && (debrisCount < 10 || (debrisCount < 18 && Math.random() < 0.35))) {
        fx.spawnTreeDebris(tr.x, tr.y + tr.h, tr.z, tr.col, item.ox, item.oz);
        debrisCount++;
      }
    }
  }
  treeQueue.length = n;
  if (dirtyTiles.size) {
    for (const t of dirtyTiles) {
      if (t.caps) t.caps.instanceMatrix.needsUpdate = true;
      if (t.trunks) t.trunks.instanceMatrix.needsUpdate = true;
    }
    shadowDirty = true;
  }
}
function restoreTreesInRadius(x, z, r, turn = null) {
  if (!r || r <= 0) return 0;
  let total = 0;
  between(
    x - r,
    z - r,
    x + r,
    z + r,
    (t) => {
      if (!treeDamage.has(t.id)) return;
      changeTreeMask(t, x, z, r, false, turn);
      total += syncTreeDamage(t);
    },
    true,
  );
  treeQueue = treeQueue.filter(({ tr }) => tr.falling);
  return total;
}
function resetAllTrees(saved) {
  treeQueue.length = 0;
  treeDamage.clear();
  if (Array.isArray(saved)) {
    for (const entry of saved) {
      if (!Array.isArray(entry) || !Number.isSafeInteger(entry[0])) continue;
      const [id, encoded] = entry;
      try {
        const bits = unpackTreeMask(encoded);
        if (bits?.some(Boolean)) treeDamage.set(id, { bits, encoded });
      } catch {
        // A damaged foliage entry must not prevent the rest of the city loading.
      }
    }
  }
  for (const t of active) syncTreeDamage(t, true);
}
const waterTime = { value: 0 };
const seaUniforms = {
  uSeaDeep: { value: new T.Color(0x1a7fa6) },
  uSeaShallow: { value: new T.Color(0x4bcbe0) },
  uSeaHorizon: { value: new T.Color(0xb6e2f0) },
  uSeaGlint: { value: new T.Color(0xfff5d6) },
  uSunDir: { value: new V(-1410, 2180, 910).normalize() },
};
function makeSea() {
  const geo = new T.PlaneGeometry(75000, 64000);
  geo.rotateX(-pi / 2);
  const mat = (seaMat = new T.MeshLambertMaterial({ color: 0xffffff }));
  let sea = new T.Mesh(geo, mat);
  sea.position.y = 0;
  sea.receiveShadow = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.waterTime = waterTime;
    sh.uniforms.uSeaDeep = seaUniforms.uSeaDeep;
    sh.uniforms.uSeaShallow = seaUniforms.uSeaShallow;
    sh.uniforms.uSeaHorizon = seaUniforms.uSeaHorizon;
    sh.uniforms.uSeaGlint = seaUniforms.uSeaGlint;
    sh.uniforms.uSunDir = seaUniforms.uSunDir;
    sh.vertexShader =
      'varying vec3 seaPos;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nseaPos=(modelMatrix*vec4(transformed,1.0)).xyz;',
      );
    const seaHelpers = [
      'varying vec3 seaPos;',
      'uniform float waterTime;',
      'uniform vec3 uSeaDeep,uSeaShallow,uSeaHorizon,uSeaGlint,uSunDir;',
      'uniform vec4 uPierWake;',
      'float seaHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
      'float seaNoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.0-2.0*f);return mix(mix(seaHash(i),seaHash(i+vec2(1.0,0.0)),u.x),mix(seaHash(i+vec2(0.0,1.0)),seaHash(i+vec2(1.0,1.0)),u.x),u.y);}',
    ].join('\n');
    const seaColorChunk = [
      '#include <color_fragment>',
      'vec2 seaP=seaPos.xz;',
      'float seaFw=max(fwidth(seaP.x),fwidth(seaP.y));',
      'float seaDetail=1.0-smoothstep(0.6,4.5,seaFw);',
      'float seaMed=1.0-smoothstep(2.2,13.0,seaFw);',
      'float seaT=waterTime;',
      'float seaDepth=seaNoise(seaP*0.0017+vec2(seaT*0.006,-seaT*0.004))*0.65+seaNoise(seaP*0.0042-vec2(seaT*0.008,seaT*0.005))*0.35;',
      'float seaN1=seaNoise(seaP*0.011+vec2(seaT*0.14,seaT*0.09));',
      'vec2 seaRot=mat2(0.8,-0.6,0.6,0.8)*seaP;',
      'float seaN2=seaNoise(seaRot*0.024+vec2(-seaT*0.18,seaT*0.15)+seaN1*1.15);',
      'vec2 chop=seaRot*vec2(.045,.14)+vec2(.14,-.24)*seaT+vec2(seaN1,seaN2)*1.3;',
      'float seaN3=seaNoise(chop);',
      'vec2 seaW=seaP+vec2(seaN1-0.5,seaN2-0.5)*46.0;',
      'float seaSwell1=sin(dot(seaW,vec2(0.042,0.026))+seaT*0.48);',
      'float seaSwell2=sin(dot(seaW,vec2(-0.036,0.051))-seaT*0.37);',
      'float seaWave=(seaSwell1*0.18+seaSwell2*0.15+(seaN1-0.5)*0.68)*seaMed+(seaN2-0.5)*0.52*seaDetail+(seaN3-0.5)*0.24*seaDetail;',
      'float seaNx=(seaN2-seaN1)*.125*seaMed+(seaN3-.5)*.14*seaDetail;',
      'float seaNz=(seaN1-.5)*.11*seaMed+(seaN3-seaN2)*.19*seaDetail;',
      'vec3 seaNorm=normalize(vec3(-seaNx,1.0,-seaNz));',
      'vec3 seaView=normalize(cameraPosition-seaPos);',
      'float seaNdv=clamp(dot(seaNorm,seaView),0.0,1.0);',
      'float seaFres=pow(max(1.0-seaNdv,0.0001),3.1);',
      'float seaCrest=smoothstep(0.36,0.88,seaWave*0.62+0.44)*seaMed;',
      'vec3 seaBase=mix(uSeaDeep,uSeaShallow,clamp(seaDepth*0.76+seaWave*0.16+0.14,0.0,1.0));',
      'seaBase=mix(seaBase,uSeaShallow*1.16+vec3(0.06,0.08,0.09),seaCrest*0.26);',
      'float seaFoam=smoothstep(0.68,0.92,seaN2*0.65+seaN3*0.25+0.20)*seaDetail;',
      'seaBase=mix(seaBase,mix(uSeaShallow,vec3(0.95,0.98,1.0),0.72),seaFoam*0.18);',
      'seaBase=mix(seaBase,uSeaHorizon,seaFres*0.34);',
      'diffuseColor.rgb=seaBase;',
      'vec3 seaSun=normalize(uSunDir);',
      'vec3 seaHalf=normalize(seaSun+seaView);',
      'float seaNdh=max(dot(seaNorm,seaHalf),0.0);',
      'float seaSpec=(pow(max(seaNdh,0.0001),26.0)*0.22+pow(max(seaNdh,0.0001),108.0)*(0.42+0.36*seaDetail))*smoothstep(0.04,0.22,seaSun.y);',
      // A periodic highlight aliases into white bands as the camera moves.
      // Use short wind-stretched facets, filtering subpixel glints into the swell.
      'float micro=1.-smoothstep(.18,.85,fwidth(chop.y));',
      'float glintPeak=smoothstep(.59,.91,seaN3)*smoothstep(.3,.8,seaN2);',
      'seaSpec*=mix(.74,.55+glintPeak*1.55,seaDetail*micro);',
      'vec3 seaEmissive=uSeaGlint*seaSpec*(0.45+0.55*seaMed)+uSeaHorizon*seaFres*0.14;',
      // Split the moving crest around an intact tower foundation. The two
      // lobes travel away from the impact and disperse into the sea noise.
      `if(dot(uPierWake.zw,uPierWake.zw)>.5){
         vec2 local=seaP-uPierWake.xy;
         float along=dot(local,uPierWake.zw);
         float across=abs(dot(local,vec2(-uPierWake.w,uPierWake.z)));
         float trail=1.-smoothstep(20.,110.,abs(along-20.));
         float path=22.+max(0.,along)*.35+5.*(seaN3-.5);
         float split=1.-smoothstep(2.,14.,abs(across-path));
         float crest=streetReflection(seaP);
         seaEmissive+=vec3(.65,.94,1.)*split*trail*(.25+seaN2)*crest*uStreetLight.w;
       }`,
    ].join('\n');
    sh.fragmentShader =
      seaHelpers +
      '\n' +
      sh.fragmentShader
        .replace('#include <color_fragment>', seaColorChunk)
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=seaEmissive;',
        );
  };
  scene.add(sea);
}
