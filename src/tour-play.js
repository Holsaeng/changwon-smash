// The city snapshot belongs to the whole tour, including retries and stage changes.
const tour = {
  stage: null,
  index: -1,
  hits: 0,
  casts: 0,
  done: false,
  x: 0,
  z: 0,
  saved: null,
  async start(index) {
    const stage = TOUR_STAGES[index];
    if (!stage || timeAttack.active || timeAttack.resultOpen) return false;
    const stop = stops.find((s) => s.name === stage.place);
    if (!stop) return false;
    const menu = $('#modes');
    const fromMenu = menu.open;
    try {
      await infillReady;
    } catch {
      shout('지도 로드 실패 · 새로고침 필요');
      return false;
    }
    if ((fromMenu && !menu.open) || timeAttack.active || timeAttack.resultOpen) return false;
    menu.close();
    if (!this.stage) {
      processActions(Infinity);
      saveState(true, { ...cam });
      this.saved = {
        stats: {
          ...stats,
          toolCounts: { ...stats.toolCounts },
          namedSet: new Set(stats.namedSet),
          visitedStops: new Set(stats.visitedStops),
        },
        rotating, slow, lastStopIdx,
      };
    }
    this.clearInput();
    rotating = slow = false;
    Object.assign(this, { index, stage, x: stop.x, z: stop.z, hits: 0, casts: 0, done: false });
    if ($('#hud').hidden) toggleHud(false);
    enterChallengeCity({ kind: FUSIONS[stage.targets[0].id].tools[0], size: 1 });
    // Keep the pair visible on portrait screens without zooming out single targets.
    const dist = stage.targets.length === 1 ? 720 : Math.max(stage.guard ? 1260 : 880, 690 / camera.aspect);
    goTo({ x: stop.x, z: stop.z, yaw: 0, pitch: 0.93, dist });
    $('.tool[data-tool="restore"]').disabled = true;
    setCount();
    updateUndoBtn();
    tourRefresh();
    return true;
  },
  clearInput() {
    pointers.clear();
    keys.clear();
    actionHeld = false;
    world.classList.remove('grabbing');
  },
  count() {
    this.casts++;
    tourRefresh();
  },
  hit({ id, x, z, r }) {
    if (!this.stage || this.done) return;
    const burst = { id, x: x - this.x, z: z - this.z, r };
    const hits = tourHit(this.stage, this.hits, burst);
    if (hits === this.hits) {
      const guard = this.stage.guard;
      shout(guard && Math.hypot(guard.x - burst.x, guard.z - burst.z) <= r
        ? '보호 지점에 닿았어요. 다시 시도해요!'
        : '목표 조합과 위치를 확인해 보세요');
      return;
    }
    this.hits = hits;
    this.done = hits === (1 << this.stage.targets.length) - 1;
    if (this.done) {
      this.clearInput();
      tourSave(this.index, tourStars(this.stage, this.casts), this.casts);
    } else shout('표적 적중!');
    tourRefresh();
  },
  exit() {
    if (!this.stage) return;
    this.clearInput();
    Object.assign(stats, this.saved.stats);
    ({ rotating, slow, lastStopIdx } = this.saved);
    this.saved = this.stage = null;
    this.done = false;
    this.index = -1;
    restoreChallengeCity();
    saveState(true);
    $('.tool[data-tool="restore"]').disabled = false;
    updateUndoBtn();
    tourRefresh();
  },
};
