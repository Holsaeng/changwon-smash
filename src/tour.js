// Horizontal offsets in metres from the corresponding city stop.
const TOUR_STAGES = [
  {
    district: '마산합포구', place: '경남대학교',
    goal: '화염 폭풍으로 표적 맞히기',
    hint: '표적에 소용돌이를 만든 뒤 3초 안에 같은 곳에 운석을 떨어뜨려요.',
    min: 2, par: 4,
    targets: [{ x: 0, z: 0, id: 'firestorm' }],
  },
  {
    district: '성산구', place: '창원광장',
    goal: '광선 붕괴 한 번으로 두 표적 맞히기',
    hint: '두 표적의 한가운데에 블랙홀과 레이저를 3초 안에 사용해요. M 범위를 추천해요.',
    min: 2, par: 4, simultaneous: true,
    targets: [{ x: -130, z: 0, id: 'collapse' }, { x: 130, z: 0, id: 'collapse' }],
  },
  {
    district: '마산회원구', place: '창원 NC 파크',
    goal: '표적에 거대 충돌 일으키기',
    hint: '괴수와 UFO를 3초 안에 같은 표적 위에 불러요. 두 번째 소환 위치가 충돌 중심이에요.',
    min: 2, par: 4,
    targets: [{ x: 0, z: 0, id: 'collision' }],
  },
  {
    district: '진해구', place: '여좌천',
    goal: '보호 지점을 피해 연쇄 균열로 두 표적 맞히기',
    hint: 'M 범위로 두 표적 사이에 지진과 운석을 3초 안에 사용해요. 보호 지점에 닿은 균열은 무효예요.',
    min: 2, par: 4,
    targets: [{ x: -115, z: 0, id: 'fracture' }, { x: 115, z: 0, id: 'fracture' }],
    guard: { x: 0, z: -305 },
  },
  {
    district: '의창구', place: '창원대학교',
    goal: '① 화염 폭풍과 ② 광선 붕괴로 두 표적 맞히기',
    hint: '①에는 소용돌이와 운석, ②에는 블랙홀과 레이저를 써요. 각 조합은 3초 안에, 순서는 자유예요.',
    min: 4, par: 6,
    targets: [{ x: -140, z: 0, id: 'firestorm' }, { x: 140, z: 0, id: 'collapse' }],
  },
];

function tourHit(stage, hits, burst) {
  const covers = (point) => Math.hypot(point.x - burst.x, point.z - burst.z) <= burst.r;
  if (stage.guard && covers(stage.guard)) return hits;
  let mask = 0;
  for (let i = 0; i < stage.targets.length; i++) {
    const target = stage.targets[i];
    if ((!target.id || target.id === burst.id) && covers(target)) mask |= 1 << i;
  }
  if (stage.simultaneous && mask !== (1 << stage.targets.length) - 1) return hits;
  return hits | mask;
}

// Called only after a clear. No number of casts can end a round early.
function tourStars(stage, casts) {
  return casts <= stage.min ? 3 : casts <= stage.par ? 2 : 1;
}
