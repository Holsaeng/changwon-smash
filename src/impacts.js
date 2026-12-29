// Supplemental percussion and silhouettes for ground impacts. The host owns
// lifetimes, audio voice limits and all GPU buffers. No additional draw calls.
const impactInk = color(0x342239);
const impactCrust = color(0x663928);
const impactBasalt = color(0x574c50);
const impactMist = color(0xb6d7e8);

function impactState(fx, c) {
  return (c.impactState ??= { water: fx.isWater(c.x, c.z), sounds: 0, faults: null });
}

function accentSound(fx, c, state, phase) {
  if (state.sounds & phase) return;
  state.sounds |= phase;
  const a = fx.audio;
  if (!a.enabled || !a.ctx || a.voices.size > 54) return;
  const at = a.spatial(c.x, c.y, c.z);
  if (c.tool === 'smash') {
    // Short mid-range snap for phone speakers; vary pitch on repeated taps.
    const pitch = 1 + 0.17 * Math.cos(c.seed);
    a.note('bandpass', 5100 * pitch, 860, 0.48, 0.12, 0, 0.002, 1.1, at);
    a.note('triangle', 440 * pitch, 110, 0.33, 0.14, 0, 0.002, 0.9, at);
  } else if (c.tool === 'meteor') {
    // First the rock breaks, then a returning thud behind the initial boom.
    a.note('bandpass', 6100, 680, 0.63, 0.31, 0, 0.002, 1.2, at);
    a.note('triangle', 136, 38, 0.45, 0.54, 0.19, 0.012, 0.8, at);
    a.note('bandpass', 2100, 370, 0.38, 0.75, 0.21, 0.025, 1.3, at);
  } else {
    const f = phase === 1 ? 172 : 114;
    a.note('triangle', f, 46, 0.46, 0.37, 0, 0.005, 0.8, at);
    a.note('bandpass', f * 18, 330, 0.5, 0.26, 0, 0.003, 1.2, at);
  }
}

// A dark-edged wedge reads on white rooftops as well as in the night scene.
function strikeWedge(fx, x, y, z, dx, dy, dz, len, width, tint, opacity) {
  axis.set(dx, dy, dz).normalize();
  aim.set(x - fx.camera.position.x, y - fx.camera.position.y, z - fx.camera.position.z);
  aim.cross(axis).normalize();
  const s = fx.strips;
  for (let layer = 0; layer < 2; layer++) {
    const w = width * (layer ? 0.58 : 1);
    const ink = layer ? tint : impactInk;
    s.start(x, y, z);
    s.pair(
      x + aim.x * w,
      y + aim.y * w,
      z + aim.z * w,
      x - aim.x * w,
      y - aim.y * w,
      z - aim.z * w,
      ink,
      opacity,
      opacity,
    );
    const d = len * (layer ? 0.87 : 1);
    const tx = x + axis.x * d,
      ty = y + axis.y * d,
      tz = z + axis.z * d;
    s.pair(tx, ty, tz, tx, ty, tz, ink, opacity, opacity);
    s.end();
  }
}

// The wet plume travels a shorter distance and falls before the dry dust.
// Draw directly into the existing sprite and glint batches. The phase is a
// pure function of the impact clock so detail changes cannot affect damage.
function groundWake(fx, c, size, age) {
  const wet = fx.raining;
  const k = age * (wet ? 1.55 : 1);
  if (k >= 1 || fx.reducedMotion) return;
  const count = fx.mobileLoad > 0.74 ? 2 : fx.mobileLoad ? 4 : 7;
  const fade = 1 - smooth((k - 0.28) / 0.72);
  const reach = easeOut(k);
  const d = size * (0.22 + (wet ? 0.72 : 0.95) * reach);
  const w = size * (0.44 + 0.56 * k);
  for (let i = 0; i < count; i++) {
    const a = c.seed + i * 2.4;
    const dx = Math.cos(a), dz = Math.sin(a);
    const x = c.x + dx * d, z = c.z + dz * d;
    fx.puffMesh.add(x, c.y + w * (wet ? 0.15 : 0.23), z,
      w * 1.4, w * (wet ? 0.42 : 0.72), 1, wet ? impactMist : fx.smokeColor, fade * 0.63);
    if (!wet) continue;
    const h = size * (0.18 + (i % 3) * 0.07) * 4 * k * (1 - k);
    const drop = size * 0.032 * fade;
    fx.flares.add(x, c.y + h, z, drop, drop * 3.4, drop, ice);
  }
}

function drawSmashAccent(fx, c) {
  const state = impactState(fx, c);
  if (state.water) return; // Water has its own splash and ripple.
  accentSound(fx, c, state, 1);
  if (c.t > 0.39 || fx.reducedMotion || fx.strips.n > fx.strips.pos.count * 0.7) return;
  const k = c.t / 0.39;
  const fade = 1 - smooth((k - 0.28) / 0.72);
  const unit =
    (2 * fx.camera.position.distanceTo(c)) /
    ((globalThis.innerHeight || 800) * fx.camera.projectionMatrix.elements[5]);
  const size = clamp(c.r * 1.2, unit * 33, unit * 95);
  groundWake(fx, c, size, k);
  // Two staggered fans: short lateral shards, then long rising punches.
  for (let i = 0; i < 10; i++) {
    const a = c.seed + (i * TAU) / 10;
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const dy = i % 2 ? 0.28 : 1.16 + 0.36 * Math.sin(a * 2);
    const travel = size * (0.14 + 0.84 * easeOut(k));
    const len = size * (i % 2 ? 0.59 : 1.04) * (0.62 + 0.38 * easeOut(k * 6)) * fade;
    strikeWedge(
      fx,
      c.x + dx * travel,
      c.y + size * 0.5 + travel * dy,
      c.z + dz * travel,
      dx,
      dy,
      dz,
      len,
      size * 0.155 * fade,
      i % 2 ? gold : cream,
      fade,
    );
  }
}

function drawMeteorAccent(fx, c) {
  const state = impactState(fx, c);
  const t = c.t - 0.48;
  if (t >= 0 && !state.water) accentSound(fx, c, state, 1);
  if (fx.reducedMotion || fx.strips.n > fx.strips.pos.count * 0.7) return;

  // Melt trails lag behind the projectile, then peel away from the impact.
  if (t < 0) {
    const f = 1 - (c.t / 0.48) ** 1.33;
    for (let i = 0; i < 5; i++) {
      const a = c.seed + (i * TAU) / 5;
      const along = c.r * (f + 0.025);
      const x = c.x + along * c.dx + Math.cos(a) * c.r * 0.175;
      const y = c.y + c.r * 0.115 + along * 3.12;
      const z = c.z + along * c.dz + Math.sin(a) * c.r * 0.175;
      strikeWedge(
        fx,
        x,
        y,
        z,
        c.dx + Math.cos(a) * 0.8,
        3.12,
        c.dz + Math.sin(a) * 0.8,
        c.r * (1.2 + 0.4 * Math.sin(a * 3)),
        c.r * 0.038,
        i % 2 ? flame : lemon,
        0.93,
      );
    }
    return;
  }
  if (!state.water) groundWake(fx, c, c.r, t / 0.78);
  // Parabolic streaks evaluated at several past instants; trail and fragment
  // coincide even if the camera rotates or a frame spans the point of impact.
  for (let i = 0; i < 13; i++) {
    const a = c.seed + i * 2.39996;
    const life = 0.55 + 0.27 * (0.5 + 0.5 * Math.sin(i * 17.8));
    const u = t / life;
    if (u >= 1) continue;
    const fade = 1 - smooth((u - 0.68) / 0.32);
    const range = c.r * (0.78 + 0.35 * Math.cos(i * 3.77));
    const dx = Math.cos(a) * range,
      dz = Math.sin(a) * range;
    const rise = c.r * (0.24 + 0.16 * Math.sin(i * 1.95));
    const width = c.r * 0.027 * fade;
    const spray = state.water && c.deckY == null;
    const col = spray ? aqua : i % 2 ? amber : flame;
    const core = spray ? white : lemon;
    for (let j = 0; j <= 5; j++) {
      const v = Math.max(0, u - (5 - j) * 0.045);
      const x = c.x + dx * v,
        z = c.z + dz * v;
      const y = c.y + 1 + c.r * 0.04 + 4 * rise * v * (1 - v);
      const w = (width * j) / 5;
      if (!j) fx.strips.start(x, y, z);
      fx.strips.pair(x, y - w, z, x, y + w, z, j < 4 ? col : core, (fade * j) / 5, (fade * j) / 5);
      if (j === 5) {
        fx.strips.end();
        const s = width * 2.6;
        fx.fire.add(x, y, z, s, s, s, core);
        if (!state.water) {
          matrix
            .makeRotationFromEuler(rot.set(v * 9, a, v * 14))
            .scale(scale.set(s * 0.87, s * 0.78, s))
            .setPosition(x, y, z);
          fx.cubes.push(impactCrust);
        }
      }
    }
  }
}

function makeFaults(fx, c) {
  const faults = [];
  for (let i = 0; i < 7; i++) {
    const angle = c.seed + (i * TAU) / 7 + rand(-0.14, 0.14);
    const dx = Math.cos(angle),
      dz = Math.sin(angle);
    const path = [];
    const reach = rand(0.78, 1);
    for (let j = 0; j <= 14; j++) {
      const progress = j / 14;
      const d = progress * c.r * reach;
      const shift = (j ? rand(-0.054, 0.054) : 0) * c.r;
      const x = c.x + dx * d - dz * shift,
        z = c.z + dz * d + dx * shift;
      const y = fx.height(x, z, c.y);
      path.push({
        x,
        y: Math.max(0, y) + 1.15,
        z,
        water: y <= 0.3,
        arrival: 0.08 + (1.15 * d) / c.r,
        width: c.r * rand(0.012, 0.027) * (1 - progress * 0.65),
      });
    }
    faults.push({ path, angle, dx, dz });
  }
  return faults;
}

function drawQuakeAccent(fx, c) {
  const state = impactState(fx, c);
  if (!state.water && c.t > 0.3) accentSound(fx, c, state, 1);
  if (!state.water && c.t > 0.85) accentSound(fx, c, state, 2);
  if (c.t < 0.08 || fx.strips.n > fx.strips.pos.count * 0.69) return;
  const fade = 1 - smooth((c.t - 1.25) / 0.85);
  const faults = (state.faults ??= makeFaults(fx, c));
  // Follow terrain, not a single horizontal plane. Open a seam at the same
  // time as the building queue and raise individual stone lips behind it.
  for (const { path, angle, dx, dz } of faults) {
    for (let layer = 0; layer < 2; layer++) {
      const s = fx.strips;
      s.start(c.x, c.y + 1, c.z);
      for (let j = 0; j < path.length; j++) {
        const p = path[j],
          age = c.t - p.arrival;
        if (age < 0) break;
        const w = p.width * (layer ? 0.46 : 1) * easeOut(age * 10) * fade;
        const y = p.y + layer * 0.35;
        const tint = p.water ? (layer ? white : aqua) : layer ? (age < 0.22 ? lemon : flame) : impactInk;
        s.pair(p.x - dz * w, y, p.z + dx * w, p.x + dz * w, y, p.z - dx * w, tint, fade, fade);
        if (layer || j % 2 === 0 || age > 0.72 || fx.reducedMotion) continue;
        const rise = Math.sin((Math.PI * age) / 0.72);
        const h = rise * c.r * 0.086;
        const side = j % 4 === 1 ? 1 : -1;
        const x = p.x - dz * w * side * 1.36,
          z = p.z + dx * w * side * 1.36;
        if (!p.water) {
          matrix
            .makeRotationFromEuler(rot.set(rise * side * 0.26, -angle, rise * side * 0.32))
            .scale(scale.set(c.r * 0.066, h, w * 1.52))
            .setPosition(x, p.y - 2 + h * 0.12, z);
          fx.cubes.push(j % 4 === 1 ? impactBasalt : impactCrust);
        }
        const cloud = h * 1.37;
        fx.puffMesh.add(
          x,
          p.y + h * 0.53,
          z,
          cloud,
          cloud * (fx.raining && !p.water ? 0.53 : 0.9),
          1,
          p.water ? white : fx.raining ? impactMist : fx.smokeColor,
          rise * 0.58,
        );
      }
      s.end();
    }
  }
}
