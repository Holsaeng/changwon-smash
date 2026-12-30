// Source notes and limits: docs/campus-10.md. Heights in metres are estimates.
const campusProfiles = new Map();
for (const [name, kind, floors, height, color, roof, mode] of [
  ['본관', 'hall', 4, 21, 0xc9cacc, 0x969fa7, 1],
  // https://library.kyungnam.ac.kr/webcontent/info/29 confirms 10F + B1.
  // Only above-ground floors are rendered. The 38 m roofline is estimated.
  ['중앙도서관', 'library', 10, 38, 0xe2e2e0, 0x7fa994, 1],
  ['경남대학교박물관', 'museum', 3, 15, 0xc1957e, 0x8d999a, 1],
  ['제1한마생활관', 'dorm', 7, 24, 0xa66050, 0x579b73, 1],
  ['제2한마생활관', 'dorm', 12, 40, 0xb17760, 0x80a199, 1],
  ['법정관', 'faculty', 5, 20, 0xd0ab93, 0xadb6b0, 4],
  ['제2경상관', 'faculty', 5, 20, 0xdec5aa, 0x96b0aa, 4],
  ['고운관(인문관)', 'faculty', 7, 28, 0xc6c7cc, 0xa5adae, 4],
  ['교육관', 'faculty', 5, 20, 0xc99e87, 0x98b6ac, 1],
  ['한마미래관', 'arts', 6, 25, 0x77aca5, 0xb6c8ca, 3],
  ['문무관', 'faculty', 5, 20, 0xd9b79f, 0xa6bfb9, 1],
  ['제1공학관', 'lab', 7, 29, 0xb57555, 0x9faaa5, 1],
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
  ['본관', '학교 설명 · 지상 4층 / 지하 1층 · 33계단'],
  ['중앙도서관', '학교 안내 · 지상 10층 / 지하 1층'],
  ['제1한마생활관', '준공 기록 · 3개 동 · 지상 7층 / 지하 1층'],
  ['제2한마생활관', '준공 기록 · 지상 12층'],
  ['제2경상관', '학교 기록 · 지상 5층 / 지하 1층'],
  ['디자인관', '학교 기록 · 7층까지 확인'],
  ['문무관', '학교 기록 · 5층까지 확인'],
  ['제1공학관', '학교 기록 · 7층까지 확인'],
]);

// www.kyungnam.ac.kr/dorm/3161/subview.do and campus paper photo #3128.
// Map the courtyard ends and curved middle without splitting the damage ID.
function dormWing(x, z) {
  return z > 1798 ? 2 : x < -4316 ? 1 : 0;
}

// Estimated stair enclosures on the mapped roof, in both LODs.
const dormCores = [
  [-4301, 1756, 5, 4, 3.4, .08],
  [-4333, 1750, 4, 5, 2.3, .53],
  [-4356, 1780, 4, 5, 3.1, 0],
  [-4347, 1816, 6, 4, 3.8, -.68],
];
const dormHighCores = [[-4276, 1729, 7, 5, 2.2, .07], [-4268, 1758, 6, 4, 2.7, .04]];

function campusDorm(batch, b, hi, profile) {
  const p = b.poly, first = b.name === '제1한마생활관';
  const top = b.y + b.h, floor = (b.h - .4) / b.floors;
  const plinth = b.y + floor * (first ? 2 : 1);
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    const x = p[i], z = p[i + 1], u = p[j], v = p[j + 1];
    const cx = (x + u) / 2, cz = (z + v) / 2, w = Math.hypot(u - x, v - z);
    const wing = dormWing(cx, cz);
    const wall = first ? [0xaa6851, 0x9f5d50, 0xb36956][wing] : b.color;
    const count = Math.max(1, Math.round(w / (first ? 3.25 : 3.55)));
    const mode = w < 2.7 ? 0 : 1 + (i % 40) / 128;
    if (hi) {
      const angle = -Math.atan2(v - z, u - x);
      batch.face(x, z, u, v, b.low, b.y, 0x8d817a);
      batch.face(x, z, u, v, b.y, plinth, first ? 0xb68a80 : wall, mode, count, first ? 2 : 1);
      batch.face(x, z, u, v, plinth, top - .4, wall, mode, count, b.floors - (first ? 2 : 1));
      batch.box(cx, top - .4, cz, w, .78, .23, angle, wall, 0xb5b0aa);
      if (w > 8) batch.box(cx, plinth - .13, cz, w, .17, .35, angle, 0xd2beb1);
    } else {
      batch.face(x, z, u, v, b.low, top, wall, mode, count, b.floors, (b.low - b.y) / floor);
    }
  }
  batch.top(p, b.tri, top, b.roof);
  for (const [x, z, w, d, h, angle] of first ? dormCores : dormHighCores) {
    batch.box(x, top, z, w, h, d, angle, b.color, b.roof);
    if (hi) batch.box(x, top + h, z, w + .25, .16, d + .25, angle, 0xbab3a8);
  }
  if (hi) campusEntrance(batch, b, profile);
}

// Library photo #3780 shows a projecting four-storey podium, a narrower
// fluted tower and a white sign fascia. Widths are estimates in map metres.
function campusLibrary(batch, b, hi, profile) {
  const podium = b.y + b.h * .44, crown = b.y + b.h, p = b.poly;
  const stone = 0xf6f5f0, shadow = 0x9b9899, metal = 0x73838d;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    const x = p[i], z = p[i + 1], u = p[j], v = p[j + 1];
    const dx = u - x, dz = v - z, length = Math.hypot(dx, dz);
    const count = Math.max(1, Math.round(length / 4.3));
    batch.face(x, z, u, v, b.low, b.y, shadow);
    batch.face(x, z, u, v, b.y, podium, b.color, 1 + i / 128, count, 4);
    if (!hi) continue;
    const angle = -Math.atan2(dz, dx);
    batch.box((x + u) / 2, podium - .2, (z + v) / 2, length, .72, .25, angle, stone);
    // Solid bays overhang the dark entrance level along the east frontage.
    if (dz / length > .9 && length > 14) {
      for (let n = 0; n < count; n += 2) {
        const t = (n + .5) / count;
        batch.box(x + dx*t + .51, b.y + 4, z + dz*t, length/count * .95, podium - b.y - 3.8,
          1.3, angle, b.color, stone);
      }
    }
  }
  batch.top(p, b.tri, podium, b.roof);
  // Axes parallel to the long eastern wall, x across the tower, f outwards.
  const angle = -Math.atan2(25.3, 5.5), ax = Math.cos(angle), az = -Math.sin(angle);
  const point = (r, f) => [-4327.5 + ax*r + az*f, 2079.5 + az*r - ax*f];
  const block = (r, f, y, w, h, d, color, top = color) => {
    const [x, z] = point(r, f);
    batch.box(x, y, z, w, h, d, angle, color, top);
  };
  const sides = [point(-10, 10), point(10, 10), point(10, -10), point(-10, -10)];
  for (let i = 0; i < 4; i++) {
    const [x, z] = sides[i], [u, v] = sides[(i + 1) % 4];
    batch.face(x, z, u, v, podium, crown - 2, shadow, 1 + i / 128, 6, 6);
    if (!hi) continue;
    for (let n = 1; n < 6; n++) {
      const r = (n - 3) * (20 / 6);
      if (i % 2) block(i === 1 ? 10.4 : -10.4, r, podium, 1.1, crown - podium - 2, 1.55, stone);
      else block(r, i ? -10.4 : 10.4, podium, 1.55, crown - podium - 2, 1.1, stone);
    }
  }
  block(0, 0, crown - 2, 22.8, 2, 22.8, stone, b.roof);
  block(0, -2, crown, 8.8, 1.35, 7, b.color, stone);
  if (!hi) return;
  batch.face(...point(-9, 11.45), ...point(9, 11.45), crown - 2, crown, stone, profile.sign);
  // The DEM drops towards the forecourt. Extend the glazed lobby down to
  // grade, leaving the upper floor heights unchanged.
  const front = 21.44;
  const sill = surface(...point(0, front)) + .08;
  const glazing = Math.max(3.8, b.y + 3.8 - sill);
  block(0, front, sill - .4, 13, glazing + .4, .45, shadow);
  batch.face(...point(-6, front + .27), ...point(6, front + .27), sill, sill + glazing, metal, 3, 6,
    glazing > 6 ? 2 : 1);
  for (let i = -3; i <= 3; i++) block(i * 2, front + .33, sill, .12, glazing, .16, stone);
  block(0, front + .33, sill + 2.65, 12.1, .14, .2, stone);
  block(0, front + 1.2, sill + 3.7, 14.4, .35, 3.2, b.color, stone);
}

function campusColumn(batch, x, z, bottom, top) {
  const segments = 12, radius = hallEntry.diameter / 2;
  for (let i = 0; i < segments; i++) {
    const a = i * Math.PI * 2 / segments, b = (i + 1) * Math.PI * 2 / segments;
    batch.face(x + Math.cos(a) * radius, z + Math.sin(a) * radius,
      x + Math.cos(b) * radius, z + Math.sin(b) * radius, bottom, top, 0xe1e1dc);
  }
}

// The portico is outside the building footprint. Use the same local axes
// and dimensions for mesh placement, head height and pedestrian clearance.
const hallEntry = {
  x: -4142.25, z: 2128.65, cos: .9905, sin: .1378,
  // The two flight widths and split are estimates from the 2023 frontal photograph.
  landingHalf: 15.4, stairHalf: 13.5, upperHalf: 11.2, top: 5.675, bottom: 16,
  level: 3.65, steps: 33, lowerSteps: 18, parapet: .68, roofRoom: 3.5,
  // https://www.joongang.co.kr/article/25183121
  columns: [-12.55, -7.53, -2.51, 2.51, 7.53, 12.55], row: 4.45, plinth: 1.2,
  shaft: 6.85, diameter: .7,
  get split() { return this.bottom - (this.bottom - this.top) * this.lowerSteps / this.steps; },
};
function hallPoint(r, f) {
  const h = hallEntry;
  return [h.x + f * h.cos - r * h.sin, h.z + f * h.sin + r * h.cos];
}

// The elevation grid is coarser than the entrance. Keep the landing at
// the foot of the stairs level, then blend back to the measured slope.
// Stay inside the terrain tile so the stitched outer edge is untouched.
function hallApronHeight(x, z, elevation) {
  const h = hallEntry, dx = x - h.x, dz = z - h.z;
  const f = dx * h.cos + dz * h.sin, side = Math.abs(dz * h.cos - dx * h.sin);
  const edge = Math.max(Math.abs(f - h.bottom) - 14, side - 27);
  if (edge >= 12) return elevation;
  const t = Math.max(0, edge / 12);
  // The uphill approach must not obscure the lowest steps from eye height.
  const level = demElevation(h.x + h.bottom * h.cos, h.z + h.bottom * h.sin) - (f - h.bottom) * .104;
  return level + (elevation - level) * t * t * (3 - 2 * t);
}

let hallSteps;
function hallObstacle(x, z) {
  if (!hallSteps || hallSteps.b.dead) return false;
  const h = hallEntry, dx = x - h.x, dz = z - h.z;
  if (Math.abs(dx) > 20 || Math.abs(dz) > 19) return false;
  const f = dx * h.cos + dz * h.sin;
  const r = dz * h.cos - dx * h.sin, side = Math.abs(r);
  if (f < -.6 || f > h.bottom + walkerRadius || side > h.landingHalf + walkerRadius) return false;
  if (f <= h.top + walkerRadius) {
    if (side >= h.landingHalf - walkerRadius || f <= .95) return true;
    // The projecting shoulders of the landing are not another stairway.
    if (side >= h.upperHalf - walkerRadius && f >= h.top - walkerRadius) return true;
  }
  if (f >= h.top) {
    if (f < h.split + walkerRadius && side >= h.upperHalf - walkerRadius &&
        side <= h.stairHalf + h.parapet + walkerRadius) return true;
    if (side >= h.stairHalf - walkerRadius && side <= h.stairHalf + h.parapet + walkerRadius) return true;
  }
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
  const half = front <= h.top ? h.landingHalf : front < h.split ? h.upperHalf : h.stairHalf;
  if (front > h.bottom || front < 0 || side > half) return ground;
  const { foot, rise } = hallSteps;
  // Blend onto the sloping plaza at the bottom, including the outer lanes.
  const t = Math.min(1, (h.bottom - front) / (h.bottom - h.top));
  return Math.max(ground, foot + rise * t + Math.min(0, ground - foot) * Math.max(0, 1 - 3 * t));
}

// Only expose the riser and tread of each step. Two stone walls close the
// sides, including the shoulders where the upper flight narrows.
function hallStairMesh(batch, foot, rise, hi) {
  const h = hallEntry;
  const vertex = (r, f, y) => {
    const [x, z] = hallPoint(r, f);
    return [x, y, z];
  };
  const quad = (a, b, c, d, color) => {
    batch.tri(...a, ...b, ...c, color);
    batch.tri(...a, ...c, ...d, color);
  };
  const flight = (front, back, half, low, high, count) => {
    const stone = 0xc4c5c8;
    if (hi) {
      for (let i = 0; i < count; i++) {
        const f = front + (back - front) * i / count, next = f + (back - front) / count;
        const y = low + (high - low) * (i + 1) / count;
        batch.face(...hallPoint(-half, f), ...hallPoint(half, f),
          i ? y - (high - low) / count : foot - 3, y, 0xb0b3b8, 6, Math.round(half), 1);
        quad(vertex(-half,f,y), vertex(-half,next,y), vertex(half,next,y), vertex(half,f,y), 0xe2e1df);
      }
    } else {
      quad(vertex(-half,front,low), vertex(-half,back,high),
        vertex(half,back,high), vertex(half,front,low), stone);
    }
    for (const side of [-1,1]) {
      const inner = side * half, outer = side * (half + h.parapet);
      const left = Math.min(inner,outer), right = Math.max(inner,outer);
      const base = foot - 3, a = low + 1, b = high + 1;
      batch.face(...hallPoint(left,front), ...hallPoint(right,front), base, a, stone, 6, 1, 4);
      quad(vertex(left,front,a), vertex(left,back,b), vertex(right,back,b), vertex(right,front,a), 0xe3e1dc);
      quad(vertex(left,back,base), vertex(left,back,b), vertex(left,front,a), vertex(left,front,base), stone);
      quad(vertex(right,front,base), vertex(right,front,a), vertex(right,back,b), vertex(right,back,base), stone);
    }
  };
  const middle = foot + rise * h.lowerSteps / h.steps;
  flight(h.bottom, h.split, h.stairHalf, foot, middle, h.lowerSteps);
  flight(h.split, h.top, h.upperHalf, middle, foot + rise, h.steps - h.lowerSteps);
}

// 2023 reference: https://www.fnnews.com/news/202308120801097934
// One upper window course over the portico, three glazed entrance bays,
// stone piers and a recessed soffit. Keep the mapped footprint and roof height.
function buildCampusHall(batch, b, hi) {
  const h = hallEntry, p = b.poly, y = b.y, roof = b.h - h.roofRoom;
  const block = (r, f, level, w, height, depth, color, top = color) => {
    const [x,z] = hallPoint(r,f);
    batch.box(x, y + level, z, w, height, depth, -1.709, color, top);
  };
  const stone = b.color, trim = 0xe0deda, dark = 0x91959a;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length, x = p[i], z = p[i+1], u = p[j], v = p[j+1];
    const length = Math.hypot(u-x,v-z), bays = Math.round(length / 3.2);
    // B1 follows the terrain below the four above-ground window courses.
    batch.face(x,z,u,v,b.low,y,0x999fa4,6,bays*2,3);
    batch.face(x,z,u,v,y,y+roof-.95,stone,1,bays,b.floors);
    batch.face(x,z,u,v,y+roof-.95,y+roof,trim,6,bays*3,2);
    if (hi && length > 10) {
      const ox = (v-z)/length, oz = (x-u)/length;
      batch.box((x+u)/2+ox*.1, y+roof-1.18, (z+v)/2+oz*.1, length,.23,.5,
        -Math.atan2(v-z,u-x),dark);
    }
  }
  batch.top(p,b.tri,y+roof,b.roof,hi ? 6 : 0);
  block(0,-12,roof,25,h.roofRoom,8,stone,b.roof);
  const foot = surface(...hallPoint(0,h.bottom)), rise = y + h.level - foot;
  hallSteps = { b, foot, rise };
  hallStairMesh(batch,foot,rise,hi);
  block(0,2.7,-6,h.landingHalf*2,h.level+6,(h.top-2.7)*2,stone,trim);
  for (const side of [-1,1]) {
    const width = h.stairHalf - h.upperHalf;
    block(side*(h.upperHalf+h.parapet+width/2),(h.split+h.top)/2,-6,width,
      h.level+6,h.split-h.top,stone,trim);
  }
  const bottom = h.level+.48, top = bottom+h.shaft, beam = top+.38;
  block(0,2.7,beam,31,1.17,6.5,stone);
  block(0,2.7,beam+1.17,31.7,.27,6.8,trim);
  for (const r of h.columns) {
    if (hi) {
      block(r,h.row,h.level,h.plinth,.48,h.plinth,stone,trim);
      campusColumn(batch,...hallPoint(r,h.row),y+bottom,y+top);
      block(r,h.row,top,1.18,.38,1.18,trim);
    } else block(r,h.row,h.level,h.diameter,beam-h.level,h.diameter,trim);
  }
  if (!hi) return;
  // Shallow ribs cast shadows into the top-floor window reveals.
  for (let i = -4; i <= 4; i++) {
    block(i*3.12,.22,beam+1.44,.7,roof-beam-2.39,.62,stone);
  }
  // A box has no underside in Batch. Close the canopy with a downward face.
  const soffit = (r,f) => {
    const [x,z] = hallPoint(r,f);
    return [x,y+beam,z];
  };
  const a = soffit(-15.5,0), c = soffit(15.5,5.95);
  batch.tri(...a,...c,...soffit(15.5,0),dark,6,0,0,24,5,24,0);
  batch.tri(...a,...soffit(-15.5,5.95),...c,dark,6,0,0,0,5,24,5);
  for (const r of [-7.5,-2.5,2.5,7.5]) block(r,.46,h.level,.62,beam-h.level,.8,stone);
  for (const r of [-5,0,5]) {
    batch.face(...hallPoint(r-2.25,.32),...hallPoint(r+2.25,.32),y+h.level,y+beam,0x4c606e,3,5,3);
    for (const mullion of [-1.46, 0, 1.46]) block(r+mullion,.38,h.level,.105,beam-h.level,.14,trim);
    for (const level of [h.level+2.42,h.level+5]) block(r,.4,level,4.5,.21,.22,trim);
  }
  for (const side of [-1,1]) {
    block(side*13.9,5.1,h.level,1.6,1.1,1.48,stone,trim);
    block(side*13.9,5.1,h.level+1.1,1.75,.14,1.58,trim);
  }
  batch.face(...hallPoint(-3.95,5.99),...hallPoint(3.95,5.99),y+beam+.12,y+beam+1.12,0xffffff,25);
  for (let i = -1; i <= 1; i++) {
    const r = i * 3.4;
    block(r,4.1,beam+1.44,.1,4.4,.1,0x89979e);
    block(r+1,4.1,beam+4.3,2,1.33,.08,i ? 0x476896 : 0xfff8f0);
    if (!i) batch.face(...hallPoint(0,4.16),...hallPoint(2,4.16),y+beam+4.3,y+beam+5.63,0xffffff,47);
  }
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
    const courtyard = (b.name === '제1한마생활관' && Math.hypot(x + 4329.8, z - 1758) < 1) ||
      (b.name === '제2한마생활관' && length > 40 && z > 1764);
    const score = courtyard ? 100 : Math.min(length, 32) * (1.3 + toward) / (1 + Math.abs(surface(x, z) - b.y) * .4);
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
  const civic = kind === 'museum';
  const width = Math.min(length * .82, civic ? 17 : kind === 'dorm' ? 8 : 12);
  const stone = 0xece5d5, steel = 0x576e80;
  const grade = surface(x, z) - b.y;
  const base = kind === 'dorm' ? grade + .12 : Math.max(-1, Math.min(1, grade)) + .35;
  const below = Math.min(b.low - b.y, base - .5);
  if (b.name === '한마미래관') {
    // Green curtain wall and the overhanging white roof visible from engineering.
    const w = length * .91;
    block(0, .1, 4.4, w, b.h - 5.2, .8, 0x668f92);
    face(.54, w, 4.6, b.h - 5.6, 0x77aca5, 3, Math.round(w / 2.5), 5);
    for (let i = 0; i <= 5; i++)
      block(0, .54, 4.5 + i * (b.h - 5.4) / 5, w, .22, .33, 0xbbd5ca);
    for (const side of [-1, 1]) block(side * w * .49, .56, 4.3, 1.3, b.h - 4.4, 1.2, stone);
    block(0, -9, b.h, 20, 3.4, 12, 0x98aaae);
    block(0, -9, b.h + 3.4, 31, .85, 20, stone);
  }
  if (kind === 'dorm') {
    const second = b.name === '제2한마생활관';
    const awning = second ? 0xd4c9b6 : 0x347753;
    block(0, 0, below, width, base - below, .5, 0x928177);
    face(.1, width * .83, base, 2.9, 0x354049, 3, 4);
    for (const r of [-.415, 0, .415]) block(r * width, .18, base, .15, 3, .24, steel);
    block(0, 1.29, base + 2.9, width + .7, .36, 2.94, awning);
    face(2.8, width * .66, base + 2.85, .82, 0xffffff, profile.sign);
    if (second && length > 31) {
      // Teal glazed link alongside the high-rise entry.
      block(-10, .54, below, 11, base - below + 2.9, 1.2, stone, awning);
      batch.face(x - ax*15.5 + az*1.2, z - az*15.5 - ax*1.2, x - ax*4.5 + az*1.2,
        z - az*4.5 - ax*1.2, b.y + base + .9, b.y + base + 2.8, 0x549591, 3, 9);
    }
    return;
  }
  block(0, 1, below, width, base - below, 2.1, 0x988f84, stone);
  face(.15, width * .88, base, 3.2, steel, 3, 5);
  block(0, 1.35, base + 3.2, width, .42, 2.85, steel, 0xa9bfc5);
  face(2.82, Math.min(width * .94, 8), base + 3.2, 1.25, 0xffffff, profile.sign);
  block(0, 2.65, base + 3.55, Math.min(width * .94, 8), .9, .26, steel);
  const crown = kind === 'arts';
  const high = crown ? b.h + .85 : civic ? 8 : 4.7;
  if (crown) {
    block(0, .32, base + 4.45, width, high - base - 4.45, .75, steel);
    face(.74, width * .88, base + 4.45, high - base - 4.45, steel, 3, 4, b.floors - 1);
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
