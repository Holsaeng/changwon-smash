// Daily rounds borrow the renderer, but keep a separate city and leaderboard.
const timeAttack = { active: false, daily: null, stopIdx: -1, settling: false };
let challengeSnapshot = null;
const dailyRecord = { day: 0, score: 0, broken: 0, wonDay: 0, streak: 0, wins: 0 };
const dailyTools = [
  ['smash', '부수기', 2, [40, 160, 450]],
  ['meteor', '운석', 1, [160, 500, 1200]],
  ['vortex', '소용돌이', 1, [240, 700, 1600]],
  ['laser', '레이저', 1, [80, 300, 800]],
  ['quake', '지진', 1, [300, 950, 2000]],
  ['singularity', '블랙홀', 1, [260, 800, 1800]],
];
const medalNames = ['', '🥉 동메달', '🥈 은메달', '🥇 금메달'];
function dailyChallenge(now = Date.now()) {
  const day = Math.floor((now + 9 * 3600000) / 86400000); // Midnight in Korea.
  const starts = [1, 9, 8, 7, 4, 14, 15, 2, 10, 3, 0];
  const [kind, label, size, targets] = dailyTools[day % dailyTools.length];
  const stopIdx = starts[(day * 7) % starts.length];
  return { day, kind, label, size, targets, stopIdx };
}
function readDailyRecord(data) {
  for (const key of Object.keys(dailyRecord)) {
    if (Number.isSafeInteger(data?.[key]) && data[key] >= 0) dailyRecord[key] = data[key];
  }
}
function registerDailyResult(day, score, count, target) {
  const record = dailyRecord;
  if (record.day !== day) Object.assign(record, { day, score: 0, broken: 0 });
  const isNew = score > record.score;
  record.score = Math.max(record.score, score);
  record.broken = Math.max(record.broken, count);
  if (count >= target && record.wonDay !== day) {
    record.streak = record.wonDay === day - 1 ? record.streak + 1 : 1;
    record.wonDay = day;
    record.wins++;
  }
  return isNew;
}
function renderDaily() {
  const card = $('#dailyCard');
  const daily = dailyChallenge();
  const { day, kind, stopIdx, label, targets } = daily;
  const { score, broken, wonDay, streak, wins } = dailyRecord;
  const today = day === dailyRecord.day;
  const n = today ? broken : 0;
  const date = new Date(day * 86400000);
  if (!card.firstElementChild) {
    card.innerHTML = `
      <div class="daily-head"><strong>오늘의 도전</strong><span id="dailyDate"></span></div>
      <div class="daily-route"><span id="dailyArt"></span>
        <div><b id="dailyName"></b><div id="dailyMedals"></div></div>
      </div>
      <p>30초 동안 지정 도구로 건물을 부수세요. 도전이 끝나면 기존 도시로 돌아와요.</p>
      <div class="daily-foot">
        <div><b id="dailyBest"></b><small id="dailyStreak"></small></div>
        <button id="startDaily"></button>
      </div>`;
  }
  $('#dailyDate').textContent = date.getUTCMonth() + 1 + '월 ' + date.getUTCDate() + '일 · 한국 시간';
  $('#dailyName').textContent = stops[stopIdx].name + ' · ' + label + ' ' + ['S', 'M', 'L'][daily.size];
  $('#dailyArt').replaceChildren($('.tool[data-tool="' + kind + '"] .art').cloneNode(true));
  $('#dailyMedals').innerHTML = targets
    .map(
      (target, i) =>
        '<span title="' +
        medalNames[i + 1] +
        '" class="' +
        (n >= target ? 'won' : '') +
        '">' +
        medalNames[i + 1].split(' ')[0] +
        ' ' +
        target +
        '동</span>',
    )
    .join('');
  $('#dailyBest').textContent = '오늘 최고 ' + (today ? score : 0).toLocaleString('ko-KR') + '점';
  $('#dailyStreak').textContent = (wonDay >= day - 1 ? streak : 0) + '일 연속 · 총 ' + wins + '일 성공';
  const btn = $('#startDaily');
  btn.disabled = $('#startTA').disabled = timeAttack.active;
  btn.textContent = timeAttack.active ? '도전 진행 중' : today ? '다시 도전' : '30초 도전';
  btn.onclick = () => startDaily(daily);
}
async function startDaily(daily) {
  // Do not mix in late buildings or a partially decoded saved city during a round.
  const dialog = $('#modes').open ? $('#modes') : $('#taResult');
  const btn = dialog.querySelector(dialog.id === 'modes' ? '#startDaily' : '#taRetry');
  if (timeAttack.active || btn.disabled) return;
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = '준비 중…';
  try {
    await infillReady;
  } catch {
    btn.textContent = '지도 로드 실패 · 새로고침 필요';
    return;
  }
  btn.disabled = false;
  btn.textContent = label;
  if (!dialog.open || timeAttack.active) return;
  if (daily.day !== dailyChallenge().day) {
    if (dialog.id === 'taResult') {
      dialog.close();
      restoreChallengeCity();
      openModes('missions');
    }
    renderDaily();
    return;
  }
  startTimeAttack(daily.stopIdx, daily);
}
function retryChallenge() {
  if (timeAttack.daily) startDaily(timeAttack.daily);
  else startTimeAttack(timeAttack.stopIdx);
}
function enterChallengeCity(daily) {
  if (typeof campusCameraMode === 'function' && campusCameraMode() !== 'orbit') setCampusCamera('orbit');
  // Replays reuse the original free-play snapshot, avoiding two full map swaps.
  challengeSnapshot ??= {
    bits: encodeBrokenBits(),
    treeDamage: snapshotTreeDamage(),
    bridgeMask: encodeBridgeMask(),
    propMask: encodePropMask(),
    settings: { toolIdx: tools.indexOf(tool), power, showSim },
    history: historyTurns.slice(),
    view: { ...cam },
  };
  clearCity();
  if (!showSim) displaySim(true, true);
  selectTool(tools.indexOf(daily.kind), true);
  modifyPower(daily.size, true);
}
function restoreChallengeCity() {
  const save = challengeSnapshot;
  if (!save) return;
  clearCity(save.treeDamage);
  if (save.bits) applyBitsetRange(base64ToBytes(save.bits), 0, buildings.length);
  restoreSpecialMasks(save);
  bridgeAllCelebrated = currentBridgeBroken() >= 10;
  historyTurns.push(...save.history);
  const { toolIdx, power, showSim: sim } = save.settings;
  if (showSim !== sim) displaySim(sim, true);
  modifyPower(power, true);
  selectTool(toolIdx, true);
  challengeSnapshot = null;
  goTo(save.view);
  setCount();
  syncOptions();
}
function timeAttackScore() {
  return Math.round(timeAttack.broken * 100 + timeAttack.maxCombo * 50 + timeAttack.damage);
}
function createDailyProgress(daily) {
  const box = document.createElement('div');
  box.id = 'dailyProgress';
  box.innerHTML =
    '<div><div class="daily-head"><strong></strong><b aria-live="polite"></b></div><div id="medalTrack"><i></i></div></div>';
  box.prepend($('.tool.selected .art').cloneNode(true));
  box.querySelector('strong').textContent = daily.label + ' ' + ['S', 'M', 'L'][daily.size];
  $('#dock').append(box);
}
function updateDailyProgress(daily, count) {
  const tier = daily.targets.filter((n) => count >= n).length;
  const next = daily.targets[tier];
  const prev = daily.targets[tier - 1] || 0;
  const amount = next ? (count - prev) / (next - prev) : 1;
  $('#medalTrack i').style.transform = 'scaleX(' + amount.toFixed(3) + ')';
  if (timeAttack.tier === tier) return;
  timeAttack.tier = tier;
  $('#dailyProgress b').textContent = next ? medalNames[tier + 1] + ' · ' + next + '동' : '🥇 금메달 달성!';
  if (tier) {
    shout(medalNames[tier] + ' 획득!', true);
    if (tier === 3) launchFireworks();
  }
}
function updateFusionProgress() {
  const { progress, fusions, settling } = timeAttack;
  if (!progress) return;
  const done = fusions.size >= fusionGoal;
  progress.classList.toggle('won', done);
  progress.textContent = settling
    ? '마지막 공격 반영 중…'
    : done
      ? '★ 조합 미션 성공!'
      : '서로 다른 조합 사용  ' + fusions.size + ' / ' + fusionGoal;
}
function showFusionResult() {
  const count = timeAttack.fusions.size;
  const badge = document.createElement('strong');
  badge.classList.add('fusion-result');
  if (count >= fusionGoal) {
    badge.classList.add('won');
    badge.textContent = '★ 조합 마스터 · ' + count + '종 성공';
  } else {
    badge.textContent = '조합 미션 · ' + count + ' / ' + fusionGoal + '종';
  }
  $('#taFinalPlace').append(badge);
}
function updateTimeAttackUI() {
  const { left, duration, daily, broken } = timeAttack;
  const display = (Math.ceil(left * 10) / 10).toFixed(1);
  if (display === timeAttack.display && broken === timeAttack.shownCount) return;
  timeAttack.display = display;
  $('#taTime').textContent = display;
  $('#taBar').style.transform = 'scaleX(' + clamp(left / duration, 0, 1).toFixed(3) + ')';
  $('#taHud').classList.toggle('urgent', left <= 10);
  if (broken === timeAttack.shownCount) return;
  timeAttack.shownCount = broken;
  $('#taBroken').textContent = broken.toLocaleString('ko-KR');
  $('#taScore').textContent = timeAttackScore().toLocaleString('ko-KR');
  if (daily) updateDailyProgress(daily, broken);
}
function syncRoundControls() {
  const { active, daily } = timeAttack;
  $('#taHud').hidden = !active;
  if (active) expandToolTray(false);
  $('#taStop').title = daily ? '오늘의 도전 중단' : '타임어택 중단';
  $('#taStop').setAttribute('aria-label', $('#taStop').title);
  $('#hud').classList.toggle('timed', active);
  $('#hud').classList.toggle('daily', active && !!daily);
  $('#dailyProgress')?.remove();
  if (active && daily) createDailyProgress(daily);
  timeAttack.progress?.remove();
  timeAttack.progress = null;
  $('#taStop').disabled = false;
  if (active && !daily) {
    const progress = document.createElement('span');
    progress.id = 'fusionProgress';
    progress.setAttribute('aria-live', 'polite');
    $('#taHud').append(progress);
    timeAttack.progress = progress;
    updateFusionProgress();
  }
  for (const btn of $$('.tool')) {
    btn.disabled = active && (daily ? btn.dataset.tool !== daily.kind : btn.dataset.tool === 'restore');
  }
  for (const btn of $$('#size .options button,#dockSize button,#sim')) btn.disabled = active && !!daily;
  $('#reset').disabled = active;
  updateUndoBtn();
}
function startTimeAttack(stopIdx = -1, daily = null) {
  if (typeof campusCameraMode === 'function' && campusCameraMode() !== 'orbit') setCampusCamera('orbit');
  if (timeAttack.active || inTour()) return;
  $('#modes').close();
  $('#taResult').close();
  if ($('#hud').hidden) toggleHud(false);
  if (!daily) restoreChallengeCity();
  clearFusions();
  // Finish pending impacts before arming the timer. A pre-cast cannot score twice.
  if (!challengeSnapshot) processActions(Infinity);
  if (daily) enterChallengeCity(daily);
  else if (tool === 'restore') selectTool(0);
  if (stops[stopIdx]) goTo(stops[stopIdx]);
  else fx.clear();
  const duration = daily ? 30 : 60;
  Object.assign(timeAttack, {
    active: true,
    settling: false,
    fusions: new Set(),
    resultOpen: false,
    daily,
    stopIdx,
    duration,
    left: duration,
    broken: 0,
    damage: 0,
    maxCombo: 0,
    tier: -1,
    place: stops[stopIdx]?.name || zone(cam.x, cam.z).name,
    lastTick: null,
    shownCount: -1,
  });
  combo = 0;
  setCount();
  syncRoundControls();
  updateTimeAttackUI();
  shout(daily ? daily.label + ' · ' + daily.targets[0] + '동을 부수면 동메달!' : '60초 타임어택 시작!', true);
}
function challengePaused() {
  if (timeAttack.resultOpen) return true;
  if (!(timeAttack.active || inTour()) || !(document.hidden || document.querySelector('dialog[open]'))) return false;
  timeAttack.lastTick = null;
  keys.clear();
  return true;
}
document.addEventListener('visibilitychange', () => {
  timeAttack.lastTick = null;
});
function advanceChallenge() {
  // Simulation dt is capped for stability. Count real foreground seconds even at low FPS.
  const now = performance.now();
  const elapsed = (now - (timeAttack.lastTick ?? now)) / 1000;
  timeAttack.lastTick = now;
  timeAttack.left = Math.max(0, timeAttack.left - elapsed);
  // Subtracting 59.9 then 0.1 seconds can leave a fractional nanosecond.
  if (timeAttack.left < 1e-9) {
    timeAttack.left = 0;
    if (!timeAttack.daily) {
      if (!timeAttack.settling) {
        timeAttack.settling = true;
        pointers.clear();
        keys.clear();
        actionHeld = false;
        $('#taStop').disabled = true;
        updateFusionProgress();
      }
      // Pending fusion hits still belong to this round. Disable fresh input
      // and automatic attacks until the last confirmed impact is displayed.
      if (settleFusions(elapsed)) {
        updateTimeAttackUI();
        return false;
      }
    }
    stopTimeAttack();
    return false;
  }
  updateTimeAttackUI();
  return true;
}
function stopTimeAttack(aborted = false) {
  if (!timeAttack.active) return;
  const { daily, broken } = timeAttack;
  timeAttack.active = false;
  timeAttack.settling = false;
  clearFusions();
  pointers.clear();
  keys.clear();
  actionHeld = false;
  world.classList.remove('grabbing');
  syncRoundControls();
  if (!daily) fx.clear();
  if (aborted) {
    if (!daily) {
      for (const event of queue) event.b.pending = null;
      queue.length = specialQueue.length = 0;
    }
    restoreChallengeCity();
    saveState(true);
    shout('도전을 중단했어요');
    return;
  }
  const score = timeAttackScore();
  const isNew = daily
    ? registerDailyResult(daily.day, score, broken, daily.targets[0])
    : score > stats.timeAttackBest;
  if (!daily) {
    if (isNew) stats.timeAttackBest = score;
    const earned = timeAttack.fusions.size >= fusionGoal && !fusionRecords.badge;
    if (earned) fusionRecords.badge = true;
    if (isNew || earned) saveFusionRecords();
  }
  checkMissions();
  saveState(true);
  $('#taResult h2').textContent = daily ? '오늘의 도전 결과' : '타임어택 결과';
  showTimeAttackResult(score, isNew);
  timeAttack.resultOpen = true;
  $('#taResult').addEventListener(
    'close',
    () => {
      timeAttack.resultOpen = false;
    },
    { once: true },
  );
  if (!daily) {
    showFusionResult();
    return;
  }
  const tier = daily.targets.filter((n) => broken >= n).length;
  const reward = tier ? medalNames[tier] + ' 달성!' : '동메달까지 ' + (daily.targets[0] - broken) + '동';
  $('#taFinalPlace').textContent = timeAttack.place + ' · ' + daily.label + ' · ' + reward;
  $('#taFinalBest').textContent = dailyRecord.score.toLocaleString('ko-KR') + '점';
  // Keep the final scene available for sharing. A retry may have started before close fires.
  const snapshot = challengeSnapshot;
  $('#taResult').addEventListener(
    'close',
    () => {
      if (!timeAttack.active && snapshot === challengeSnapshot) restoreChallengeCity();
    },
    { once: true },
  );
}
