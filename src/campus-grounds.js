// The perimeter, pond and streets follow pack geometry. Small features are
// illustrative placements based on the university guide (2026, p.48) and
// the rearing horse in https://www.kyungnam.ac.kr/ko/4242/subview.do.
const campusGates = [-1, 1].map(side => ({ x: -3960 - side * 3, z: 2122 + side * 7.5 }));
const gateYaw = -0.38, gateCos = Math.cos(gateYaw), gateSin = Math.sin(gateYaw);
const horseBase = { x: -4085, z: 2129, width: 6, depth: 5 };
const walkerRadius = .32;
const campusBenches = [[-4115, 2111], [-4104, 2151], [-4045, 2168], [-4011, 2167]];
const benchYaw = -.16, benchCos = Math.cos(benchYaw), benchSin = Math.sin(benchYaw);
const campusLamps = [
  [-4118, 2110, -1], [-4100, 2152, 1], [-4077, 2118, -1], [-4069, 2143, 1],
  [-4043, 2169, 1], [-4011, 2169, 1], [-3968, 2110, -1], [-3978, 2128, 1],
];
const campusPoleWidth = .23;
// Extend the handrails to dry land at both ends. Heights are refreshed when
// the detailed terrain tile is built, without retaining the mesh.
const pondDeck = { start: -4039, count: 12, tops: new Float32Array(12).fill(NaN) };
function deckZ(x) {
  return 2165 - (x + 4036) * 0.04;
}
let campusPond, pondLevel;
function indexCampusPond(areas) {
  campusPond = areas.find(([kind, , p]) => kind === 'water' && pointIn(-4020, 2145, p))?.[2];
  if (campusPond && heights) pondLevel = demElevation(-4020, 2145);
}

// One elevation for the pond and both ends of the bridge. The high-detail
// terrain spans 12.8 m per cell, so even a diagonal must meet the waterline.
function pondSurface(x, z, y) {
  if (!campusPond || pondLevel == null) return y;
  if (pointIn(x, z, campusPond)) return pondLevel;
  let d2 = Infinity;
  const p = campusPond;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1];
    const u = x - p[j], v = z - p[j + 1];
    const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1);
    d2 = Math.min(d2, (u - t * dx) ** 2 + (v - t * dz) ** 2);
  }
  const blend = clamp((Math.sqrt(d2) - 18.2) / 25, 0, 1);
  return lerp(pondLevel, y, blend * blend * (3 - 2 * blend));
}

// Limit the ripple shader to one detailed tile. The cyan pond paint is
// its mask, leaving texture alpha for night lighting and the sea untouched.
function shadePond(shader) {
  shadeRoads(shader);
  shader.uniforms.pondTime = waterTime;
  shader.fragmentShader = 'uniform float pondTime;\n' + shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
    vec3 pondEye = vViewPosition * mat3(viewMatrix);
    vec2 pondXY = cameraPosition.xz - pondEye.xz + vec2(4020.,-2145.);
    if (all(lessThan(abs(pondXY),vec2(38.,47.))) && diffuseColor.g-diffuseColor.r>.12 && diffuseColor.b>diffuseColor.g*.57) {
      float phase = pondXY.y * 2.6 + sin(pondXY.x * .74 + pondTime * .6);
      float wave = sin(phase + pondTime) * sin(phase * .63 + pondXY.x * .91 - pondTime * .75 + sin(pondXY.y*.86+pondXY.x));
      float shine = 1.-abs(normalize(pondEye).y);
      float nearWater = 1.-smoothstep(110.,450.,length(pondEye));
      diffuseColor.rgb *= .94 + wave * .095 * nearWater;
      totalEmissiveRadiance += vec3(.38,.65,.76) * (1.-windowNight*.89) *
        (shine*shine*.22 + nearWater*.18*smoothstep(.79,.99,wave));
    }`);
}

function campusObstacle(x, z) {
  // Reject the whole plaza outside its bounds. Keep the walkway through
  // the bridge clear, but check its approach furniture before the water.
  if (x >= -4119 && x <= -3967 && z >= 2109 && z <= 2170) {
    for (const [px, pz] of campusLamps) {
      if (Math.abs(x - px) < campusPoleWidth / 2 + walkerRadius &&
          Math.abs(z - pz) < campusPoleWidth / 2 + walkerRadius) return true;
    }
    for (const [bx, bz] of campusBenches) {
      const dx = x - bx, dz = z - bz;
      if (Math.abs(dx * benchCos - dz * benchSin) < 1.1 + walkerRadius &&
          Math.abs(dx * benchSin + dz * benchCos) < .4 + walkerRadius) return true;
    }
  }
  if (x < -4056 || x > -3983 || z < 2122 || z > 2192) {
    if (Math.abs(x - horseBase.x) < horseBase.width / 2 + 0.35 &&
        Math.abs(z - horseBase.z) < horseBase.depth / 2 + 0.35) return true;
    for (const gate of campusGates) {
      const dx = x - gate.x, dz = z - gate.z;
      if (Math.abs(dx * gateCos - dz * gateSin) < 1.85 &&
          Math.abs(dx * gateSin + dz * gateCos) < 1.85) return true;
    }
    return false;
  }
  if (x >= pondDeck.start && x <= pondDeck.start + pondDeck.count * 2) {
    const offset = Math.abs(z - deckZ(x));
    if (offset <= 1.35) return false;
    if (offset < 2.25) return true;
  }
  return !!campusPond && pointIn(x, z, campusPond);
}

function campusDeckHeight(x, z, ground) {
  const along = x - pondDeck.start, length = pondDeck.count * 2;
  if (along < -1 || along > length + 1 || Math.abs(z - deckZ(x)) > 1.45) return ground;
  const u = clamp((along - 1) / 2, 0, pondDeck.count - 1), i = Math.floor(u);
  const top = lerp(pondDeck.tops[i], pondDeck.tops[Math.min(i + 1, pondDeck.count - 1)], u - i);
  if (!Number.isFinite(top)) return ground;
  return lerp(ground, Math.max(ground, top), Math.min(1, along + 1, length + 1 - along));
}

function campusBoundary(t) {
  if (t.x > -3934 || t.x + tileSize < -4434 || t.z > 2425 || t.z + tileSize < 1675) return;
  return t.as.find(([kind, name]) => kind === 'university' && name === '경남대학교')?.[2];
}

function paintCampusGrounds(g, t, hi) {
  const boundary = campusBoundary(t);
  if (!boundary) return;
  g.save();
  trace(g, boundary, true);
  g.clip();
  g.lineJoin = 'round';
  for (const [kind, , p] of t.as) {
    if (kind !== 'water' || !pointIn(-4020, 2145, p)) continue;
    trace(g, p, true);
    const water = g.createLinearGradient(-4040, 2130, -4000, 2180);
    water.addColorStop(0, '#33867f');
    water.addColorStop(0.55, '#57b9ac');
    water.addColorStop(1, '#9aceb2');
    g.fillStyle = water;
    g.fill();
    for (const [width, color] of [[10, '#a3dcb742'], [5, '#428779a6'], [2, '#cdd5aa']]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    if (hi) {
      g.save();
      g.clip();
      const random = rng(2145);
      g.fillStyle = '#d8f6e480';
      for (let i = 0; i < 96; i++) g.fillRect(-4056 + random() * 72, 2122 + random() * 69, 1 + random() * 4, 0.52);
      g.restore();
    }
  }

  // Paved forecourt between the main building and Woryeong pond.
  g.save();
  g.translate(-4114, 2130);
  g.rotate(0.18);
  g.fillStyle = '#c5b8a1';
  g.fillRect(-20, -36, 40, 72);
  g.fillStyle = '#e1d4be';
  g.fillRect(-18, -34, 36, 68);
  if (hi) {
    g.fillStyle = '#b7ab98';
    for (let i = -30; i <= 30; i += 6) g.fillRect(-18, i, 36, 0.65);
    for (let i = -12; i <= 12; i += 6) g.fillRect(i, -34, 0.65, 68);
  }
  g.restore();
  for (const [radius, color] of [[12, '#d9cfb8'], [9, '#719c59'], [6, '#ac997b']]) {
    g.beginPath();
    g.arc(-4085, 2129, radius, 0, tau);
    g.fillStyle = color;
    g.fill();
  }

  if (hi) {
    g.strokeStyle = '#83755f';
    g.lineWidth = 0.18;
    g.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = i * tau / 24, dx = Math.cos(a), dz = Math.sin(a);
      g.moveTo(horseBase.x + dx * 9, horseBase.z + dz * 9);
      g.lineTo(horseBase.x + dx * 12, horseBase.z + dz * 12);
    }
    g.stroke();
    for (const { x, z } of campusGates) {
      g.save();
      g.translate(x, z);
      g.rotate(-gateYaw);
      g.fillStyle = '#c8bdaa';
      g.fillRect(-2, -2, 4, 4);
      g.strokeRect(-1.78, -1.78, 3.56, 3.56);
      g.restore();
    }
  }
  // Keep the existing street asphalt, markings and night shader above these borders.
  for (const [kind, p] of t.rs) {
    if (kind === 'footway') line(g, p, 4.4, '#b19a79');
    if (kind === 'residential' || kind === 'service') {
      line(g, p, roadW[kind] + 6, '#9aa588');
      if (hi) line(g, p, roadW[kind] + 5.2, '#d6ba9a');
    }
  }
  g.restore();
}

// Match the actual snapped triangles, including the shared low-LOD edge.
function campusMeshHeight(t, pos, n, x, z) {
  const u = (x - t.x) * n / tileSize, v = (z - t.z) * n / tileSize;
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const k = i + j * (n + 1);
  if (a + b <= 1) return pos.getY(k) * (1 - a - b) + pos.getY(k + 1) * a + pos.getY(k + n + 1) * b;
  return pos.getY(k + n + 2) * (a + b - 1) + pos.getY(k + 1) * (1 - b) + pos.getY(k + n + 1) * (1 - a);
}

let campusBox, campusStone;
function campusStoneMaterial() {
  const material = new T.MeshLambertMaterial();
  // Only the two blue panels use the plaque texture. Keep the entire
  // group in one instanced draw with the paving, statue and bridge.
  if (typeof document.createElement !== 'function') return material;
  const plaque = canvas(128, 512);
  const ctx = plaque.getContext('2d');
  ctx.fillStyle = '#173e69';
  ctx.fillRect(0, 0, 128, 512);
  ctx.strokeStyle = '#e6ce96';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 116, 500);
  ctx.fillStyle = '#fff9de';
  ctx.font = '900 88px sans-serif';
  ctx.textAlign = 'center';
  Array.from('경남대학교').forEach((letter, i) => ctx.fillText(letter, 64, 94 + i * 96));
  material.map = new T.CanvasTexture(plaque);
  material.map.colorSpace = T.SRGBColorSpace;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        if (diffuseColor.b > .95 && diffuseColor.r < .005)
          diffuseColor.rgb = texture2D(map, vMapUv).rgb;
      `);
  };
  return material;
}
function addCampusGrounds(t, pos, n) {
  if (!campusBoundary(t)) return;
  const owns = (x, z) => x >= t.x && x < t.x + tileSize && z >= t.z && z < t.z + tileSize;
  const height = (x, z) => campusMeshHeight(t, pos, n, x, z);
  const pieces = [];
  function box(x, y, z, w, h, d, color, yaw = 0, tilt = 0) {
    pieces.push([x, y, z, w, h, d, color, yaw, tilt]);
  }

  // Paired granite gate markers, clear of the approach lane.
  for (const { x, z } of campusGates) {
    if (!owns(x, z)) continue;
    const y = height(x, z);
    box(x, y + 2.4, z, 2.8, 7.2, 2.8, 0xddd3bf, gateYaw);
    box(x, y + 6.2, z, 3.2, 0.5, 3.2, 0x616a74, -0.38);
    // Pure blue marks the plaque in the shared stone shader.
    box(x + 1.36, y + 3.6, z + 0.55, 0.12, 4.55, 1.25, 0x0000ff, gateYaw);
  }

  if (owns(-4085, 2129)) {
    const y = height(-4085, 2129);
    const bronze = 0x405553;
    box(horseBase.x, y + 0.3, horseBase.z, horseBase.width, 2.4, horseBase.depth, 0x857768);
    box(-4085, y + 2, 2129, 4.5, 1, 3.7, 0xb4a58d);
    box(-4085, y + 4.9, 2129, 3.5, 1.6, 1.5, bronze, 0, 0.86);
    box(-4084, y + 6.8, 2129, 1.1, 2.1, 1, bronze, 0, -0.2);
    box(-4083.3, y + 7.6, 2129, 1.65, 0.78, 0.9, bronze, 0, -0.4);
    box(-4086.9, y + 3.6, 2129, 0.5, 2.2, 0.55, bronze, 0, -0.55);
    for (const side of [-1, 1]) {
      const z = 2129 + side * 0.53;
      box(-4083.86, y + 8.05, 2129 + side * 0.28, 0.2, 0.54, 0.16, bronze, 0, 0.23);
      box(-4082.83, y + 4.52 + side * 0.23, z, 0.47, 0.32, 0.38, 0x304241, 0, -0.25);
      box(-4085.7, y + 3.25, z, 0.55, 1.8, 0.5, bronze, 0, -0.25);
      box(-4083.4, y + 5.5 + side * 0.23, z, 1.7, 0.4, 0.4, bronze, 0, -0.13);
      box(-4082.7, y + 5 + side * 0.23, z, 0.34, 1, 0.34, bronze, 0, -0.25);
    }
    for (let i = 0; i < 5; i++) {
      box(-4084.52 - i * 0.17, y + 7.52 - i * 0.36, 2129,
        0.86, 0.48, 0.68, i % 2 ? 0x344949 : 0x39504c, 0, 0.46);
    }
  }

  // Stone-backed seating along the plaza and at both bridge approaches.
  for (const [x, z] of campusBenches) {
    if (!owns(x, z)) continue;
    const y = height(x, z);
    box(x, y + .18, z, 2.2, .52, .62, 0x936248, benchYaw);
    box(x, y + .68, z + (z < 2130 ? -.32 : .32), 2.2, .5, .12, 0x714738, benchYaw);
  }
  for (let i = 0; i < pondDeck.count; i++) {
    const x = pondDeck.start + 1 + i * 2, z = deckZ(x);
    if (!owns(x, z)) continue;
    const y = height(x, z);
    pondDeck.tops[i] = y + 0.41;
    box(x, y, z, 2.01, 0.82, 3.8, 0xac7851, 0.04);
    for (const side of [-1, 1]) {
      box(x, y + 0.85, z + side * 1.8, 0.19, 1.2, 0.19, 0x564639);
      // The level span fits one tile. Share a rail across each pair of planks.
      if (i % 2 === 0) box(x + 1, y + 1.46, deckZ(x + 1) + side * 1.8, 4.05, 0.16, 0.18, 0x795538, 0.04);
    }
  }
  for (let i = 0; i < 12; i++) {
    const x = -4239.8 - i * 0.58, z = 2109 + i * 4.4;
    if (!owns(x, z)) continue;
    const y = height(x, z);
    for (let j = 0; j < 4; j++) {
      const rise = (i === 5 ? 0.21 : 0.43) * (j + 1);
      box(x - j, y + rise - 1, z - j * 0.13, 1.03, 2, 4.44, j % 2 ? 0xb4b3a6 : 0xd1cebd, -0.131);
    }
  }
  if (!pieces.length) return;
  campusBox ??= new T.BoxGeometry();
  campusStone ??= campusStoneMaterial();
  const mesh = new T.InstancedMesh(campusBox, campusStone, pieces.length);
  const matrix = new T.Matrix4(), scale = new V(), color = new T.Color(), rotation = new T.Euler();
  pieces.forEach(([x, y, z, w, h, d, tint, yaw, tilt], index) => {
    matrix.makeRotationFromEuler(rotation.set(0, yaw, tilt)).scale(scale.set(w, h, d)).setPosition(x, y, z);
    mesh.setMatrixAt(index, matrix);
    mesh.setColorAt(index, color.setHex(tint));
  });
  t.group.add(mesh);
}
