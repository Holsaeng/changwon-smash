// Visual events only. The gameplay clock decides what took damage and when.
const fusionStyles = {
  firestorm: { base: impactCrust, rim: lemon, draw: firestorm, pitch: 720, end: 2900 },
  collapse: { base: arcEdge, rim: cyan, draw: collapse, pitch: 2800, end: 170 },
  collision: { base: tealArmor, rim: mint, draw: collision, pitch: 4300, end: 610 },
  fracture: { base: impactInk, rim: amber, draw: fracture, pitch: 1200, end: 90 },
};

CityFX.prototype.fusion = function (id, x, y, z, r) {
  if (!Object.hasOwn(fusionStyles, id) || ![x, y, z, r].every(Number.isFinite) || r <= 0) return;
  const style = fusionStyles[id];
  // Only retire older light in this footprint. Keep all impact clocks intact.
  for (const older of this.fusions.live) {
    if ((older.x - x) ** 2 + (older.z - z) ** 2 < r * r) older.dimmed = true;
  }
  for (const p of this.puffs.live) {
    if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) p.opacity *= 0.36;
  }
  const c = this.fusions.alloc();
  Object.assign(c, { id, x, y, z, r, t: 0, seed: rand(0, TAU), style, dimmed: false, trimGlow: false });
  // Freeze the direction of the crossfire at launch, even if the camera moves.
  const frame = this.camera.matrixWorld.elements;
  c.dx = frame[0];
  c.dz = frame[2];
  c.faults = id === 'fracture' ? makeFaults(this, c) : null;
  const audio = this.audio;
  if (!audio.enabled || !audio.ctx || audio.voices.size > 64) return;
  const pan = audio.spatial(x, y, z);
  audio.note('triangle', 144, 39, 0.39, 0.52, 0, 0.007, 0.8, pan);
  audio.note('bandpass', style.pitch, style.end, 0.57, 0.61, 0.01, 0.035, 2, pan);
  audio.note('lowpass', style.end * 1.9, 180, 0.38, 0.48, 0.22, 0.014, 0.9, pan);
};

function drawFusion(fx, c) {
  const u = c.t / 1.14;
  if (u >= 1) return false;
  const low = fx.reducedMotion || fx.limitDetails || fx.mobileLoad > 0.74 || fx.fusions.live.length > 2 || fx.casts.live.length > 7;
  // Let the signature colour outlast the bright core, using the existing
  // terrain rim. Latch cuts so a recovering frame rate cannot rekindle it.
  c.trimGlow ||= fx.reducedMotion || c.dimmed || (fx.mobileLoad > 0 && fx.slowFrames >= 3);
  const strength = c.dimmed ? 0.24 : fx.reducedMotion ? 0.68 : 1;
  const opacity = strength * (1 - smooth((u - 0.37) / 0.49));
  const glow = c.trimGlow ? opacity : 1 - smooth((u - 0.49) / 0.51);
  const front = c.style === fusionStyles.collapse ? (u - 0.19) * 2.65 : u * 2.15;
  const radius = c.r * (fx.reducedMotion ? 1 : 0.12 + 0.88 * easeOut(front));
  const width = Math.max(giantPixel(fx, c) * 4.5, c.r * 0.055);
  terrainHalo(fx, c, radius, width, width * 0.55, c.style.base, c.style.rim, glow);
  if (opacity > 0.01) c.style.draw(fx, c, u, opacity, low);
  return true;
}

const stormLeaf = color(0x83ad38);
const stormLeafTip = color(0xd2d84a);
const liftedPavement = color(0x657284);

// Hot fragments rise along tapering spirals and peel away from the funnel.
function firestorm(fx, c, u, opacity, low) {
  const turns = low ? 3 : 5;
  const steps = low ? 16 : 30;
  // Pull low ribbons inward first, then unfurl their tips into a rising column.
  const pull = fx.reducedMotion ? 1 : smooth(u / 0.23);
  const rise = fx.reducedMotion ? 0.85 : easeOut((u - 0.16) * 2.25);
  const angle = c.seed + (fx.reducedMotion ? 0 : u * 6.7 + pull * 1.6);
  const radius = c.r * (1 - 0.67 * pull + 0.67 * rise);
  const lift = Math.min(c.r * 1.12, 215) * (0.09 + 0.91 * rise);
  // Sample the same vortex analytically at staggered heights. No new
  // particle allocations or random draws that could affect boss movement.
  if (!fx.reducedMotion) {
    const count = low ? 6 : 15;
    for (let i = 0; i < count; i++) {
      const t = (u - (i % 5) * 0.065) * 1.46;
      if (t <= 0 || t >= 1) continue;
      const a = angle + i * 2.4 + 1.4 * t;
      const d = c.r * (0.94 - 0.67 * smooth(3 * t) + 0.49 * t * t);
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      const y = c.y + 3 + Math.min(c.r * 1.2, 235) * t * (0.75 + 0.22 * Math.sin(i));
      const s = Math.min(7, c.r * 0.038) * opacity * smooth(t * 8) * (1 - smooth((t - 0.8) * 5));
      if (i % 3) {
        fx.boxPart(x, y, z, t * 17, a, Math.cos(a * 2), 0, 0, 0,
          s * 1.6, s * 0.14, s * 0.74, i % 2 ? stormLeaf : stormLeafTip);
      } else {
        fx.flares.add(x, y, z, s * 0.51, s * 2.4, s * 0.51, amber);
      }
    }
  }
  for (let j = 0; j < turns; j++) {
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = angle + (j * TAU) / turns - 5.8 * f;
      const dx = Math.cos(a),
        dz = Math.sin(a);
      const r = radius * (0.19 + 0.71 * f * f + (1 - pull) * 0.28 * (1 - f));
      const x = c.x + dx * r,
        z = c.z + dz * r;
      const y = c.y + 5 + lift * f * (1.1 - 0.32 * f);
      const w = radius * (low ? 0.22 : 0.17) * Math.sin(Math.PI * f);
      if (!i) fx.strips.start(x, y, z);
      fx.strips.pair(
        x,
        y,
        z,
        x - dx * w,
        y + w,
        z - dz * w,
        i < steps * 0.7 ? flame : gold,
        opacity,
        opacity * 0.35,
      );
      // Keep the hot spine legible over bright roofs even with fewer ribbons.
      if (i === (steps >> 1) || i === steps - 3) {
        const glow = w * opacity;
        fx.puffMesh.add(x, y, z, w * 3, w * 2.5, 1, flame, opacity * 0.52);
        fx.fire.add(x, y, z, glow * 0.32, glow * 1.05, glow * 0.32, lemon);
      }
      if (!low && i % 5 === 2) {
        const size = w * 0.38 * opacity;
        fx.fire.add(x, y, z, size, size * 1.7, size, lemon);
        fx.boxPart(x, y, z, a, a * 2, u * 7, 0, 0, 0, size * 0.75, size * 0.51, size, impactCrust);
      }
    }
    fx.strips.end();
  }
}

// A curved beam falls into the lens. A sharp white edge escapes the dark disc.
function collapse(fx, c, u, opacity, low) {
  const spin = c.seed + (fx.reducedMotion ? 0 : u * 4);
  const h = c.y + Math.min(55, c.r * 0.26);
  const pinch = fx.reducedMotion ? 1 : smooth(u / 0.19);
  const release = fx.reducedMotion ? 0.8 : easeOut((u - 0.19) * 2.2);
  const size = c.r * (0.57 - 0.51 * pinch + 0.92 * release);
  const core = c.r * (0.03 + 0.11 * pinch) * (1 - release) * opacity;
  if (core > 0) fx.fire.add(c.x, h, c.z, core, core, core, ice);
  fx.strips.ring(c.x, h, c.z, size, size * 0.38, electric, opacity, 0, TAU, size * 0.065);
  fx.strips.ring(c.x, h + 1, c.z, size * 0.99, size * (0.11 - release * 0.075), ice, opacity);
  const steps = low ? 16 : 32;
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i <= steps; i++) {
      const f = i / steps,
        a = spin + j * Math.PI - 5 * f;
      const r = c.r * (0.025 + (0.4 - 0.31 * pinch) * Math.sin(Math.PI * f));
      const x = c.x + Math.cos(a) * r,
        z = c.z + Math.sin(a) * r;
      const y = h + c.r * f * f * (1.44 - 1.15 * release);
      const w = c.r * (1 - f) * 0.075;
      if (!i) fx.strips.start(x, y, z);
      fx.strips.pair(x, y, z, x + w * c.dx, y + w, z + w * c.dz, j ? cyan : magenta, opacity, opacity * 0.24);
    }
    fx.strips.end();
  }
}

// Two opposed cones meet in mid-air. The sparks travel in a vertical plane.
function collision(fx, c, u, opacity, low) {
  const y = c.y + Math.max(36, c.r * 0.38);
  const r = c.r * (fx.reducedMotion ? 0.82 : 1 - smooth(u * 3.8));
  const size = Math.max(15, c.r * 0.33) * opacity;
  const flash = size * (fx.reducedMotion ? 0.42 : 1 - 0.85 * smooth((u - 0.18) / 0.24));
  fx.fire.add(c.x, y, c.z, flash, flash * 1.25, flash, ice);
  // Two incoming wakes compress into the seam, then vent to either side.
  if (!fx.reducedMotion && u < 0.29) {
    const travel = smooth(u / 0.22);
    const w = c.r * (0.48 - 0.26 * travel);
    const h = c.r * (0.14 + 0.4 * travel);
    const fade = 0.74 * opacity * (1 - smooth((u - 0.19) * 10));
    for (let side = -1; side <= 1; side += 2) {
      const d = c.r * side * (0.87 - 0.83 * travel);
      fx.puffMesh.add(c.x + d * c.dx, c.y + h * 0.28, c.z + d * c.dz, w, h, 1,
        fx.raining ? impactMist : fx.smokeColor, fade);
    }
  }
  if (!fx.reducedMotion && u > 0.16) {
    const count = low ? 2 : 4;
    for (let i = -count; i <= count; i++) {
      const offset = i / count;
      const t = (u - 0.16 - Math.abs(offset) * 0.17) * 1.55;
      if (t <= 0 || t >= 1) continue;
      const rise = easeOut(t);
      const side = c.r * offset * (0.13 + 0.81 * rise);
      const height = c.r * rise * (fx.raining ? 0.7 : 1) *
        (1.1 - 0.43 * Math.abs(offset) + 0.13 * Math.cos(i * 4.1));
      fx.puffMesh.add(c.x + side * c.dx, c.y + height * 0.63, c.z + side * c.dz,
        c.r * (0.33 + 0.26 * rise), height * 1.54, 1, fx.raining ? impactMist : i % 2 ? fx.smokeColor : cream,
        0.69 * opacity * (1 - t));
    }
  }
  for (const side of [-1, 1]) {
    const tint = side > 0 ? mint : neonPink;
    for (let j = 0; j < 2; j++) {
      const w = r * (j ? 0.05 : 0.18);
      const x = c.x + side * c.dx * r,
        z = c.z + side * c.dz * r;
      const h = y + side * r * 0.46;
      fx.strips.start(c.x, y, c.z);
      fx.strips.pair(c.x, y - w * 0.28, c.z, c.x, y + w * 0.28, c.z, j ? white : tint, opacity, opacity);
      fx.strips.pair(x, h - w, z, x, h + w, z, j ? white : tint, 0, 0);
      fx.strips.end();
    }
    const reach = c.r * (fx.reducedMotion ? 0.52 : easeOut(u * 1.7));
    const n = low ? 4 : 8;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.25) * Math.PI) / n;
      const dx = c.dx * Math.cos(a) * side,
        dz = c.dz * Math.cos(a) * side,
        dy = Math.sin(a) * side;
      const d = reach * (0.18 + 0.14 * Math.sin(i * 7.3));
      strikeWedge(
        fx,
        c.x + dx * d,
        y + dy * d,
        c.z + dz * d,
        dx,
        dy,
        dz,
        reach * 0.56,
        size * 0.15,
        tint,
        opacity,
      );
    }
  }
}

// Each serrated fault is frozen at impact and flowers outward in sequence.
function fracture(fx, c, u, opacity, low) {
  const front = fx.reducedMotion ? 1 : u * 1.85;
  for (const { path, dx, dz, angle } of c.faults) {
    for (let layer = 0; layer < 2; layer++) {
      const tint = layer ? lemon : impactInk;
      fx.strips.start(c.x, c.y, c.z);
      for (let j = 0; j < path.length; j++) {
        const p = path[j],
          age = front - j / (path.length - 1);
        if (age < 0) break;
        const w = p.width * (layer ? 0.94 : 2.1);
        const y = p.y + 0.5 + layer;
        fx.strips.pair(
          p.x - dz * w,
          y,
          p.z + dx * w,
          p.x + dz * w,
          y,
          p.z - dx * w,
          p.water ? cyan : tint,
          opacity,
          opacity,
        );
        if (layer || j % 3 !== 1) continue;
        const flight = sat(age * 1.55);
        const rise = fx.reducedMotion ? 0.47 : 4 * flight * (1 - flight);
        const h = c.r * 0.27 * rise * opacity;
        if (h <= 0) continue;
        fx.fire.add(p.x, y + h * 0.48, p.z, w * 2.5, h, w * 2.5, p.water ? aqua : flame);
        if (!p.water && !fx.reducedMotion && (!low || j % 2)) {
          // Slabs hinge away from the crack and settle back onto the slope.
          const side = j % 2 ? 1 : -1;
          const lip = side * w * (1.3 + rise);
          const slab = w * 2.2 * smooth(flight * 8) * (1 - smooth((flight - 0.8) * 5));
          fx.boxPart(p.x - dz * lip, p.y + 0.5 * h, p.z + dx * lip,
            -angle, side * rise * 0.84, 0.24 * rise, 0, 0, 0,
            slab * 1.62, slab * 0.28, slab, liftedPavement);
        }
      }
      fx.strips.end();
    }
  }
}
