// The perimeter, pond and streets follow pack geometry. Small features are
// illustrative placements based on the university guide (2026, p.48) and
// the rearing horse in https://www.kyungnam.ac.kr/ko/4242/subview.do.
const campusGates = [-1, 1].map(side => ({ x: -3960 - side * 3, z: 2122 + side * 7.5 }));
const gateYaw = -0.38, gateCos = Math.cos(gateYaw), gateSin = Math.sin(gateYaw);
const horseBase = { x: -4085, z: 2129, width: 6, depth: 5 };
// Extend the handrails to dry land at both ends. Heights are refreshed when
// the detailed terrain tile is built, without retaining the mesh.
const pondDeck = { start: -4039, count: 12, tops: new Float32Array(12).fill(NaN) };
function deckZ(x) {
  return 2165 - (x + 4036) * 0.04;
}
let campusPond;
function indexCampusPond(areas) {
  campusPond = areas.find(([kind, , p]) => kind === 'water' && pointIn(-4020, 2145, p))?.[2];
}

function campusObstacle(x, z) {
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
    for (const [width, color] of [[6, '#35736375'], [2, '#cdd5aa']]) {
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
    box(x + 1.32, y + 3.6, z + 0.53, 0.11, 3.5, 1.15, 0x245482, -0.38);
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
      box(-4085.7, y + 3.25, z, 0.55, 1.8, 0.5, bronze, 0, -0.25);
      box(-4083.4, y + 5.5 + side * 0.23, z, 1.7, 0.4, 0.4, bronze, 0, -0.13);
      box(-4082.7, y + 5 + side * 0.23, z, 0.34, 1, 0.34, bronze, 0, -0.25);
    }
  }

  // Pond crossing on the east-west footway, and terraced seating on
  // the west edge of the main field. Terrain samples stay unmodified.
  for (let i = 0; i < pondDeck.count; i++) {
    const x = pondDeck.start + 1 + i * 2, z = deckZ(x);
    if (!owns(x, z)) continue;
    const y = height(x, z);
    pondDeck.tops[i] = y + 0.41;
    box(x, y, z, 2.01, 0.82, 3.8, 0xac7851, 0.04);
    for (const side of [-1, 1]) {
      box(x, y + 0.85, z + side * 1.8, 0.19, 1.2, 0.19, 0x564639);
      box(x, y + 1.46, z + side * 1.8, 2.05, 0.16, 0.18, 0x795538, 0.04);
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
  campusStone ??= new T.MeshLambertMaterial();
  const mesh = new T.InstancedMesh(campusBox, campusStone, pieces.length);
  const matrix = new T.Matrix4(), scale = new V(), color = new T.Color(), rotation = new T.Euler();
  pieces.forEach(([x, y, z, w, h, d, tint, yaw, tilt], index) => {
    matrix.makeRotationFromEuler(rotation.set(0, yaw, tilt)).scale(scale.set(w, h, d)).setPosition(x, y, z);
    mesh.setMatrixAt(index, matrix);
    mesh.setColorAt(index, color.setHex(tint));
  });
  t.group.add(mesh);
}
