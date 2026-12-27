// Installed inside the CityFX closure so all three tools share the existing GPU
// buffers, spatial audio mixer and cast lifetime. No persistent scene objects.
(() => {
  const indigo = color(0x4926af);
  const seaBlue = color(0x0062be);
  const iris = color(0x785cff);
  const hotPink = color(0xff478f);
  const right = new T.Vector3();
  const vertical = new T.Vector3();
  const tangent = new T.Vector3();

  // Reserve vertices for other casts. A held laser can have fourteen live
  // instances while a large vortex is still unwinding.
  function dense(fx) {
    return fx.reducedMotion || fx.casts.live.length > 6 || fx.strips.n > fx.strips.pos.count * 0.55;
  }

  // Trigger at the instant simulation time crosses the cue, even in slow motion.
  function cue(fx, c, at, from, to, gain) {
    if (c.t < at || c.t - fx.dt >= at || !fx.audio.enabled || !fx.audio.ctx) return;
    const pan = fx.audio.spatial(c.x, c.y, c.z);
    fx.audio.note('bandpass', from, to, gain, 0.39, 0, 0.025, 2.8, pan);
    fx.audio.note('triangle', from * 0.14, to * 0.1, gain * 0.55, 0.33, 0, 0.012, 0.8, pan);
  }

  // An elongated octahedron aligned with the instantaneous velocity.
  function streak(fx, x, y, z, dx, dy, dz, width, length, tint) {
    axis.set(dx, dy, dz).normalize();
    quat.setFromUnitVectors(up, axis);
    matrix.compose(aim.set(x, y, z), quat, scale.set(width, length, width));
    fx.flares.push(tint);
  }

  // Two orthogonal world vectors set the plane of a rotating ribbon. Keeping
  // the bright leading edge separate gives each partial orbit a direction.
  function orbit(buf, c, y, radius, width, tint, alpha, along, across, angle, sweep = TAU, segments = 36) {
    const arc = sweep < TAU;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const theta = angle + sweep * u;
      const cs = Math.cos(theta),
        sn = Math.sin(theta);
      const dx = along.x * cs + across.x * sn;
      const dy = along.y * cs + across.y * sn;
      const dz = along.z * cs + across.z * sn;
      const x = c.x + radius * dx,
        h = y + radius * dy,
        z = c.z + radius * dz;
      const taper = arc ? u * (1 - smooth((u - 0.86) / 0.14)) : 1;
      if (!i) buf.start(x, h, z);
      const w = width * taper;
      buf.pair(x, h, z, x - dx * w, h - dy * w, z - dz * w, tint, alpha * taper, 0);
    }
    buf.end();
  }

  CityFX.prototype.vortex = function (c) {
    const { x, y, z, t } = c;
    const low = dense(this);
    const env = smooth(t / 0.2) * (1 - smooth((t - 1.49) / 0.77));
    if (env < 0.003) return;
    const r = c.r * (0.46 + 0.54 * env);
    const h = r * (0.65 + 0.48 * easeOut(t / 0.62));
    const spin = c.seed + t * (this.reducedMotion ? 1.4 : 6.1);
    const water = this.isWater(x, z);
    const dark = water ? seaBlue : indigo;
    const light = water ? aqua : lilac;
    const bendX = Math.cos(c.seed + t * 1.7) * r * 0.14;
    const bendZ = Math.sin(c.seed + t * 1.7) * r * 0.14;
    cue(this, c, 0.13, 950, 150, 0.57);
    cue(this, c, 1.31, 1430, 270, 0.41);

    // Ground inflow curls into the foot of the funnel. Windrows follow the
    // actual slope, so the lower half stays visible on hillside districts.
    const streams = low ? 2 : 4;
    for (let j = 0; j < streams; j++) {
      const n = low ? 9 : 17;
      for (let i = 0; i <= n; i++) {
        const f = i / n,
          a = spin * 0.64 + (j * TAU) / streams + 2.8 * f;
        const dx = Math.cos(a),
          dz = Math.sin(a),
          radius = r * (1.04 - 0.93 * f);
        const px = x + dx * radius,
          pz = z + dz * radius;
        const py = Math.max(0, this.height(px, pz, y)) + 2 + r * (0.053 + 0.09 * f);
        const w = r * 0.1 * Math.sin(Math.PI * f);
        if (!i) this.strips.start(px, py, pz);
        this.strips.pair(
          px,
          py,
          pz,
          px - dx * w,
          py + w * 0.62,
          pz - dz * w,
          j % 2 ? white : light,
          env * 0.86,
          0,
        );
      }
      this.strips.end();
    }

    // A shaded inner column and bright outward-facing folds. The widening
    // upper lip bends with the updraft rather than spinning as a rigid cone.
    const folds = low ? 3 : 5;
    const steps = low ? 25 : 43;
    for (let j = 0; j < folds; j++) {
      for (let i = 0; i <= steps; i++) {
        const f = i / steps,
          a = spin + (j * TAU) / folds - f * 10.5;
        const dx = Math.cos(a),
          dz = Math.sin(a);
        const radius = r * (0.071 + 0.37 * f * f + 0.017 * Math.sin(3 * a + f));
        const px = x + radius * dx + f * bendX,
          pz = z + radius * dz + f * bendZ;
        const py = y + 2 + h * f;
        const w = r * (0.048 + f * 0.103);
        const taper = smooth(f * 12) * (1 - smooth((f - 0.8) * 5));
        if (!i) this.strips.start(px, py, pz);
        const tint = j === 0 || j === 3 ? white : j === 2 ? dark : light;
        this.strips.pair(
          px,
          py,
          pz,
          px + w * dx,
          py + w * 0.88,
          pz + w * dz,
          tint,
          0.95 * env * taper,
          0.04 * env * taper,
        );
      }
      this.strips.end();
    }
    const particles = low ? 14 : 38;
    for (let j = 0; j < particles; j++) {
      const f = (j * 0.618 + t * 0.64) % 1,
        a = spin + j * 2.4 - 4 * f;
      const dx = Math.cos(a),
        dz = Math.sin(a),
        radius = r * (0.107 + 0.44 * f * f);
      const px = x + dx * radius + f * bendX,
        pz = z + dz * radius + f * bendZ;
      const py = y + h * f,
        alpha = env * Math.sin(f * Math.PI);
      const size = r * (0.108 + f * 0.21);
      this.puffMesh.add(px, py, pz, size, size * 0.85, 1, j % 3 ? light : dark, alpha * 0.47);
      if (!low && j % 2)
        streak(
          this,
          px + dx * size * 0.5,
          py,
          pz + dz * size * 0.5,
          -dz,
          0.31,
          dx,
          r * 0.018 * alpha,
          size * 0.73 * alpha,
          j % 4 === 1 ? white : aqua,
        );
    }
    const crown = smooth((t - 0.86) / 0.38);
    if (!low && crown > 0) {
      const radius = r * (0.33 + crown * 0.36);
      for (let j = 0; j < 3; j++) {
        this.strips.ring(
          x + bendX,
          y + h,
          z + bendZ,
          radius,
          r * 0.13,
          j ? light : white,
          env * crown,
          spin + (j * TAU) / 3,
          1.94,
          r * 0.045,
        );
      }
    }
  };

  CityFX.prototype.laser = function (c) {
    const { x, y, z, r, t } = c;
    const low = dense(this),
      contact = 1 - smooth(t / 0.46);
    // The first hit is wide. During a drag, previous beams become pencil-thin
    // traces, leaving the current contact point and the city readable.
    const beam = smooth(t / 0.052) * (1 - smooth((t - 0.28) / (low ? 0.27 : 0.54)));
    const heat = 1 - smooth((t - 0.22) / 1.33);
    const rad = r * beam * (0.052 + contact * 0.132);
    cue(this, c, 0.062, 3100, 160, 0.4);
    if (beam > 0.003) {
      // The orbiting emitter is slightly off-axis, avoiding the camera even
      // when aiming straight down. The axis is fixed at the time of firing.
      const dx = c.dx * 0.19,
        dz = c.dz * 0.19;
      aim.set(this.camera.position.x - x, this.camera.position.y - y, this.camera.position.z - z);
      right.set(dx, 1, dz).cross(aim).normalize();
      const height = 1480;
      const layers = low ? 2 : 4;
      for (let j = 0; j < layers; j++) {
        const k = low && j === 1 ? 3 : j;
        const w = rad * (k === 0 ? 2.6 : k === 1 ? 1.87 : k === 2 ? 1.3 : 0.68);
        const tint = k === 0 ? seaBlue : k === 1 ? cyan : k === 2 ? aqua : white;
        const alpha = (k === 0 ? 0.54 : 0.98) * beam;
        this.strips.start(x, y, z);
        for (let i = 0; i <= 1; i++) {
          const d = height * i,
            px = x + d * dx,
            py = y + d,
            pz = z + d * dz;
          this.strips.pair(
            px + w * right.x,
            py + w * right.y,
            pz + w * right.z,
            px - w * right.x,
            py - w * right.y,
            pz - w * right.z,
            tint,
            alpha,
            alpha,
          );
        }
        this.strips.end();
      }
      // A compression wave travels down the shaft and flares at the base.
      if (!low) {
        for (let j = 0; j < 2; j++) {
          const wave = (t * 2.1 + j * 0.5) % 1;
          const d = (1 - wave) * r * 4,
            size = rad * (4 - wave * 1.6);
          this.strips.ring(
            x + dx * d,
            y + d,
            z + dz * d,
            size,
            size * 0.45,
            ice,
            beam * Math.sin(wave * Math.PI),
            0,
            TAU,
            size * 0.35,
          );
        }
      }
    }
    if (heat <= 0.001) return;
    const ring = r * (0.24 + 0.84 * easeOut(t / 0.4));
    this.strips.ring(x, y + 2, z, ring, r * 0.24, seaBlue, contact, 0, TAU, r * 0.2);
    if (!low) this.strips.ring(x, y + 3, z, ring * 0.95, r * 0.1, white, contact);
    const flash = r * (0.6 * contact + 0.12 * heat);
    this.puffMesh.add(x, y + 0.5 * flash, z, flash * 3.5, flash * 2.6, 1, cyan, heat * 0.76);
    this.fire.add(x, y + 0.35 * flash, z, flash * 1.47, flash, flash * 1.47, white);
    if (low) return;
    const frame = this.camera.matrixWorld.elements;
    streak(this, x, y + flash * 0.5, z, frame[0], frame[1], frame[2], flash * 0.23, flash * 4, ice);
    for (let j = 0; j < 17; j++) {
      const a = j * 2.4 + c.seed,
        f = (t * 1.42 + j * 0.061) % 1;
      const vx = Math.cos(a),
        vz = Math.sin(a);
      const dist = r * (0.19 + (0.53 + 0.39 * Math.cos(j)) * f);
      const py = y + r * f * (2.24 + 0.5 * Math.sin(j) - 1.75 * f);
      const w = r * heat * Math.sin(f * Math.PI);
      streak(
        this,
        x + vx * dist,
        py,
        z + vz * dist,
        vx,
        2.24 + 0.5 * Math.sin(j) - 3.5 * f,
        vz,
        w * 0.037,
        w * 0.3,
        j % 3 ? cyan : gold,
      );
    }
  };

  CityFX.prototype.singularity = function (c) {
    const { x, z, r, t, cy } = c;
    const low = dense(this);
    const spin = c.seed + (this.reducedMotion ? 0.68 : 3.8) * t;
    const collapse = smooth((t - 1.81) / 0.34);
    const grow = smooth(t * 3.4) * (1 - 0.83 * collapse);
    const core = r * (0.134 + t * 0.021) * grow;
    if (core <= 0.001) return;
    cue(this, c, 1.81, 210, 2600, 0.55);
    // Camera-facing lens with a true depth-writing core. Tilt the disc to
    // expose its far side and occlude incoming debris at the horizon.
    right.setFromMatrixColumn(this.camera.matrixWorld, 0);
    vertical.setFromMatrixColumn(this.camera.matrixWorld, 1);
    tangent
      .setFromMatrixColumn(this.camera.matrixWorld, 2)
      .multiplyScalar(-0.93)
      .addScaledVector(vertical, 0.37)
      .normalize();
    matrix
      .makeRotationY(t)
      .scale(scale.setScalar(core * 2.08))
      .setPosition(x, cy, z);
    this.rocks.push(obsidian);
    orbit(this.strips, c, cy, core * 1.03, core * 1.03, obsidian, 1, right, vertical, 0);
    orbit(this.strips, c, cy, core * 1.18, core * 0.18, cream, 1, right, vertical, 0);
    if (!low) orbit(this.strips, c, cy, core * 1.68, core * 0.57, hotPink, 0.55, right, vertical, 0);
    orbit(this.strips, c, cy, core * 3, core * 1.8, hotPink, 0.91, right, tangent, 0);
    orbit(this.strips, c, cy, core * 2.42, core * 0.94, gold, 1, right, tangent, 0);
    const arms = low ? 2 : 5;
    for (let j = 0; j < arms; j++) {
      const a = (j * TAU) / arms + spin;
      orbit(
        this.strips,
        c,
        cy,
        core * (1.89 + j * 0.36),
        core * 0.29,
        j % 2 ? lemon : white,
        1,
        right,
        tangent,
        a,
        2.96,
        16,
      );
      // Helices sweep through the surrounding city, accelerating inward.
      const n = low ? 10 : 20;
      for (let i = 0; i <= n; i++) {
        const f = i / n,
          theta = a + f * f * 4.5;
        const radius = r * grow * (1 - f) + core;
        const px = x + radius * Math.cos(theta),
          pz = z + radius * Math.sin(theta);
        const py = cy + Math.sin(theta + j) * radius * 0.14;
        const width = core * 0.38 * Math.sin(f * Math.PI);
        if (!i) this.strips.start(px, py, pz);
        this.strips.pair(px, py, pz, px, py + width, pz, j % 2 ? magenta : iris, 0.86, 0);
      }
      this.strips.end();
    }
    if (low) return;
    for (let i = 0; i < 32; i++) {
      const f = (t * 0.93 + i * 0.618) % 1;
      const angle = spin + i * 2.4 + f * f * 3;
      const dx = Math.cos(angle),
        dz = Math.sin(angle);
      const dist = r * grow * (1 - f * f) + core;
      const size = r * grow * Math.sin(f * Math.PI) * 0.022;
      streak(
        this,
        x + dx * dist,
        cy + dist * Math.sin(i) * 0.24,
        z + dz * dist,
        -dz - dx * f,
        0.18,
        dx - dz * f,
        size,
        size * 5.3,
        i % 3 ? gold : magenta,
      );
    }
  };

  CityFX.prototype.singularityRelease = function (c) {
    const age = c.t - 2.15,
      y = c.cy ?? c.y + c.r * 0.24;
    const u = sat(age / 0.95),
      fade = 1 - smooth(u);
    const radius = c.r * easeOut(u * 1.38);
    const pulse = c.r * (1 - smooth(age / 0.48));
    if (fade < 0.002) return;
    const buf = this.strips;
    buf.ring(c.x, y, c.z, radius * 1.25, radius * 0.32, iris, fade, 0, TAU, radius * 0.13);
    buf.ring(c.x, y + 1, c.z, radius * 1.16, radius * 0.097, cream, fade);
    buf.ring(c.x, c.y + 3, c.z, radius * 0.96, radius * 0.26, magenta, fade);
    if (pulse <= 0.001) return;
    this.puffMesh.add(c.x, y, c.z, pulse * 1.44, pulse * 1.44, 1, hotPink, fade * 0.86);
    this.fire.add(c.x, y, c.z, pulse * 0.63, pulse * 0.63, pulse * 0.63, cream);
    if (dense(this)) return;
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16 + c.seed;
      const dx = Math.cos(a),
        dz = Math.sin(a),
        dy = 0.41 * Math.sin(i * 2.4);
      const d = radius * (0.69 + 0.14 * Math.cos(i));
      streak(
        this,
        c.x + dx * d,
        y + dy * d,
        c.z + dz * d,
        dx,
        dy,
        dz,
        pulse * 0.041,
        pulse * 0.55,
        i % 2 ? gold : lilac,
      );
    }
  };
})();
