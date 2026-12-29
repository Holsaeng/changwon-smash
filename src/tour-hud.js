function tourStarText(count) {
  return '★'.repeat(count) + '☆'.repeat(3 - count);
}

function tourRewardText() {
  const total = tourTotal();
  return '★ ' + total + ' / 15 · ' + (total === 15 ? '인증샷 투어 액자 획득!' : '별 15개를 모으면 인증샷 액자 획득');
}

$('#tourOpen').onclick = () => {
  $('#modes').close();
  $('#tourReward').textContent = tourRewardText();
  const list = $('#tourList');
  list.replaceChildren();
  TOUR_STAGES.forEach((stage, index) => {
    const row = document.createElement('button');
    row.dataset.stage = index;
    const stars = tourRecords[index]?.stars || 0;
    row.innerHTML =
      '<span><small>' + stage.district + '</small><strong>' + stage.place + '</strong></span>' +
      '<b aria-label="별 ' + stars + '개">' + tourStarText(stars) + '</b>' +
      '<span>' + stage.goal + '</span>';
    row.onclick = () => {
      $('#tourPicker').close();
      tour.start(index);
    };
    list.append(row);
  });
  $('#tourPicker').showModal();
  $('#tourPicker').scrollTop = 0;
};

$('#tourHelp').onclick = () => {
  const stage = tour.stage;
  $('#tourGuideTitle').textContent = stage.place + ' 공략';
  $('#tourHint').textContent = stage.hint;
  $('#tourRanks').textContent =
    '★★★ ' + stage.min + '회 이내 · ★★ ' + stage.par + '회 이내 · ★ 목표 달성';
  $('#tourGuide').showModal();
};
$('#tourExit').onclick = () => tour.exit();

// Always restore free play on dismissal, including Escape and backdrop taps.
$('#tourResult').onclose = (event) => {
  if (event.target.returnValue !== 'restart' && tour.done) tour.exit();
};
async function tourRestart(index) {
  $('#tourResult').close('restart');
  if (!(await tour.start(index))) tour.exit();
}
$('#tourRetry').onclick = () => tourRestart(tour.index);
$('#tourNext').onclick = () => tourRestart((tour.index + 1) % TOUR_STAGES.length);

// Update only on a cast or a change of mission state, never in the render loop.
let tourResultTimer;
function tourRefresh() {
  clearTimeout(tourResultTimer);
  const stage = tour.stage;
  $('#hud').classList.toggle('touring', !!stage);
  $('#tourHud').hidden = !stage;
  if (!stage) {
    $('#tourGuide').close();
    $('#tourResult').close();
    return;
  }
  let hits = 0;
  for (let i = 0; i < stage.targets.length; i++) {
    if (tour.hits & (1 << i)) hits++;
  }
  $('#tourPlace').textContent = stage.place;
  $('#tourHelp').disabled = tour.done;
  $('#tourCount').textContent = '공격 ' + tour.casts + '회 · 표적 ' + hits + '/' + stage.targets.length;
  $('#tourGoal').textContent = stage.goal;
  if (!tour.done) return;
  $('#tourGuide').close();
  tourResultTimer = setTimeout(() => {
    $('#tourStars').textContent = tourStarText(tourStars(stage, tour.casts));
    $('#tourSummary').textContent = stage.place + ' · 공격 ' + tour.casts + '회';
    $('#tourProgress').textContent = tourRewardText();
    $('#tourResult').returnValue = '';
    $('#tourResult').showModal();
  }, 520);
}
