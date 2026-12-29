// Generate a stable chain path at cast time, then draw each strike on its own clock.
// Generate the fracture once, not once per frame. Both edges of the glow
// follow the same path and stay anchored to the roof through camera motion.
function arcPath(from, to, steps, jitter, lift = 0) {
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      p = new T.Vector3().lerpVectors(from, to, t);
    if (i && i < steps) {
      const w = jitter * Math.sqrt(Math.sin(t * Math.PI));
      p.x += rand(-w, w);
      p.y += 4 * lift * t * (1 - t) + rand(-w, w) * 0.45;
      p.z += rand(-w, w);
    }
    points.push(p);
  }
  return points;
}

CityFX.prototype.initBolt = function (c, targets) {
  const first = targets[0] || c;
  const height = clamp(c.r * 4, 420, 940);
  const cloud = {
    x: first.x + c.dx * height * 0.21,
    y: first.y + height,
    z: first.z + c.dz * height * 0.21,
  };
  const leader = arcPath(cloud, first, 24, height * 0.066);
  c.arcs = [leader];
  c.forks = [];
  c.nextArc = 0;
  for (let i = 10; i <= 22; i += 3) {
    const p = leader[i],
      side = i % 2 ? 1 : -1;
    const reach = height * rand(0.085, 0.17);
    const tip = {
      x: p.x + side * reach,
      y: Math.max(first.y + 5, p.y - reach),
      z: p.z + reach * rand(-0.8, 0.8),
    };
    c.forks.push({ path: arcPath(p, tip, 7, reach * 0.21), start: i / 24 });
  }
  for (let i = 1; i < targets.length; i++) {
    const a = targets[i - 1],
      b = targets[i];
    const span = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    c.arcs.push(arcPath(a, b, 8, clamp(span * 0.21, 3, 16), clamp(span * 0.52, 17, 48)));
  }
  // The final roof discharges into a crown of branching streamers. These
  // stay airborne to distinguish the finish from additional roof hits.
  c.crown = [];
  if (targets.length > 1) {
    const end = targets.at(-1);
    for (let i = 0; i < 6; i++) {
      const theta = c.seed + (i * TAU) / 6;
      const reach = rand(29, 49);
      const tip = {
        x: end.x + Math.cos(theta) * reach,
        y: end.y + rand(14, 43),
        z: end.z + Math.sin(theta) * reach,
      };
      c.crown.push(arcPath(end, tip, 6, 7, 8));
    }
  }
};

// A camera-facing strip stays visible both overhead and at street level.
CityFX.prototype.arcRibbon = function (path, fraction, width, tint, alpha, tail = 0) {
  const last = path.length - 1,
    end = Math.min(last, Math.ceil(fraction * last));
  if (end < 1 || alpha <= 0.005) return;
  this.strips.start(path[0].x, path[0].y, path[0].z);
  for (let j = 0; j <= end; j++) {
    const p = path[j],
      prev = path[Math.max(0, j - 1)],
      next = path[Math.min(last, j + 1)];
    axis.subVectors(next, prev);
    aim.subVectors(this.camera.position, p);
    axis
      .cross(aim)
      .normalize()
      .multiplyScalar(width * (1 - (0.15 * j) / last));
    // Drain each branch from root to tip while keeping the arc anchored.
    const glow = tail ? alpha * (1 - smooth(tail - (0.8 * j) / last)) : alpha;
    this.strips.pair(
      p.x - axis.x,
      p.y - axis.y,
      p.z - axis.z,
      p.x + axis.x,
      p.y + axis.y,
      p.z + axis.z,
      tint,
      glow,
      glow,
    );
  }
  this.strips.end();
};

CityFX.prototype.boltHit = function (c, p, index) {
  const last = index > 0 && index === c.arcs.length - 1;
  if (!index) {
    this.audio.play('thunder', p.x, p.y, p.z);
    this.addDecal(p.x, p.z, 17, 0.5);
    if (this.onImpact) this.onImpact('bolt', p.x, p.y, p.z, c.r);
  } else if (last) {
    this.audio.play('bolt_end', p.x, p.y, p.z);
    this.addDecal(p.x, p.z, 24, 0.5);
    if (this.onImpact) this.onImpact('bolt_end', p.x, p.y, p.z, c.r);
  } else if (index % 2 === 1) {
    this.audio.play('arc', p.x, p.y, p.z, { pitch: 540 * 2 ** (index / c.arcs.length) });
  }
  const burst = !index || last;
  const n = this.reducedMotion ? 3 : last ? 32 : !index ? 24 : 5;
  for (let j = 0; j < n; j++) {
    const s = this.allocStar(),
      theta = (j * TAU) / n,
      speed = burst ? rand(55, 118) : rand(23, 72);
    s.t = 0;
    s.life = burst ? rand(0.32, 0.61) : rand(0.17, 0.38);
    s.petal = false;
    s.plus = false;
    s.x = p.x;
    s.y = p.y + 1;
    s.z = p.z;
    s.vx = Math.cos(theta) * speed;
    s.vy = burst ? rand(19, 92) : rand(8, 54);
    s.vz = Math.sin(theta) * speed;
    s.g = 140;
    s.size = burst ? rand(1.5, 3.3) : rand(1.1, 2.3);
    s.c = j % 3 ? ion : last ? gold : lilac;
  }
};

CityFX.prototype.drawBoltBurst = function (c, p, age, last, unit) {
  const t = sat(age / 0.52);
  const fade = 1 - smooth(t);
  const radius = (last ? 68 : 50) * easeOut(t);
  const tint = last ? lemon : ion;
  // Two-tone shock front, anchored above the roof rather than the ground.
  this.strips.ring(p.x, p.y + 2, p.z, radius, radius * 0.32, electric, fade, 0, TAU, 4);
  this.strips.ring(p.x, p.y + 3, p.z, radius * 0.94, radius * 0.13, tint, fade);
  if (last && !this.reducedMotion) {
    for (let i = 0; i < c.crown.length; i++) {
      const fork = c.crown[i];
      const local = t - (i % 3) * 0.075;
      if (local <= 0) continue;
      const reach = easeOut(local * 3.6);
      const tail = Math.max(0, local - 0.26) * 3.2;
      this.arcRibbon(fork, reach, 3 * unit, electric, fade * 0.88, tail);
      this.arcRibbon(fork, reach, 1.2 * unit, cream, fade, tail);
    }
  }
};

CityFX.prototype.drawBolt = function (c) {
  const { strike, step } = BOLT_TIMING;
  const elapsed = c.t - strike;
  while (c.nextArc < c.arcs.length && elapsed >= c.nextArc * step) {
    const i = c.nextArc++,
      path = c.arcs[i];
    this.boltHit(c, path[path.length - 1], i);
  }
  // Keep the core several pixels wide from street level to full city
  // zoom. Bound the scale to avoid swallowing nearby streets.
  const origin = c.arcs[0].at(-1);
  const depth = this.camera.position.distanceTo(origin);
  const pixel =
    (2 * depth) / ((globalThis.innerHeight || 800) * this.camera.projectionMatrix.elements[5]);
  const unit = clamp(pixel, 0.16, 2.3);
  const visible = Math.min(c.arcs.length, c.nextArc + 1);
  // Reserve space for simultaneous casts in the shared strip buffer.
  const crowded = this.strips.n > this.strips.pos.count * 0.57 || this.reducedMotion;
  for (let i = 0; i < visible; i++) {
    const age = elapsed - i * step,
      path = c.arcs[i],
      p = path[path.length - 1];
    const last = i > 0 && i === c.arcs.length - 1;
    const burst = !i || last;
    const fade = 1 - smooth((age - 0.12) / (burst ? 0.47 : crowded ? 0.17 : 0.34));
    if (fade <= 0) continue;
    const progress = sat(1 + age / (i ? step : strike));
    const width = unit * (i ? 2.25 : 4.1) * (0.62 + 0.38 * fade);
    if (!i && !crowded) {
      for (const fork of c.forks) {
        const reach = sat((progress - fork.start) * 7);
        const tail = Math.max(0, age - 0.22 * fork.start) * 5.6;
        if (tail >= 1.8) continue;
        this.arcRibbon(fork.path, reach, width * 1.25, electric, fade * 0.88, tail);
        this.arcRibbon(fork.path, reach, width * 0.48, ice, fade, tail);
      }
    }
    // Dark edge, cyan sheath and a white-hot core stay distinct against
    // light roofs. Each pulse fades smoothly within its local area.
    if (!crowded) this.arcRibbon(path, progress, width * 4.4, electric, fade * 0.32);
    this.arcRibbon(path, progress, width * 2.45, arcEdge, fade * 0.88);
    if (!crowded) this.arcRibbon(path, progress, width * 1.8, ion, fade * 0.94);
    this.arcRibbon(path, progress, width, last ? cream : white, fade);
    if (age < 0) continue;
    const size =
      (burst ? 25 : 9) * clamp(unit * 1.5, 0.48, 1.5) * (1 - smooth(age / (burst ? 0.29 : 0.17)));
    if (size > 0) {
      this.puffMesh.add(p.x, p.y + 1, p.z, size * 3, size * 3, 1, electric, 0.44 * fade);
      if (!this.reducedMotion) {
        this.fire.add(p.x, p.y + 1, p.z, size * 0.73, size, size * 0.73, last ? gold : ion);
        this.flares.add(p.x, p.y + 1, p.z, size * 2.4, size * 0.16, size * 0.16, ice);
        this.flares.add(p.x, p.y + 1, p.z, size * 0.16, size * 0.16, size * 2.4, ice);
      }
    }
    if (burst && age < 0.52 && !crowded) this.drawBoltBurst(c, p, age, last, unit);
  }
  if (elapsed < (c.arcs.length - 1) * step + 0.59) return true;
  c.arcs = c.forks = c.crown = null;
  return false;
};
