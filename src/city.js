const T = THREE,
  $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s));
const V = T.Vector3,
  pi = Math.PI,
  tau = pi * 2,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function canvas(w, h = w) {
  let c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
const X = (lon) => (lon - 128.6) * 91000,
  Z = (lat) => (35.2 - lat) * 111000;
const nav = { x: -4095, z: 2164, dist: 627, yaw: 0.64, pitch: 0.64 },
  cam = { ...nav };
const tileSize = 512,
  tiles = new Map(),
  key = (i, j) => i + j * 1024;
let heights,
  cover,
  meta,
  roads,
  areas,
  buildings,
  scene,
  camera,
  renderer,
  fx,
  sun,
  ambient,
  night = false,
  weather = 'day',
  tags = true,
  shake = true,
  tool = 'smash',
  sfx = true;
const W = () => innerWidth,
  H = () => innerHeight,
  world = $('#world');
// Use simulation seconds for both roof damage and visible arcs.
const BOLT_TIMING = { strike: 0.12, step: 0.055 };
const tools = [
  'smash',
  'meteor',
  'vortex',
  'restore',
  'quake',
  'laser',
  'singularity',
  'kaiju',
  'ufo',
  'bolt',
];
const radii = {
  smash: 24,
  meteor: 115,
  vortex: 165,
  restore: 90,
  quake: 210,
  laser: 58,
  singularity: 185,
  kaiju: 68,
  ufo: 76,
  bolt: 165,
};
const toolColors = [
  0xffcf31, 0xff713e, 0xae79ff, 0x29efac, 0xff9f38, 0x43f0ff, 0xc86bff, 0xff4d79, 0x38ff8c, 0x986bff,
];
const stops = [
  ['경남대학교', '마산합포구', -4095, 2164, 'uni', 627, 0.64],
  ['댓거리', '마산합포구', -3690, 2160, 'shop', 665, 0.53],
  ['월영광장', '마산합포구', -3844, 2143, 'tree', 535, -0.68],
  ['창원광장', '성산구', 7479, -2930, 'tree', 960, 0.45],
  ['상남시장', '성산구', 7575, -2456, 'shop', 674, -0.42],
  ['창원대학교', '의창구', 8500, -4820, 'uni', 885, 0.44],
  ['창원 NC 파크', '마산회원구', -1608, -2518, 'ball', 933, 0.86],
  ['마산역', '마산회원구', -2088, -4015, 'train', 825, 0.5],
  ['마산어시장', '마산합포구', -2280, 290, 'shop', 838, -0.51],
  ['진해역', '진해구', 5473, 5165, 'train', 792, 0.54],
  ['여좌천', '진해구', 5490, 4440, 'tree', 740, 0.7],
  ['창원중앙역', '의창구', 9220, -4680, 'train', 910, -0.52],
  ['용지공원', '성산구', 7387, -3624, 'tree', 1100, 0.4],
  ['마산대학교', '마산회원구', -8720, -6770, 'uni', 960, 0.77],
  ['창원역', '의창구', 585, -6372, 'train', 940, 0.22],
  ['진해구청', '진해구', 10037, 7414, 'uni', 850, -0.6],
  ['마창대교', '마산합포구', -576, 4042, 'bridge', 1280, 0.02],
  ['창원축구센터', '성산구', 9617, -2596, 'ball', 730, 0.38],
].map(([name, gu, x, z, icon, dist, yaw]) => ({ name, gu, x, z, icon, dist, yaw }));
stops[16].pitch = 0.5;
stops[0].pitch = 0.64;
const districts = [
  ['마산합포구', -6650, 4620],
  ['마산회원구', -4030, -3700],
  ['의창구', 3030, -9200],
  ['성산구', 7520, -1400],
  ['진해구', 11490, 6860],
];
const guTotals = [0, 0, 0, 0, 0],
  guBroken = [0, 0, 0, 0, 0],
  guRealTotals = [0, 0, 0, 0, 0],
  guRealBroken = [0, 0, 0, 0, 0];
let mainAtlas = null,
  infillReady = Promise.resolve();
window.infillReady = infillReady;
let guPolys = null,
  lastGu = 0;
function findGu(x, z) {
  if (!guPolys)
    guPolys = districts.map(([name]) =>
      (PACK.district[name] || []).map((poly) => ({ poly, bb: bounds(poly) })),
    );
  for (let k = 0; k < 5; k++) {
    const g = (lastGu + k) % 5;
    for (const { poly, bb } of guPolys[g]) {
      if (x >= bb.l && x <= bb.r && z >= bb.u && z <= bb.v && pointIn(x, z, poly)) {
        lastGu = g;
        return g;
      }
    }
  }
  let best = 1e15,
    idx = 0;
  for (let g = 0; g < 5; g++) {
    const dx = districts[g][1] - x,
      dz = districts[g][2] - z,
      d = dx * dx + dz * dz;
    if (d < best) {
      best = d;
      idx = g;
    }
  }
  return idx;
}
function zone(x, z) {
  let best = 1e15,
    res;
  for (const a of stops) {
    const m = (a.x - x) ** 2 + (a.z - z) ** 2;
    if (m < best) {
      best = m;
      res = a;
    }
  }
  if (best < 1.7e6) return res;
  for (let [name] of districts)
    if (PACK.district[name].some((p) => pointIn(x, z, p))) return { name, gu: name };
  let name;
  best = 1e15;
  for (let [n, u, v] of districts) {
    let d = (u - x) ** 2 + (v - z) ** 2;
    if (d < best) {
      best = d;
      name = n;
    }
  }
  return { name, gu: name };
}
function grid(x, z) {
  const m = meta;
  return [clamp((x - m.x0) * m.sx, 0, m.width - 1.01), clamp((z - m.z0) * m.sz, 0, m.height - 1.01)];
}
// Restore the DEM vertical scale around Kyungnam University. Fade into the
// game's compressed mountains without a step at the edge of the campus.
function terrainScale(x, z) {
  const dx = x + 4158, dz = z - 2126;
  const d2 = dx * dx + dz * dz;
  if (d2 >= 1400 ** 2) return 0.76;
  if (d2 <= 720 ** 2) return 1;
  const t = (Math.sqrt(d2) - 720) / 680;
  return 1 - 0.24 * t * t * (3 - 2 * t);
}
function demElevation(x, z) {
  const [u, v] = grid(x, z),
    k = (u | 0) + (v | 0) * meta.width,
    a = u % 1,
    b = v % 1,
    j = k + meta.width;
  return lerp(lerp(heights[k], heights[k + 1], a), lerp(heights[j], heights[j + 1], a), b) * terrainScale(x, z);
}
function surface(x, z) {
  const y = demElevation(x, z);
  if (x > -4160 && x < -4091 && z > 2080 && z < 2177 && typeof hallApronHeight === 'function')
    return hallApronHeight(x, z, y);
  return x > -4100 && x < -3939 && z > 2078 && z < 2236 && typeof pondSurface === 'function'
    ? pondSurface(x, z, y) : y;
}
function land(x, z) {
  let [u, v] = grid(x, z);
  return cover[Math.round(u) + meta.width * Math.round(v)];
}
function bounds(p) {
  let l = Infinity,
    r = -Infinity,
    u = Infinity,
    v = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    l = Math.min(l, p[i]);
    r = Math.max(r, p[i]);
    u = Math.min(u, p[i + 1]);
    v = Math.max(v, p[i + 1]);
  }
  return { l, r, u, v, x: (l + r) * 0.5, z: (u + v) * 0.5 };
}
function tile(i, j) {
  const id = key(i, j);
  if (!tiles.has(id))
    tiles.set(id, { i, j, id, x: i * tileSize, z: j * tileSize, bs: [], rs: [], as: [], lod: 0 });
  return tiles.get(id);
}
function between(l, u, r, v, fn, build = false) {
  for (let i = Math.floor(l / tileSize); i <= Math.floor(r / tileSize); i++)
    for (let j = Math.floor(u / tileSize); j <= Math.floor(v / tileSize); j++) {
      let t = build ? tile(i, j) : tiles.get(key(i, j));
      if (t) fn(t);
    }
}
function nearby(x, z, r, fn) {
  between(x - r, z - r, x + r, z + r, (t) => {
    for (let b of t.bs) if (Math.abs(x - b.x) <= r && Math.abs(z - b.z) <= r) fn(b);
  });
}
function indexData() {
  meta.x0 = X(meta.west);
  meta.z0 = Z(meta.north);
  meta.sx = 1 / (91000 * meta.dx);
  meta.sz = 1 / (111000 * meta.dy);
  const orders = {
    residential: 0,
    industrial: 0,
    commercial: 0,
    wood: 1,
    forest: 1,
    university: 2,
    school: 2,
    park: 3,
    grass: 4,
    pitch: 8,
    water: 9,
    parking: 7,
  };
  areas.sort((a, b) => (orders[a[0]] ?? 5) - (orders[b[0]] ?? 5));
  roads.sort((a, b) => (roadW[a[0]] || 5) - (roadW[b[0]] || 5));
  for (let items of [roads, areas])
    for (let a of items) {
      let p = a[a.length - 1],
        bb = bounds(p);
      a.bb = bb;
      between(
        bb.l - 20,
        bb.u - 20,
        bb.r + 20,
        bb.v + 20,
        (t) => (items === roads ? t.rs : t.as).push(a),
        true,
      );
    }
  guTotals.fill(0);
  guBroken.fill(0);
  guRealTotals.fill(0);
  guRealBroken.fill(0);
  guPolys = null;
  lastGu = 0;
  buildings = buildings
    .filter((a) => a[3].length >= 6)
    .map(([h, type, name, poly], id) => {
      let bb = bounds(poly),
        { x, z } = bb,
        t = tile(Math.floor(x / tileSize), Math.floor(z / tileSize));
      let rawVol = (bb.r - bb.l) * (bb.v - bb.u) * Math.max(4, h || 8);
      let val = clamp(Math.round((rawVol / 160) * (name ? 1.35 : 1)), 2, 1800);
      let guIdx = findGu(x, z),
        sim = id >= PACK.real;
      guTotals[guIdx]++;
      if (!sim) guRealTotals[guIdx]++;
      let b = { x, z, h, type, name, poly, id, t, dead: false, sim, val, guIdx };
      t.bs.push(b);
      return b;
    });
}
function mergeInfill(infillList) {
  if (!Array.isArray(infillList) || !infillList.length) return;
  const show = typeof showSim === 'undefined' || showSim;
  const dirtyTiles = new Set();
  for (let i = 0; i < infillList.length; i++) {
    const a = infillList[i];
    if (!a || !a[3] || a[3].length < 6) continue;
    const [h, type, name, poly] = a;
    const id = buildings.length;
    const bb = bounds(poly),
      { x, z } = bb,
      t = tile(Math.floor(x / tileSize), Math.floor(z / tileSize));
    const rawVol = (bb.r - bb.l) * (bb.v - bb.u) * Math.max(4, h || 8);
    const val = clamp(Math.round((rawVol / 160) * (name ? 1.35 : 1)), 2, 1800);
    const guIdx = findGu(x, z);
    guTotals[guIdx]++;
    const b = { x, z, h, type, name, poly, id, t, dead: false, sim: true, val, guIdx };
    buildings.push(b);
    if (t.original) {
      t.original.push(b);
      if (show && t.bs !== t.original) t.bs.push(b);
    } else if (!show) {
      t.original = t.bs.slice();
      t.original.push(b);
    } else {
      t.bs.push(b);
    }
    if (show && active.has(t)) dirtyTiles.add(t);
  }
  for (let t of dirtyTiles) if (active.has(t) && t.lod) loadTile(t, t.lod);
  const infoEl = $('#info');
  if (infoEl)
    infoEl.textContent =
      '창원시 5개 구를 배경으로 만든 미니어처 게임입니다. 공개 지도에서 가져온 건물 ' +
      PACK.real.toLocaleString() +
      '개와 빈 구역에 배치한 가상 건물 ' +
      (buildings.length - PACK.real).toLocaleString() +
      '개를 사용합니다. 높이와 외관, 나무, 도로 폭, 지형은 게임에 맞게 추정하거나 단순화했습니다.';
  mapDirty = shadowDirty = true;
  if (typeof onInfillMerged === 'function') onInfillMerged();
  else {
    if (typeof setCount === 'function') setCount();
    if (typeof updateMapStats === 'function' && $('#map')?.open) updateMapStats();
  }
}
// Store the original gzip files on the first visit, even before the service worker is active.
const layersCache = 'changwon-layers-v1';
async function decompress(src, format) {
  const cache = await globalThis.caches?.open(layersCache).catch(() => null);
  const cached = await cache?.match(src).catch(() => null);
  const res = cached || (await fetch(src));
  if (!res.ok) throw new Error('Asset load failed: ' + src);
  const copy = !cached && cache ? res.clone() : null;
  try {
    const bytes = new Uint8Array(await res.arrayBuffer());
    const gzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
    const data = gzip
      ? await new Response(
          new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer()
      : bytes.buffer;
    const layer = format ? new format(data) : JSON.parse(new TextDecoder().decode(data));
    if (copy) await cache.put(src, copy).catch(() => {});
    return layer;
  } catch (error) {
    if (!cached) throw error;
    await cache.delete(src);
    throw error;
  }
}
function progress(p, msg) {
  const bar = $('#load b'),
    txt = $('#load p');
  if (bar) bar.style.width = p + '%';
  if (txt) txt.textContent = msg;
}
function pointIn(x, z, p) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    let a = p[i],
      b = p[i + 1],
      c = p[j],
      d = p[j + 1];
    if (b > z != d > z && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
}
function footprint(p) {
  let best = 0,
    a = 0;
  for (let i = 0; i < p.length; i += 2) {
    let j = (i + 2) % p.length,
      dx = p[j] - p[i],
      dz = p[j + 1] - p[i + 1];
    let l = dx * dx + dz * dz;
    if (l > best) {
      best = l;
      a = Math.atan2(-dz, dx);
    }
  }
  const c = Math.cos(a),
    s = Math.sin(a);
  let r = [];
  for (let i = 0; i < p.length; i += 2) r.push(p[i] * c - p[i + 1] * s, p[i] * s + p[i + 1] * c);
  let bb = bounds(r);
  return { w: bb.r - bb.l, d: bb.v - bb.u, angle: a, c, s, x: bb.x * c + bb.z * s, z: -bb.x * s + bb.z * c };
}
const loading = () => new Promise((resolve) => setTimeout(resolve, 10));
async function main() {
  try {
    progress(12, '산과 바다를 불러오는 중');
    meta = PACK.meta;
    let city,
      extras,
      done = 0;

    const loadAsset = (src, fmt) =>
      decompress(src, fmt).then((v) => {
        done++;
        progress(12 + done * 9, '도시 데이터 불러오는 중 · ' + done + ' / 4');
        return v;
      });
    [heights, cover, city, extras] = await Promise.all([
      loadAsset(PACK.dem, Int16Array),
      loadAsset(PACK.cover, Uint8Array),
      loadAsset(PACK.city),
      loadAsset(PACK.fills),
    ]);
    ({ roads, areas, buildings } = city);
    buildings = buildings.concat(extras);
    progress(52, '건물 ' + buildings.length.toLocaleString() + '동을 배치하는 중');
    await loading();
    indexData();
    indexCampusPond(areas);
    initScene();
    initHUD();
    initCampusUI();
    initInput();
    initLabels();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) shake = false;
    loadSavedState();
    progress(80, '도시의 불을 켜는 중');
    await loading();
    if (!loadLinkedView()) {
      updateCamera(0);
      refreshTiles(true);
    }
    drawMini();
    tick(performance.now());
    progress(100, '준비 완료');

    window.infillReady = infillReady = decompress(PACK.infill).then((infillList) => {
      mergeInfill(infillList);
    });
    infillReady.catch((error) => {
      console.warn('추가 건물 로드 실패', error);
      shout('추가 건물을 불러오지 못했어요. 새로고침하면 다시 시도해요.');
    });

    requestAnimationFrame(() => {
      const ld = $('#load');
      if (ld) {
        ld.style.opacity = 0;
        setTimeout(() => ld.remove(), 360);
      }
    });
    try {
      if (PACK.web && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    } catch {}
  } catch (e) {
    console.error(e);
    progress(
      0,
      /WebGL/i.test(e.message)
        ? '3D 화면을 열 수 없어요. 브라우저의 그래픽 가속을 확인해 주세요.'
        : '도시를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.',
    );
    $('#retryLoad').hidden = false;
    $('#retryLoad').onclick = () => location.reload();
  }
}
