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
// The endpoints are the pack's crossing footway. The arch (rise estimated)
// is described at https://www.knnews.co.kr/news/articleView.php?idxno=245309.
const pondDeck = { start: -4038.3, end: -4013.3, count: 6, slope: 1.7 / 25 };
const deckYaw = Math.atan(pondDeck.slope);
function deckZ(x) {
  return 2165.3 - (x - pondDeck.start) * pondDeck.slope;
}
function deckRise(i) {
  const u = 2 * i / pondDeck.count - 1;
  return .16 + .75 * (1 - u * u);
}
let campusPond, pondLevel;
function indexCampusPond(areas) {
  campusPond = areas.find(([kind, , p]) => kind === 'water' && pointIn(-4020, 2145, p))?.[2];
  if (campusPond && heights) pondLevel = demElevation(-4020, 2145);
}

function pondBankDistanceSq(x, z) {
  let d2 = Infinity;
  const p = campusPond;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1];
    const u = x - p[j], v = z - p[j + 1];
    const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1);
    d2 = Math.min(d2, (u - t * dx) ** 2 + (v - t * dz) ** 2);
  }
  return d2;
}

// One elevation for the pond and both ends of the bridge. The high-detail
// terrain spans 12.8 m per cell, so even a diagonal must meet the waterline.
function pondSurface(x, z, y) {
  if (!campusPond || pondLevel == null) return y;
  if (pointIn(x, z, campusPond)) return pondLevel;
  const blend = clamp((Math.sqrt(pondBankDistanceSq(x, z)) - 18.2) / 25, 0, 1);
  return lerp(pondLevel, y, blend * blend * (3 - 2 * blend));
}

// Limit the ripple shader to one detailed tile. The deep green pond paint is
// its mask, leaving texture alpha for night lighting and the sea untouched.
function shadePond(shader) {
  shadeRoads(shader);
  shader.uniforms.pondTime = waterTime;
  shader.fragmentShader = 'uniform float pondTime;\n' + shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    `#include <emissivemap_fragment>
    vec3 pondEye = vViewPosition * mat3(viewMatrix);
    vec2 pondXY = cameraPosition.xz - pondEye.xz + vec2(4020.,-2145.);
    if (all(lessThan(abs(pondXY),vec2(38.,47.))) && diffuseColor.g-diffuseColor.r>.08 && diffuseColor.b>diffuseColor.g*.57) {
      float phase = pondXY.y * 2.6 + sin(pondXY.x * .74 + pondTime * .6);
      float wave = sin(phase + pondTime) * sin(phase * .63 + pondXY.x * .91 - pondTime * .75 + sin(pondXY.y*.86+pondXY.x));
      float shine = 1.-abs(normalize(pondEye).y);
      float nearWater = 1.-smoothstep(110.,450.,length(pondEye));
      // Narrow band of aerated water downstream of the spillway.
      vec2 falls = pondXY + vec2(20.9,-39.8);
      float outflow = abs(dot(falls,vec2(.426,.905)) + .48);
      float foam = (1.-smoothstep(.1,1.15,outflow + wave*.22)) *
        (1.-smoothstep(2.3,3.8,abs(dot(falls,vec2(.905,-.426)))));
      diffuseColor.rgb *= .87 + wave * .052 * nearWater;
      diffuseColor.rgb += vec3(.29,.35,.31) * foam * (.82+wave*.25);
      totalEmissiveRadiance += vec3(.39,.55,.68) * (1.-windowNight*.89) *
        (shine*shine*(.26+wave*.035) + nearWater*.12*smoothstep(.86,.99,wave));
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
  if (x >= pondDeck.start && x <= pondDeck.end) {
    const offset = Math.abs(z - deckZ(x));
    if (offset <= 1.35) return false;
    if (offset < 2.25) return true;
  }
  return !!campusPond && pointIn(x, z, campusPond);
}

function campusDeckHeight(x, z, ground) {
  const along = x - pondDeck.start, length = pondDeck.end - pondDeck.start;
  if (along < -1 || along > length + 1 || Math.abs(z - deckZ(x)) > 1.45) return ground;
  const u = clamp(along / length, 0, 1) * pondDeck.count;
  const i = Math.min(pondDeck.count - 1, Math.floor(u));
  return ground + lerp(deckRise(i), deckRise(i + 1), u - i) * Math.min(1, along + 1, length + 1 - along);
}

function campusBoundary(t) {
  if (t.x > -3934 || t.x + tileSize < -4434 || t.z > 2425 || t.z + tileSize < 1675) return;
  return t.as.find(([kind, name]) => kind === 'university' && name === '경남대학교')?.[2];
}

// Secondary details share the forest instances and damage grid. Each bed
// uses an irregular arrangement of low shrubs and broad evergreen crowns.
function campusPlantings(t, add) {
  if (t.x === -4608 && t.z === 2048) {
    for (const side of [-1, 1]) {
      for (const [r, f, size] of [[18,8,4.5],[23,5,4.1],[29,7,4.6],[34,4,3.7]]) {
        const [x, z] = hallPoint(side*r, f);
        // Two overlapping, horizontally spreading tiers, with the inner
        // branches below the portico beam. Bases and damage cells stay put.
        add(x,z,size,0x294d32,.49,3.3 + (r % 3) * .55);
        add(x+2,z+side*1.1,size*.86,0x416638,.39,1.85 + (r % 4) * .22);
      }
      for (let i = 0; i < 9; i++) {
        const [x, z] = hallPoint(side * (16 + i * 2.5), 12.5);
        add(x,z,1.65,i % 3 ? 0x578644 : 0x456c40,.47);
      }
    }
    for (let i = 0; i < 6; i++) add(-4291+i*1.25,2050+i*4.5,2.3,0x548347,1.42);
  }
  if (t.x === -4608 && t.z === 1536) {
    for (const [x,z] of [[-4328,1787],[-4322,1788],[-4318,1784],[-4345,1785],[-4307,1767]])
      add(x,z,2.45,0x538157,1.05);
  }
  // The spring photographs show low red azaleas between the stones, with
  // pale cherry branches overhanging the water. Individual beds are estimated.
  if (t.x === -4096 && t.z === 2048 && campusPond) {
    for (const [x,z] of [[-4039,2159],[-4027,2133],[-4008,2122],[-3995,2152],[-4018,2175],[-4031,2187]]) {
      add(x,z,4.35,0xf6e4e0,.64,2.55);
      add(x+1.2,z-.6,3.1,0xfff4ed,.58,2.18);
    }
    for (const [x,z] of [[-4038,2146],[-4020,2127],[-3999,2126],[-3987,2141],
      [-4006,2155],[-4017,2170],[-4024,2182],[-4035,2188]]) {
      for (let i = -1; i <= 1; i++) {
        const px = x + i * 1.4, pz = z + i * .38;
        if (!campusObstacle(px,pz)) add(px,pz,i ? 1.14 : 1.35,
          i ? 0x57682f : x % 2 ? 0xd54954 : 0xb34e68,.56,.03);
      }
    }
  }
}

function paintHallApron(g, hi) {
  // The main steps face a broad asphalt apron with planted corners.
  // Local X follows the stairs. Leave the street markings to paintRoads.
  g.save();
  g.translate(-4114, 2132.6);
  g.rotate(.1382);
  g.fillStyle = '#63646a';
  g.fillRect(-14, -40, 26, 80);
  for (const side of [-1, 1]) {
    g.fillStyle = '#bdbfaf';
    g.fillRect(-30, side * 27 - 11, 17, 22);
    g.fillStyle = '#678348';
    g.fillRect(-29.5, side * 27 - 10.4, 15.6, 20.8);
    if (hi) {
      g.fillStyle = '#394f3970';
      for (let i = -2; i <= 2; i++) {
        g.beginPath();
        g.arc(-21 + (i % 2) * 2, side * 27 + i * 3.7, 3.1, 0, tau);
        g.fill();
      }
      g.fillStyle = '#eceada';
      for (let i = 0; i < 8; i++) g.fillRect(-12, side * (17 + i * 2.8), 5.1, .25);
    }
  }
  if (hi) {
    g.beginPath();
    g.strokeStyle = '#eee9d9';
    g.lineWidth = .32;
    g.arc(-2, 0, 4, -.5 * Math.PI, .5 * Math.PI);
    g.stroke();
    g.fillStyle = '#eee9d9';
    for (let i = -5; i <= 5; i++) g.fillRect(i * 1.65, -34, .82, 4.2);
  }
  g.restore();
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
    // Both basins share the surveyed outline in the pack. The neck, not
    // a second unrelated water polygon, is where the crossing lies.
    for (const [width, color] of [[7, '#a89f8e'], [6, '#d9c7a8'], [2, '#827d6f']]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    g.save();
    g.clip();
    const water = g.createLinearGradient(-4028.52, 2124.45, -4023.76, 2194.45);
    water.addColorStop(0, '#457568');
    water.addColorStop(.43, '#507f73');
    water.addColorStop(.54, '#588874');
    water.addColorStop(.60, '#407566');
    water.addColorStop(1, '#4f806a');
    g.fillStyle = water;
    g.fill();
    for (const [width, color] of [[10, '#ace4b52e'], [5, '#2d716982'], [2, '#264d4099']]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    if (hi) {
      const random = rng(2145);
      g.fillStyle = '#d8f6e42a';
      for (let i = 0; i < 96; i++) g.fillRect(-4056 + random() * 72, 2122 + random() * 69, 1 + random() * 4, 0.31);
      line(g, [pondDeck.start, deckZ(pondDeck.start), pondDeck.end, deckZ(pondDeck.end)], 6, '#16494566');
    }
    g.restore();
    if (hi) {
      const rngBank = rng(2165);
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const dx = p[i] - p[j], dz = p[i+1] - p[j+1], len = Math.hypot(dx,dz);
        for (let d = 0; d < len; d += 1.55) {
          g.fillStyle = rngBank() < .5 ? '#958f7f' : '#b6af9e';
          g.beginPath();
          g.ellipse(p[j]+dx*d/len,p[j+1]+dz*d/len,.88+rngBank()*.53,.45+rngBank()*.44,
            Math.atan2(dz,dx)+rngBank()*.56-.28,0,tau);
          g.fill();
        }
      }
    }
  }

  // Stone approaches lead from the library and dormitory to their respective courts.
  for (const path of [
    [-4305,2074,-4288,2070,-4276,2086],
    [-4330,1758,-4325,1776,-4307,1791,-4292,1794],
    [-4352,1796,-4325,1776,-4306,1771],
  ]) {
    line(g, path, 5.6, '#928877');
    line(g, path, 4.8, '#d6cbb5');
  }
  g.fillStyle = '#82a568';
  g.beginPath();
  g.ellipse(-4322, 1786, 9, 5, -.36, 0, tau);
  g.fill();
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
// Field view 24. Bake the courses and recessed face once, without consuming
// gameplay randomness or adding meshes for the granite trim.
function campusGateTexture() {
  const face = canvas(256, 768);
  const ctx = face.getContext('2d');
  const rect = (color, ...args) => { ctx.fillStyle = color; ctx.fillRect(...args); };
  rect('#b6a49c', 0, 0, 256, 768);
  for (let i = 0; i < 16; i++) {
    const y = i * 48;
    rect(['#b8a8a0','#bdaba2','#b3a299'][i % 3], 0, y, 256, 47);
    rect('#85736c', 0, y, 256, 2);
    rect('#d9c9bd', 0, y + 2, 256, 2);
    rect('#928077', i % 2 ? 72 : 182, y, 2, 48);
  }
  for (const x of [8, 202]) {
    rect('#78655f', x, 0, 46, 768);
    rect('#cbbcb0', x + 3, 0, 40, 768);
    rect('#ac9990', x + 9, 0, 29, 768);
  }
  for (const y of [8, 142, 478, 588]) {
    rect('#796863', 0, y, 256, 16);
    rect('#d9cabd', 0, y, 256, 5);
    rect('#b6a59a', 0, y + 5, 256, 8);
  }
  rect('#514841', 91, 178, 74, 264);
  rect('#d0b375', 94, 181, 68, 258);
  rect('#64533d', 98, 185, 60, 250);
  ctx.fillStyle = '#ffe2a0';
  ctx.font = '900 44px sans-serif';
  ctx.textAlign = 'center';
  Array.from('경남대학교').forEach((letter, i) => ctx.fillText(letter, 128, 227 + i * 50));
  rect('#544d47', 96, 36, 64, 80);
  rect('#fff8db', 102, 42, 52, 66);
  return new T.CanvasTexture(face);
}

function campusStoneMaterial() {
  const material = new T.MeshLambertMaterial({ flatShading: true });
  if (typeof document.createElement !== 'function') return material;
  material.map = campusGateTexture();
  material.map.colorSpace = T.SRGBColorSpace;
  material.onBeforeCompile = shader => {
    shader.uniforms.windowNight = windowNight;
    shader.fragmentShader = 'uniform float windowNight;\n' + shader.fragmentShader;
    // The red channel's sign marks natural stone in this instance batch.
    // Taper and shear the top corners without introducing another draw.
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING_COLOR
      // Only the road-facing (+X) face carries lettering.
      if (instanceColor.b > .95 && instanceColor.r < .005 && normal.x < .5)
        vMapUv.x = .29;
      if (instanceColor.r < 0.) {
        vColor.r = -vColor.r;
        if (position.y > 0.) {
          transformed.xz = position.xz * vec2(.63,.54) + vec2(.09,-.06);
          transformed.y -= .18 * (position.x + .5) * (position.z + .5);
        }
      }
      #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        if (diffuseColor.b > .95 && diffuseColor.r < .005) {
          diffuseColor.rgb = texture2D(map, vMapUv).rgb;
          if (abs(vMapUv.x-.5)<.101 && abs(vMapUv.y-.902)<.043)
            totalEmissiveRadiance += windowNight * vec3(1.,.82,.49);
        }
      `);
  };
  return material;
}
// The upper pool below Engineering I spills under Woryeong bridge.
// https://knnews.kyungnam.ac.kr/news/articleView.html?idxno=623
// Keep the spillway inside the blocked shoreline. Rock sizes and fall height
// are illustrative. The fountain is not continuously operated.
function addPondRocks(box, y, p) {
  // Tall stones alternate with low slabs along the mapped shoreline.
  // Keep the approaches free, including the deck's one-metre ramps.
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1];
    const length = Math.hypot(dx, dz);
    const x = p[j] + dx*.5, z = p[j+1] + dz*.5;
    if (length < .1 || Math.abs(z - deckZ(x)) < 4 || (x < -4035 && x > -4045 && z > 2184)) continue;
    const n = i % 5;
    box(x, y + .09, z, n ? 2.5+n*.46 : 1.74, n ? .68+n*.18 : 2.14, 1.28+n*.15,
      n % 2 ? 0xa9a08f : 0x898579, Math.atan2(-dz,dx)+.07*(n-2), .08*(n-2), true);
  }
}

function addPondBanks(box, y) {
  // Two shelves face the smaller basin from its southern bank.
  const rock = (x, h, z, w, depth, color) => box(x, y + h / 2, z, w, h, depth, color, .44);
  rock(-4039.7, 2.5, 2187.4, 8.7, 1.9, 0x756e62);
  rock(-4040.4, 1.1, 2185.9, 9.1, 1.6, 0x978974);
  rock(-4040.1, 2.52, 2186.5, 4.9, .25, 0x93d5cf);
  rock(-4040.7, 1.14, 2185.2, 6.6, .3, 0xb8e7de);
  rock(-4040.2, 1.16, 2185.9, 5.6, 1.5, 0x75beb9);
  rock(-4040.9, .09, 2184.8, 6.9, .7, 0xc3eee7);
  rock(-4043.3, 2.85, 2188.3, 1.8, 1.5, 0x807568);
  rock(-4036.8, 2.05, 2185.2, 2.1, 2, 0x6c6b62);
  // Break the two water curtains into bright ribbons and foamy toes.
  for (const [x,z,h] of [[-4041.6,2187.02,2.52],[-4039.6,2184.47,1.14]]) {
    rock(x,h,z,.46,.37,0xe2f3e9);
  }
}

function addPondDeck(box, y) {
  const dx = (pondDeck.end - pondDeck.start) / pondDeck.count;
  const run = dx / Math.cos(deckYaw);
  for (const side of [-1,1]) {
    const x = (side < 0 ? pondDeck.start : pondDeck.end) + side*.5;
    const slope = Math.atan(deckRise(0)*Math.cos(deckYaw));
    box(x,y+deckRise(0)/2-.09,deckZ(x),1/Math.cos(deckYaw)/Math.cos(slope),.18,3.76,
      0xaba394,deckYaw,-side*slope);
  }
  for (let i = 0; i <= pondDeck.count; i++) {
    const x = pondDeck.start + i * dx, z = deckZ(x), top = y + deckRise(i);
    const end = i === 0 || i === pondDeck.count;
    for (const side of [-1, 1]) {
      const size = end ? .42 : .22;
      // Grow portal posts outward so the 1.35 m walkable half-width stays clear.
      box(x, top + .47, z + side * (end ? 1.9 : 1.8), size, end ? 1.52 : 1.24, size,
        end ? 0xddd4be : 0x928c82, deckYaw);
    }
    if (i === pondDeck.count) break;
    const rise = deckRise(i + 1) - deckRise(i), tilt = Math.atan2(rise, run);
    const length = Math.hypot(run, rise), mid = top + rise / 2;
    const mx = x + dx / 2, mz = deckZ(mx);
    box(mx, mid - .18, mz, length + .025, .36, 3.8, i % 2 ? 0xb7ad9e : 0xb0a899, deckYaw, tilt);
    for (const side of [-1, 1]) {
      box(mx, mid + .64, mz + side * 1.8, length, .86, .19, 0x999489, deckYaw, tilt);
    }
  }
}

function addCampusGrounds(t, pos, n) {
  if (!campusBoundary(t)) return;
  const owns = (x, z) => x >= t.x && x < t.x + tileSize && z >= t.z && z < t.z + tileSize;
  const height = (x, z) => campusMeshHeight(t, pos, n, x, z);
  const pieces = [];
  function box(x, y, z, w, h, d, color, yaw = 0, tilt = 0, rock = false) {
    pieces.push([x, y, z, w, h, d, color, yaw, tilt, rock]);
  }

  // Paired granite gate markers, clear of the approach lane.
  for (const { x, z } of campusGates) {
    if (!owns(x, z)) continue;
    const y = height(x, z);
    // Pure blue selects the gate texture in the shared stone shader.
    box(x, y + 2.4, z, 2.8, 7.2, 2.8, 0x0000ff, gateYaw);
    for (const offset of [-1.1, 0, 1.1]) {
      box(x + gateSin * offset, y + 6.22, z + gateCos * offset,
        2.8, .46, .6, 0xb9a9a0, gateYaw);
    }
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
  if (owns(-4020, 2145)) {
    const y = height(-4020, 2145);
    addPondDeck(box, y);
    if (campusPond) {
      addPondRocks(box, y, campusPond);
      addPondBanks(box, y);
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
  pieces.forEach(([x, y, z, w, h, d, tint, yaw, tilt, rock], index) => {
    matrix.makeRotationFromEuler(rotation.set(0, yaw, tilt)).scale(scale.set(w, h, d)).setPosition(x, y, z);
    mesh.setMatrixAt(index, matrix);
    color.setHex(tint);
    if (rock) color.r *= -1;
    mesh.setColorAt(index, color);
  });
  t.group.add(mesh);
}
