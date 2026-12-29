// Input windows use foreground seconds. Shockwaves advance on the same simulation
// clock as the projectile, so slow motion cannot make an impact arrive early.
let fusionWaves = [];
let settlementStarted = false;
let fusionTail = 0;
let firstAttack = null;
let fusionPauseStart = null,
  fusionPauseTotal = 0;

function fusionNow() {
  return ((fusionPauseStart ?? performance.now()) - fusionPauseTotal) / 1000;
}

function pauseFusionClock(paused) {
  if (paused) fusionPauseStart ??= performance.now();
  else if (fusionPauseStart != null) {
    fusionPauseTotal += performance.now() - fusionPauseStart;
    fusionPauseStart = null;
  }
}

function clearFusions() {
  fusionInput.clear();
  firstAttack = null;
  fusionWaves.length = 0;
  settlementStarted = false;
  fusionTail = 0;
}

function armFusion(tool, x, z, r, turn) {
  if (timeAttack.active && (timeAttack.daily || timeAttack.settling)) return;
  const wave = fusionInput.cast(tool, x, z, r, fusionNow());
  if (!wave) {
    firstAttack = fusionInput.pending ? { turn, age: 0 } : null;
    return;
  }
  const first = firstAttack.turn;
  if (first.tool === 'meteor') wave.delay = Math.max(0, 0.48 - firstAttack.age);
  firstAttack = null;
  // Keep the extra damage on the second action's undo record.
  wave.turn = turn;
  first.paired = turn.paired = true;
  wave.first = first;
  pushTurn(turn);
  fusionWaves.push(wave);
}

function cancelFusion(turn) {
  firstAttack = null;
  fusionInput.clear();
  if (turn) fusionWaves = fusionWaves.filter((w) => w.turn !== turn);
}

function cancelAreaFusions(x, z, r) {
  cancelFusion();
  fusionWaves = fusionWaves.filter((w) => Math.hypot(w.x - x, w.z - z) > r);
}

function advanceFusions(dt) {
  if (firstAttack) firstAttack.age += dt;
  fusionTail = Math.max(0, fusionTail - dt);
  for (let i = 0; i < fusionWaves.length; ) {
    const wave = fusionWaves[i];
    wave.delay -= dt;
    if (wave.delay > 1e-8) {
      i++;
      continue;
    }
    fusionWaves.splice(i, 1);
    const { id, x, z, r, turn } = wave;
    const y = surface(x, z);
    const victims = fusionTargets(x, z, r);
    turn.total += victims.length;
    turn.aoe = true;
    for (const { b } of victims) {
      styleBuilding(b);
      b.pending = true;
      queue.push({ time: 0, turn, b });
    }
    if (timeAttack.settling) {
      for (const event of queue) if (event.turn === turn || event.turn === wave.first) event.time = 0;
      for (const event of specialQueue) if (event.turn === turn || event.turn === wave.first) event.time = 0;
    }
    destroyTreesInRadius(x, z, r, 'fusion', 0, turn);
    applySpecialHit(x, z, r, 'fusion', turn, id);
    fx.fusion(id, x, y, z, r);
    fx.onImpact?.('fusion', x, y, z, r);
    if (inTour()) tour.hit(wave);
    else if (!recordFusion(id)) shout(wave.name + '!');
    fusionTail = 0.38;
    saveState();
  }
}

// Only committed pairs can finish past the buzzer. Remove reservations on
// cancelled buildings so they can be targeted again in the next round.
function settleFusions() {
  if (!settlementStarted) {
    settlementStarted = true;
    fusionInput.clear();
    firstAttack = null;
    for (const event of queue) event.b.pending = null;
    queue = queue.filter((e) => e.turn.paired);
    specialQueue = specialQueue.filter((e) => e.turn?.paired);
    for (const event of queue) event.b.pending = true;
    const armed = new Set(fusionWaves.flatMap((w) => [w.first, w.turn]));
    for (const event of [...queue, ...specialQueue]) if (!armed.has(event.turn)) event.time = 0;
  }
  return !!(fusionWaves.length || fusionTail > 0 || queue.length || specialQueue.length);
}
