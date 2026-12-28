const TOUR_KEY = 'changwon_smash_tour_v1';
const tourRecords = TOUR_STAGES.map(() => ({ stars: 0, casts: 0 }));

function tourTotal() {
  return tourRecords.reduce((sum, row) => sum + row.stars, 0);
}

function mergeTourRecords() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(TOUR_KEY));
  } catch {
    return;
  }
  if (!Array.isArray(saved)) return;
  tourRecords.forEach((row, i) => {
    const casts = saved[i]?.casts;
    if (!Number.isSafeInteger(casts) || casts < TOUR_STAGES[i].min) return;
    if (!row.casts || casts < row.casts) {
      row.casts = casts;
      row.stars = tourStars(TOUR_STAGES[i], casts);
    }
  });
}
mergeTourRecords();

function tourSave(index, stars, casts) {
  mergeTourRecords();
  const row = tourRecords[index];
  if (row.casts && row.casts <= casts) return;
  row.casts = casts;
  row.stars = stars;
  try {
    localStorage.setItem(TOUR_KEY, JSON.stringify(tourRecords));
  } catch {
    shout('투어 기록을 저장하지 못했어요. 저장 공간을 확인하세요.');
  }
}
