// Older clients rewrite the whole city save. Keep fusion progress independent
// so a rollback or a second tab cannot replace it with a legacy leaderboard.
const FUSION_SAVE_KEY = 'changwon_smash_fusions_v1';
const fusionRecords = { legacyBest: 0, best: 0, found: [], badge: false };
const fusionGoal = 2;
let fusionRecordsReady = false;

function mergeFusionRecords() {
  let data;
  try {
    data = JSON.parse(localStorage.getItem(FUSION_SAVE_KEY));
  } catch {
    return;
  }
  if (!data || typeof data !== 'object') return;
  for (const key of ['legacyBest', 'best']) {
    if (Number.isSafeInteger(data[key]) && data[key] > fusionRecords[key]) fusionRecords[key] = data[key];
  }
  if (Array.isArray(data.found)) {
    for (const id of data.found) {
      if (typeof id === 'string' && Object.hasOwn(FUSIONS, id) && !fusionRecords.found.includes(id))
        fusionRecords.found.push(id);
    }
  }
  if (data.badge === true) fusionRecords.badge = true;
}

function initFusionRecords() {
  if (fusionRecordsReady) return;
  const legacy = stats.timeAttackBest;
  mergeFusionRecords();
  const archive = Number.isSafeInteger(legacy) && legacy > fusionRecords.legacyBest;
  if (archive) fusionRecords.legacyBest = legacy;
  stats.timeAttackBest = fusionRecords.best;
  fusionRecordsReady = true;
  if (archive) saveFusionRecords();
}

function saveFusionRecords() {
  mergeFusionRecords();
  fusionRecords.best = stats.timeAttackBest = Math.max(fusionRecords.best, stats.timeAttackBest);
  try {
    localStorage.setItem(FUSION_SAVE_KEY, JSON.stringify(fusionRecords));
  } catch {
    shout('기록을 저장하지 못했어요. 브라우저 저장 공간을 확인하세요.');
  }
}

function recordFusion(id) {
  if (!Object.hasOwn(FUSIONS, id) || (timeAttack.active && timeAttack.daily)) return false;
  const discovered = !fusionRecords.found.includes(id);
  if (discovered) {
    fusionRecords.found.push(id);
    shout(
      FUSIONS[id].name + ' 발견! · ' + fusionRecords.found.length + '/' + Object.keys(FUSIONS).length,
      true,
    );
    saveFusionRecords();
  }
  if (timeAttack.active && !timeAttack.fusions.has(id)) {
    timeAttack.fusions.add(id);
    updateFusionProgress();
  }
  return discovered;
}
