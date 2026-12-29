const historyTurns = [],
  broken = new Set();
let queue = [],
  specialQueue = [],
  combo = 0,
  comboUntil = 0,
  lastCast = -100,
  tipTimer,
  calloutTimer,
  slow = false,
  showSim = true,
  power = 1;
let bgm = false,
  haptics = true,
  lastRankLv = 1,
  bridgeAllCelebrated = false,
  bossToastAt = -100;
let realBrokenCount = 0,
  totalDamage = 0,
  realDamage = 0,
  missionPillHidden = false;
const stats = {
  maxCombo: 0,
  totalDamageBest: 0,
  totalBrokenEver: 0,
  gnuBroken: 0,
  quakeBroken: 0,
  moodBroken: 0,
  maxMeteorHit: 0,
  blackholeCasts: 0,
  timeAttackBest: 0,
  kaijuCasts: 0,
  ufoCasts: 0,
  bridgeZonesMax: 0,
  pylonsMax: 0,
  ncParkBroken: 0,
  squareBroken: 0,
  toolCounts: {
    smash: 0,
    meteor: 0,
    vortex: 0,
    quake: 0,
    laser: 0,
    singularity: 0,
    kaiju: 0,
    ufo: 0,
    bolt: 0,
  },
  visitedStops: new Set(['경남대학교']),
  completedMissions: new Set(),
  namedSet: new Set(),
};
const RANKS = [
  { lv: 1, title: '견습 철거반', minBroken: 0, icon: '🔨' },
  { lv: 2, title: '창원 악동', minBroken: 100, icon: '💥' },
  { lv: 3, title: '마산만 태풍', minBroken: 1000, icon: '🌪️' },
  { lv: 4, title: '성산구 지진파', minBroken: 5000, icon: '⚡' },
  { lv: 5, title: '5개 구 지배자', minBroken: 20000, icon: '👑' },
  { lv: 6, title: '창원 절대신', minBroken: 50000, icon: '☄️' },
];
function currentBridgeBroken() {
  return typeof machangBridge !== 'undefined' && machangBridge?.brokenCount ? machangBridge.brokenCount() : 0;
}
function currentPylonsBroken() {
  if (typeof machangBridge === 'undefined' || !machangBridge?.zones) return 0;
  let n = 0;
  for (const z of machangBridge.zones) if (z.isPylon && z.dead) n++;
  return n;
}
function currentNcParkBroken() {
  if (typeof landmarkProps === 'undefined' || !landmarkProps?.items) return 0;
  let n = 0;
  for (const it of landmarkProps.items) if (it.dead && it.name && it.name.includes('NC 파크')) n++;
  return n;
}
function currentSquareBroken() {
  if (typeof landmarkProps === 'undefined' || !landmarkProps?.items) return 0;
  return landmarkProps.items.some(
    (it) => it.dead && (it.isFountain || (it.name && it.name.includes('창원광장'))),
  )
    ? 1
    : 0;
}
function getRankInfo() {
  const total = Math.max(broken.size, stats.totalBrokenEver);
  let idx = 0;
  for (let i = RANKS.length - 1; i >= 0; i--)
    if (total >= RANKS[i].minBroken) {
      idx = i;
      break;
    }
  const rank = RANKS[idx],
    next = RANKS[idx + 1] || null;
  const pct = next
    ? clamp(((total - rank.minBroken) / Math.max(1, next.minBroken - rank.minBroken)) * 100, 0, 100)
    : 100;
  return { rank, next, total, pct };
}
function launchFireworks(x = cam.x, z = cam.z) {
  if (typeof fx === 'undefined' || !fx?.fireworks) return;
  const y = surface(x, z) + 55;
  fx.fireworks(x, y, z);
  setTimeout(() => {
    if (typeof fx !== 'undefined' && fx?.fireworks)
      fx.fireworks(x + (Math.random() - 0.5) * 110, y + 20, z + (Math.random() - 0.5) * 110);
  }, 260);
  setTimeout(() => {
    if (typeof fx !== 'undefined' && fx?.fireworks)
      fx.fireworks(x + (Math.random() - 0.5) * 110, y + 12, z + (Math.random() - 0.5) * 110);
  }, 540);
}
function vibrateImpact(kind, isPylon = false) {
  if (!haptics || typeof navigator === 'undefined' || !navigator.vibrate) return;
  try {
    if (isPylon) navigator.vibrate([45, 30, 85]);
    else if (kind === 'singularity') navigator.vibrate([30, 25, 75]);
    else if (kind === 'meteor' || kind === 'quake') navigator.vibrate([55, 25, 40]);
    else if (kind === 'bolt') navigator.vibrate([24, 32, 42]);
    else if (kind === 'kaiju' || kind === 'kaiju_step') navigator.vibrate(35);
    else if (kind === 'kaiju_breath' || kind === 'fusion') navigator.vibrate([26, 28, 56]);
    else if (kind === 'vortex') navigator.vibrate([12, 36, 26]);
    else if (kind === 'ufo' || kind === 'laser') navigator.vibrate(14);
    else if (kind === 'smash') navigator.vibrate(power === 2 ? 25 : 12);
  } catch {}
}
const MISSIONS = [
  { id: 'gnu20', title: '경남대 20동 파괴', target: 20, val: () => stats.gnuBroken },
  { id: 'named3', title: '유명 건물 3곳 완파', target: 3, val: () => stats.namedSet.size },
  { id: 'combo30', title: '30 콤보 달성', target: 30, val: () => stats.maxCombo },
  { id: 'meteor20', title: '운석 1발로 20동 동시 파괴', target: 20, val: () => stats.maxMeteorHit },
  { id: 'quake40', title: '지진으로 40동 붕괴', target: 40, val: () => stats.quakeBroken },
  { id: 'blackhole1', title: '블랙홀 발동', target: 1, val: () => stats.blackholeCasts },
  {
    id: 'dmg1000',
    title: '피해액 1,000억원 돌파',
    target: 1000,
    val: () => Math.max(totalDamage, stats.totalDamageBest),
  },
  { id: 'mood50', title: '야경/노을 모드에서 50동 파괴', target: 50, val: () => stats.moodBroken },
  { id: 'tour3', title: '3개 이상 명소 투어', target: 3, val: () => stats.visitedStops.size },
  {
    id: 'total300',
    title: '총 300동 초토화',
    target: 300,
    val: () => Math.max(broken.size, stats.totalBrokenEver),
  },
  {
    id: 'bridge1',
    title: '마창대교 구간 붕괴',
    target: 1,
    val: () => Math.max(stats.bridgeZonesMax, currentBridgeBroken()),
  },
  {
    id: 'pylon2',
    title: '마창대교 양측 주탑 완파',
    target: 2,
    val: () => Math.max(stats.pylonsMax, currentPylonsBroken()),
  },
  {
    id: 'bridgeAll',
    title: '마창대교 10개 구간 완전 붕괴',
    target: 10,
    val: () => Math.max(stats.bridgeZonesMax, currentBridgeBroken()),
  },
  {
    id: 'ncPark',
    title: '창원 NC 파크 랜드마크 철거',
    target: 3,
    val: () => Math.max(stats.ncParkBroken, currentNcParkBroken()),
  },
  {
    id: 'square',
    title: '창원광장 분수대 폭파',
    target: 1,
    val: () => Math.max(stats.squareBroken, currentSquareBroken()),
  },
  { id: 'kaiju1', title: '거대 괴수 소환', target: 1, val: () => stats.kaijuCasts },
  { id: 'ufo1', title: 'UFO 침공선 출격', target: 1, val: () => stats.ufoCasts },
  { id: 'combo100', title: '100 콤보 달성', target: 100, val: () => stats.maxCombo },
  { id: 'combo250', title: '250 콤보 달성', target: 250, val: () => stats.maxCombo },
  {
    id: 'broken1k',
    title: '누적 1,000동 파괴',
    target: 1000,
    val: () => Math.max(broken.size, stats.totalBrokenEver),
  },
  {
    id: 'broken10k',
    title: '누적 10,000동 파괴',
    target: 10000,
    val: () => Math.max(broken.size, stats.totalBrokenEver),
  },
  {
    id: 'broken50k',
    title: '누적 50,000동 파괴',
    target: 50000,
    val: () => Math.max(broken.size, stats.totalBrokenEver),
  },
  {
    id: 'dmg10t',
    title: '피해액 10조원 돌파',
    target: 100000,
    val: () => Math.max(totalDamage, stats.totalDamageBest),
  },
  {
    id: 'dmg100t',
    title: '피해액 100조원 돌파',
    target: 1000000,
    val: () => Math.max(totalDamage, stats.totalDamageBest),
  },
  { id: 'bolt50', title: '연쇄 번개로 50동 파괴', target: 50, val: () => stats.toolCounts.bolt },
  {
    id: 'tourAll',
    title: '창원 명소 18곳 모두 방문',
    target: stops.length,
    val: () => stats.visitedStops.size,
  },
  { id: 'dailyMedal', title: '오늘의 도전에서 메달 획득', target: 1, val: () => dailyRecord.wins },
  {
    id: 'ta30k',
    title: '타임어택 30,000점 돌파',
    target: 30000,
    val: () =>
      Math.max(stats.timeAttackBest, typeof fusionRecords === 'undefined' ? 0 : fusionRecords.legacyBest),
  },
];
function currentWeather() {
  return typeof weather !== 'undefined' ? weather : night ? 'night' : 'day';
}
function visibleBrokenCount() {
  return showSim ? broken.size : realBrokenCount;
}
function visibleDamage() {
  return showSim ? totalDamage : realDamage;
}
function formatDamage(v) {
  v = Math.max(0, Math.round(v || 0));
  if (v >= 10000)
    return (v >= 100000 ? Math.round(v / 10000).toLocaleString('ko-KR') : (v / 10000).toFixed(1)) + '조원';
  return v.toLocaleString('ko-KR') + '억원';
}
function shakeHit(amount, hitstop = 0, fov = 0) {
  if (!shake || fx?.reducedMotion) return;
  if (typeof addTrauma === 'function') addTrauma(amount, hitstop, fov);
  else impulse = Math.max(impulse, amount * 2.2);
}
function trackBreak(b, opts) {
  if (!broken.has(b)) {
    broken.add(b);
    const val = b.val || 5;
    totalDamage += val;
    if (!b.sim) {
      realBrokenCount++;
      realDamage += val;
    }
    if (typeof guBroken !== 'undefined' && b.guIdx >= 0 && b.guIdx < 5) {
      guBroken[b.guIdx]++;
      if (!b.sim) guRealBroken[b.guIdx]++;
    }
  }
  if (!opts || !opts.fromSave) {
    stats.totalBrokenEver++;
    if (totalDamage > stats.totalDamageBest) stats.totalDamageBest = totalDamage;
    if (b.x > -4500 && b.x < -3900 && b.z > 1550 && b.z < 2550) stats.gnuBroken++;
    if (b.name) stats.namedSet.add(b.name);
    if (opts && opts.tool) {
      if (opts.tool === 'quake') stats.quakeBroken++;
      if (opts.tool in stats.toolCounts) stats.toolCounts[opts.tool]++;
    }
    const w = currentWeather();
    if (w === 'night' || w === 'sunset' || night) stats.moodBroken++;
    if (timeAttack.active) {
      timeAttack.broken++;
      timeAttack.damage += b.val || 5;
    }
  }
}
function trackRestore(b) {
  if (!broken.has(b)) return;
  broken.delete(b);
  const val = b.val || 5;
  totalDamage = Math.max(0, totalDamage - val);
  if (!b.sim) {
    realBrokenCount = Math.max(0, realBrokenCount - 1);
    realDamage = Math.max(0, realDamage - val);
  }
  if (typeof guBroken !== 'undefined' && b.guIdx >= 0 && b.guIdx < 5) {
    guBroken[b.guIdx] = Math.max(0, guBroken[b.guIdx] - 1);
    if (!b.sim) guRealBroken[b.guIdx] = Math.max(0, guRealBroken[b.guIdx] - 1);
  }
}
function updateUndoBtn() {
  const dis = timeAttack.active || !historyTurns.length;
  if ($('#quickUndo')) $('#quickUndo').disabled = dis;
  if ($('#undo')) $('#undo').disabled = dis;
}
function modifyPower(n, silent = false) {
  if (!silent && timeAttack.active && timeAttack.daily) return;
  power = clamp(n, 0, 2);
  let k = [0.55, 1, 1.72][power];
  Object.assign(radii, {
    smash: [12, 24, 42][power],
    meteor: 115 * k,
    vortex: 165 * k,
    restore: 90 * k,
    quake: 210 * k,
    laser: 58 * k,
    singularity: 185 * k,
    kaiju: 68 * k,
    ufo: 76 * k,
    bolt: 165 * k,
  });
  $$('#size .options button').forEach((el, i) => {
    el.classList.toggle('on', power === i);
    el.setAttribute('aria-pressed', power === i);
  });
  $$('#dockSize [data-p]').forEach((el, i) => {
    el.classList.toggle('on', power === i);
    el.setAttribute('aria-pressed', power === i);
  });
  if (!silent) {
    if (!$('#settings').open) shout('도구 범위  ·  ' + ['작게', '보통', '크게'][power]);
    saveState();
  }
}
function displaySim(val, silent = false) {
  showSim = val;
  for (let t of active) discard(t);
  for (let t of tiles.values()) {
    if (!t.original) t.original = t.bs;
    t.bs = showSim ? t.original : t.original.filter((b) => !b.sim);
  }
  lastGrid = '';
  mapDirty = shadowDirty = true;
  refreshTiles(true);
  setCount();
  if (!silent) saveState();
}
function shout(msg, celebrate = false) {
  const e = $('#toast');
  e.textContent = msg;
  e.classList.toggle('celebrate', !!celebrate);
  e.classList.add('show');
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => e.classList.remove('show'), celebrate ? 2600 : 1750);
}
function showCallout(b) {
  if (!b) return;
  const e = $('#callout');
  if (!e) return;
  if (typeof b === 'string') {
    e.textContent = b;
  } else {
    if (!b.name) return;
    const dmg = formatDamage(b.val || 10).replace(/원$/, '');
    e.textContent = '💥 ' + b.name + ' 완파! (+' + dmg + ')';
  }
  e.classList.add('show');
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => e.classList.remove('show'), 2400);
}
function floating(x, y, z, n) {
  let p = project(x, y, z),
    el = document.createElement('div');
  el.className = 'float';
  el.style.left = p.x + 'px';
  el.style.top = p.y + 'px';
  el.textContent = (n > 0 ? '+' : '') + n;
  if (n < 0) el.style.color = '#71ffbc';
  $('#bursts').appendChild(el);
  setTimeout(() => el.remove(), 970);
}
function updateComboUI() {
  const wrap = $('#comboWrap'),
    cEl = $('#combo'),
    tEl = $('#comboTier'),
    bar = $('#comboBar');
  cEl.textContent = combo > 1 ? combo + ' 콤보!' : '';
  if (tEl) {
    let tier = '',
      cls = '';
    if (combo >= 80) {
      tier = '전설의 파괴왕!';
      cls = 'tier3';
    } else if (combo >= 40) {
      tier = '초토화!';
      cls = 'tier2';
    } else if (combo >= 15) {
      tier = '연쇄 파괴!';
      cls = 'tier1';
    }
    tEl.textContent = tier;
    tEl.className = cls;
  }
  if (wrap) wrap.classList.toggle('active', combo > 1);
  if (bar)
    bar.style.transform =
      'scaleX(' + (combo > 1 ? clamp((comboUntil - clock) / 2.6, 0, 1) : 0).toFixed(3) + ')';
}
function setCount() {
  $('#num').textContent = visibleBrokenCount().toLocaleString('ko-KR');
  if ($('#dmgNum')) $('#dmgNum').textContent = formatDamage(visibleDamage());
  updateComboUI();
}
function inTour() {
  return typeof tour !== 'undefined' && !!tour.stage;
}
function checkMissions(silent = false) {
  if (inTour()) return;
  let newly = false,
    fire = false;
  for (let m of MISSIONS) {
    if (!stats.completedMissions.has(m.id) && m.val() >= m.target) {
      stats.completedMissions.add(m.id);
      newly = true;
      if (!silent) {
        shout('🏆 미션 달성! ' + m.title, true);
        fire = true;
      }
    }
  }
  const rInfo = getRankInfo();
  if (rInfo.rank.lv > lastRankLv) {
    lastRankLv = rInfo.rank.lv;
    if (!silent) {
      shout('🎖️ 랭크 상승! Lv.' + rInfo.rank.lv + ' ' + rInfo.rank.title, true);
      fire = true;
    }
  }
  if (fire) launchFireworks();
  if (typeof updateMissionUI === 'function') updateMissionUI();
  if (newly && !silent) saveState();
}
function toggleHud(hide) {
  $('#hud').hidden = hide;
  $('#markers').hidden = hide;
  $('#bursts').hidden = hide;
  const btn = $('#showHud');
  if (btn) btn.hidden = !hide;
}
function pushTurn(turn) {
  if (challengeSnapshot || !turn || turn.pushed) return;
  turn.pushed = true;
  historyTurns.push(turn);
  if (historyTurns.length > 60) historyTurns.shift();
  updateUndoBtn();
}
// Bridge sections and city props share the same turn history and damage ledger.
function specialGroup(kind) {
  if (kind === 'bridge') return typeof machangBridge === 'undefined' ? null : machangBridge;
  if (kind === 'prop') return typeof landmarkProps === 'undefined' ? null : landmarkProps;
  return null;
}

function specialItems(kind) {
  const group = specialGroup(kind);
  return kind === 'bridge' ? group?.zones : group?.items;
}

function recordSpecialChanges(turn, bridgeHits, propHits) {
  const changes = [];
  for (const kind of ['bridge', 'prop']) {
    const items = kind === 'bridge' ? bridgeHits : propHits;
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      changes.push(item);
      if (turn) turn.specialHits.push({ kind, id: item.id, val: item.val });
    }
  }
  return changes;
}

function applySpecialHit(x, z, r, usedTool, turn = null, visual = usedTool) {
  const hits = recordSpecialChanges(
    turn,
    specialGroup('bridge')?.hit?.(x, z, Math.max(r, 36), visual),
    specialGroup('prop')?.hit?.(x, z, Math.max(r, 28), visual),
  );
  if (!hits.length) return 0;
  if (turn) pushTurn(turn);
  let best = null,
    hasPylon = false;
  for (const item of hits) {
    const val = item.val || 10;
    totalDamage += val;
    realDamage += val;
    combo++;
    comboUntil = clock + 2.6;
    if (combo > stats.maxCombo) stats.maxCombo = combo;
    if (totalDamage > stats.totalDamageBest) stats.totalDamageBest = totalDamage;
    if (item.name) stats.namedSet.add(item.name);
    if (timeAttack.active) {
      timeAttack.broken++;
      timeAttack.damage += val;
      if (combo > timeAttack.maxCombo) timeAttack.maxCombo = combo;
    }
    if (item.isPylon) hasPylon = true;
    if (!best || val > (best.val || 0)) best = item;
    floating(item.x, (item.y ?? surface(item.x, item.z)) + 30, item.z, 1);
  }
  const bCnt = currentBridgeBroken(),
    pCnt = currentPylonsBroken(),
    ncCnt = currentNcParkBroken(),
    sqCnt = currentSquareBroken();
  if (bCnt > stats.bridgeZonesMax) stats.bridgeZonesMax = bCnt;
  if (pCnt > stats.pylonsMax) stats.pylonsMax = pCnt;
  if (ncCnt > stats.ncParkBroken) stats.ncParkBroken = ncCnt;
  if (sqCnt > stats.squareBroken) stats.squareBroken = sqCnt;
  if (bCnt >= 10 && !bridgeAllCelebrated) {
    bridgeAllCelebrated = true;
    launchFireworks(x, z);
    shout('🌉 마창대교 10개 구간 완전 붕괴!', true);
  }
  if (best) showCallout('💥 ' + best.name + ' 붕괴! (+' + (best.val || 10) + '억)');
  if (hasPylon) {
    shakeHit(0.72, 0.035, 1.5);
    vibrateImpact(usedTool, true);
  }
  shadowDirty = true;
  setCount();
  checkMissions();
  saveState();
  return hits.length;
}
function applySpecialRestore(x, z, rBridge, rLandmark, silent = false, turn = null) {
  const items = recordSpecialChanges(
    turn,
    specialGroup('bridge')?.restore?.(x, z, rBridge, !silent),
    specialGroup('prop')?.restore?.(x, z, rLandmark, !silent),
  );
  if (!items.length) return 0;
  if (turn) pushTurn(turn);
  if (currentBridgeBroken() < 10) bridgeAllCelebrated = false;
  for (const item of items) {
    const val = item.val || 10;
    totalDamage = Math.max(0, totalDamage - val);
    realDamage = Math.max(0, realDamage - val);
    if (!silent) floating(item.x, (item.y ?? surface(item.x, item.z)) + 30, item.z, -1);
  }
  if (!silent) {
    const last = items[items.length - 1];
    shout(last.name + ' 복구 완료!');
  }
  shadowDirty = true;
  setCount();
  saveState();
  return items.length;
}
function onBossDestroy(x, z, r, bossTool = 'kaiju') {
  if (timeAttack.settling) return 0;
  const used = bossTool === 'ufo' ? 'ufo' : 'kaiju';
  const rad = Math.max(20, r || radii[used] || 70);
  const victims = [];
  nearby(x, z, rad + 60, (q) => {
    if (q.dead || q.pending) return;
    if (Math.hypot(q.x - x, q.z - z) <= rad) victims.push(q);
  });
  let changed = false,
    bestNamed = null,
    hitCount = 0;
  for (let q of victims) {
    styleBuilding(q);
    combo++;
    comboUntil = clock + 2.6;
    if (combo > stats.maxCombo) stats.maxCombo = combo;
    if (timeAttack.active && combo > timeAttack.maxCombo) timeAttack.maxCombo = combo;
    fx.breakBuilding(q, used, x, z, combo);
    trackBreak(q, { tool: used });
    toggle(q, true);
    changed = true;
    hitCount++;
    if (q.name && (!bestNamed || (q.val || 0) > (bestNamed.val || 0))) bestNamed = q;
  }
  const fallen = destroyTreesInRadius(x, z, rad * 0.95, used);
  const spHit = applySpecialHit(x, z, rad, used);
  if (changed) {
    const y = surface(x, z);
    if (hitCount > 0) floating(x, y + 36, z, hitCount);
    if (bestNamed) showCallout(bestNamed);
    shadowDirty = true;
    mapDirty = true;
    setCount();
    checkMissions();
    saveState();
  } else if (fallen) {
    saveState();
  }
  return hitCount + spHit;
}
function castAt(px, pz, repeated = false) {
  if (inTour() && (tour.done || tool === 'restore')) return;
  if (
    timeAttack.settling ||
    (timeAttack.active &&
      timeAttack.lastTick != null &&
      performance.now() - timeAttack.lastTick >= timeAttack.left * 1000)
  )
    return;
  if (document.querySelector('dialog[open]')) return;
  if (timeAttack.active && tool === 'restore') {
    shout('타임어택 중에는 복구를 쓸 수 없어요!');
    return;
  }
  let hit = groundAt(px, pz, tool !== 'restore');
  if (!hit) return;
  if (inTour()) tour.count();
  let { x, z, b } = hit,
    r = radii[tool],
    restore = tool === 'restore';
  if (b && tool === 'smash') {
    x = b.x;
    z = b.z;
  }
  let y = hit.special ? Math.max(surface(x, z), hit.y || 0) : surface(x, z);
  if (tool === 'kaiju' || tool === 'ufo') {
    if (!repeated)
      armFusion(tool, x, z, r, {
        tool,
        x,
        y,
        z,
        count: 0,
        total: 0,
        changes: [],
        specialHits: [],
        restore: false,
      });
    fx.cast(tool, x, y, z, r);
    lastCast = clock;
    if (tool === 'kaiju') stats.kaijuCasts++;
    else stats.ufoCasts++;
    shakeHit(tool === 'kaiju' ? 0.5 : 0.32, tool === 'kaiju' ? 0.02 : 0, tool === 'kaiju' ? 1.1 : 0.6);
    vibrateImpact(tool);
    if (clock - bossToastAt > 3.5) {
      bossToastAt = clock;
      shout(
        tool === 'kaiju'
          ? '🦖 거대 괴수 출현! 클릭한 방향으로 진격해요'
          : '🛸 UFO 침공선 출격! 클릭한 곳으로 비행해요',
      );
    }
    checkMissions();
    saveState();
    hideHint();
    return;
  }
  const victims = findCastTargets(x, z, r, b, restore);
  let turn = {
    tool,
    restore,
    changes: [],
    specialHits: [],
    pushed: false,
    x,
    z,
    y,
    r,
    count: 0,
    total: victims.length,
    aoe: victims.length > 4,
    popped: false,
    bestNamed: null,
  };
  if (!repeated) armFusion(tool, x, z, r, turn);
  if (victims.length) {
    pushTurn(turn);
    // Each target occurs once. Index pending impacts before enqueueing a large wave.
    // Destructive tools skip already queued hits. Only a repair or reversal
    // can have to wait for an earlier event on one of this cast's targets.
    let queuedTimes;
    if (queue.length && victims.some(({ b }) => b.pending != null)) {
      queuedTimes = new Map();
      for (const event of queue) queuedTimes.set(event.b, event.time);
    }
    for (const [step, { b: q, d }] of victims.entries()) {
      styleBuilding(q);
      let u = Math.max(0, d / Math.max(1, r)),
        delay = 0;
      if (tool === 'bolt') delay = BOLT_TIMING.strike + BOLT_TIMING.step * step;
      else if (tool === 'meteor') delay = 0.48 + 0.24 * u;
      else if (tool === 'vortex') delay = 0.12 + 0.7 * u;
      else if (tool === 'quake') delay = Math.max(0.04, 0.08 + 1.15 * u - Math.min(0.18, (q.h || 0) * 0.004));
      else if (tool === 'laser') delay = 0.05 + 0.14 * u;
      else if (tool === 'singularity') delay = 0.25 + 1.35 * u;
      else if (restore) delay = 0.25 * u;
      const prev = queuedTimes?.get(q);
      if (prev !== undefined) delay = Math.max(delay, prev + 0.01);
      q.pending = !restore;
      queue.push({ b: q, time: delay, turn });
    }
  }
  const chain = tool === 'bolt' ? victims.map(({ b }) => ({ x: b.x, y: b.y + b.h, z: b.z })) : undefined;
  const deckZone = tool === 'meteor' ? hit.special?.zone : undefined;
  fx.cast(tool, x, deckZone?.y ?? y, z, r, chain, deckZone);
  lastCast = clock;
  let changedTrees = 0;
  if (restore) {
    changedTrees = restoreTreesInRadius(x, z, r, turn);
  } else if (tool !== 'bolt') {
    const treeScale =
      tool === 'smash'
        ? power === 2
          ? 1
          : 0.85
        : tool === 'meteor'
          ? 1.12
          : tool === 'quake'
            ? 0.95
            : tool === 'laser'
              ? 1.1
              : tool === 'singularity'
                ? 1.2
                : 0.92;
    changedTrees = destroyTreesInRadius(x, z, r * treeScale, tool, 0, turn);
  }
  if (changedTrees || (restore && turn.treeChanges?.length)) pushTurn(turn);
  if (turn.treeChanges?.length) saveState();
  if (tool === 'singularity') {
    stats.blackholeCasts++;
    checkMissions();
  }
  let specialCount = 0;
  if (!restore) {
    if (tool === 'bolt') specialQueue.push({ time: BOLT_TIMING.strike, x, z, r: 20, tool, turn });
    else if (tool === 'meteor') specialQueue.push({ time: 0.48, x, z, r, tool, turn });
    else if (tool === 'singularity') specialQueue.push({ time: 2.15, x, z, r, tool, turn });
    else specialCount = applySpecialHit(x, z, r, tool, turn);
  } else {
    specialCount = applySpecialRestore(x, z, Math.max(r, 45), Math.max(r, 35), false, turn);
  }
  if (restore && (specialCount || changedTrees || turn.treeChanges?.length)) signalRepair(turn);
  if (!victims.length && !specialCount && !changedTrees && !restore && tool === 'smash' && !actionHeld)
    shout('건물이나 지붕을 눌러 보세요');
  if (!victims.length && !specialCount && !turn.treeChanges?.length && restore && !actionHeld)
    shout('주변에 복구할 건물이나 나무가 없어요');
  hideHint();
}
function signalRepair(turn) {
  if (turn.repaired) return;
  turn.repaired = true;
  fx.repairSuccess(turn.x, turn.y, turn.z);
}
function finishTurnCheck(turn) {
  if (turn.count > 0 && turn.count >= turn.total) {
    if (turn.aoe && !turn.popped) {
      turn.popped = true;
      floating(turn.x, turn.y + 34, turn.z, (turn.restore ? -1 : 1) * turn.count);
    }
    if (!turn.restore && turn.bestNamed && !turn.calledOut) {
      turn.calledOut = true;
      showCallout(turn.bestNamed);
    }
    if (!turn.restore && turn.tool === 'meteor' && turn.count > stats.maxMeteorHit) {
      stats.maxMeteorHit = turn.count;
    }
  }
}
function processActions(dt) {
  if (typeof advanceFusions === 'function') advanceFusions(dt);
  if (combo && clock > comboUntil) {
    combo = 0;
    setCount();
  }
  if (specialQueue.length) {
    const spPending = [];
    for (const ev of specialQueue) {
      ev.time -= dt;
      if (ev.time > 0) {
        spPending.push(ev);
        continue;
      }
      applySpecialHit(ev.x, ev.z, ev.r, ev.tool, ev.turn || null);
    }
    specialQueue = spPending;
  }
  if (!queue.length) return;
  // Compact in place so the unexpired wave isn't copied to a fresh array each frame.
  let remaining = 0,
    changed = false;
  for (const event of queue) {
    event.time -= dt;
    if (event.time > 0) {
      queue[remaining++] = event;
      continue;
    }
    let { turn, b } = event,
      { tool, restore, x, z } = turn;
    if (b.pending === !restore) b.pending = null;
    if (b.dead === !restore) {
      turn.total = Math.max(0, turn.total - 1);
      finishTurnCheck(turn);
      continue;
    }
    if (!restore) {
      combo++;
      comboUntil = clock + 2.6;
      if (combo > stats.maxCombo) stats.maxCombo = combo;
      if (timeAttack.active && combo > timeAttack.maxCombo) timeAttack.maxCombo = combo;
      fx.breakBuilding(b, tool, x, z, combo);
      trackBreak(b, { tool });
      if (b.name && (!turn.bestNamed || (b.val || 0) > (turn.bestNamed.val || 0))) turn.bestNamed = b;
    } else {
      signalRepair(turn);
      fx.restoreBuilding(b);
      trackRestore(b);
      combo = 0;
    }
    toggle(b, !restore);
    changed = true;
    turn.changes.push(b);
    turn.count++;
    if (!turn.aoe) floating(b.x, b.y + b.h, b.z, restore ? -1 : 1);
    finishTurnCheck(turn);
  }
  queue.length = remaining;
  if (changed) {
    shadowDirty = true;
    setCount();
    mapDirty = true;
    checkMissions();
    saveState();
  }
}
// Undo and save loading replay only physical state and totals, never combo rewards.
function setSpecialDamage(kind, id, dead, value) {
  const item = specialItems(kind)?.[id];
  if (!item || !!item.dead === dead) return;
  const group = specialGroup(kind);
  if (dead) group.hit(item.x, item.z, 1, 'smash', false);
  else group.restore(item.x, item.z, 1, false);
  const amount = value || (kind === 'bridge' ? 350 : 120);
  const delta = dead ? amount : -amount;
  totalDamage = Math.max(0, totalDamage + delta);
  realDamage = Math.max(0, realDamage + delta);
}

function replaySpecialDamage(apply) {
  const previous = sfx;
  fx?.setSound?.(false);
  try {
    apply();
    fx?.clear?.();
  } finally {
    fx?.setSound?.(previous);
  }
}

function undo() {
  if (timeAttack.active || inTour()) return;
  const turn = historyTurns.pop();
  if (typeof cancelFusion === 'function') cancelFusion(turn);
  if (!turn) {
    shout('취소할 동작이 없어요');
    updateUndoBtn();
    return;
  }
  let hadQueued = false;
  for (let e of queue) {
    e.b.pending = null;
    if (e.turn === turn) hadQueued = true;
  }
  queue = queue.filter((e) => e.turn !== turn);
  specialQueue = specialQueue.filter((e) => e.turn !== turn);
  for (let e of queue) e.b.pending = !e.turn.restore;
  if (hadQueued || turn.tool !== 'smash') fx.clear();
  else {
    fx.clearScorch?.(turn.x, turn.z, turn.r ?? 24);
    fx.clearDust?.(turn.x, turn.z, turn.r ?? 24);
    fx.clearStreet?.();
    for (const b of turn.changes) fx.clearBuildingDebris?.(b.x, b.z, 0);
  }
  if (turn.treeChanges?.length) undoTrees(turn);
  for (let b of turn.changes) {
    toggle(b, turn.restore);
    if (turn.restore) trackBreak(b, { fromSave: true });
    else trackRestore(b);
  }
  if (turn.specialHits?.length) {
    const revert = () => {
      for (const hit of turn.specialHits) setSpecialDamage(hit.kind, hit.id, !!turn.restore, hit.val);
    };
    if (turn.restore) replaySpecialDamage(revert);
    else {
      revert();
      if (currentBridgeBroken() < 10) bridgeAllCelebrated = false;
    }
  }
  shadowDirty = mapDirty = true;
  combo = 0;
  setCount();
  updateUndoBtn();
  saveState();
  shout('마지막 동작을 취소했어요');
}
function clearCity(treeDamage) {
  if (typeof clearFusions === 'function') clearFusions();
  resetAllTrees(treeDamage);
  for (let b of broken) toggle(b, false);
  for (let a of queue) a.b.pending = null;
  queue = [];
  specialQueue.length = 0;
  broken.clear();
  historyTurns.length = 0;
  combo = 0;
  pendingSavedBits = null;
  pendingSavedRanges = null;
  bridgeAllCelebrated = false;
  realBrokenCount = 0;
  totalDamage = 0;
  realDamage = 0;
  if (typeof guBroken !== 'undefined') {
    guBroken.fill(0);
    guRealBroken.fill(0);
  }
  if (typeof machangBridge !== 'undefined' && machangBridge?.reset) machangBridge.reset();
  if (typeof landmarkProps !== 'undefined' && landmarkProps?.reset) landmarkProps.reset();
  fx.clear();
  shadowDirty = mapDirty = true;
}
function resetCity() {
  if (timeAttack.active || inTour()) return;
  clearCity();
  setCount();
  updateUndoBtn();
  saveState(true);
  shout('창원시를 복구했어요');
}
function resetArea(radius = 600) {
  if (timeAttack.active || inTour()) return;
  cancelAreaFusions(cam.x, cam.z, radius);
  fx.clearScorch?.(cam.x, cam.z, radius);
  fx.clearDust?.(cam.x, cam.z, radius);
  fx.clearBuildingDebris?.(cam.x, cam.z, radius);
  fx.clearStreet?.();
  let targets = [];
  for (let b of broken) if (Math.hypot(b.x - cam.x, b.z - cam.z) <= radius) targets.push(b);
  let removedQ = 0;
  for (let i = queue.length - 1; i >= 0; i--) {
    let e = queue[i];
    if (Math.hypot(e.b.x - cam.x, e.b.z - cam.z) <= radius) {
      e.b.pending = null;
      queue.splice(i, 1);
      removedQ++;
    }
  }
  for (let i = specialQueue.length - 1; i >= 0; i--) {
    if (Math.hypot(specialQueue[i].x - cam.x, specialQueue[i].z - cam.z) <= radius) {
      specialQueue.splice(i, 1);
      removedQ++;
    }
  }
  // A distant tile may have no visible trees even when the near view has many.
  const area = {};
  restoreTreesInRadius(cam.x, cam.z, radius, area);
  const treesRestored = area.treeChanges?.length;
  const specialRestored = applySpecialRestore(cam.x, cam.z, radius, radius, true);
  if (!targets.length && !removedQ && !specialRestored && !treesRestored) {
    shout('현재 구역에 복구할 대상이 없어요');
    return;
  }
  for (let b of targets) {
    toggle(b, false);
    trackRestore(b);
  }
  shadowDirty = mapDirty = true;
  combo = 0;
  setCount();
  saveState(true);
  if (!targets.length && !specialRestored && treesRestored) shout('현재 구역 나무를 복구했어요');
  else if (targets.length || !specialRestored)
    shout('현재 구역 건물 ' + targets.length.toLocaleString('ko-KR') + '동을 복구했어요');
  else shout('현재 구역 랜드마크 ' + specialRestored + '곳을 복구했어요');
}
