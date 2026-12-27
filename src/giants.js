// Shared CityFX helpers. Use the existing instance batches and strip buffer.
const tireBrown = color(0x805343);
const repairTeal = color(0x047a74);
const tractorTeal = color(0x00645d);

function giantPixel(fx, c) {
  const depth = fx.camera.position.distanceTo(c);
  const height = globalThis.innerHeight || 800;
  return clamp((2 * depth) / (height * fx.camera.projectionMatrix.elements[5]), 0.24, 2.25);
}

// Sample each point once for both edges. Shared scratch is consumed within
// each draw, so even simultaneous halos reuse the same storage.
const haloHeights = new Float32Array(37);
// A bright lip on a darker band stays readable over concrete and after sunset.
function terrainHalo(fx, c, radius, width, lift, base, rim, alpha) {
  if (alpha <= 0.01 || radius < 1 || fx.strips.n > fx.strips.pos.count - 160) return;
  const inner = Math.max(0, radius - width);
  const segments = fx.reducedMotion || fx.fusions.live.length > 2 || fx.casts.live.length > 7 ? 20 : 36;
  for (let i = 0; i <= segments; i++) {
    const a = (TAU * i) / segments,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const x = c.x + dx * radius,
      z = c.z + dz * radius;
    const y = Math.max(0, fx.height(x, z, c.y)) + 1.2;
    haloHeights[i] = y;
    if (!i) fx.strips.start(x, y, z);
    fx.strips.pair(x, y, z, c.x + dx * inner, y + lift, c.z + dz * inner, base, alpha * 0.95, alpha * 0.08);
  }
  fx.strips.end();
  for (let i = 0; i <= segments; i++) {
    const a = (TAU * i) / segments,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const x = c.x + dx * radius,
      z = c.z + dz * radius;
    const y = haloHeights[i] + 0.4;
    if (!i) fx.strips.start(x, y, z);
    fx.strips.pair(x, y, z, x + dx * width * 0.25, y + 0.8, z + dz * width * 0.25, rim, alpha, alpha * 0.67);
  }
  fx.strips.end();
}

function drawStompAndBreath(fx, c, s, gy, bob, breathFrac, chargeGlow) {
  const pixel = giantPixel(fx, c);
  const busy = fx.strips.n > fx.strips.pos.count * 0.68;
  const minimal = busy || fx.reducedMotion;
  // Keep the footprint stationary as the monster takes its next stride.
  if (c.stompT < 0.6 && !minimal) {
    const t = c.stompT / 0.6;
    const x = c.stompX,
      y = c.stompY,
      z = c.stompZ;
    const water = y < 1.8;
    const alpha = 1 - smooth((t - 0.39) / 0.61);
    const spread = easeOut(t * 1.95) * c.stompR;
    if (c.stompT === fx.dt && fx.dt > 0) {
      fx.audio.note(
        'bandpass',
        water ? 2700 : 1600,
        180,
        0.38,
        0.32,
        0.028,
        0.007,
        1.1,
        fx.audio.spatial(x, y, z),
      );
    }
    for (let i = 0; i < 9; i++) {
      const a = c.seed + (TAU * i) / 9;
      const dx = Math.cos(a),
        dz = Math.sin(a);
      const reach = spread * (0.71 + 0.21 * Math.sin(i * 7.5));
      const width = clamp(pixel * 4, 1.35, 5);
      for (let j = 0; j <= 5; j++) {
        const f = j / 5,
          offset = Math.sin(17 * i + 15 * j) * reach * 0.091;
        const px = x + dx * reach * f - dz * offset;
        const pz = z + dz * reach * f + dx * offset;
        const py = Math.max(0, fx.height(px, pz, y)) + 1.4;
        const w = width * (1 - f);
        if (!j) fx.strips.start(px, py, pz);
        fx.strips.pair(
          px - dz * w,
          py,
          pz + dx * w,
          px + dz * w,
          py + 0.32,
          pz - dx * w,
          water ? ice : j === 1 ? amber : tireBrown,
          alpha,
          alpha * 0.84,
        );
      }
      fx.strips.end();
      // Fragments skid outward in short ballistic arcs. The far side of the
      // stomp is still visible from behind the monster at a low angle.
      const radius = c.stompR * (0.16 + 0.69 * t);
      const px = x + dx * radius,
        pz = z + dz * radius;
      const py = Math.max(0, fx.height(px, pz, y)) + (17 + Math.sin(14 * i) * 7) * 4 * t * (1 - t);
      const k = (2.2 + pixel * 1.5) * alpha;
      fx.boxPart(
        px,
        py,
        pz,
        a,
        t * 5,
        t * 8,
        0,
        0,
        0,
        k,
        k * 1.3,
        k * 1.8,
        water ? aqua : i % 2 ? tireBrown : amber,
      );
    }
  }

  if (chargeGlow <= 0 || c.t >= c.life - 1.4) return;
  const mx = c.x + Math.sin(c.yaw) * 20 * s,
    my = gy + 51.5 * s + bob,
    mz = c.z + Math.cos(c.yaw) * 20 * s;
  if (c.breathLeft <= 0) {
    if (c.breathTimer + fx.dt >= 0.55 && fx.dt > 0) {
      fx.audio.note('triangle', 118, 880, 0.27, 0.57, 0, 0.28, 0.8, fx.audio.spatial(mx, my, mz));
    }
    const size = (6 + 12 * chargeGlow) * s;
    fx.fire.add(mx, my, mz, size, size, size, cyan);
    if (minimal) return;
    // Converging motes preview the mouth position before the sweep.
    for (let i = 0; i < 12; i++) {
      const f = (chargeGlow * 1.6 + i * 0.38) % 1;
      const a = i * 2.4 + chargeGlow * 2.4;
      const r = (1 - f) * 37 * s;
      const k = 4.6 * s * Math.sin(f * Math.PI) * smooth(chargeGlow * 5);
      fx.flares.add(
        mx + Math.cos(a) * r,
        my + Math.sin(a * 1.8) * r,
        mz + Math.sin(a) * r,
        k,
        k * 1.9,
        k,
        i % 2 ? aqua : violet,
      );
    }
    return;
  }
  if (minimal) return;
  // Project three traveling wavefronts normal to the actual sloping ray.
  const yaw = c.yaw + (breathFrac - 0.5) * 0.56;
  const reach = 140 * (0.45 + 0.55 * smooth(breathFrac * 2.4));
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw);
  const bx = mx + dx * reach,
    bz = mz + dz * reach;
  const dy = fx.height(bx, bz, c.y) + 1.5 - my;
  const length = Math.hypot(reach, dy);
  for (let j = 0; j < 3; j++) {
    const f = (breathFrac * 3 + j / 3) % 1;
    const alpha = Math.sin(f * Math.PI) * s;
    const cx = mx + dx * f * reach,
      cy = my + f * dy,
      cz = mz + dz * f * reach;
    const radius = (9 + 9 * f) * s;
    for (let i = 0; i <= 18; i++) {
      const a = (TAU * i) / 18,
        u = Math.cos(a),
        v = Math.sin(a);
      const x = dz * u - (dx * dy * v) / length,
        y = (reach * v) / length,
        z = -dx * u - (dz * dy * v) / length;
      if (!i) fx.strips.start(cx + x * radius, cy + y * radius, cz + z * radius);
      fx.strips.pair(
        cx + x * radius,
        cy + y * radius,
        cz + z * radius,
        cx + x * radius * 0.66,
        cy + y * radius * 0.66,
        cz + z * radius * 0.66,
        j % 2 ? aqua : violet,
        alpha,
        alpha * 0.2,
      );
    }
    fx.strips.end();
  }
}

function drawTractorWake(fx, c, uy, s, topR, botR) {
  const x = c.x,
    z = c.z,
    floor = c.y + 2;
  const pixel = giantPixel(fx, c);
  const phase = sat(1 - c.stepTimer / 0.42);
  const fade = (1 - smooth(phase)) * s;
  const minimal = fx.reducedMotion || fx.strips.n > fx.strips.pos.count * 0.68;
  terrainHalo(fx, c, botR * (1.04 + 0.19 * fade), Math.max(5 * pixel, 0.21 * botR), 3, tractorTeal, mint, s);
  if (minimal) return;
  // Pulse upwards from the ground in lockstep with the tractor pickup.
  if (c.stepTimer === 0.42 && fx.dt > 0 && c.t < c.life - 0.8) {
    fx.audio.note('sine', 145, 710, 0.19, 0.37, 0.01, 0.055, 0.8, fx.audio.spatial(x, uy, z));
  }
  const travel = uy - floor - 4 * s;
  for (let j = 0; j < 2; j++) {
    const f = (phase + j * 0.5) % 1;
    const r = botR + (topR - botR) * f;
    fx.strips.ring(
      x,
      floor + f * travel,
      z,
      r * 1.08,
      Math.max(4 * pixel, r * 0.24),
      j ? emerald : ice,
      0.93 * Math.sin(f * Math.PI) * s,
      0,
      TAU,
      4 * s,
    );
  }
  // Counterposed helices trace the debris path up to the underside of the craft.
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i <= 30; i++) {
      const f = i / 30,
        r = botR + (topR - botR) * f;
      const a = TAU * (j * 0.5 + 1.25 * f - c.t * 0.9);
      const dx = Math.cos(a),
        dz = Math.sin(a);
      const px = x + r * dx,
        py = floor + travel * f,
        pz = z + r * dz;
      if (!i) fx.strips.start(px, py, pz);
      const alpha = Math.sin(Math.PI * f) * s;
      fx.strips.pair(
        px,
        py,
        pz,
        px - dx * 3 * s,
        py + 8 * s,
        pz - dz * 3 * s,
        j ? ice : mint,
        0.91 * alpha,
        0.09 * alpha,
      );
    }
    fx.strips.end();
  }
  // Small fragments accelerate and twist inwards. Existing building debris
  // keeps its own simulation and gets ejected at the top of the cone.
  for (let i = 0; i < 10; i++) {
    const u = (c.t * 0.93 + i * 0.1) % 1,
      h = u * u;
    const r = (botR + (topR - botR) * h) * (0.42 + 0.39 * Math.abs(Math.cos(i * 7)));
    const a = i * 2.4 + 4 * c.t + h * 2;
    const k = (2.6 + pixel) * s * Math.sin(u * Math.PI);
    fx.boxPart(
      x + Math.cos(a) * r,
      floor + travel * h,
      z + Math.sin(a) * r,
      a,
      u * 6,
      a * 2,
      0,
      0,
      0,
      k * 1.6,
      k,
      k,
      i % 2 ? chrome : silver,
    );
  }
  const glow = 15 * s * (1 + 0.48 * fade);
  fx.fire.add(x, uy - 5 * s, z, glow, glow * 0.7, glow, emerald);
}

// Only the gameplay owner knows whether this input repaired anything.
CityFX.prototype.repairSuccess = function (x, y, z) {
  if (!this.audio.enabled || !this.audio.ctx) return;
  const sp = this.audio.spatial(x, y, z);
  this.audio.note('triangle', 392, 523, 0.15, 0.59, 0, 0.035, 0.8, sp);
  this.audio.note('sine', 1318.5, 1318.5, 0.11, 0.73, 0.09, 0.014, 0.8, sp);
};

function drawRepairWave(fx, c) {
  const t = c.t;
  if (t >= 1) return false;
  const pixel = giantPixel(fx, c);
  const alpha = 1 - smooth((t - 0.38) / 0.62);
  // Meet the gameplay restoration delay of 0.25 seconds at the outer edge.
  const radius = c.r * (0.05 + 0.95 * sat(t / 0.25) + smooth((t - 0.25) / 0.75) * 0.12);
  const width = Math.max(6 * pixel, 0.17 * c.r);
  terrainHalo(fx, c, radius, width, Math.min(25, width * 1.35), repairTeal, mint, alpha);
  if (fx.reducedMotion || fx.strips.n > fx.strips.pos.count * 0.68) return true;
  // Raising corner guides turn the flat ring into a reconstruction volume.
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const x = c.x + dx * c.r * 0.84,
      z = c.z + dz * c.r * 0.84;
    const u = sat((t - 0.08 - i * 0.015) / 0.68);
    if (!u || u === 1) continue;
    const h = clamp(c.r * 0.62, 34, 74);
    const y = Math.max(0, fx.height(x, z, c.y)) + 1;
    const top = y + h * easeOut(u);
    const w = clamp(c.r * 0.048, 2, 6) + pixel;
    const pulse = Math.sin(u * Math.PI);
    fx.strips.start(x, y, z);
    fx.strips.pair(x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w, mint, 0, 0);
    fx.strips.pair(
      x - dz * w,
      top,
      z + dx * w,
      x + dz * w,
      top,
      z - dx * w,
      mint,
      pulse * 0.64,
      pulse * 0.64,
    );
    fx.strips.end();
    // Each upward chevron is tangent to the circular perimeter.
    for (const side of [-1, 1]) {
      fx.boxPart(
        x,
        top,
        z,
        a,
        0,
        -side * 0.63,
        side * w * 0.55,
        0,
        0,
        w * 1.64 * pulse,
        w * 0.45 * pulse,
        w * 0.42 * pulse,
        ice,
        fx.flares,
      );
    }
  }
  return true;
}
