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
  const c = this.fusions.alloc();
  Object.assign(c, { x, y, z, r, t: 0, seed: rand(0, TAU), style });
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
  const low = fx.reducedMotion || fx.fusions.live.length > 2 || fx.casts.live.length > 7;
  const opacity = 1 - smooth((u - 0.42) / 0.58);
  const radius = c.r * (fx.reducedMotion ? 1 : 0.12 + 0.88 * easeOut(u * 2.15));
  const width = Math.max(giantPixel(fx, c) * 4.5, c.r * 0.055);
  terrainHalo(fx, c, radius, width, width * 0.55, c.style.base, c.style.rim, opacity);
  c.style.draw(fx, c, u, opacity, low);
  return true;
}

// Hot fragments rise along tapering spirals and peel away from the funnel.
function firestorm(fx, c, u, opacity, low) {
  const turns = low ? 3 : 5;
  const steps = low ? 16 : 30;
  const angle = c.seed + u * (fx.reducedMotion ? 0 : 6.7);
  const radius = c.r * (fx.reducedMotion ? 0.8 : 0.35 + 0.65 * easeOut(u * 1.35));
  const lift = Math.min(c.r * 0.8, 160) * (fx.reducedMotion ? 1 : easeOut(u * 4));
  for (let j = 0; j < turns; j++) {
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = angle + (j * TAU) / turns - 5.8 * f;
      const dx = Math.cos(a),
        dz = Math.sin(a);
      const r = radius * (0.19 + 0.71 * f * f);
      const x = c.x + dx * r,
        z = c.z + dz * r;
      const y = c.y + 5 + lift * f * (1.1 - 0.48 * f);
      const w = radius * 0.13 * Math.sin(Math.PI * f);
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
        opacity * 0.14,
      );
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
  const size = c.r * (0.13 + 0.85 * (fx.reducedMotion ? 0.8 : easeOut(u * 1.38)));
  fx.strips.ring(c.x, h, c.z, size, size * 0.38, electric, opacity, 0, TAU, size * 0.065);
  fx.strips.ring(c.x, h + 1, c.z, size * 0.99, size * 0.07, ice, opacity);
  const steps = low ? 16 : 32;
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i <= steps; i++) {
      const f = i / steps,
        a = spin + j * Math.PI - 5 * f;
      const r = c.r * (0.04 + 0.32 * Math.sin(Math.PI * f));
      const x = c.x + Math.cos(a) * r,
        z = c.z + Math.sin(a) * r;
      const y = h + c.r * f * f * 1.44;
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
  const r = c.r * (fx.reducedMotion ? 0.82 : 1 - smooth(u * 1.55));
  const size = Math.max(15, c.r * 0.33) * opacity;
  fx.fire.add(c.x, y, c.z, size, size, size, ice);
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
  const front = fx.reducedMotion ? 1 : easeOut(u * 1.56);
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
        const rise = low ? 0.47 : Math.sin(Math.PI * sat(age * 2.2));
        const h = c.r * 0.27 * rise * opacity;
        if (h <= 0) continue;
        fx.fire.add(p.x, y + h * 0.48, p.z, w * 2.5, h, w * 2.5, p.water ? aqua : flame);
        if (!low && !p.water)
          fx.boxPart(p.x, y + h, p.z, angle, h * 0.14, angle * 2, 0, 0, 0, w, w * 0.67, w, impactBasalt);
      }
      fx.strips.end();
    }
  }
}
