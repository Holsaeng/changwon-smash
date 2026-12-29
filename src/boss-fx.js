// Boss movement, attacks and rendering. Shared geometry helpers live in giants.js.
CityFX.prototype.pickLandTarget = function (x, z, yaw, minD, maxD) {
  for (let i = 0; i < 7; i++) {
    const a = yaw + rand(-1.25, 1.25),
      d = rand(minD, maxD);
    const nx = x + Math.sin(a) * d,
      nz = z + Math.cos(a) * d;
    if (this.height(nx, nz, 0) > 1.2) return { x: nx, z: nz };
  }
  const a = yaw + rand(-1.6, 1.6),
    d = rand(minD, maxD);
  return { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d };
};

CityFX.prototype.drawKaiju = function (c) {
  const dt = this.dt,
    life = c.life || 18;
  if (c.t >= life) return false;
  const intro = smooth(c.t / 0.55),
    outro = 1 - smooth((c.t - (life - 1)) / 1);
  const sc = intro * outro;
  if (sc <= 0.01) return true;
  // Steer toward target waypoint (pauses briefly while firing Atomic Breath)
  const dx = c.tx - c.x,
    dz = c.tz - c.z,
    dist = Math.hypot(dx, dz);
  if (dist < 26) {
    const next = this.pickLandTarget(c.x, c.z, c.yaw, 160, 290);
    c.tx = next.x;
    c.tz = next.z;
    c.hasTarget = false;
  }
  const desiredYaw = Math.atan2(dx, dz);
  let dYaw = Math.atan2(Math.sin(desiredYaw - c.yaw), Math.cos(desiredYaw - c.yaw));
  const breathing = c.breathLeft > 0;
  c.yaw += clamp(dYaw, -1.8 * dt, 1.8 * dt) * (breathing ? 0.32 : 1);
  if (!breathing) {
    const spd = 36 * intro;
    c.x += Math.sin(c.yaw) * spd * dt;
    c.z += Math.cos(c.yaw) * spd * dt;
    c.walkPhase += dt * 4.85;
  }
  c.y = Math.max(0, this.height(c.x, c.z, c.y));
  // Footstep stomps every ~0.65s
  if (!breathing && c.t < life - 0.8) {
    c.stepTimer -= dt;
    if (c.stepTimer <= 0) {
      c.stepTimer = 0.65;
      const stompR = Math.max(26, c.r);
      if (this.onBossStep) this.onBossStep(c.x, c.z, stompR, 'kaiju');
      if (this.onImpact) this.onImpact('kaiju_step', c.x, c.y, c.z, stompR);
      this.audio.play('kaiju_step', c.x, c.y + 10, c.z);
      this.addDecal(c.x, c.z, stompR * 0.55, 0);
      for (let i = 0; i < 10; i++) {
        const a = (TAU * i) / 10 + rand(-0.2, 0.2),
          v = rand(10, 26);
        this.dust(
          c.x + Math.cos(a) * 10,
          c.y + 2,
          c.z + Math.sin(a) * 10,
          Math.cos(a) * v,
          rand(6, 16),
          Math.sin(a) * v,
          rand(10, 20),
          rand(0.55, 1.05),
          i % 3 ? this.smokeColor : amber,
        );
      }
      c.stompT = 0;
      c.stompX = c.x;
      c.stompY = c.y + 1.4;
      c.stompZ = c.z;
      c.stompR = stompR * 1.2;
    }
  }
  if (c.stompT < 0.6) {
    c.stompT += dt;
    const u = sat(c.stompT / 0.6),
      a = (1 - smooth(u)) * 0.85;
    this.strips.ring(
      c.stompX,
      c.stompY,
      c.stompZ,
      c.stompR * easeOut(u),
      c.stompR * 0.14,
      amber,
      a,
      c.seed,
      TAU,
    );
    this.strips.ring(
      c.stompX,
      c.stompY + 0.3,
      c.stompZ,
      c.stompR * easeOut(u) * 0.92,
      c.stompR * 0.04,
      cream,
      a * 0.85,
    );
  }
  // Atomic Breath every ~3.2s
  c.breathTimer -= dt;
  if (c.breathTimer <= 0 && c.t < life - 1.4) {
    c.breathTimer = 3.2;
    c.breathLeft = 0.95;
    c.breathHits = 0;
    this.audio.play('kaiju_breath', c.x, c.y + 48, c.z);
    if (this.onImpact) this.onImpact('kaiju_breath', c.x, c.y + 46, c.z, c.r * 1.1);
  }
  if (c.breathLeft > 0) c.breathLeft = Math.max(0, c.breathLeft - dt);
  const breathFrac = c.breathLeft > 0 ? 1 - c.breathLeft / 0.95 : 0;
  const chargeGlow = c.breathLeft > 0 ? 1 : sat(1 - c.breathTimer / 0.55);
  // Articulated ~58m tall stylized armored Kaiju (0 extra draw calls)
  const s = sc,
    wp = c.walkPhase;
  const lStep = Math.sin(wp),
    rStep = -lStep;
  const bob = Math.abs(Math.cos(wp)) * 2.4 * s;
  const gy = c.y - (1 - intro) * 24 - (1 - outro) * 26;
  const px = c.x,
    pz = c.z,
    yaw = c.yaw;
  // Legs (thigh, shin, heavy clawed foot)
  for (const side of [-1, 1]) {
    const ph = side < 0 ? lStep : rStep,
      lift = Math.max(0, ph) * 5.5 * s,
      fwd = ph * 6.5 * s;
    const lx = side * 7.2 * s;
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      ph * 0.28,
      0,
      lx,
      17 * s + lift * 0.5 + bob * 0.3,
      fwd * 0.5,
      6.4 * s,
      12.5 * s,
      7.6 * s,
      charcoal,
    );
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      -ph * 0.22,
      0,
      lx,
      8.2 * s + lift * 0.85,
      fwd * 0.85 - 1.2 * s,
      5.4 * s,
      11 * s,
      6.6 * s,
      tealArmor,
    );
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      0,
      0,
      lx,
      2 * s + lift,
      fwd + 2 * s,
      8.4 * s,
      3.8 * s,
      12.8 * s,
      charcoal,
    );
  }
  // Pelvis & armored torso
  this.boxPart(px, gy, pz, yaw, 0.12, 0, 0, 22.5 * s + bob, 0, 16.5 * s, 8.5 * s, 13.5 * s, charcoal);
  this.boxPart(
    px,
    gy,
    pz,
    yaw,
    0.22,
    Math.sin(wp) * 0.04,
    0,
    32 * s + bob,
    2.4 * s,
    19.5 * s,
    14.5 * s,
    15 * s,
    charcoal,
  );
  this.boxPart(
    px,
    gy,
    pz,
    yaw,
    0.18,
    Math.sin(wp) * 0.05,
    0,
    41 * s + bob,
    4.4 * s,
    22 * s,
    12.5 * s,
    16 * s,
    tealArmor,
  );
  for (let k = 0; k < 3; k++) {
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      0.2,
      0,
      0,
      (28 + k * 5.2) * s + bob,
      (10.2 + k * 0.9) * s,
      13.5 * s,
      3.4 * s,
      2.2 * s,
      belly,
    );
  }
  // Articulated arms
  for (const side of [-1, 1]) {
    const sw = (side < 0 ? rStep : lStep) * 0.35;
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      0.35 + sw,
      side * 0.24,
      side * 13.2 * s,
      38.5 * s + bob,
      5.5 * s,
      5.8 * s,
      10.5 * s,
      6.2 * s,
      tealArmor,
    );
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      0.85 + sw,
      side * 0.12,
      side * 14.2 * s,
      30.5 * s + bob,
      10.8 * s,
      4.6 * s,
      9.5 * s,
      5.2 * s,
      charcoal,
    );
  }
  // Neck, fierce head, hinged jaw & glowing eyes
  const jawOpen = c.breathLeft > 0 ? 0.52 : 0.08 + chargeGlow * 0.24;
  this.boxPart(
    px,
    gy,
    pz,
    yaw,
    0.28,
    0,
    0,
    48.5 * s + bob,
    7.8 * s,
    10.5 * s,
    8.8 * s,
    10.5 * s,
    charcoal,
  );
  this.boxPart(
    px,
    gy,
    pz,
    yaw,
    0.08,
    0,
    0,
    54.8 * s + bob,
    12.5 * s,
    11.6 * s,
    7.2 * s,
    15.5 * s,
    tealArmor,
  );
  this.boxPart(
    px,
    gy,
    pz,
    yaw,
    0.15 + jawOpen,
    0,
    0,
    49.8 * s + bob,
    13.5 * s,
    9.2 * s,
    3.8 * s,
    13 * s,
    charcoal,
  );
  for (const side of [-1, 1]) {
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      0,
      0,
      side * 6 * s,
      55.8 * s + bob,
      15.2 * s,
      2.2 * s,
      2.2 * s,
      2.6 * s,
      chargeGlow > 0.3 ? cyan : neonPink,
      this.flares,
    );
  }
  // Segmented sweeping tail
  for (let k = 0; k < 5; k++) {
    const f = k / 4,
      sway = Math.sin(wp * 0.85 - k * 0.68) * (3.5 + k * 2.6) * s;
    const w = (11.5 - k * 1.9) * s,
      h = (9.5 - k * 1.5) * s,
      d = 9.5 * s;
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      -0.15 - f * 0.08,
      0,
      sway,
      (18.5 - k * 2.9) * s + bob * 0.4,
      (-10.5 - k * 8.2) * s,
      w,
      h,
      d,
      k % 2 ? tealArmor : charcoal,
    );
  }
  // Glowing neon-magenta dorsal spines (shift vivid violet/cyan during Atomic Breath!)
  const spineCol = chargeGlow > 0.25 ? cyan : neonPink;
  const spinePulse = 1 + chargeGlow * 0.55 + 0.14 * Math.sin(c.t * 8);
  for (let k = 0; k < 7; k++) {
    const sy = (54 - k * 5.6) * s + bob,
      sz = (4 - k * 4.8) * s;
    const spSize = (3.6 + Math.sin((k / 6) * Math.PI) * 3.8) * s * spinePulse;
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      -0.65,
      0,
      0,
      sy,
      sz,
      spSize * 0.62,
      spSize * 2.15,
      spSize * 0.92,
      spineCol,
      this.flares,
    );
    this.boxPart(
      px,
      gy,
      pz,
      yaw,
      -0.65,
      0,
      0,
      sy,
      sz + 1.2 * s,
      spSize * 0.36,
      spSize * 1.25,
      spSize * 0.55,
      charcoal,
    );
  }
  // Ground shadow under Kaiju
  this.shadows.add(px, c.y + 0.24, pz, 42 * s, 42 * s, 1, shadow, 0.42 * s);
  // Atomic Breath sweeping beam (~140m forward!)
  if (c.breathLeft > 0) {
    const cy = Math.cos(yaw),
      syw = Math.sin(yaw);
    const mx = px + syw * 20 * s,
      my = gy + 51.5 * s + bob,
      mz = pz + cy * 20 * s;
    const sweepYaw = yaw + (breathFrac - 0.5) * 0.56;
    const reach = 140 * (0.45 + 0.55 * smooth(breathFrac * 2.4));
    const bx = mx + Math.sin(sweepYaw) * reach,
      bz = mz + Math.cos(sweepYaw) * reach;
    const by = this.height(bx, bz, c.y) + 1.5;
    // Beam ribbon (crossed strips + glowing core)
    const beamW = 5.2 * s * (1 + 0.18 * Math.sin(c.t * 45));
    const rx = Math.cos(sweepYaw) * beamW,
      rz = -Math.sin(sweepYaw) * beamW;
    this.strips.start(mx - rx, my, mz - rz);
    this.strips.pair(mx - rx, my, mz - rz, mx + rx, my, mz + rz, cyan, 0.92, 0.92);
    this.strips.pair(
      bx - rx * 1.45,
      by,
      bz - rz * 1.45,
      bx + rx * 1.45,
      by,
      bz + rz * 1.45,
      violet,
      0.95,
      0.95,
    );
    this.strips.end();
    this.strips.start(mx, my + beamW * 0.8, mz);
    this.strips.pair(mx, my + beamW * 0.8, mz, mx, my - beamW * 0.8, mz, white, 0.98, 0.98);
    this.strips.pair(bx, by + beamW * 1.1, bz, bx, by - beamW * 1.1, bz, ice, 0.95, 0.95);
    this.strips.end();
    this.fire.add(mx, my, mz, 8 * s, 8 * s, 8 * s, cyan);
    this.fire.add(bx, by + 5, bz, 18 * s, 18 * s, 18 * s, violet);
    this.fire.add(bx, by + 5, bz, 10 * s, 10 * s, 10 * s, white);
    this.strips.ring(bx, by + 0.8, bz, 24 * s, 6 * s, cyan, 0.85, c.t * 6, TAU);
    // Trigger destruction along the sweeping beam path (3 hits per breath)
    const targetHits = Math.floor(breathFrac * 3) + 1;
    if (targetHits > c.breathHits) {
      c.breathHits = targetHits;
      if (this.onBossStep) this.onBossStep(bx, bz, Math.max(26, c.r * 0.88), 'kaiju');
      this.addDecal(bx, bz, 28, 0.5);
      this.dust(bx, by + 3, bz, rand(-12, 12), rand(12, 26), rand(-12, 12), 22, 1.1, violet);
    }
  }
  drawStompAndBreath(this, c, s, gy, bob, breathFrac, chargeGlow);
  return true;
};

CityFX.prototype.drawUfo = function (c) {
  const dt = this.dt,
    life = c.life || 18;
  if (c.t >= life) return false;
  const intro = smooth(c.t / 0.55),
    outro = 1 - smooth((c.t - (life - 1)) / 1);
  const sc = intro * outro;
  if (sc <= 0.01) return true;
  const dx = c.tx - c.x,
    dz = c.tz - c.z,
    dist = Math.hypot(dx, dz);
  if (dist < 28) {
    const next = this.pickLandTarget(c.x, c.z, c.yaw, 180, 340);
    c.tx = next.x;
    c.tz = next.z;
    c.hasTarget = false;
  }
  const desiredYaw = Math.atan2(dx, dz);
  let dYaw = Math.atan2(Math.sin(desiredYaw - c.yaw), Math.cos(desiredYaw - c.yaw));
  c.yaw += clamp(dYaw, -2.4 * dt, 2.4 * dt);
  const spd = 48 * intro;
  const vx = Math.sin(c.yaw) * spd,
    vz = Math.cos(c.yaw) * spd;
  c.x += vx * dt;
  c.z += vz * dt;
  c.y = Math.max(0, this.height(c.x, c.z, c.y));
  const uy = c.y + 95 + Math.sin(c.t * 2.4) * 3.5 + (1 - intro) * 140 + (1 - outro) * 160;
  const px = c.x,
    pz = c.z,
    s = sc;
  const beamR = Math.max(22, c.r * 0.72) * s;
  c.uy = uy;
  c.beamR = beamR;
  this.activeBeams.push(c);
  // Trigger tractor beam destruction every ~0.42s
  if (c.t < life - 0.8) {
    c.stepTimer -= dt;
    if (c.stepTimer <= 0) {
      c.stepTimer = 0.42;
      const hitR = Math.max(22, c.r * 0.85);
      if (this.onBossStep) this.onBossStep(px, pz, hitR, 'ufo');
      if (this.onImpact) this.onImpact('ufo_beam', px, c.y + 20, pz, hitR);
      this.audio.play('ufo_pulse', px, uy * 0.5, pz);
      for (let i = 0; i < 7; i++) {
        const a = rand(0, TAU),
          d = rand(2, beamR * 0.85);
        const st = this.allocStar();
        st.plus = false;
        st.petal = false;
        st.t = 0;
        st.life = rand(0.45, 0.9);
        st.x = px + Math.cos(a) * d;
        st.y = c.y + 2;
        st.z = pz + Math.sin(a) * d;
        st.vx = -Math.cos(a) * 10;
        st.vy = rand(75, 115);
        st.vz = -Math.sin(a) * 10;
        st.g = 0;
        st.size = rand(1.2, 2.4);
        st.c = i % 2 ? emerald : cyan;
      }
      this.dust(
        px + rand(-8, 8),
        c.y + 2,
        pz + rand(-8, 8),
        rand(-8, 8),
        rand(18, 34),
        rand(-8, 8),
        16,
        0.9,
        aqua,
      );
    }
  }
  // Sleek ~44m dark chrome saucer disc (4 overlapping rotated slabs = 16-sided silhouette!)
  const spin = c.t * 1.2,
    tiltX = -Math.sin(c.yaw) * 0.08,
    tiltZ = Math.cos(c.yaw) * 0.08;
  for (let i = 0; i < 4; i++) {
    const a = spin + i * (Math.PI / 4);
    this.boxPart(px, uy, pz, a, tiltX, tiltZ, 0, 0, 0, 44 * s, 4.2 * s, 18.2 * s, chrome);
    this.boxPart(px, uy, pz, a + 0.2, tiltX, tiltZ, 0, 2.4 * s, 0, 32 * s, 3.2 * s, 13.5 * s, silver);
  }
  // Lower emitter ring & glowing cyan glass dome
  for (let i = 0; i < 2; i++) {
    const a = spin + i * (Math.PI / 2);
    this.boxPart(px, uy, pz, a, 0, 0, 0, -3.2 * s, 0, 17 * s, 2.6 * s, 17 * s, charcoal);
    this.boxPart(px, uy, pz, a, 0, 0, 0, 6.2 * s, 0, 16 * s, 5.6 * s, 16 * s, aqua);
  }
  this.fire.add(px, uy + 7.5 * s, pz, 12 * s, 7 * s, 12 * s, cyan);
  this.fire.add(px, uy - 4.2 * s, pz, 11 * s, 4.5 * s, 11 * s, emerald);
  // 12 rotating neon emerald/cyan rim lights
  for (let i = 0; i < 12; i++) {
    const a = c.t * 3.6 + (TAU * i) / 12;
    const lx = px + Math.cos(a) * 21.6 * s,
      lz = pz + Math.sin(a) * 21.6 * s;
    this.flares.add(lx, uy + 0.4 * s, lz, 3.4 * s, 2.8 * s, 3.4 * s, i % 2 ? emerald : cyan);
  }
  // Huge translucent conical tractor beam sweeping down to the street
  const segs = 18,
    topR = 8.5 * s,
    botR = beamR;
  for (let i = 0; i <= segs; i++) {
    const a = c.t * 1.8 + (TAU * i) / segs,
      cs = Math.cos(a),
      sn = Math.sin(a);
    if (!i) this.strips.start(px + cs * topR, uy - 4 * s, pz + sn * topR);
    this.strips.pair(
      px + cs * topR,
      uy - 4 * s,
      pz + sn * topR,
      px + cs * botR,
      c.y + 1.2,
      pz + sn * botR,
      i % 2 ? emerald : cyan,
      0.42 * s,
      0.22 * s,
    );
  }
  this.strips.end();
  drawTractorWake(this, c, uy, s, topR, botR);
  this.shadows.add(px, c.y + 0.24, pz, 48 * s, 48 * s, 1, shadow, 0.28 * s);
  return true;
};
