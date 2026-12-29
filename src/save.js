// Local progress, delayed tile loads and backward-compatible save decoding.
const SAVE_KEY = 'changwon_smash_v2';
let saveTimer, pendingSavedBits = null, pendingSavedRanges = null, pendingSavedStart = 0;

function bytesToBase64(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  let bin = '',
    chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk)
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
}
function base64ToBytes(str) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(str);
  const bin = atob(str),
    out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function encodeBrokenBits() {
  if (!broken.size && !pendingSavedBits && !pendingSavedRanges) return '';
  const totalIds = Math.max(
    152428,
    buildings ? buildings.length : 152428,
    pendingSavedBits ? pendingSavedBits.length * 8 : 0,
  );
  const bytes = new Uint8Array(Math.ceil(totalIds / 8));
  if (pendingSavedBits) {
    const curLen = buildings ? buildings.length : 0;
    for (let byteIdx = curLen >> 3; byteIdx < pendingSavedBits.length && byteIdx < bytes.length; byteIdx++) {
      const mask = pendingSavedBits[byteIdx];
      if (!mask) continue;
      if (byteIdx << 3 >= curLen) {
        bytes[byteIdx] = mask;
        continue;
      }
      for (let bit = 0; bit < 8; bit++) {
        const id = (byteIdx << 3) + bit;
        if (id >= curLen && mask & (1 << bit)) bytes[byteIdx] |= 1 << bit;
      }
    }
  }
  if (pendingSavedRanges) {
    const curLen = buildings ? buildings.length : 0;
    for (let i = 0; i + 1 < pendingSavedRanges.length; i += 2) {
      const a = Math.max(curLen, pendingSavedRanges[i] | 0),
        e = Math.min(totalIds - 1, pendingSavedRanges[i + 1] | 0);
      for (let id = a; id <= e; id++) bytes[id >> 3] |= 1 << (id & 7);
    }
  }
  for (let b of broken) {
    const id = b.id | 0;
    if (id >= 0 && id >> 3 < bytes.length) bytes[id >> 3] |= 1 << (id & 7);
  }
  return bytesToBase64(bytes);
}
function applyBitsetRange(bytes, startId, endId) {
  if (!bytes || !buildings) return 0;
  const lim = Math.min(endId, buildings.length);
  if (startId >= lim) return 0;
  let applied = 0;
  const maxByte = Math.min(bytes.length - 1, (lim - 1) >> 3);
  for (let byteIdx = startId >> 3; byteIdx <= maxByte; byteIdx++) {
    const mask = bytes[byteIdx];
    if (!mask) continue;
    for (let bit = 0; bit < 8; bit++) {
      if (!(mask & (1 << bit))) continue;
      const id = (byteIdx << 3) + bit;
      if (id < startId || id >= lim) continue;
      const b = buildings[id];
      if (b && !b.dead) {
        toggle(b, true);
        trackBreak(b, { fromSave: true });
        applied++;
      }
    }
  }
  return applied;
}
function specialMask(kind) {
  const items = specialItems(kind);
  let mask = 0;
  for (let i = 0; i < (items?.length ?? 0); i++) if (items[i].dead) mask |= 1 << i;
  return mask;
}
function encodeBridgeMask() {
  return specialMask('bridge');
}
function encodePropMask() {
  return specialMask('prop');
}
function flushSave(tourView) {
  if (inTour()) return;
  try {
    const payload = {
      ver: 3,
      tourView,
      s: {
        sfx,
        bgm,
        haptics,
        weather: currentWeather(),
        night,
        tags,
        shake,
        showSim,
        power,
        toolIdx: Math.max(0, tools.indexOf(tool)),
        pillHidden: missionPillHidden,
      },
      r: {
        maxCombo: stats.maxCombo,
        totalDamageBest: stats.totalDamageBest,
        totalBrokenEver: stats.totalBrokenEver,
        gnuBroken: stats.gnuBroken,
        quakeBroken: stats.quakeBroken,
        moodBroken: stats.moodBroken,
        maxMeteorHit: stats.maxMeteorHit,
        blackholeCasts: stats.blackholeCasts,
        timeAttackBest:
          typeof fusionRecords === 'undefined' ? stats.timeAttackBest : fusionRecords.legacyBest,
        kaijuCasts: stats.kaijuCasts,
        ufoCasts: stats.ufoCasts,
        bridgeZonesMax: stats.bridgeZonesMax,
        pylonsMax: stats.pylonsMax,
        ncParkBroken: stats.ncParkBroken,
        squareBroken: stats.squareBroken,
        toolCounts: { ...stats.toolCounts },
        visitedStops: [...stats.visitedStops],
        completedMissions: [...stats.completedMissions],
        named: [...stats.namedSet].slice(0, 500),
      },
      bits: challengeSnapshot?.bits ?? encodeBrokenBits(),
      treeDamage: challengeSnapshot?.treeDamage ?? snapshotTreeDamage(),
      bridgeMask: challengeSnapshot?.bridgeMask ?? encodeBridgeMask(),
      propMask: challengeSnapshot?.propMask ?? encodePropMask(),
      daily: dailyRecord,
    };
    if (challengeSnapshot) Object.assign(payload.s, challengeSnapshot.settings);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch (err) {
      if (err.name !== 'QuotaExceededError') throw err;
      // Leave the last intact city on disk, including its tree damage.
      shout('저장 공간이 부족해 이전 도시를 유지했어요.');
    }
  } catch {}
}
function saveState(immediate = false, tourView) {
  if (inTour()) return;
  clearTimeout(saveTimer);
  if (immediate) {
    flushSave(tourView);
    return;
  }
  saveTimer = setTimeout(flushSave, 450);
}
function onInfillMerged() {
  // Apply only IDs which weren't loaded on startup. The first batch also includes
  // simulated buildings, and the player may already have repaired some of them.
  if (pendingSavedBits) {
    applyBitsetRange(pendingSavedBits, pendingSavedStart, buildings.length);
    pendingSavedBits = null;
  }
  if (pendingSavedRanges) {
    for (let i = 0; i + 1 < pendingSavedRanges.length; i += 2) {
      const a = Math.max(pendingSavedStart, pendingSavedRanges[i] | 0),
        e = Math.min(buildings.length - 1, pendingSavedRanges[i + 1] | 0);
      for (let id = a; id <= e; id++) {
        const b = buildings[id];
        if (b && !b.dead) {
          toggle(b, true);
          trackBreak(b, { fromSave: true });
        }
      }
    }
    pendingSavedRanges = null;
  }
  if (!showSim) displaySim(false, true);
  if ($('#info') && typeof PACK !== 'undefined')
    $('#info').textContent =
      '창원시 5개 구를 배경으로 만든 미니어처 게임입니다. 공개 지도에서 가져온 건물 ' +
      PACK.real.toLocaleString() +
      '개와 빈 구역에 배치한 가상 건물 ' +
      Math.max(0, buildings.length - PACK.real).toLocaleString() +
      '개를 사용합니다. 높이와 외관, 나무, 도로 폭, 지형은 게임에 맞게 추정하거나 단순화했습니다.';
  lastRankLv = getRankInfo().rank.lv;
  setCount();
  checkMissions(true);
  if (typeof updateMapStats === 'function' && $('#map')?.open) updateMapStats();
  mapDirty = shadowDirty = true;
}
function restoreSpecialMasks(data) {
  if (!data.bridgeMask && !data.propMask) return;
  replaySpecialDamage(() => {
    for (const kind of ['bridge', 'prop']) {
      const mask = kind === 'bridge' ? data.bridgeMask : data.propMask;
      const items = specialItems(kind);
      if (!mask || !items) continue;
      for (let i = 0; i < items.length; i++) {
        if (mask & (1 << i)) setSpecialDamage(kind, i, true, items[i].val);
      }
    }
  });
}
function restoreTourView(view, destination) {
  if (!view) return;
  const { x, z, dist, yaw, pitch } = view;
  if (![x, z, dist, yaw, pitch].every(Number.isFinite)) return;
  // updateCamera(0) applies the normal map and zoom bounds before rendering.
  Object.assign(destination, { x, z, dist, yaw, pitch });
}
function loadSavedState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem('changwon_smash_v3');
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return;
    const s = data.s || {},
      r = data.r || {};
    readDailyRecord(data.daily);
    if (data.tourView) restoreTourView(data.tourView, nav);
    if (data.treeDamage) resetAllTrees(data.treeDamage);
    if (typeof s.sfx === 'boolean') {
      sfx = s.sfx;
      fx.setSound(sfx);
    }
    if (typeof s.bgm === 'boolean') {
      bgm = s.bgm;
      if (fx?.setBgm) fx.setBgm(bgm);
    }
    if (typeof s.haptics === 'boolean') haptics = s.haptics;
    if (typeof s.tags === 'boolean') tags = s.tags;
    if (typeof s.shake === 'boolean') shake = s.shake;
    if (typeof s.pillHidden === 'boolean') {
      missionPillHidden = s.pillHidden;
      if ($('#missionPill')) $('#missionPill').hidden = missionPillHidden;
    }
    if (typeof s.weather === 'string' && typeof applyWeather === 'function') applyWeather(s.weather, true);
    else if (typeof s.night === 'boolean') {
      night = s.night;
      if (typeof setWeather === 'function') setWeather(night ? 'night' : 'day');
      else lighting();
    }
    if (typeof s.power === 'number') modifyPower(s.power, true);
    if (typeof s.toolIdx === 'number') selectTool(clamp(s.toolIdx, 0, tools.length - 1), true);
    if (typeof s.showSim === 'boolean' && !s.showSim) displaySim(false, true);
    if (typeof r.maxCombo === 'number') stats.maxCombo = r.maxCombo;
    if (typeof r.totalDamageBest === 'number') stats.totalDamageBest = r.totalDamageBest;
    if (typeof r.totalBrokenEver === 'number') stats.totalBrokenEver = r.totalBrokenEver;
    if (typeof r.gnuBroken === 'number') stats.gnuBroken = r.gnuBroken;
    if (typeof r.quakeBroken === 'number') stats.quakeBroken = r.quakeBroken;
    if (typeof r.moodBroken === 'number') stats.moodBroken = r.moodBroken;
    if (typeof r.maxMeteorHit === 'number') stats.maxMeteorHit = r.maxMeteorHit;
    if (typeof r.blackholeCasts === 'number') stats.blackholeCasts = r.blackholeCasts;
    if (typeof r.timeAttackBest === 'number') stats.timeAttackBest = r.timeAttackBest;
    if (typeof initFusionRecords === 'function') initFusionRecords();
    if (typeof r.kaijuCasts === 'number') stats.kaijuCasts = r.kaijuCasts;
    if (typeof r.ufoCasts === 'number') stats.ufoCasts = r.ufoCasts;
    if (typeof r.bridgeZonesMax === 'number') stats.bridgeZonesMax = r.bridgeZonesMax;
    if (typeof r.pylonsMax === 'number') stats.pylonsMax = r.pylonsMax;
    if (typeof r.ncParkBroken === 'number') stats.ncParkBroken = r.ncParkBroken;
    if (typeof r.squareBroken === 'number') stats.squareBroken = r.squareBroken;
    if (r.toolCounts && typeof r.toolCounts === 'object') {
      for (const k of Object.keys(stats.toolCounts))
        if (typeof r.toolCounts[k] === 'number') stats.toolCounts[k] = r.toolCounts[k];
    }
    if (Array.isArray(r.visitedStops)) r.visitedStops.forEach((v) => stats.visitedStops.add(v));
    if (Array.isArray(r.completedMissions))
      r.completedMissions.forEach((v) => stats.completedMissions.add(v));
    if (Array.isArray(r.named)) r.named.forEach((v) => stats.namedSet.add(v));
    pendingSavedStart = buildings.length;
    if (typeof data.bits === 'string' && data.bits.length) {
      const bytes = base64ToBytes(data.bits);
      applyBitsetRange(bytes, 0, buildings.length);
      if (buildings.length < bytes.length * 8) pendingSavedBits = bytes;
    } else if (Array.isArray(data.b)) {
      let hasBeyond = false;
      for (let i = 0; i + 1 < data.b.length; i += 2) {
        const rawA = Math.max(0, data.b[i] | 0),
          rawE = data.b[i + 1] | 0;
        if (rawE >= buildings.length) hasBeyond = true;
        const e = Math.min(buildings.length - 1, rawE);
        for (let id = rawA; id <= e; id++) {
          let b = buildings[id];
          if (b && !b.dead) {
            toggle(b, true);
            trackBreak(b, { fromSave: true });
          }
        }
      }
      if (hasBeyond) pendingSavedRanges = data.b.slice();
    }
    restoreSpecialMasks(data);
    bridgeAllCelebrated = currentBridgeBroken() >= 10;
    lastRankLv = getRankInfo().rank.lv;
    if (typeof syncOptions === 'function') syncOptions();
    setCount();
    checkMissions(true);
    mapDirty = shadowDirty = true;
  } catch {
  } finally {
    if (typeof initFusionRecords === 'function') initFusionRecords();
  }
}
