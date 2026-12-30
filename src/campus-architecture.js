// Source notes and limits: docs/campus-9.md. Heights in metres are estimates.
const campusProfiles = new Map();
for (const [name, kind, floors, height, color, roof, mode] of [
  ['본관', 'hall', 5, 21, 0xe4daca, 0xb7bec1, 1],
  // https://library.kyungnam.ac.kr/webcontent/info/29 confirms 10F + B1.
  // Only above-ground floors are rendered. The 38 m roofline is estimated.
  ['중앙도서관', 'library', 10, 38, 0xdbc6ac, 0x9caeae, 4],
  ['경남대학교박물관', 'museum', 3, 15, 0xc1957e, 0x8d999a, 1],
  ['제1한마생활관', 'dorm', 7, 24, 0xd5b9a3, 0x94aba9, 2],
  ['제2한마생활관', 'dorm', 12, 40, 0xe9d8c2, 0x97abaa, 2],
  ['법정관', 'faculty', 5, 20, 0xd0ab93, 0xadb6b0, 4],
  ['제2경상관', 'faculty', 5, 20, 0xdec5aa, 0x96b0aa, 4],
  ['고운관(인문관)', 'faculty', 7, 28, 0xd8b69d, 0xb3bfba, 4],
  ['교육관', 'faculty', 5, 20, 0xc99e87, 0x98b6ac, 1],
  ['한마미래관', 'arts', 6, 25, 0xdddcd0, 0x8ba8ae, 3],
  ['문무관', 'faculty', 5, 20, 0xd9b79f, 0xa6bfb9, 1],
  ['제1공학관', 'lab', 7, 29, 0xded3c1, 0x9bb9b2, 4],
  ['제2공학관', 'lab', 5, 21, 0xddcbbc, 0xa3b2b1, 4],
  ['성훈관(제3공학관)', 'lab', 5, 22, 0xd8b6a2, 0x9bbcae, 4],
  ['제4공학관', 'lab', 5, 21, 0xe5d7cb, 0x9fafae, 4],
  ['제5공학관', 'lab', 6, 25, 0xe4d4be, 0x9eada9, 4],
  ['건강과학관', 'lab', 5, 21, 0xd0afa2, 0xa8b6af, 4],
  ['산학협력관', 'lab', 5, 21, 0xdedbce, 0x96aeaf, 3],
  ['생활과학관', 'faculty', 4, 17, 0xccaa96, 0x9dbcb5, 4],
  ['디자인관', 'arts', 7, 29, 0xeae1cf, 0x8ea7b6, 3],
  ['예술관', 'arts', 4, 18, 0xd7cabc, 0x95adb4, 4],
]) {
  campusProfiles.set(name, { kind, floors, height, color, roof, mode, sign: 26 + campusProfiles.size });
}

const campusRecords = new Map([
  ['중앙도서관', '학교 안내 · 지상 10층 / 지하 1층'],
  ['제1한마생활관', '준공 기록 · 3개 동 · 지상 7층 / 지하 1층'],
  ['제2한마생활관', '준공 기록 · 지상 12층'],
  ['제2경상관', '학교 기록 · 지상 5층 / 지하 1층'],
  ['디자인관', '학교 기록 · 7층까지 확인'],
  ['문무관', '학교 기록 · 5층까지 확인'],
  ['제1공학관', '학교 기록 · 7층까지 확인'],
]);

// Three connected wings in a single mapped footprint. Do not assign A/B/C
// to individual wings without a plan, or split the saved destruction ID.
function dormWing(x, z) {
  return z > 1798 ? 2 : x < -4342 ? 1 : 0;
}

function campusColumn(batch, x, z, bottom, top) {
  const segments = 12;
  for (let i = 0; i < segments; i++) {
    const a = i * Math.PI * 2 / segments, b = (i + 1) * Math.PI * 2 / segments;
    batch.face(x + Math.cos(a) * .86, z + Math.sin(a) * .86,
      x + Math.cos(b) * .86, z + Math.sin(b) * .86, bottom, top, 0xfff4df);
  }
}

// The portico is outside the building footprint. Use the same local axes
// and dimensions for mesh placement, head height and pedestrian clearance.
const hallEntry = {
  x: -4142.25, z: 2128.65, cos: .9905, sin: .1378,
  landingHalf: 15.4, stairHalf: 13.5, top: 5.675, bottom: 13,
  columns: [-12.55, -7.53, -2.51, 2.51, 7.53, 12.55], row: 4.45, plinth: 2.3,
};
function hallPoint(r, f) {
  const h = hallEntry;
  return [h.x + f * h.cos - r * h.sin, h.z + f * h.sin + r * h.cos];
}

let hallSteps;
function hallObstacle(x, z) {
  if (!hallSteps || hallSteps.b.dead) return false;
  const h = hallEntry, dx = x - h.x, dz = z - h.z;
  if (Math.abs(dx) > 17 || Math.abs(dz) > 19) return false;
  const f = dx * h.cos + dz * h.sin;
  const r = dz * h.cos - dx * h.sin, side = Math.abs(r);
  if (f < -.6 || f > h.bottom || side > h.landingHalf + walkerRadius) return false;
  if (f <= h.top + walkerRadius) {
    if (side >= h.landingHalf - walkerRadius || f <= .95) return true;
    // The projecting shoulders of the landing are not another stairway.
    if (side >= h.stairHalf - walkerRadius && f >= h.top - walkerRadius) return true;
  }
  if (f >= h.top && Math.abs(side - h.stairHalf) <= walkerRadius) return true;
  if (Math.abs(side - 13.9) <= .8 + walkerRadius && Math.abs(f - 5.1) <= .74 + walkerRadius) return true;
  const clearance = h.plinth / 2 + walkerRadius;
  if (Math.abs(f - h.row) < clearance) {
    for (const center of h.columns) if (Math.abs(r - center) < clearance) return true;
  }
  return false;
}

function hallWalkHeight(x, z, ground) {
  if (!hallSteps || hallSteps.b.dead) return ground;
  const h = hallEntry, dx = x - h.x, dz = z - h.z;
  const front = dx * h.cos + dz * h.sin;
  const side = Math.abs(dz * h.cos - dx * h.sin);
  if (front > h.bottom || front < 0 || side > (front <= h.top ? h.landingHalf : h.stairHalf)) return ground;
  const { foot, rise } = hallSteps;
  // Blend onto the sloping plaza at the bottom, including the outer lanes.
  const t = Math.min(1, (h.bottom - front) / (h.bottom - h.top));
  return Math.max(ground, foot + rise * t + Math.min(0, ground - foot) * Math.max(0, 1 - 3 * t));
}

function campusProfile(b) {
  if (!(b.x > -4420 && b.x < -3950 && b.z > 1620 && b.z < 2460)) return null;
  return campusProfiles.get(b.name) || null;
}

// styleBuilding normalizes winding. Prefer an accessible frontage looking
// towards the quad rather than the longest edge of a rear service wing.
function campusEntrance(batch, b, profile) {
  const p = b.poly;
  let best = 0, front;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    const dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], length = Math.hypot(dx, dz);
    if (length < 7) continue;
    const x = p[i] + dx / 2, z = p[i + 1] + dz / 2;
    const ax = dx / length, az = dz / length;
    const toward = (az * (-4090 - x) - ax * (2110 - z)) / Math.max(1, Math.hypot(-4090 - x, 2110 - z));
    const score = Math.min(length, 32) * (1.3 + toward) / (1 + Math.abs(surface(x, z) - b.y) * .4);
    if (score <= best || pointIn(x + az * 3, z - ax * 3, p)) continue;
    best = score;
    front = { x, z, ax, az, length };
  }
  if (!front) return;
  const { x, z, ax, az, length } = front;
  const angle = -Math.atan2(az, ax);
  const block = (r, f, level, w, h, d, col, top = col) =>
    batch.box(x + ax*r + az*f, b.y + level, z + az*r - ax*f, w, h, d, angle, col, top);
  const face = (f, w, level, h, col, mode, cols = 1, rows = 1) =>
    batch.face(x + az*f - ax*w/2, z - ax*f - az*w/2, x + az*f + ax*w/2, z - ax*f + az*w/2,
      b.y + level, b.y + level + h, col, mode, cols, rows);
  const kind = profile.kind;
  const civic = kind === 'library' || kind === 'museum';
  const width = Math.min(length * .82, civic ? 17 : kind === 'dorm' ? 8 : 12);
  const stone = 0xece5d5, steel = 0x576e80;
  const base = Math.max(-1, Math.min(1, surface(x, z) - b.y)) + .35;
  const below = Math.min(b.low - b.y, base - .5);
  block(0, 1, below, width, base - below, 2.1, 0x988f84, stone);
  face(.15, width * .88, base, 3.2, steel, 3, 5);
  block(0, 1.35, base + 3.2, width, .42, 2.85, steel, 0xa9bfc5);
  face(2.82, Math.min(width * .94, 8), base + 3.2, 1.25, 0xffffff, profile.sign);
  block(0, 2.65, base + 3.55, Math.min(width * .94, 8), .9, .26, steel);
  const crown = kind === 'dorm' || kind === 'arts' || kind === 'library';
  const high = crown ? b.h + .85 : civic ? 8 : 4.7;
  if (crown) {
    block(0, .32, base + 4.45, width, high - base - 4.45, .75, steel);
    if (kind === 'library') {
      const lobby = base + 4.45;
      const ledge = lobby + (high - lobby) * 3 / 9;
      face(.74, width * .88, lobby, ledge - lobby, steel, 3, 6, 3);
      face(.74, width * .88, ledge, high - ledge, steel, 3, 4, 6);
      block(0, .66, ledge - .22, width, .44, 1.45, stone);
      for (const i of [-1, 0, 1]) {
        block(i * width * .22, .84, ledge, .22, high - ledge, .31, stone);
        block(i * width * .176, .22, base, .1, 3.2, .17, steel);
      }
      block(0, .23, base + 2.45, width * .88, .12, .16, steel);
    } else {
      face(.74, width * .88, base + 4.45, high - base - 4.45, steel, 3, 4, b.floors - 1);
    }
  }
  for (const side of [-1, 1]) {
    block(side * width * .44, 1.72, base, .48, 3.2, .48, stone);
    block(side * width * .46, .5, base, .7, high - base, 1.1, civic ? stone : b.color);
  }
  block(0, .55, high, width + .5, .48, 1.35, stone);
  if (kind === 'lab') {
    for (let i = 2; i <= b.floors; i++)
      block(0, .16, i * b.h / b.floors - .36, length * .97, .32, .5, stone);
  }
}

function campusShopfront(batch, b, tx, tz, ax, az, l, base) {
  const angle = -Math.atan2(az, ax);
  batch.face(tx - ax*l, tz - az*l, tx + ax*l, tz + az*l, base - .45, base + 2.3, 0x405462, 3, 4);
  batch.box(tx + az*.78, base + 2, tz - ax*.78, l*2, .3, .14, angle,
    [0x356963, 0xb85a47, 0x335376][b.id % 3]);
}
