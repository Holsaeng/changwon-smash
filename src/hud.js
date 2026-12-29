const paths = {
  grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" fill="#ffda42"/>',
  target:
    '<circle cx="12" cy="12" r="9" fill="#ff7056"/><circle cx="12" cy="12" r="5" fill="white"/><path d="M12 12l9-9m-4 0v4h4"/>',
  star: '<path d="M12 2l3 6.5 7 .9-5.2 4.9 1.4 7L12 18l-6.2 3.3 1.4-7L2 9.4l7-.9z" fill="#ffda42"/>',
  link: '<path d="M10 13a4 4 0 0 0 6 0l4-4a4.2 4.2 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4.2 4.2 0 0 0 6 6l2-2"/>',
  layers: '<path fill="#86e4d1" d="M2 8l10-5 10 5-10 5z"/><path d="M2 12l10 5 10-5M2 16l10 5 10-5"/>',
  bridge: '<path d="M2 16h20M6 19V4m12 15V4M2 13l4-7q6 13 12 0l4 7" stroke="#2272b0"/>',
  pin: '<path fill="#ff6354" d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3" fill="white" stroke-width="1.7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 1 1 0 12h-3"/>',
  next: '<path d="m5 5 7 7-7 7m8-14 7 7-7 7"/>',
  sun: '<circle cx="12" cy="12" r="4.5" fill="#ffcf31"/><path d="M12 2.5v2.2M12 19.3v2.2M4.8 4.8l1.6 1.6m11.2 11.2 1.6 1.6M2.5 12h2.2m14.6 0h2.2M4.8 19.2l1.6-1.6m11.2-11.2 1.6-1.6"/>',
  sunset:
    '<path d="M3 17h18M6 20h12"/><path fill="#ff8f42" d="M6.5 17a5.5 5.5 0 0 1 11 0Z"/><path d="M12 5v3M6 9l2 2m10-2-2 2"/>',
  moon: '<path fill="#ffd966" d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z"/>',
  rain: '<path fill="#b7e2f8" d="M7 15h10a4 4 0 0 0 .5-7.9A5.5 5.5 0 0 0 6.8 8.2 3.6 3.6 0 0 0 7 15Z"/><path stroke="#2c84d6" d="M8 18l-1 3m5-3-1 3m5-3-1 3"/>',
  camera:
    '<path fill="#dce8f5" d="M4 8h3l1.5-2.5h7L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="14" r="3.6" fill="#ffda42"/>',
  trophy:
    '<path fill="#ffcf31" d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3m10-5h3v2a3 3 0 0 1-3 3m-5 3v4m-4 0h8"/>',
  volume: '<path d="M3 9h4l5-5v16l-5-5H3z" fill="currentColor"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3z" fill="currentColor"/><path d="m16 9 6 6m-6 0 6-6"/>',
  help: '<path stroke-width="3" d="M7 8a5 5 0 1 1 8 4l-3 2v1m0 4.5v.3"/>',
  x: '<path d="m5 5 14 14M5 19 19 5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  full: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  expand: '<path d="m3 21 7-7m-6 1v6h6m4-11 7-7h-6m6 0v6"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  crack:
    '<g stroke-width="1.8"><path d="M3 20V7l7-3 2 6-3 3 4 1-1 6ZM15 20l1-8-3-1 4-4 4 2v11Z" fill="#ff9263"/><path d="M2 21h20M6 10v1m0 4v1M17 3l1-2m2 4 2-1"/></g>',
  mouse:
    '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M5 11h14M12 2v9"/><path fill="currentColor" d="M6 10V8q1-5 6-5v7Z"/>',
  drag: '<path d="M2 12h20M12 2v20M5 9l-3 3 3 3m14-6 3 3-3 3M9 5l3-3 3 3M9 19l3 3 3-3"/>',
  uni: '<path fill="#6494fc" d="M5 11v7q7 5 14 0v-7Z"/><path fill="#8bb5ff" d="m1 9 11-6 11 6-11 5Z"/><path d="M22 10v7"/>',
  shop: '<path d="M4 10v11h16V10" fill="#ffdaa7"/><path fill="#ff7852" d="M2 10 5 4h14l3 6q-3 5-7 1-3 4-6 0-4 4-7-1Z"/><path d="M9 21v-5h6v5"/>',
  tree: '<path d="M12 14v8"/><path fill="#73d77b" d="M12 2a6 6 0 0 1 6 6c7 5 0 13-6 8-6 5-13-3-6-8q1-6 6-6Z"/>',
  train:
    '<rect x="4" y="3" width="16" height="15" rx="4" fill="#8cd7e8"/><path d="M4 11h16M8 15h.5m7 0h.5M9 18l-3 4m9-4 3 4"/>',
  ball: '<circle cx="12" cy="12" r="10" fill="#fff"/><path stroke="#dc5d46" d="M6 6q5 6 0 12M18 6q-5 6 0 12"/>',
  follow:
    '<rect x="3" y="6" width="13" height="12" rx="3" fill="#ffda42"/><path fill="#ff7c3a" d="m16 10 5-3v10l-5-3Z"/><circle cx="9.5" cy="12" r="2.2" fill="#182337" stroke="none"/>',
};
function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24">' + (paths[name] || paths.pin) + '</svg>';
}
const weatherModes = ['day', 'sunset', 'night', 'rain'];
const weatherLabels = { day: '낮', sunset: '노을', night: '야경', rain: '비' };
const weatherIcons = { day: 'sun', sunset: 'sunset', night: 'moon', rain: 'rain' };
const optionSyncers = [];
let lastStopIdx = 0,
  shareDataURL = '',
  shareCanvas = null,
  modesTab = 'missions';
const TOOL_LABELS = [
  ['smash', '✊ 부수기'],
  ['meteor', '☄️ 운석'],
  ['vortex', '🌪️ 소용돌이'],
  ['quake', '🌋 지진'],
  ['laser', '⚡ 레이저'],
  ['singularity', '🕳️ 블랙홀'],
  ['kaiju', '🦖 괴수'],
  ['ufo', '🛸 UFO'],
  ['bolt', '🌩️ 연쇄 번개'],
];
function syncFollowBtn() {
  const btn = $('#followBtn');
  if (!btn) return;
  const on = typeof followMode !== 'undefined' && !!followMode;
  btn.classList.toggle('on', on);
  if (btn.getAttribute('aria-pressed') !== String(on)) btn.setAttribute('aria-pressed', on);
}
function hideHint() {
  $('#hint').classList.add('hide');
}
function showHint() {
  $('#hint').innerHTML = matchMedia('(pointer:coarse)').matches
    ? '건물을 탭해 부수고 드래그해서 이동하세요'
    : '<span>' +
      icon('mouse') +
      '클릭 부수기</span><span>' +
      icon('drag') +
      '드래그 이동</span><span>' +
      icon('search') +
      '휠 확대·축소</span>';
  $('#hint').classList.remove('hide');
}
function updateWeatherBtn() {
  const btn = $('#weatherBtn');
  if (!btn) return;
  const w = currentWeather();
  btn.innerHTML = icon(weatherIcons[w] || 'sun');
  const label = '날씨·시간 변경 (' + (weatherLabels[w] || '낮') + ')';
  btn.title = label;
  btn.setAttribute('aria-label', label);
}
function applyWeather(mode, silent = false) {
  if (!weatherModes.includes(mode)) mode = 'day';
  if (typeof setWeather === 'function') setWeather(mode);
  else {
    if (typeof weather !== 'undefined') weather = mode;
    night = mode === 'night';
    lighting();
  }
  syncOptions();
  if (!silent) {
    shout('날씨  ·  ' + weatherLabels[mode]);
    saveState();
  }
}
function toggleOption(id, getVal, setVal) {
  let btn = $('#' + id),
    txt = btn.textContent;
  function sync() {
    let v = !!getVal();
    btn.textContent = txt + ' ' + (v ? '켬' : '끔');
    btn.classList.toggle('on', v);
    btn.setAttribute('aria-pressed', v);
  }
  btn.onclick = () => {
    setVal(!getVal());
    sync();
    saveState();
  };
  optionSyncers.push(sync);
  sync();
}
function syncOptions() {
  syncViewControls();
  for (let fn of optionSyncers) fn();
  if ($('#sound')) {
    $('#sound').innerHTML = icon(sfx ? 'volume' : 'mute');
    $('#sound').setAttribute('aria-pressed', sfx);
  }
  updateWeatherBtn();
  updateUndoBtn();
  syncFollowBtn();
}
function updateMissionUI() {
  const { rank, pct } = getRankInfo();
  $('#level strong').textContent = 'Lv.' + rank.lv;
  $('#level i').style.width = pct + '%';
  const done = stats.completedMissions.size;
  if ($('#modeBadge')) $('#modeBadge').textContent = done + '/' + MISSIONS.length;
  const pill = $('#missionPill'),
    txt = $('#missionText');
  if (pill && txt) {
    const next = MISSIONS.find((m) => !stats.completedMissions.has(m.id));
    if (next) {
      pill.classList.remove('done');
      pill.style.setProperty('--done', clamp((next.val() / next.target) * 100, 0, 100) + '%');
      txt.textContent =
        next.title +
        '  ·  ' +
        Math.min(next.val(), next.target).toLocaleString('ko-KR') +
        '/' +
        next.target.toLocaleString('ko-KR');
    } else {
      pill.classList.add('done');
      pill.style.setProperty('--done', '100%');
      txt.textContent = '🏆 창원 정복 미션 올클리어! (' + MISSIONS.length + '/' + MISSIONS.length + ')';
    }
  }
  if ($('#modes')?.open) renderModes();
}
function renderRankCard() {
  if (typeof getRankInfo !== 'function') return;
  const { rank, next, total, pct } = getRankInfo();
  if ($('#rankBadge')) $('#rankBadge').textContent = rank.icon + ' Lv.' + rank.lv;
  if ($('#rankTitle')) $('#rankTitle').textContent = rank.title;
  if ($('#rankNext'))
    $('#rankNext').textContent = next
      ? '다음 랭크(' +
        next.title +
        ')까지 ' +
        Math.max(0, next.minBroken - total).toLocaleString('ko-KR') +
        '동'
      : '최고 랭크 달성! 누적 ' + total.toLocaleString('ko-KR') + '동';
  if ($('#rankBar')) $('#rankBar').style.width = pct.toFixed(1) + '%';
}
function setModesTab(tab) {
  modesTab = tab === 'report' ? 'report' : 'missions';
  const isRep = modesTab === 'report';
  if ($('#tabMissions')) {
    $('#tabMissions').classList.toggle('on', !isRep);
    $('#tabMissions').setAttribute('aria-selected', !isRep);
  }
  if ($('#tabReport')) {
    $('#tabReport').classList.toggle('on', isRep);
    $('#tabReport').setAttribute('aria-selected', isRep);
  }
  if ($('#panelMissions')) $('#panelMissions').hidden = isRep;
  if ($('#panelReport')) $('#panelReport').hidden = !isRep;
  if (isRep) renderReport();
}
function renderReport() {
  renderRankCard();
  const guBox = $('#reportGu');
  if (guBox) {
    guBox.replaceChildren();
    districts.forEach(([name], i) => {
      const { tot, brk, pct } = districtProgress(i);
      const row = document.createElement('div');
      row.className = 'rep-bar-row';
      row.innerHTML =
        '<div class="rep-bar-head"><span>' +
        name +
        '</span><span>' +
        brk.toLocaleString('ko-KR') +
        ' / ' +
        tot.toLocaleString('ko-KR') +
        '동 (' +
        (pct >= 10 ? pct.toFixed(1) : pct.toFixed(2)) +
        '%)</span></div><div class="rep-bar-track"><i style="width:' +
        clamp(pct, 0, 100).toFixed(2) +
        '%"></i></div>';
      guBox.append(row);
    });
  }
  const spBox = $('#reportSpecial');
  if (spBox) {
    const bTot =
      typeof machangBridge !== 'undefined' && machangBridge?.zones ? machangBridge.zones.length : 10;
    const bCur = typeof currentBridgeBroken === 'function' ? currentBridgeBroken() : 0;
    const lTot =
      typeof landmarkProps !== 'undefined' && landmarkProps?.items ? landmarkProps.items.length : 10;
    const lCur =
      typeof landmarkProps !== 'undefined' && landmarkProps?.brokenCount ? landmarkProps.brokenCount() : 0;
    spBox.innerHTML =
      '<div class="rep-sp-card' +
      (bCur >= bTot ? ' done' : '') +
      '"><span>마창대교 구간</span><b>' +
      bCur +
      ' / ' +
      bTot +
      ' 구간</b></div><div class="rep-sp-card' +
      (lCur >= lTot ? ' done' : '') +
      '"><span>창원 3D 랜드마크</span><b>' +
      lCur +
      ' / ' +
      lTot +
      ' 곳</b></div>';
  }
  const gBox = $('#reportGrid');
  if (gBox) {
    const rows = [
      ['최고 콤보', Math.max(combo, stats.maxCombo).toLocaleString('ko-KR') + ' 콤보'],
      ['누적 파괴 건물', Math.max(broken.size, stats.totalBrokenEver).toLocaleString('ko-KR') + '동'],
      ['누적 최고 피해액', formatDamage(Math.max(totalDamage, stats.totalDamageBest))],
      ['타임어택 최고점', stats.timeAttackBest.toLocaleString('ko-KR') + '점'],
      ['조합 도입 전 최고점', fusionRecords.legacyBest.toLocaleString('ko-KR') + '점'],
      ['발견한 조합', fusionRecords.found.length + ' / ' + Object.keys(FUSIONS).length],
      ['방문 명소', stats.visitedStops.size + ' / ' + stops.length],
      ['완료 미션', stats.completedMissions.size + ' / ' + MISSIONS.length],
    ];
    gBox.innerHTML = rows.map(([k, v]) => '<div><span>' + k + '</span><b>' + v + '</b></div>').join('');
  }
  const tBox = $('#reportTools');
  if (tBox) {
    const tc = stats.toolCounts || {};
    tBox.innerHTML = TOOL_LABELS.map(
      ([k, label]) =>
        '<div class="rep-tool"><span>' +
        label +
        '</span><b>' +
        (tc[k] || 0).toLocaleString('ko-KR') +
        '</b></div>',
    ).join('');
  }
}
function renderModes() {
  renderFusionBook();
  renderDaily();
  renderRankCard();
  $('#taBestLabel').textContent = '최고 기록 ' + stats.timeAttackBest.toLocaleString('ko-KR') + '점';
  $('#missionCount').textContent = stats.completedMissions.size + ' / ' + MISSIONS.length + ' 완료';
  const box = $('#missionList');
  box.replaceChildren();
  for (let m of MISSIONS) {
    const done = stats.completedMissions.has(m.id),
      cur = done ? m.target : Math.min(m.val(), m.target);
    const pct = clamp((cur / m.target) * 100, 0, 100);
    const el = document.createElement('div');
    el.className = 'm-item' + (done ? ' done' : '');
    el.innerHTML =
      '<div class="m-top"><span>' +
      (done ? '✅ ' : '🎯 ') +
      m.title +
      '</span><span>' +
      (done ? '완료!' : cur.toLocaleString('ko-KR') + ' / ' + m.target.toLocaleString('ko-KR')) +
      '</span></div><div class="m-bar"><i style="width:' +
      pct.toFixed(1) +
      '%"></i></div>';
    box.append(el);
  }
  if (modesTab === 'report') renderReport();
}
function openModes(tab = 'missions') {
  setModesTab(tab);
  renderModes();
  $('#modes').showModal();
  $('#modes').scrollTop = 0;
}
function showTimeAttackResult(score, isNew) {
  $('#taNewBadge').hidden = !isNew;
  $('#taFinalScore').textContent = score.toLocaleString('ko-KR');
  $('#taFinalPlace').textContent = '📍 ' + timeAttack.place;
  $('#taFinalBroken').textContent = timeAttack.broken.toLocaleString('ko-KR') + '동';
  $('#taFinalCombo').textContent = timeAttack.maxCombo.toLocaleString('ko-KR') + '콤보';
  $('#taFinalDmg').textContent = formatDamage(timeAttack.damage);
  $('#taFinalBest').textContent = stats.timeAttackBest.toLocaleString('ko-KR') + '점';
  $('#taResult').showModal();
}
function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
let shareText = '';
function openSnapshot(round = null) {
  const place = round?.place ?? zone(cam.x, cam.z).name,
    wLabel = weatherLabels[currentWeather()] || '낮';
  const count = (round?.broken ?? visibleBrokenCount()).toLocaleString('ko-KR');
  const damage = formatDamage(round?.damage ?? visibleDamage());
  const peak = (round?.maxCombo ?? Math.max(combo, stats.maxCombo)).toLocaleString('ko-KR');
  const mode = round?.daily
    ? '오늘의 도전 · ' + round.daily.label
    : round
      ? '60초 타임어택'
      : '미니어처 도시 놀이터';
  shareText =
    '창원 부수기 · ' +
    place +
    ' · ' +
    mode +
    ' · ' +
    count +
    '동' +
    (round ? ' · ' + round.score.toLocaleString('ko-KR') + '점' : '');
  let rawUrl = '';
  try {
    if (typeof captureCanvasDataURL === 'function') rawUrl = captureCanvasDataURL();
    else {
      renderer.render(scene, camera);
      rawUrl = world.toDataURL('image/png');
    }
  } catch {}
  if (!rawUrl) {
    shout('화면을 캡처하지 못했어요');
    return;
  }
  const img = new Image();
  img.onload = () => {
    const Wc = 1200,
      Hc = 720,
      c = canvas(Wc, Hc),
      g = c.getContext('2d');
    g.fillStyle = '#fffef7';
    g.fillRect(0, 0, Wc, Hc);
    g.lineWidth = 10;
    g.strokeStyle = '#182337';
    g.strokeRect(5, 5, Wc - 10, Hc - 10);
    const fx0 = 26,
      fy0 = 26,
      fw = Wc - 52,
      fh = 564;
    g.save();
    roundRectPath(g, fx0, fy0, fw, fh, 22);
    g.clip();
    const sRatio = img.width / img.height,
      dRatio = fw / fh;
    let sx = 0,
      sy = 0,
      sw = img.width,
      sh = img.height;
    if (sRatio > dRatio) {
      sw = img.height * dRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / dRatio;
      sy = (img.height - sh) / 2;
    }
    g.drawImage(img, sx, sy, sw, sh, fx0, fy0, fw, fh);
    g.restore();
    g.save();
    roundRectPath(g, fx0, fy0, fw, fh, 22);
    g.lineWidth = 6;
    g.strokeStyle = '#182337';
    g.stroke();
    g.restore();
    g.save();
    g.font = '900 44px Black,Pretendard,"Malgun Gothic",sans-serif';
    g.lineJoin = 'round';
    g.lineWidth = 12;
    g.strokeStyle = '#182337';
    g.strokeText('창원 부수기', 52, 88);
    g.fillStyle = '#ffffff';
    g.fillText('창원 ', 52, 88);
    const cw = g.measureText('창원 ').width;
    g.fillStyle = '#ffda42';
    g.fillText('부수기', 52 + cw - 4, 88);
    g.restore();
    if (typeof getRankInfo === 'function') {
      const { rank } = getRankInfo();
      const rText = rank.icon + ' Lv.' + rank.lv + ' ' + rank.title;
      g.save();
      g.font = '900 20px Pretendard,"Malgun Gothic",sans-serif';
      const rw = g.measureText(rText).width + 30;
      roundRectPath(g, 50, 104, rw, 38, 19);
      g.fillStyle = '#182337';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#ffda42';
      g.stroke();
      g.fillStyle = '#ffda42';
      g.textBaseline = 'middle';
      g.fillText(rText, 65, 123);
      g.restore();
    }
    const badgeText = '📍 ' + place + '  ·  ' + wLabel;
    g.save();
    g.font = '800 22px Pretendard,"Malgun Gothic",sans-serif';
    const bw = g.measureText(badgeText).width + 36;
    roundRectPath(g, Wc - 26 - bw - 18, 46, bw, 46, 23);
    g.fillStyle = '#fffef7';
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#182337';
    g.stroke();
    g.fillStyle = '#182337';
    g.textBaseline = 'middle';
    g.fillText(badgeText, Wc - 26 - bw, 69);
    g.restore();
    const items = [
      ['파괴한 건물', count + '동', '#ff5238'],
      round
        ? ['도전 점수', round.score.toLocaleString('ko-KR') + '점', '#d75211']
        : ['추정 피해액', damage, '#d75211'],
      ['최대 콤보', peak + ' 콤보', '#182337'],
    ];
    let bx = 30;
    for (let [k, v, col] of items) {
      g.save();
      roundRectPath(g, bx, 612, 256, 80, 16);
      g.fillStyle = '#fff8db';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#182337';
      g.stroke();
      g.fillStyle = '#506078';
      g.font = '700 17px Pretendard,"Malgun Gothic",sans-serif';
      g.fillText(k, bx + 16, 640);
      g.fillStyle = col;
      g.font = '900 28px Pretendard,"Malgun Gothic",sans-serif';
      g.fillText(v, bx + 16, 676);
      g.restore();
      bx += 270;
    }
    const now = new Date(),
      pad = (n) => String(n).padStart(2, '0');
    const stamp =
      now.getFullYear() +
      '.' +
      pad(now.getMonth() + 1) +
      '.' +
      pad(now.getDate()) +
      ' ' +
      pad(now.getHours()) +
      ':' +
      pad(now.getMinutes());
    g.save();
    g.textAlign = 'right';
    g.fillStyle = '#182337';
    g.font = '900 22px Pretendard,"Malgun Gothic",sans-serif';
    g.fillText(mode, Wc - 34, 648, 315);
    g.fillStyle = '#55657d';
    g.font = '700 18px Pretendard,"Malgun Gothic",sans-serif';
    g.fillText(stamp, Wc - 34, 678);
    g.restore();
    const framed = c.toDataURL('image/png');
    let raw, trophy, trophyUrl;
    const reward = $('#photoTour');
    reward.hidden = tourTotal() < 15;
    function displayPhoto(clean, special = false) {
      if (special && !trophy) {
        trophy = canvas(Wc, Hc);
        const t = trophy.getContext('2d');
        t.drawImage(c, 0, 0);
        const gold = t.createLinearGradient(0, 0, Wc, Hc);
        for (const [i, color] of ['#db912c', '#fff4ae', '#f9b837', '#fff3a3', '#d78d27'].entries())
          gold.addColorStop(i / 4, color);
        t.lineWidth = 12;
        t.strokeStyle = gold;
        t.strokeRect(12, 12, Wc - 24, Hc - 24);
        roundRectPath(t, 410, 540, 380, 56, 28);
        t.fillStyle = '#182337';
        t.fill();
        t.lineWidth = 5;
        t.stroke();
        t.fillStyle = gold;
        t.textAlign = 'center';
        t.font = '900 24px Pretendard,sans-serif';
        t.fillText('★  창원 5개 구 완주  ·  15/15  ★', 600, 577);
        trophyUrl = trophy.toDataURL('image/png');
      }
      if (clean && !raw) {
        raw = canvas(img.width, img.height);
        raw.getContext('2d').drawImage(img, 0, 0);
      }
      shareCanvas = special ? trophy : clean ? raw : c;
      shareDataURL = special ? trophyUrl : clean ? rawUrl : framed;
      $('#shareImg').src = shareDataURL;
      for (const btn of $$('#photoType button')) {
        const on = btn.id === (special ? 'photoTour' : clean ? 'photoClean' : 'photoCard');
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', on);
      }
    }
    $('#photoCard').onclick = () => displayPhoto(false);
    $('#photoClean').onclick = () => displayPhoto(true);
    reward.onclick = () => displayPhoto(false, true);
    displayPhoto(false);
    $('#nativeShare').hidden = !navigator.share;
    $('#share').showModal();
  };
  img.src = rawUrl;
}
function expandToolTray(expand) {
  $('#dock').classList.toggle('expanded', expand);
  $('#expandTools').setAttribute('aria-expanded', expand);
  const title = expand ? '도구 접기' : '전체 도구 펼치기';
  $('#expandTools').setAttribute('aria-label', title);
  $('#expandTools').title = title;
  const card = $('.tool.selected'),
    tray = $('#tools');
  if (!expand && card && tray.clientWidth) {
    const left = card.getBoundingClientRect().left - tray.getBoundingClientRect().left;
    if (left < 6 || left + card.clientWidth > tray.clientWidth - 6)
      tray.scrollLeft += left - (tray.clientWidth - card.clientWidth) / 2;
  }
}
function initHUD() {
  initViews();
  $$('[data-icon]').forEach((e) => (e.innerHTML = icon(e.dataset.icon)));
  $$('button[title]').forEach((e) => e.setAttribute('aria-label', e.title));
  $$('button.close').forEach((e) => (e.onclick = () => e.closest('dialog').close()));
  $$('dialog').forEach((e) =>
    e.addEventListener('click', (ev) => {
      if (ev.target === e) {
        let r = e.getBoundingClientRect();
        if (ev.clientX < r.left || ev.clientY < r.top || ev.clientX > r.right || ev.clientY > r.bottom)
          e.close();
      }
    }),
  );
  $$('.tool').forEach((e, i) => {
    e.onclick = () => {
      fx.unlock();
      selectTool(i);
    };
  });
  $('#expandTools').onclick = () => expandToolTray(!$('#dock').classList.contains('expanded'));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') expandToolTray(false);
  });
  $('#quickUndo').onclick = () => undo();
  $('#weatherBtn').onclick = () => {
    let i = weatherModes.indexOf(currentWeather());
    applyWeather(weatherModes[(i + 1) % weatherModes.length]);
  };
  $('#snapBtn').onclick = () => openSnapshot();
  $('#scorecard').onclick = () => openModes('report');
  $('#modeBtn').onclick = $('#missionOpen').onclick = () => openModes();
  $('#missionHide').onclick = () => {
    missionPillHidden = true;
    $('#missionPill').hidden = true;
    saveState();
  };
  $('#showHud').onclick = () => toggleHud(false);
  $('#nextStop').onclick = () => {
    let best = lastStopIdx,
      bestD = Infinity;
    stops.forEach((s, i) => {
      let d = Math.hypot(cam.x - s.x, cam.z - s.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    lastStopIdx = (best + 1) % stops.length;
    goTo(stops[lastStopIdx]);
  };
  $('#sound').onclick = () => {
    sfx = !sfx;
    fx.setSound(sfx);
    if (sfx) fx.unlock();
    syncOptions();
    saveState();
    shout(sfx ? '효과음 켜짐' : '효과음 꺼짐');
  };
  $('#reset').onclick = () => $('#restart').showModal();
  $('#really').onclick = () => {
    resetCity();
    $('#restart').close();
  };
  $('#resetArea').onclick = () => {
    resetArea(600);
    $('#restart').close();
  };
  $('#help').onclick = () => {
    updateUndoBtn();
    syncOptions();
    $('#settings').showModal();
  };
  $('#undo').onclick = () => {
    $('#settings').close();
    undo();
  };
  toggleOption(
    'pill',
    () => !missionPillHidden,
    (v) => {
      missionPillHidden = !v;
      $('#missionPill').hidden = !v;
    },
  );
  toggleOption(
    'shake',
    () => shake,
    (v) => {
      shake = v;
    },
  );
  toggleOption(
    'tags',
    () => tags,
    (v) => {
      tags = v;
    },
  );
  toggleOption(
    'sim',
    () => showSim,
    (v) => displaySim(v),
  );
  toggleOption(
    'slow',
    () => slow,
    (v) => {
      slow = v;
    },
  );
  toggleOption(
    'rotate',
    () => rotating,
    (v) => {
      rotating = v;
    },
  );
  if ($('#bgm'))
    toggleOption(
      'bgm',
      () => bgm,
      (v) => {
        bgm = v;
        if (v) {
          if (fx?.unlock) fx.unlock();
          bgmStarted = true;
        }
        if (fx?.setBgm) fx.setBgm(bgm);
      },
    );
  if ($('#haptic'))
    toggleOption(
      'haptic',
      () => haptics,
      (v) => {
        haptics = v;
        if (v && typeof navigator !== 'undefined' && navigator.vibrate)
          try {
            navigator.vibrate(25);
          } catch {}
      },
    );
  if ($('#tabMissions')) $('#tabMissions').onclick = () => setModesTab('missions');
  if ($('#tabReport')) $('#tabReport').onclick = () => setModesTab('report');
  if ($('#followBtn'))
    $('#followBtn').onclick = () => {
      if (typeof setFollowMode === 'function') {
        const next = !(typeof followMode !== 'undefined' && followMode);
        setFollowMode(next);
        syncFollowBtn();
        shout(next ? '🎥 따라가기 카메라 켜짐 (괴수·UFO·KTX 추적)' : '따라가기 카메라 꺼짐');
      } else shout('추적할 대상이 없어요');
    };
  $$('#size .options button').forEach((el, i) => (el.onclick = () => modifyPower(i)));
  $$('#dockSize [data-p]').forEach((el, i) => (el.onclick = () => modifyPower(i)));
  const sel = $('#taLoc');
  if (sel) {
    sel.innerHTML =
      '<option value="-1">현재 위치</option>' +
      stops.map((s, i) => '<option value="' + i + '">' + s.name + ' (' + s.gu + ')</option>').join('');
  }
  $('#startTA').onclick = () => startTimeAttack(Number($('#taLoc').value));
  $('#taStop').onclick = () => stopTimeAttack(true);
  $('#taRetry').onclick = retryChallenge;
  $('#taSnap').onclick = () => {
    $('#taResult').close();
    openSnapshot({ ...timeAttack, score: timeAttackScore() });
  };
  $('#dlSnap').onclick = () => {
    if (!shareDataURL) return;
    const a = document.createElement('a'),
      d = new Date(),
      pad = (n) => String(n).padStart(2, '0');
    a.href = shareDataURL;
    a.download =
      'changwon-smash-' +
      d.getFullYear() +
      pad(d.getMonth() + 1) +
      pad(d.getDate()) +
      '-' +
      pad(d.getHours()) +
      pad(d.getMinutes()) +
      '.png';
    a.click();
    shout('인증샷을 저장했어요!');
  };
  $('#copySnap').onclick = async () => {
    if (!shareCanvas) return;
    try {
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw 0;
      const blob = await new Promise((res) => shareCanvas.toBlob(res, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      shout('클립보드에 이미지를 복사했어요!');
    } catch {
      shout('이 브라우저에서는 이미지 복사를 지원하지 않아요. PNG 다운로드를 이용해 주세요.');
    }
  };
  $('#nativeShare').onclick = async () => {
    if (!navigator.share || !shareCanvas) return;
    try {
      const text = shareText;
      const blob = await new Promise((res) => shareCanvas.toBlob(res, 'image/png'));
      const file = new File([blob], 'changwon-smash.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] }))
        await navigator.share({ title: '창원 부수기', text, files: [file] });
      else await navigator.share({ title: '창원 부수기', text });
    } catch {}
  };
  $('#credits').textContent = PACK.credits;
  $('#info').textContent =
    '창원시 5개 구를 배경으로 만든 미니어처 게임입니다. 공개 지도에서 가져온 건물 ' +
    PACK.real.toLocaleString() +
    '개와 빈 구역에 배치한 가상 건물 ' +
    (buildings.length - PACK.real).toLocaleString() +
    '개를 사용합니다. 높이와 외관, 나무, 도로 폭, 지형은 게임에 맞게 추정하거나 단순화했습니다.';
  $('#plus').onclick = () => zoom(0.74);
  $('#minus').onclick = () => zoom(1.35);
  $('#compass').onclick = () => {
    nav.yaw = tau * Math.round(nav.yaw / tau);
    nav.pitch = 0.95;
  };
  $('#full').onclick = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      shout('이 브라우저에서는 전체 화면을 지원하지 않아요');
    }
  };
  $('#where').onclick = $('#mapbtn').onclick = openMap;
  $('#filter').oninput = searchList;
  $('#filter').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      $('#results button')?.click();
    }
  };
  $('#overview').onclick = (e) => {
    let r = $('#overview').getBoundingClientRect(),
      cx = e.clientX - r.left,
      cy = e.clientY - r.top;
    let best = null,
      bestD = 14;
    for (let pt of stops) {
      let sx = r.width * 0.5 + (pt.x - mapX) / mapScale,
        sy = r.height * 0.5 + (pt.z - mapZ) / mapScale;
      let d = Math.hypot(cx - sx, cy - sy);
      if (d < bestD) {
        bestD = d;
        best = pt;
      }
    }
    if (best) {
      goTo(best);
      return;
    }
    let x = mapX + (cx - r.width * 0.5) * mapScale,
      z = mapZ + (cy - r.height * 0.5) * mapScale;
    goTo({ x, z, dist: 1070, yaw: cam.yaw });
  };
  selectTool(0, true);
  modifyPower(1, true);
  syncOptions();
  setCount();
  updateMissionUI();
}
let mapDirty = true,
  lastMini = -2,
  lastX = Infinity,
  lastZ = Infinity,
  lastYaw = -1,
  lastDist = -1;
function adjustHUD() {
  $('#compass svg').style.transform = 'rotate(' + cam.yaw + 'rad)';
  syncFollowBtn();
  if (clock - lastMini < 0.12) return;
  if (
    mapDirty ||
    Math.abs(lastDist - cam.dist) > 1 ||
    Math.hypot(lastX - cam.x, lastZ - cam.z) > 1 ||
    Math.abs(cam.yaw - lastYaw) > 0.02
  ) {
    lastMini = clock;
    lastDist = cam.dist;
    lastX = cam.x;
    lastZ = cam.z;
    lastYaw = cam.yaw;
    const zInfo = zone(cam.x, cam.z);
    if ($('#place').textContent !== zInfo.name) $('#place').textContent = zInfo.name;
    if (stops.some((s) => s.name === zInfo.name) && !stats.visitedStops.has(zInfo.name)) {
      stats.visitedStops.add(zInfo.name);
      checkMissions();
      saveState();
    }
    drawMini();
    mapDirty = false;
  }
}
// Reuse terrain and road paths across damage updates at the same viewpoint.
let miniBase, miniX, miniZ, miniRadius;
function drawMiniBase(g, x, z, r) {
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#b6d987';
  g.fillRect(0, 0, 400, 300);
  g.translate(200, 150);
  g.scale(200 / r, 200 / r);
  g.translate(-x, -z);
  const step = r / 26;
  for (let i = -26; i <= 26; i++)
    for (let j = -20; j <= 20; j++) {
      const u = x + i * step,
        v = z + j * step;
      g.fillStyle = biome[land(u, v)] || '#b6d987';
      g.fillRect(u, v, step + step * 0.2, step + step * 0.2);
    }
  let rs = new Set(),
    as = new Set();
  between(x - r, z - r, x + r, z + r, (t) => {
    t.rs.forEach((e) => rs.add(e));
    t.as.forEach((e) => as.add(e));
  });
  for (const [k, , p] of as) {
    if (areaFill[k]) {
      trace(g, p, true);
      g.fillStyle = areaFill[k];
      g.fill();
    }
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let [k, p] of rs)
    if ((roadW[k] || 6) >= 6)
      line(g, p, r * (roadW[k] >= 9 ? 0.015 : 0.006), waterWay(k) ? '#56bee0' : '#fffcef');
  g.restore();
}
function drawMini() {
  const canvas = $('#mini');
  const g = canvas.getContext('2d');
  const x = cam.x,
    z = cam.z,
    r = clamp(cam.dist * 1.46, 530, 2590);
  if (!miniBase) {
    miniBase = document.createElement('canvas');
    miniBase.width = canvas.width;
    miniBase.height = canvas.height;
  }
  if (miniX !== x || miniZ !== z || miniRadius !== r) {
    drawMiniBase(miniBase.getContext('2d'), x, z, r);
    miniX = x;
    miniZ = z;
    miniRadius = r;
  }
  g.drawImage(miniBase, 0, 0);
  g.save();
  g.translate(200, 150);
  g.scale(200 / r, 200 / r);
  g.translate(-x, -z);
  g.fillStyle = '#e95032';
  if (broken.size)
    nearby(x, z, r, (b) => {
      if (b.dead) g.fillRect(b.x, b.z, r * 0.025, r * 0.025);
    });
  g.restore();
  g.save();
  g.translate(200, 150);
  g.rotate(-cam.yaw);
  g.fillStyle = '#ff5548';
  g.lineWidth = 8;
  g.strokeStyle = '#fff';
  g.lineJoin = 'round';
  trace(g, [0, -31, -19, 19, 0, 10, 19, 19], true);
  g.stroke();
  g.fill();
  g.restore();
}
let labels = [];
function initLabels() {
  let list = [stops[0], stops[1], ...stops.slice(3), stops[2]];
  const seen = new Set(list.map((a) => a.name));
  for (let name of [
    '중앙도서관',
    '본관',
    '디자인관',
    '한마미래관',
    '제1공학관',
    '산학협력관',
    '경남대학교박물관',
  ]) {
    let b = buildings.find(
      (a) => a.name === name && Math.abs(a.x + 4200) < 300 && Math.abs(a.z - 2100) < 650,
    );
    if (b) {
      list.push({ name, b, x: b.x, z: b.z, icon: 'uni' });
      seen.add(name);
    }
  }
  const hubs = [
    { x: 8500, z: -4820, r: 750, icon: 'uni', max: 4 },
    { x: 7479, z: -2930, r: 850, icon: 'shop', max: 5 },
    { x: -2088, z: -4015, r: 700, icon: 'train', max: 4 },
    { x: 10037, z: 7414, r: 750, icon: 'uni', max: 4 },
  ];
  for (let hub of hubs) {
    let cands = [];
    nearby(hub.x, hub.z, hub.r, (b) => {
      if (b.name && !seen.has(b.name) && Math.hypot(b.x - hub.x, b.z - hub.z) <= hub.r) cands.push(b);
    });
    cands.sort((a, b) => (b.val || 0) * 2 + (b.h || 0) - ((a.val || 0) * 2 + (a.h || 0)));
    let picked = [];
    for (let b of cands) {
      if (seen.has(b.name)) continue;
      if (picked.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < 95)) continue;
      picked.push(b);
      seen.add(b.name);
      list.push({ name: b.name, b, x: b.x, z: b.z, icon: hub.icon });
      if (picked.length >= hub.max) break;
    }
  }
  for (let place of list) {
    let node = document.createElement('div');
    node.className = 'tag';
    node.innerHTML = icon(place.icon);
    node.append(place.name);
    $('#markers').append(node);
    node.style.display = 'none';
    node.addEventListener('pointerdown', (e) => e.stopPropagation());
    node.onclick = (e) => {
      e.stopPropagation();
      goTo({
        name: place.name,
        x: place.x,
        z: place.z,
        dist: place.b ? 320 : place.dist || 440,
        yaw: place.yaw ?? cam.yaw,
        pitch: place.pitch ?? cam.pitch,
      });
    };
    let x = place.x,
      z = place.z,
      y = surface(x, z);
    if (place === stops[0]) {
      x = -4158;
      z = 2126;
      y = surface(x, z) + 29;
    }
    labels.push({ node, place, x, z, y });
  }
}
function showLabels() {
  const placed = [],
    w = W(),
    h = H();
  const mx = Math.min(66, w * 0.08),
    topM = Math.min(120, h * 0.17),
    botM = Math.min(104, h * 0.14);
  const brandW = Math.min(285, w * 0.34),
    brandH = Math.min(220, h * 0.29),
    dockW = Math.min(390, w * 0.46),
    dockH = Math.min(185, h * 0.26);
  for (let { place, node, x, z, y } of labels) {
    let b = place.b,
      dist = Math.hypot(cam.x - x, cam.z - z),
      pin = place === stops[0];
    if (
      !tags ||
      dist > cam.dist * 1.2 ||
      (b && (cam.dist > 495 || b.dead)) ||
      (pin && cam.dist <= 495) ||
      (place === stops[2] && cam.dist > 720)
    ) {
      node.style.display = 'none';
      continue;
    }
    let p = project(x, b ? styleBuilding(b).y + b.h : y + 3, z);
    if (
      p.clip ||
      p.x < mx ||
      p.x > w - mx ||
      p.y < topM ||
      p.y > h - botM ||
      (p.x < brandW && p.y < brandH) ||
      (Math.abs(p.x - w / 2) < dockW && p.y > h - dockH) ||
      placed.some((a) => Math.abs(p.x - a.x) < 118 && Math.abs(p.y - a.y) < 48)
    ) {
      node.style.display = 'none';
      continue;
    }
    placed.push(p);
    node.style.display = 'flex';
    node.style.transform =
      'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y - 18) + 'px) translate(-50%,-100%)';
  }
}
let mapX = -340,
  mapZ = -1460,
  mapScale = 1;
function districtProgress(i) {
  const tot = typeof guTotals !== 'undefined' ? (showSim ? guTotals[i] : guRealTotals[i]) : 0;
  const brk = typeof guBroken !== 'undefined' ? (showSim ? guBroken[i] : guRealBroken[i]) : 0;
  return { tot: tot || 0, brk: brk || 0, pct: tot ? (brk / tot) * 100 : 0 };
}
function updateMapStats() {
  const totalAll = showSim ? buildings.length : PACK.real,
    brkAll = visibleBrokenCount();
  const pctAll = totalAll ? (brkAll / totalAll) * 100 : 0;
  if ($('#cityPct'))
    $('#cityPct').textContent =
      '창원시 정복률 ' + (pctAll >= 10 ? pctAll.toFixed(1) : pctAll.toFixed(2)) + '%';
  if ($('#cityCounts'))
    $('#cityCounts').textContent =
      brkAll.toLocaleString('ko-KR') + ' / ' + totalAll.toLocaleString('ko-KR') + '동';
  if ($('#cityBar')) $('#cityBar').style.width = clamp(pctAll, 0, 100).toFixed(2) + '%';
  const chips = $('#guChips');
  if (chips) {
    chips.replaceChildren();
    districts.forEach(([name, x, z], i) => {
      const { pct } = districtProgress(i);
      const btn = document.createElement('button');
      btn.className = 'gu-chip';
      btn.innerHTML =
        name.replace(/구$/, '') + ' <b>' + (pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)) + '%</b>';
      btn.onclick = () => goTo({ name, x, z, dist: 1150, yaw: cam.yaw });
      chips.append(btn);
    });
  }
}
function drawAtlas() {
  const c = $('#atlas'),
    w = c.clientWidth,
    h = c.clientHeight;
  c.width = w * 2;
  c.height = h * 2;
  const g = c.getContext('2d');
  mapScale = Math.max(47500 / w, 43000 / h);
  if (!mainAtlas) {
    const m = meta;
    mainAtlas = canvas(m.width, m.height);
    let bg = mainAtlas.getContext('2d'),
      im = bg.createImageData(m.width, m.height),
      data = im.data;
    for (let k = 0; k < heights.length; k++) {
      let d = clamp(
        ((heights[k - 1] || 0) + (heights[k - m.width] || 0) - 2 * heights[k]) * 0.012 + 0.96,
        0.68,
        1.14,
      );
      let val = parseInt((biome[cover[k]] || '#9acf75').slice(1), 16);
      data[k * 4] = (val >> 16) * d;
      data[k * 4 + 1] = ((val >> 8) & 255) * d;
      data[k * 4 + 2] = (val & 255) * d;
      data[k * 4 + 3] = 255;
    }
    bg.putImageData(im, 0, 0);
    bg.setTransform(m.sx, 0, 0, m.sz, -m.x0 * m.sx, -m.z0 * m.sz);
    for (let [k, p] of roads) if (roadW[k] >= 10 && !waterWay(k)) line(bg, p, 45, '#fff6d0');
    for (let [n, polys] of Object.entries(PACK.district))
      if (n !== '창원시') for (let p of polys) line(bg, p, 65, '#334c5c83', [100, 145]);
    for (let p of PACK.district['창원시']) {
      bg.beginPath();
      bg.rect(-35000, -35000, 80000, 80000);
      bg.moveTo(p[0], p[1]);
      for (let j = 2; j < p.length; j += 2) bg.lineTo(p[j], p[j + 1]);
      bg.closePath();
      bg.fillStyle = '#1a334943';
      bg.fill('evenodd');
      line(bg, p, 90, '#ffffefcc');
    }
  }
  g.setTransform(2 / mapScale, 0, 0, 2 / mapScale, w - (2 * mapX) / mapScale, h - (2 * mapZ) / mapScale);
  g.drawImage(mainAtlas, meta.x0, meta.z0, meta.width / meta.sx, meta.height / meta.sz);
  if (broken.size) {
    const sz = mapScale * 2.5;
    if (broken.size < 4500) {
      g.fillStyle = 'rgba(255,140,42,.38)';
      for (let b of broken) if (showSim || !b.sim) g.fillRect(b.x - sz, b.z - sz, sz * 2, sz * 2);
    }
    g.fillStyle = '#ff4329';
    for (let b of broken) if (showSim || !b.sim) g.fillRect(b.x - sz * 0.5, b.z - sz * 0.5, sz, sz);
  }
  for (let pt of stops) {
    g.beginPath();
    g.arc(pt.x, pt.z, mapScale * 4.5, 0, tau);
    g.fillStyle = '#ffce36';
    g.fill();
    g.strokeStyle = '#283546';
    g.lineWidth = mapScale * 1.6;
    g.stroke();
  }
  g.beginPath();
  g.arc(cam.x, cam.z, mapScale * 7, 0, tau);
  g.fillStyle = '#ff5144';
  g.fill();
  g.lineWidth = mapScale * 2.6;
  g.strokeStyle = 'white';
  g.stroke();
  $('#dots').replaceChildren();
  districts.forEach(([name, x, z], i) => {
    const { brk, pct } = districtProgress(i);
    let e = document.createElement('span');
    e.textContent = brk > 0 ? name + ' ' + (pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)) + '%' : name;
    e.style.left = w / 2 + (x - mapX) / mapScale + 'px';
    e.style.top = h / 2 + (z - mapZ) / mapScale + 'px';
    $('#dots').append(e);
  });
  updateMapStats();
}
function openMap() {
  $('#filter').value = '';
  $('#viewFeedback').hidden = $('#viewUrl').hidden = true;
  $('#map').showModal();
  $('#map').scrollTop = 0;
  drawAtlas();
  searchList();
}
function goTo(p) {
  if (typeof campusCameraMode === 'function' && campusCameraMode() !== 'orbit') setCampusCamera('orbit');
  $('#map').close();
  if (typeof setFollowMode === 'function' && typeof followMode !== 'undefined' && followMode) {
    setFollowMode(false);
    syncFollowBtn();
  }
  Object.assign(nav, { x: p.x, z: p.z, dist: p.dist || 440, yaw: p.yaw ?? 0.65, pitch: p.pitch ?? 0.79 });
  Object.assign(cam, nav);
  hover = null;
  fx.clear();
  impulse = 0;
  lastGrid = '';
  updateCamera(0);
  refreshTiles(true);
  mapDirty = true;
  if (p.name) {
    const idx = stops.findIndex((s) => s.name === p.name);
    if (idx >= 0) {
      lastStopIdx = idx;
      stats.visitedStops.add(p.name);
      checkMissions();
      saveState();
    }
    shout(p.name + ' 이동 완료');
  }
}
function searchList() {
  const q = $('#filter').value.trim().toLowerCase().replace(/\s/g, '');
  let clean = (s) => s.toLowerCase().replace(/\s/g, '');
  let list = q ? stops.filter((s) => clean(s.name + s.gu).includes(q)) : stops.slice();
  if (q) {
    for (let b of buildings) {
      if (b.name && (showSim || !b.sim) && clean(b.name).includes(q))
        list.push({ name: b.name, x: b.x, z: b.z, gu: districts[b.guIdx][0], icon: 'pin' });
      if (list.length >= 65) break;
    }
    for (let a of areas)
      if (a[1] && clean(a[1]).includes(q) && list.length < 80)
        list.push({ name: a[1], gu: zone(a.bb.x, a.bb.z).gu, icon: 'pin', x: a.bb.x, z: a.bb.z, dist: 690 });
  }
  let container = $('#results');
  container.replaceChildren();
  const hasViews = renderSavedViews(container, q);
  if (!list.length && !hasViews) {
    let p = document.createElement('p');
    p.textContent = '일치하는 이름이 없어요. 지도에서 위치를 직접 눌러보세요.';
    container.append(p);
  }
  for (let pt of list) {
    let item = document.createElement('button');
    item.innerHTML = icon(pt.icon);
    item.append(pt.name);
    if (!q && stats.visitedStops.has(pt.name)) item.classList.add('visited');
    let desc = document.createElement('span');
    desc.textContent = pt.gu;
    item.append(desc);
    item.onclick = () => goTo(pt);
    container.append(item);
  }
  container.scrollTop = 0;
}
