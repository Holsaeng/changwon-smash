// Source notes and limits: docs/campus-10.md. Heights in metres are estimates.
const campusProfiles = new Map();
for (const [name, kind, floors, height, color, roof, mode] of [
  ['본관', 'hall', 4, 21, 0xc9cacc, 0x659c81, 1],
  // https://library.kyungnam.ac.kr/webcontent/info/29 confirms 10F + B1.
  // Only above-ground floors are rendered. The 38 m roofline is estimated.
  ['중앙도서관', 'library', 10, 38, 0xe2e2e0, 0x7fa994, 1],
  ['경남대학교박물관', 'museum', 3, 15, 0xc1957e, 0x8d999a, 1],
  ['제1한마생활관', 'dorm', 7, 24, 0xa66050, 0x579b73, 1],
  ['제2한마생활관', 'dorm', 12, 40, 0xb17760, 0x80a199, 1],
  ['법정관', 'faculty', 5, 20, 0xd0ab93, 0xadb6b0, 4],
  ['제2경상관', 'faculty', 5, 20, 0xdec5aa, 0x96b0aa, 4],
  ['고운관(인문관)', 'faculty', 5, 20, 0xc6c7cc, 0x76a78a, 4],
  ['교육관', 'faculty', 5, 20, 0xc99e87, 0x98b6ac, 1],
  ['한마미래관', 'arts', 6, 25, 0x77aca5, 0xb6c8ca, 3],
  ['문무관', 'faculty', 5, 20, 0xd9b79f, 0xa6bfb9, 1],
  ['제1공학관', 'lab', 10, 40, 0xae6447, 0xb3afa5, 1],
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
  ['제1공학관', '학교 기록 · 10층까지 확인'],
  ['고운관(인문관)', '학교 기록 · 5층까지 확인'],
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
    const count = Math.max(1, Math.round(w / (first ? [3.3, 3.05, 3.65][wing] : 3.55)));
    const mode = w < 2.7 ? 0 : (first && wing !== 2 ? 1 : 4) + (i % 40) / 128;
    if (hi) {
      const angle = -Math.atan2(v - z, u - x);
      batch.face(x, z, u, v, b.low, b.y, 0x8d817a);
      batch.face(x, z, u, v, b.y, plinth, first ? 0xc09891 : wall, mode, count, first ? 2 : 1);
      batch.face(x, z, u, v, plinth, top - .4, wall, mode, count, b.floors - (first ? 2 : 1));
      if (w > 6) batch.box(cx, top - .4, cz, w, .78, .23, angle, wall, 0xb5b0aa);
      else batch.face(x, z, u, v, top - .4, top + .38, wall);
      if (w > 8) {
        const nx = (v - z) / w, nz = (x - u) / w;
        batch.face(x + nx*.11, z + nz*.11, u + nx*.11, v + nz*.11, plinth - .14, plinth + .03, 0xe4d8cd);
        // #3128: a tall narrow strip of stair windows above the green canopy.
        const door = first && Math.hypot(cx + 4329.8, cz - 1758) < 1;
        const stair = first ? door || (cx < -4348 && nx > .9 && w > 15) : w > 40;
        // Low transoms on the short outer wing. Keep the frames in this batch.
        if (first && wing === 2 && nx > .4) {
          for (let n = 0; n < count; n++) {
            const sx = x + (u-x)*(n+.5)/count + nx*.045;
            const sz = z + (v-z)*(n+.5)/count + nz*.045;
            const span = w/count * .38;
            for (let row = 2; row < b.floors; row++) {
              const sill = b.y + floor*(row + .31);
              batch.face(sx + nz*span, sz - nx*span, sx - nz*span, sz + nx*span, sill, sill + .075, 0xeee5d8);
            }
          }
        }
        if (stair) {
          const r = door ? 0 : -w * .3;
          const sx = cx - nz*r, sz = cz + nx*r;
          batch.box(sx + nx*.27, plinth, sz + nz*.27, 3.2, top - plinth + .56, .65, angle, wall, b.roof);
          batch.face(sx + nx*.62 + nz*1.12, sz + nz*.62 - nx*1.12,
            sx + nx*.62 - nz*1.12, sz + nz*.62 + nx*1.12,
            plinth, top - .4, 0xa47367, 4, 1, b.floors - (first ? 2 : 1));
        }
      }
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
    const east = dz / length > .9 && length > 14;
    const count = east ? (length > 23 ? 5 : 3) : Math.max(1, Math.round(length / 4.3));
    batch.face(x, z, u, v, b.low, b.y, shadow);
    batch.face(x, z, u, v, b.y, podium, east ? 0xcac6c4 : b.color, 1 + i / 128, count, 4);
    if (!hi) continue;
    const angle = -Math.atan2(dz, dx);
    if (east) batch.box((x + u) / 2, podium - .2, (z + v) / 2, length, .72, .25, angle, stone);
    else batch.face(x, z, u, v, podium, podium + .52, stone);
    // Solid bays overhang the dark entrance level along the east frontage.
    if (east) {
      const nx = dz / length, nz = -dx / length;
      for (let n = 0; n <= count; n++) {
        const t = n / count, corner = n === 0 || n === count;
        const width = length/count * (corner ? .25 : .46);
        const offset = n === 0 ? width/2 : n === count ? -width/2 : 0;
        const rx = x + dx*t - nz*offset, rz = z + dz*t + nx*offset;
        batch.box(rx + nx*.74, b.y + 4, rz + nz*.74, width, podium - b.y - 3.83,
          1.7, angle, b.color, stone);
        if (corner) batch.box(rx + nx*.66, b.low, rz + nz*.66, .52, b.y + 4 - b.low, .62, angle, stone);
      }
      // Three recessed window bands wrap around each projecting end bay.
      for (let row = 1; row <= 3; row++) {
        const y = b.y + (podium - b.y) * row/4;
        batch.face(x + nx*.16, z + nz*.16, u + nx*.16, v + nz*.16, y - .32, y + .44, shadow);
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
  const sides = [point(-12, 8), point(12, 8), point(12, -8), point(-12, -8)];
  for (let i = 0; i < 4; i++) {
    const [x, z] = sides[i], [u, v] = sides[(i + 1) % 4];
    const bays = i % 2 ? 6 : 5;
    batch.face(x, z, u, v, podium, crown - 2, shadow, 1 + i / 128, bays, 6);
    if (!hi) continue;
    for (let n = 1; n < bays; n++) {
      const r = (n / bays - .5) * (i % 2 ? 16 : 24);
      if (i % 2) block(i === 1 ? 12.3 : -12.3, r, podium, .8, crown - podium - 2, 1.65, stone);
      else block(r, i ? -8.5 : 8.5, podium, 2.15, crown - podium - 2, 1.2, stone);
    }
  }
  block(0, 0, crown - 2, 25.8, 2, 18.8, stone, b.roof);
  block(0, -2, crown, 8.8, 1.35, 7, b.color, stone);
  if (!hi) return;
  batch.face(...point(-8.3, 9.45), ...point(8.3, 9.45), crown - 2, crown, stone, profile.sign);
  for (const side of [-1, 1]) {
    for (let n = 0; n < 6; n++)
      block(side*10.15, 8.58, podium + (crown - 2 - podium)*n/6, 3.85, 1.12, 1.28, shadow, stone);
  }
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
  for (const side of [-1, 1])
    block(side*6.35, front + 1, sill - .4, .55, 4.1, 2.18, b.color);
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
  // Photo estimates. Keep both outer aisles open at r = ±10.04.
  landingHalf: 15.4, stairHalf: 13.8, upperHalf: 10.45, top: 5.675, bottom: 16,
  level: 3.65, steps: 33, lowerSteps: 20, parapet: 1.6, roofRoom: 3.5,
  lowerLip: .42, upperLip: 1.24, roofSetback: 10,
  get pedestal() { return this.stairHalf + this.parapet / 2; },
  // https://www.joongang.co.kr/article/25183121
  // Estimated pitch from the four exposed shafts in the frontal photo.
  columns: [-14.7, -8.82, -2.94, 2.94, 8.82, 14.7], row: 4.45, plinth: 1.2,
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
  const flight = (front, back, half, low, high, count, lip) => {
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
      // Two level retaining walls, visible from the northeast in the university photo.
      const base = foot - 3, cap = high + lip, tile = hi ? 6 : 0;
      batch.face(...hallPoint(left,front), ...hallPoint(right,front), base, cap, stone, tile, 2, 12);
      quad(vertex(left,front,cap), vertex(left,back,cap), vertex(right,back,cap), vertex(right,front,cap), 0xe3e1dc);
      batch.face(...hallPoint(left,back), ...hallPoint(left,front),base,cap,stone,tile,6,12);
      batch.face(...hallPoint(right,front), ...hallPoint(right,back),base,cap,stone,tile,6,12);
      batch.face(...hallPoint(right,back), ...hallPoint(left,back),high,cap,stone);
    }
  };
  const middle = foot + rise * h.lowerSteps / h.steps;
  flight(h.bottom, h.split, h.stairHalf, foot, middle, h.lowerSteps, h.lowerLip);
  flight(h.split, h.top, h.upperHalf, middle, foot + rise, h.steps - h.lowerSteps, h.upperLip);
}

// Paired bronzes at the foot of each wall. Approximate silhouettes only:
// the 2023 front view gives the poses, the 2018 oblique view the depth.
function hallBronzes(batch, base) {
  const h = hallEntry;
  // Taper each limb toward both ends. Three sides keep all four figures
  // inside the shared near-detail budget. Points are [across, depth, up].
  const part = (side, a, b, radius, color = 0x577467) => {
    const point = ([r,f,y]) => {
      const [x,z] = hallPoint(side*h.pedestal + r,h.bottom-.8+f);
      return [x,base+y,z];
    };
    const start = point(a), end = point(b);
    const dir = new T.Vector3(...end).sub(new T.Vector3(...start)).normalize();
    const u = new T.Vector3(0,0,1);
    if (Math.abs(dir.z) > .9) u.set(1,0,0);
    u.cross(dir).normalize();
    const v = new T.Vector3().crossVectors(dir,u);
    const mid = new T.Vector3(...start).lerp(new T.Vector3(...end),.5);
    const ring = [0,1,2].map(i => {
      const angle = i*Math.PI*2/3;
      return mid.clone().addScaledVector(u,Math.cos(angle)*radius)
        .addScaledVector(v,Math.sin(angle)*radius).toArray();
    });
    for (let i=0; i<3; i++) {
      const p = ring[i], q = ring[(i+1)%3];
      batch.tri(...start,...q,...p,color);
      batch.tri(...end,...p,...q,color);
    }
  };
  for (const side of [-1,1]) {
    const limb = (a,b,r) => part(side,a,b,r);
    // A seated figure to the left, a crouching one to the right.
    const hip = [.31,.17,.66], neck = [.24,.21,1.31];
    limb([.32,.17,.47],[.23,.21,1.48],.35);
    part(side,[.23,.21,1.24],[.28,.22,1.69],.21,0x71897b);
    for (const sign of [-1,1]) {
      const knee = [.45+sign*.16,.48,.61];
      limb(hip,knee,.16);
      limb(knee,[.43+sign*.23,.4,0],.14);
    }
    limb(neck,[.55,.48,.63],.15);
    // The standing pair have different gestures in the two photographs.
    const waist = [-.31,-.2,1.11], shoulder = [-.27,-.13,1.84];
    limb([-.32,-.2,.85],[-.26,-.13,2.07],.37);
    part(side,[-.27,-.13,1.83],[-.25,-.12,2.29],.22,0x71897b);
    limb(waist,[-.61,-.35,0],.19);
    limb(waist,[-.05,-.12,0],.19);
    limb(shoulder,[.25,.09,1.18],.15);
    limb(shoulder,side>0 ? [.14,-.06,2.55] : [-.33,.85,1.99],.13);
    // Field views 19–20, looking toward the doors. Positive r is the left pedestal.
    if (side > 0) {
      const [x,z] = hallPoint(h.pedestal-.52,h.bottom-.44);
      batch.box(x,base+1.54,z,.43,.09,.66,.25,0x466258,0x829985);
      limb(shoulder,[-.5,.35,1.56],.12);
    } else {
      // A low-poly globe between the two figures.
      const point = (a,y) => {
        const radius = Math.sqrt(Math.max(0,.43*.43-y*y));
        const [x,z] = hallPoint(-h.pedestal + Math.cos(a)*radius,
          h.bottom-.28 + Math.sin(a)*radius);
        return [x,base+1.38+y,z];
      };
      for (let i=0; i<8; i++) {
        const a=i*Math.PI/4, b=(i+1)*Math.PI/4;
        for (const y of [-.43,-.215,0,.215]) {
          const u=point(a,y), v=point(b,y), s=point(a,y+.215), t=point(b,y+.215);
          if (y>-.43) batch.tri(...u,...v,...s,0x41635a);
          if (y<.215) batch.tri(...s,...v,...t,0x41635a);
        }
      }
      limb(neck,[.26,.58,1.73],.12);
    }
  }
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
  const panel = (r, f, base, w, height, color, mode = 0, across = 1, rows = 1) => {
    batch.face(...hallPoint(r-w/2,f), ...hallPoint(r+w/2,f), y+base, y+base+height, color, mode, across, rows);
  };
  // Only the front and two returns of a projecting pier are exposed.
  const pier = (r, f, base, width, height, color) => {
    panel(r,f,base,width,height,color,6,1,Math.round(height/.68));
    for (const side of [-1,1]) {
      const edge = r + side*width/2;
      batch.face(...hallPoint(edge,side>0?f:0), ...hallPoint(edge,side>0?0:f),y+base,y+base+height,dark);
    }
  };
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length, x = p[i], z = p[i+1], u = p[j], v = p[j+1];
    const length = Math.hypot(u-x,v-z), bays = Math.round(length / 3.2);
    // B1 follows the terrain below the four above-ground window courses.
    batch.face(x,z,u,v,b.low,y,0x999fa4,6,bays*2,3);
    batch.face(x,z,u,v,y,y+roof-.95,stone,1,bays,b.floors);
    batch.face(x,z,u,v,y+roof-.95,y+roof,trim,6,bays*3,2);
    if (hi && length > 10) {
      const ox = (v-z)/length, oz = (x-u)/length;
      batch.face(x+ox*.35,z+oz*.35,u+ox*.35,v+oz*.35,y+roof-1.18,y+roof-.95,dark);
    }
  }
  batch.top(p,b.tri,y+roof,b.roof,hi ? 6 : 0);
  // Four openings in two pairs and a projecting band on the 2018 roof room.
  // https://www.kyungnam.ac.kr/bbs/ko/1125/85956/artclView.do
  const front = -h.roofSetback;
  block(0,front-4,roof,23,h.roofRoom,8,stone,b.roof);
  // Light strip in front of the roof room on the green waterproofing.
  block(0,front+1.5,roof,23,.045,3,trim);
  if (hi) {
    block(0,front-4,roof+2.55,24,.38,9,trim);
    for (const side of [-1,1]) panel(side*7.15,front+.035,roof+.18,6.3,2.32,0x5b5f66,2,2);
  }
  const foot = surface(...hallPoint(0,h.bottom)), rise = y + h.level - foot;
  hallSteps = { b, foot, rise };
  hallStairMesh(batch,foot,rise,hi);
  block(0,2.7,-6,h.landingHalf*2,h.level+6,(h.top-2.7)*2,stone,trim);
  const shelf = foot + rise*h.lowerSteps/h.steps + h.lowerLip - y;
  for (const side of [-1,1]) {
    const width = h.stairHalf - h.upperHalf;
    block(side*(h.upperHalf+h.parapet+width/2),(h.split+h.top)/2,-6,width,
      shelf+6,h.split-h.top,stone,trim);
  }
  const bottom = h.level+.48, top = bottom+h.shaft, beam = top+.38;
  block(0,2.7,beam,31,1.02,6.5,stone);
  block(0,2.7,beam+1.02,31.7,.32,6.8,trim);
  for (const r of h.columns) {
    if (hi) {
      block(r,h.row,h.level,h.plinth,.48,h.plinth,stone,trim);
      campusColumn(batch,...hallPoint(r,h.row),y+bottom,y+top);
      block(r,h.row,top,1.18,.38,1.18,trim);
    } else block(r,h.row,h.level,h.diameter,beam-h.level,h.diameter,trim);
  }
  if (!hi) return;
  // Shallow ribs cast shadows into the top-floor window reveals.
  panel(0,.085,beam+1.34,24,roof-beam-2.29,stone,1,10);
  for (let i = -4; i <= 4; i++) pier(i*2.4,.66,beam+1.34,.62,roof-beam-2.29,stone);
  panel(0,5.97,beam,31,1.02,stone,6,31,2);
  // A box has no underside in Batch. Close the canopy with a downward face.
  const soffit = (r,f) => {
    const [x,z] = hallPoint(r,f);
    return [x,y+beam,z];
  };
  const a = soffit(-15.5,0), c = soffit(15.5,5.95);
  batch.tri(...a,...c,...soffit(15.5,0),0x666a6c,6,0,0,25,5,25,0);
  batch.tri(...a,...soffit(-15.5,5.95),...c,0x666a6c,6,0,0,0,5,25,5);
  // Bright lower edges of the recessed ceiling grid, facing the walker.
  const rib = (r,f,w,d) => {
    const point = (s,t) => { const p = soffit(s,t); p[1] -= .085; return p; };
    const p = point(r,f), q = point(r+w,f+d);
    batch.tri(...p,...q,...point(r+w,f),trim);
    batch.tri(...p,...point(r,f+d),...q,trim);
  };
  for (let i=1; i<25; i++) rib(-15.55+i*1.24,0,.1,5.95);
  for (let i=1; i<=5; i++) rib(-15.5,i*1.19-.1,31,.1);
  for (const r of [-7.5,-2.5,2.5,7.5]) pier(r,.86,h.level,.62,beam-h.level,stone);
  for (const r of [-5,0,5]) {
    // Opaque recessed glass uses the existing view-dependent shader. The two
    // door leaves sit forward of the sidelights and two rows of fixed lights.
    const head = h.level+2.12, transom = h.level+5.12;
    const leaf = 1.105;
    for (const side of [-1,1]) {
      const edge = r + side*leaf;
      panel(r+side*leaf*1.5,.19,h.level,leaf,2.12,0x394349,3);
      batch.face(...hallPoint(edge,side > 0 ? .38 : .19),...hallPoint(edge,side > 0 ? .19 : .38),
        y+h.level,y+head,dark);
    }
    panel(r,.32,h.level,2.21,2.12,0xa6adae,3,2);
    panel(r,.19,head,4.42,transom-head,0xa3a9a9,3,6);
    panel(r,.19,transom,4.42,beam-transom,0x42494d,3,6);
    for (const mullion of [-leaf,0,leaf]) panel(r+mullion,.38,h.level,.085,2.12,trim);
    for (const level of [head,transom]) panel(r,.4,level-.15,4.42,.3,trim);
    panel(r,.39,h.level,2.21,.13,trim);
    for (const pull of [r-.18,r+.18]) {
      block(pull,.49,h.level+.77,.055,.68,.055,0xd9deda);
      // Only the two sides of each small handle bracket are visible.
      for (const mount of [.84,1.33]) for (const side of [-1,1]) {
        const r=pull+side*.0275, low=y+h.level+mount;
        batch.face(...hallPoint(r,.4+side*.09),...hallPoint(r,.4-side*.09),low,low+.05,trim);
      }
    }
  }
  for (const side of [-1,1]) {
    block(side*h.pedestal,h.bottom-.8,shelf,1.6,.14,1.6,trim);
  }
  hallBronzes(batch,y+shelf+.14);
  panel(0,5.99,beam+.08,7.9,.86,0xffffff,25);
  for (let i = -1; i <= 1; i++) {
    const r = i * 3.4;
    block(r,4.1,beam+1.44,.1,4.4,.1,0x89979e);
    block(r+1,4.1,beam+4.3,2,1.33,.08,i ? 0x476896 : 0xfff8f0);
    if (!i) batch.face(...hallPoint(0,4.16),...hallPoint(2,4.16),y+beam+4.3,y+beam+5.63,0xffffff,47);
  }
}

// The School of Architecture lists rooms on 10F. The break above 7F and the
// sign location are visual estimates from the engineering drone photograph.
// Vertices refer to the normalized outline of mapped building 5384.
function campusEngineering(batch, b, hi, profile) {
  const p = b.poly, upper = p.slice(6, 32);
  const ledge = b.y + 28, roof = b.y + b.h, trim = 0xc1ada0;
  const walls = (poly, bottom, top, rows, lower) => {
    for (let i = 0; i < poly.length; i += 2) {
      const j = (i + 2) % poly.length;
      const x = poly[i], z = poly[i+1], u = poly[j], v = poly[j+1];
      const length = Math.hypot(u-x, v-z);
      if (lower) batch.face(x, z, u, v, b.low, bottom, 0x8f7366);
      batch.face(x, z, u, v, bottom, hi ? top - .38 : top, b.color, length > 6 ? 1 + i/128 : 0,
        Math.max(1, Math.round(length/3.65)), rows);
      if (hi) batch.face(x, z, u, v, top - .38, top, trim);
    }
  };
  walls(p, b.y, ledge, 7, true);
  walls(upper, ledge, roof, 3, false);
  const terrace = [...p.slice(30), ...p.slice(0,8)];
  for (const [poly, y] of [[terrace, ledge], [upper, roof]]) {
    const contour = [];
    for (let i = 0; i < poly.length; i += 2) contour.push(new T.Vector2(poly[i], poly[i+1]));
    batch.top(poly, T.ShapeUtils.triangulateShape(contour, []), y, b.roof, hi ? 6 : 0);
  }
  const dx = p[6]-p[30], dz = p[7]-p[31], len = Math.hypot(dx,dz);
  const ax = dx/len, az = dz/len, angle = -Math.atan2(dz,dx);
  const point = (r,f) => [p[30] + ax*r + az*f, p[31] + az*r - ax*f];
  const [x,z] = point(19,-6);
  batch.box(x, roof, z, 13, 2.23, 6, angle, b.color, b.roof);
  const [sx,sz] = point(18,-.7);
  batch.box(sx, roof, sz, 20, 2.5, .26, angle, 0xd3d3cf);
  if (!hi) return;
  batch.face(...point(8,-.52), ...point(28,-.52), roof, roof + 2.5, 0xffffff, 25);
  // The parking entrance faces the passage, on the first long north-west return.
  const at = campusFront(batch, p, 16, .66);
  const base = at.ground + .76;
  for (let i=0;i<5;i++) at.box(0,2.72-i*.45,base-2,7.8,1.36+i*.16,.47,0xaca79c);
  at.box(0,.45,base-2,8,2,.92,0xc9c4b6);
  at.glass(0,.09,base,5.8,3.05,5);
  for (const r of [-4,4]) at.box(r,.55,base-1.7,.68,5.5,1.25,b.color);
  at.box(0,.64,base+3.05,8.8,.86,1.55,0x675752);
  at.panel(0,1.44,base+3.09,8.2,.75,profile.sign);
  at.box(5.8,.12,base+1,2.45,1.22,.22,0x305d58);
  const seventh=campusFront(batch,p,14,.841);
  seventh.glass(0,.1,b.y+24,2.9,2.7,3);
  seventh.box(0,.8,b.y+26.8,4.1,.24,1.9,trim);
}

// Local r follows a normalized footprint edge, f points out of the building.
function campusFront(batch, p, i, fraction) {
  const j = (i+2)%p.length, dx=p[j]-p[i], dz=p[j+1]-p[i+1];
  const length=Math.hypot(dx,dz), ax=dx/length, az=dz/length;
  const x=p[i]+fraction*dx, z=p[i+1]+fraction*dz;
  const point=(r,f)=>[x+ax*r+az*f,z+az*r-ax*f];
  const panel=(r,f,y,w,h,mode,color=0xffffff,cols=1)=>
    batch.face(...point(r-w/2,f),...point(r+w/2,f),y,y+h,color,mode,cols);
  return {
    ground: surface(x,z),
    panel,
    glass: (r,f,y,w,h,cols)=>panel(r,f,y,w,h,3,0x7495a6,cols),
    box(r,f,y,w,h,d,color) {
      const [u,v]=point(r,f);
      batch.box(u,y,v,w,h,d,-Math.atan2(dz,dx),color);
    },
  };
}

// The same two X planes cut both long walls and bound the walkable passage.
// Its width and offset are estimates from field views 2, 4, 17 and 31.
const gowunPass = { west: -4095, east: -4087 };
function inGowunPass(b,x) {
  return b.id === 5382 && b.name === '고운관(인문관)' &&
    x > gowunPass.west + .4 && x < gowunPass.east - .4;
}
function campusGowun(batch,b,hi,profile) {
  const p=b.poly, {west,east}=gowunPass, top=b.y+b.h;
  const ceiling=b.y+4.4, stone=0xd3d0c9;
  const edgeZ=(i,x)=>{
    const j=(i+2)%8;
    return p[i+1]+(p[j+1]-p[i+1])*(x-p[i])/(p[j]-p[i]);
  };
  for (const i of [0,4]) {
    batch.face(p[i],p[i+1],p[i+2],p[i+3],b.low,b.y,0xaaa69e);
    batch.face(p[i],p[i+1],p[i+2],p[i+3],b.y,top,b.color,4,4,5);
  }
  for (const i of [2,6]) {
    const j=(i+2)%8, x=p[i], z=p[i+1], dx=p[j]-x, dz=p[j+1]-z;
    const a=dx>0?west:east, c=dx>0?east:west;
    batch.face(x,z,a,edgeZ(i,a),b.low,ceiling,0xbcb8ae);
    batch.face(c,edgeZ(i,c),p[j],p[j+1],b.low,ceiling,0xbcb8ae);
    batch.face(x,z,p[j],p[j+1],ceiling,top,b.color,4,21,4);
    if (!hi) continue;
    const len=Math.hypot(dx,dz), angle=-Math.atan2(dz,dx);
    for(let k=0;k<=21;k++) {
      const u=x+dx*k/21, v=z+dz*k/21;
      batch.box(u+.15*dz/len,ceiling,v-.15*dx/len,.48,top-ceiling,.5,angle,stone);
    }
    batch.box(x+dx/2,top-.36,z+dz/2,len,.4,.86,angle,0xe7e4da);
  }
  const nw=edgeZ(6,west), ne=edgeZ(6,east), sw=edgeZ(2,west), se=edgeZ(2,east);
  batch.face(west,nw,west,sw,b.low,ceiling,0xb9b4a7);
  batch.face(east,se,east,ne,b.low,ceiling,0xb9b4a7);
  batch.tri(west,ceiling,nw,east,ceiling,ne,west,ceiling,sw,stone);
  batch.tri(west,ceiling,sw,east,ceiling,ne,east,ceiling,se,stone);
  batch.top(p,b.tri,top,b.roof,hi?6:0);
  if (!hi) return;
  const door=campusFront(batch,p,6,.51), base=door.ground+.25;
  door.box(0,.32,base-1.8,13,1.8,1.6,stone);
  door.box(0,.26,base,12,top-base,.7,0xc1b9aa);
  door.glass(0,.66,base,9.6,3.14,7);
  door.box(0,1,base+3.16,13,.82,2.2,stone);
  door.panel(0,2.14,base+3.16,6,.82,profile.sign);
  door.box(24,.34,b.y,3.8,b.h+.45,1.3,0x405060);
  const shopZ=nw+6.4, shopY=surface(west,shopZ)+.25;
  for (let i=0;i<4;i++) {
    batch.box(west+.21+i*.36,shopY-2.2,shopZ,.38,2.2-i*.18,8.3,0,0xb8b6ae);
  }
  for (const z of [shopZ-4.3,shopZ+4.3]) {
    batch.box(west+.25,shopY-2,z,.52,ceiling-shopY+2,.55,0,0xc6c3bd);
  }
  batch.face(west+.06,shopZ-4,west+.06,shopZ+4,shopY,shopY+2.7,0x739aab,3,6);
  batch.face(west+.08,shopZ-2,west+.08,shopZ+2,shopY+2.7,shopY+3.45,0xffffff,48);
  for (let z=nw+3;z<sw-1;z+=4) batch.box(west+4,ceiling-.14,z,2,.12,.36,0,0xfff3c3);
}

// The unnamed footprint beyond the main building junction. Preserve its
// original simulation height, ID, score and wreckage despite the visual setback.
function campusLanguage(batch,b,hi) {
  const p=b.poly, top=b.y+b.h, stone=0xd2d4d5;
  for(let i=0;i<p.length;i+=2) {
    const j=(i+2)%p.length;
    const cols=Math.max(1,Math.round(Math.hypot(p[j]-p[i],p[j+1]-p[i+1])/3.6));
    batch.face(p[i],p[i+1],p[j],p[j+1],b.low,b.y,0xb5b4af);
    batch.face(p[i],p[i+1],p[j],p[j+1],b.y,top,stone,4,cols,4);
  }
  batch.top(p,b.tri,top,0x9ea8a6,hi?6:0);
  const front=campusFront(batch,p,2,.46), base=front.ground;
  front.box(0,.48,b.low,4,top-b.low+1.18,1.5,0xafb6bd);
  const side=campusFront(batch,p,14,.5), low=side.ground;
  side.box(0,1.15,low-5,7.1,13.6,3.4,0xc4bcb2);
  if(!hi) return;
  for(let i=0;i<4;i++)front.glass(0,1.28,b.y+(.25+i)*b.h/4,2.7,2.44,2);
  front.box(0,1.4,base+3,8,.4,3,stone);
  front.panel(0,2.94,base+3,7,1,49);
  side.box(0,2.91,low,5.9,3.5,.38,0xb13742);
  side.glass(0,3.14,low,4,2.7,3);
  side.glass(0,2.91,low+4.6,4.4,2.65,3);
  for(let i=0;i<4;i++)side.box(0,3,low+3.65+i*.22,6,.12,.35,0x846451);
}

function campusProfile(b) {
  if (!(b.x > -4420 && b.x < -3950 && b.z > 1620 && b.z < 2460)) return null;
  return campusProfiles.get(b.name) || null;
}

// styleBuilding normalizes winding. Prefer an accessible frontage looking
// towards the quad rather than the longest edge of a rear service wing.
function campusEntrance(batch, b, profile, hi = true) {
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
    const arts = b.name === '한마미래관' && length > 60;
    const score = courtyard || arts ? 100 : Math.min(length, 32) * (1.3 + toward) / (1 + Math.abs(surface(x, z) - b.y) * .4);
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
    block(0, -9, b.h, 25, 3.4, 12, 0x98aaae);
    block(0, -9, b.h + 3.4, 39, .85, 21, stone);
    // Circular roof behind the main canopy. Radius and rise are estimated.
    const cx = x + ax*11 - az*26, cz = z + az*11 + ax*26;
    const rim = b.y + b.h + .82, segments = hi ? 24 : 12;
    let px = cx + 8, pz = cz;
    for (let n = 1; n <= segments; n++) {
      const theta = n * 2*Math.PI / segments;
      const qx = cx + 8*Math.cos(theta), qz = cz + 8*Math.sin(theta);
      batch.face(px,pz,qx,qz,b.y+b.h,rim,stone);
      batch.tri(cx,rim+.44,cz,qx,rim,qz,px,rim,pz,0xa2b9b9);
      px = qx;
      pz = qz;
    }
    if (!hi) return;
    block(0, .1, 4.4, w, b.h - 5.2, .8, 0x668f92);
    face(.54, w, 4.6, b.h - 5.6, 0x77aca5, 3, Math.round(w / 2.5), 5);
    for (let i = 0; i <= 5; i++)
      block(0, .54, 4.5 + i * (b.h - 5.4) / 5, w, .22, .33, 0xbbd5ca);
    for (const side of [-1, 1]) block(side * w * .49, .56, 4.3, 1.3, b.h - 4.4, 1.2, stone);
    for (const side of [-1, 1]) {
      const r = side * w * .29;
      block(r, 1.13, 4.2, 8.2, b.h - 4.2, 1.76, 0x417f79, stone);
      batch.face(x + ax*(r-4) + az*2.05, z + az*(r-4) - ax*2.05,
        x + ax*(r+4) + az*2.05, z + az*(r+4) - ax*2.05,
        b.y + 4.5, b.y + b.h - .25, 0x4e9088, 3, 5, 5);
    }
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
  if (kind === 'lab' && b.name !== '제1공학관') {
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
