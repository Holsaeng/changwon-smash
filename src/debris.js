// Piece emission and per-frame simulation in the shared CityFX pools.
CityFX.prototype.spawnTreeDebris = function (x, y, z, col, ox, oz) {
  const away = Math.atan2(z - oz, x - ox);
  const leafCol = color(col ?? 0x5eb66a);
  const ground = this.height(x, z, 0);
  const limit = this.debrisLimit();
  for (let i = this.pieces.live.length > limit * 0.7 && this.mobileLoad ? 1 : 0; i < 3; i++) {
    const p = this.pieces.alloc(limit);
    const isTrunk = i === 2;
    p.mesh = this.cubes;
    p.x = x + rand(-1.2, 1.2);
    p.y = isTrunk ? ground + (y - ground) * 0.65 : y + rand(0, 2.5);
    p.z = z + rand(-1.2, 1.2);
    p.bx = x;
    p.bz = z;
    p.sx = isTrunk ? 0.48 : rand(1.7, 2.9);
    p.sy = isTrunk ? rand(3.2, 5.1) : rand(0.17, 0.34);
    p.sz = isTrunk ? 0.48 : rand(1, 1.75);
    p.rx = rand(0, TAU);
    p.ry = rand(0, TAU);
    p.rz = rand(0, TAU);
    p.wx = rand(-8, 8);
    p.wy = rand(-6, 6);
    p.wz = rand(-8, 8);
    p.t = 0;
    p.sleep = false;
    p.hits = 0;
    p.probe = 0;
    p.shrink = 1;
    p.floor = ground;
    p.g = isTrunk ? 88 : 43;
    p.c = (p.c || new T.Color()).copy(isTrunk ? bark : leafCol).multiplyScalar(rand(0.85, 1.12));
    const a = away + rand(-0.65, 0.65),
      spd = rand(12, 34);
    p.vx = Math.cos(a) * spd;
    p.vz = Math.sin(a) * spd;
    p.vy = isTrunk ? rand(14, 32) : rand(8, 18);
    p.wind = false;
    p.life = rand(1.9, 3.2);
  }
  this.dust(
    x,
    y,
    z,
    Math.cos(away) * 8,
    rand(5, 10),
    Math.sin(away) * 8,
    rand(4, 8),
    rand(0.45, 0.85),
    leafCol,
    x,
    z,
  );
};

CityFX.prototype.spawnCarDebris = function (x, y, z, col, vx, vy, vz, bus = false) {
  const bodyCol = color(col ?? 0xe8664d);
  const p = this.pieces.alloc();
  p.mesh = this.cubes;
  p.x = x;
  p.y = y;
  p.z = z;
  p.bx = x;
  p.bz = z;
  p.sx = bus ? 2.7 : 2.1;
  p.sy = bus ? 2.2 : 1.25;
  p.sz = bus ? 9.4 : 4.7;
  p.rx = rand(0, TAU);
  p.ry = rand(0, TAU);
  p.rz = rand(0, TAU);
  p.wx = rand(-9, 9);
  p.wy = rand(-7, 7);
  p.wz = rand(-9, 9);
  p.t = 0;
  p.sleep = false;
  p.hits = 0;
  p.probe = 0;
  p.shrink = 1;
  p.floor = this.height(x, z, 0);
  p.g = 98;
  p.c = (p.c || new T.Color()).copy(bodyCol);
  p.vx = vx;
  p.vy = vy;
  p.vz = vz;
  p.wind = false;
  p.life = rand(2.6, 3.9);
  for (let i = 0; i < 2; i++) {
    const w = this.pieces.alloc();
    w.mesh = this.cubes;
    w.x = x + rand(-1, 1);
    w.y = y + 0.5;
    w.z = z + rand(-1, 1);
    w.bx = x;
    w.bz = z;
    w.sx = 0.8;
    w.sy = 0.8;
    w.sz = 0.8;
    w.rx = 0;
    w.ry = 0;
    w.rz = 0;
    w.wx = rand(-12, 12);
    w.wy = rand(-10, 10);
    w.wz = rand(-12, 12);
    w.t = 0;
    w.sleep = false;
    w.hits = 0;
    w.probe = 0;
    w.shrink = 1;
    w.floor = p.floor;
    w.g = 95;
    w.c = (w.c || new T.Color()).setHex(0x263441);
    w.vx = vx * rand(0.7, 1.25) + rand(-8, 8);
    w.vy = vy * rand(0.8, 1.2) + 6;
    w.vz = vz * rand(0.7, 1.25) + rand(-8, 8);
    w.wind = false;
    w.life = rand(1.8, 2.9);
  }
  this.dust(x, y + 1, z, vx * 0.2, 8, vz * 0.2, rand(5, 9), rand(0.45, 0.75), flame, x, z);
};

// An action near the edge of a loaded tile can reach buildings whose
// high-detail render fields have not been computed yet.

CityFX.prototype.breakBuilding = function (b, tool, x, z, combo = 1) {
  const isInd = !!(
    b.industrial ||
    b.type === 'industrial' ||
    b.type === 'factory' ||
    b.type === 'warehouse'
  );
  b = this.dimensions(b);
  const pts = outline(b),
    n = pts.length;
  const scaleB = Math.min(38, Math.max(5, Math.sqrt(b.w * b.d)));
  const live = this.pieces.live.length;
  const limit = this.debrisLimit();
  const crowded = this.mobileLoad > 0 && live >= limit * 0.35;
  const dense = crowded && live >= limit * 0.65;
  const budget = dense ? 7 : crowded ? 12 : live < 700 ? 36 : live < 1600 ? 17 : 8;
  const wall = color(b.color ?? 0xdbcdbb),
    roof = color(b.roof ?? 0x96a9ad);
  startCollapse(this, b, x, z, wall, roof, tool);
  const h = Math.max(1, b.h),
    big = tool === 'meteor' || tool === 'singularity',
    wind = tool === 'vortex';
  const quake = tool === 'quake',
    laser = tool === 'laser',
    sing = tool === 'singularity',
    bolt = tool === 'bolt';
  const kick = big ? 25 : quake ? 17 : laser ? 20 : bolt ? 23 : 11,
    away = Math.atan2(b.z - z, b.x - x);
  // Give heavy wall slabs a shared outward impulse. At the epicentre
  // retain radial motion instead of biasing all pieces towards +X.
  const impulse = kick * Math.min(1, Math.hypot(b.x - x, b.z - z) / scaleB);
  const outwardX = Math.cos(away) * impulse, outwardZ = Math.sin(away) * impulse;
  const cast = wind && this.casts.live.find((c) => c.x === x && c.z === z && c.tool === 'vortex');
  const r = cast ? cast.r : 165;
  let spent = 0;
  const piece = (mesh, px, py, pz, w, height, d, angle, tint) => {
    const p = this.pieces.alloc(limit);
    p.mesh = mesh;
    p.finish = b.finish;
    p.glintOff = false;
    p.strike = tool;
    p.x = px;
    p.y = py;
    p.z = pz;
    p.bx = b.x;
    p.bz = b.z;
    p.sx = w;
    p.sy = height;
    p.sz = d;
    p.rx = 0;
    p.ry = angle;
    p.rz = 0;
    p.wx = rand(-4, 4);
    p.wy = rand(-3, 3);
    p.wz = rand(-4, 4);
    p.t = 0;
    p.sleep = false;
    p.hits = 0;
    p.probe = 0;
    p.shrink = Math.min(1, 14 / Math.max(w, height, d));
    p.floor = b.y;
    p.g = 106 + 1.28 * h;
    p.c = (p.c || new T.Color()).copy(tint).multiplyScalar(rand(0.82, 1.08));
    if (mesh === this.panels && b.finish === 'glass') p.c.lerp(ice, 0.32);
    const dir = Math.atan2(pz - b.z, px - b.x) + rand(-0.52, 0.52);
    const v = kick * rand(0.44, 1.23);
    if (sing) {
      p.vx = (x - px) * 0.45 + Math.cos(dir) * 8;
      p.vz = (z - pz) * 0.45 + Math.sin(dir) * 8;
      p.vy = rand(14, 38);
    } else if (bolt) {
      // A local upward impulse at each roof keeps the moving discharge readable.
      p.vx = Math.cos(dir) * v;
      p.vz = Math.sin(dir) * v;
      p.vy = kick * rand(0.26, 1.62);
      p.c.lerp(ion, 0.18);
    } else {
      const weight = mesh === this.panels ? 0.94 : 0.61;
      p.vx = outwardX * weight + Math.cos(dir) * v;
      p.vz = outwardZ * weight + Math.sin(dir) * v;
      p.vy = kick * rand(quake ? 0.35 : -0.2, big || laser ? 1.85 : quake ? 1.55 : 1.25);
    }
    p.wind = wind;
    if (wind) {
      p.cx = x;
      p.cz = z;
      p.radius = Math.hypot(px - x, pz - z);
      p.r = r;
      p.y0 = py;
      p.phi = Math.atan2(pz - z, px - x);
      p.turn = rand(5.7, 8.6);
      p.lift = r * rand(0.59, 1.13);
      p.life = rand(0.93, 1.4);
    } else {
      p.life = rand(2.68, 4.45);
    }
    spent++;
    return p;
  };
  // Subdivide the largest roof triangles first. The initial silhouette
  // follows the actual polygon, including concave footprints.
  // Reuse the renderer's triangulation unless outline removed vertices.
  // Only the new array is sorted or subdivided, never the shared roof.
  const indices = b.tri?.length && n * 2 === b.poly?.length ? b.tri : T.ShapeUtils.triangulateShape(pts, []);
  const faces = indices.map(([a, u, v]) => [pts[a], pts[u], pts[v]]);
  const tgt = Math.min(Math.floor(budget * 0.33), Math.max(3, Math.floor(scaleB / 2.6)));
  while (faces.length && faces.length < tgt) {
    let best = 0,
      edge = 0,
      longest = 9;
    faces.forEach((face, i) => {
      for (let k = 0; k < 3; k++) {
        const len = face[k].distanceToSquared(face[(k + 1) % 3]);
        if (len > longest) {
          longest = len;
          edge = k;
          best = i;
        }
      }
    });
    if (longest === 9) break;
    const tri = faces[best],
      a = tri[edge],
      u = tri[(edge + 1) % 3],
      v = tri[(edge + 2) % 3];
    const center = new T.Vector2().addVectors(a, u).multiplyScalar(0.5);
    faces[best] = [a, center, v];
    faces.push([center, u, v]);
  }
  if (faces.length > tgt) {
    const area = (f) =>
      Math.abs((f[1].x - f[0].x) * (f[2].y - f[0].y) - (f[2].x - f[0].x) * (f[1].y - f[0].y));
    faces.sort((a, b) => area(b) - area(a));
  }
  for (let i = 0; i < Math.min(faces.length, tgt); i++) {
    let [a, u, v] = faces[i];
    if ((u.x - a.x) * (v.y - a.y) < (u.y - a.y) * (v.x - a.x)) [u, v] = [v, u];
    const p = piece(
      this.roofs,
      (a.x + u.x + v.x) / 3,
      b.y + h - 0.25,
      (a.y + u.y + v.y) / 3,
      1,
      0.59,
      1,
      0,
      roof,
    );
    p.ax = u.x - a.x;
    p.az = u.y - a.y;
    p.dx = v.x - a.x;
    p.dz = v.y - a.y;
    p.shrink = Math.min(1, 21 / Math.max(1, u.distanceTo(a), v.distanceTo(a), v.distanceTo(u)));
  }
  // Preserve wall lengths and orientations. Reduce panel density in
  // crowded scenes instead of emitting a full tower for every footprint.
  let perimeter = 0;
  for (let i = 0; i < n; i++) perimeter += pts[i].distanceTo(pts[(i + 1) % n]);
  const wallBudget = Math.max(4, budget - spent - Math.floor(0.14 * budget));
  const rows = Math.max(1, Math.min(Math.ceil(h / 6), Math.floor(wallBudget / Math.max(4, n))));
  const height = h / rows,
    start = Math.floor(rand(0, n));
  let available = wallBudget;
  for (let i = 0; i < n && available >= rows; i++) {
    const a = pts[(start + i) % n],
      u = pts[(start + i + 1) % n];
    const dx = u.x - a.x,
      dz = u.y - a.y,
      length = Math.hypot(dx, dz);
    if (length < 0.18) continue;
    const columns = Math.max(
      1,
      Math.min(
        Math.ceil(length / 7),
        Math.round(((length / perimeter) * wallBudget) / rows),
        Math.floor(available / rows) - Math.min(n - i - 1, Math.floor(available / rows) - 1),
      ),
    );
    const angle = -Math.atan2(dz, dx);
    for (let j = 0; j < columns; j++) {
      const f = (j + 0.5) / columns;
      for (let k = 0; k < rows; k++) {
        piece(
          this.panels,
          a.x + dx * f,
          b.y + height * (k + 0.5),
          a.y + dz * f,
          (length / columns) * 0.99,
          height * 0.98,
          0.73,
          angle,
          wall,
        );
      }
      available -= rows;
    }
  }
  for (let i = 0; !dense && i < 0.15 * budget; i++) {
    const a = pts[i % n],
      s = rand(0.43, 1.35) + scaleB * 0.03;
    const p = piece(
      this.cubes,
      a.x,
      b.y + h * rand(0.3, 0.92),
      a.y,
      s,
      s * rand(0.3, 1),
      s * 0.64,
      rand(0, TAU),
      i % 2 ? wall : roof,
    );
    p.vy += kick * 0.67;
    p.wx *= 2;
    p.wz *= 2;
  }
  const count = dense ? 2 : crowded ? 3 : budget > 17 ? 11 : 5;
  const puffCol = wind || sing || bolt ? lilac : laser ? ice : smoke;
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / count,
      v = rand(5, 14);
    this.dust(
      b.x + Math.cos(a) * scaleB * 0.37,
      b.y + scaleB * 0.1,
      b.z + Math.sin(a) * scaleB * 0.37,
      v * Math.cos(a) + outwardX * (wind || sing ? 0 : 0.33),
      rand(4, 11),
      v * Math.sin(a) + outwardZ * (wind || sing ? 0 : 0.33),
      scaleB * rand(0.56, 1.16) + 5,
      rand(0.62, 1.18),
      i % 3 ? puffCol : cream,
      b.x,
      b.z,
      quake || (!wind && !sing && i % 2 === 0),
    );
  }
  if (!big && !wind) {
    const speed = 36 + scaleB * 1.3,
      sparkCol = bolt ? ion : laser ? cyan : quake ? amber : gold;
    const sparks = dense ? 2 : crowded ? 5 : 9;
    for (let i = 0; i < sparks; i++) {
      const a = (TAU * i) / sparks + rand(-0.08, 0.08),
        p = this.allocStar(b);
      p.x = b.x + Math.cos(a) * scaleB * 0.21;
      p.z = b.z + Math.sin(a) * scaleB * 0.21;
      p.y = b.y + h * 0.93;
      p.vy = speed * rand(0.1, 0.63);
      p.vx = Math.cos(a) * speed;
      p.vz = Math.sin(a) * speed;
      p.g = speed * 3;
      p.plus = false;
      p.petal = false;
      p.t = 0;
      p.size = rand(0.036, 0.064) * speed;
      p.life = rand(0.18, 0.34);
      p.c = i % 3 ? sparkCol : cream;
    }
  }
  if (!wind && (tool === 'smash' || Math.random() < 0.32)) {
    this.addDecal(b.x, b.z, scaleB * 0.72, laser || bolt ? 0.5 : sing ? 1 : 0);
  }
  // Decorative factory blasts must not evict a pending attack or boss.
  if (isInd && !wind && this.casts.live.length < (this.mobileLoad ? 8 : 20)) {
    const ch = this.casts.alloc();
    ch.tool = 'chain';
    ch.x = b.x;
    ch.y = b.y + Math.min(h * 0.5, 8);
    ch.z = b.z;
    ch.r = Math.max(16, Math.min(44, scaleB * 1.45));
    ch.t = -rand(0.16, 0.44);
    ch.hit = false;
    ch.seed = rand(0, TAU);
  }
  const vol = Math.max(1, (b.w * b.d * h) / 350);
  this.audio.play('crack', b.x, b.y + h * 0.5, b.z, { vol, combo });
};

CityFX.prototype.drawPiece = function (p) {
  if (p.t >= p.life) return false;
  // Active singularity gravity pull wakes & spirals nearby debris inward.
  const wells = this.activeWells;
  if (wells && wells.length && !p.wind) {
    for (let wi = 0; wi < wells.length; wi++) {
      const w = wells[wi],
        dx = w.x - p.x,
        dy = w.cy - p.y,
        dz = w.z - p.z;
      const dist2 = dx * dx + dy * dy + dz * dz,
        maxR = w.r * 1.45;
      if (dist2 < maxR * maxR) {
        p.sleep = false;
        p.hits = 0;
        const dist = Math.max(4, Math.sqrt(dist2));
        const pull = (1 - dist / maxR) * 210 + 45;
        const inv = 1 / dist;
        p.vx += (dx * inv * pull - dz * inv * pull * 0.62) * this.dt;
        p.vz += (dz * inv * pull + dx * inv * pull * 0.62) * this.dt;
        p.vy += (dy * inv * pull + p.g * 0.75) * this.dt;
        p.vx *= Math.max(0.7, 1 - 1.2 * this.dt);
        p.vz *= Math.max(0.7, 1 - 1.2 * this.dt);
        p.vy *= Math.max(0.7, 1 - 1.2 * this.dt);
        p.life = Math.max(p.life, p.t + 1.4);
      }
    }
  }
  // Active UFO tractor beam pulls nearby debris upward in a swirling cone before dropping.
  const beams = this.activeBeams;
  if (beams && beams.length && !p.wind) {
    for (let bi = 0; bi < beams.length; bi++) {
      const u = beams[bi],
        dx = u.x - p.x,
        dz = u.z - p.z,
        d2 = dx * dx + dz * dz;
      if (d2 < u.beamR * u.beamR && p.y < u.uy) {
        p.sleep = false;
        p.hits = 0;
        const d = Math.max(2, Math.sqrt(d2)),
          inv = 1 / d;
        if (p.y > u.uy - 14) {
          // Eject outward near the saucer belly so debris rains down!
          p.vx = -dx * inv * rand(26, 48);
          p.vz = -dz * inv * rand(26, 48);
          p.vy = rand(-4, 10);
        } else {
          const pull = 56 * (1 - d / u.beamR) + 18;
          p.vx += (dx * inv * pull - dz * inv * 46) * this.dt;
          p.vz += (dz * inv * pull + dx * inv * 46) * this.dt;
          p.vy += (p.g + 148) * this.dt;
          p.vx *= Math.max(0.75, 1 - 1.4 * this.dt);
          p.vz *= Math.max(0.75, 1 - 1.4 * this.dt);
          p.vy = Math.min(58, p.vy);
        }
        p.life = Math.max(p.life, p.t + 1.3);
      }
    }
  }
  if (!p.sleep) {
    p.rx += p.wx * this.dt;
    p.ry += p.wy * this.dt;
    p.rz += p.wz * this.dt;
    if (p.wind) {
      const u = p.t / p.life,
        a = p.phi + p.turn * p.t * (0.51 + 0.6 * u);
      const r = p.radius * (1 - smooth(u * 1.72)) + p.r * (0.047 + 0.34 * u * u) * smooth(u * 3);
      p.x = p.cx + Math.cos(a) * r;
      p.z = p.cz + Math.sin(a) * r;
      p.y = p.y0 + p.lift * u * (0.42 + 0.58 * u);
      if (u > 0.72) {
        const omega = p.turn * (0.51 + 1.2 * u);
        const vTan = Math.min(95, r * omega * 0.46 + 28),
          vOut = rand(22, 48);
        p.vx = -Math.sin(a) * vTan + Math.cos(a) * vOut;
        p.vz = Math.cos(a) * vTan + Math.sin(a) * vOut;
        p.vy = rand(18, 44);
        p.wind = false;
        p.hits = 0;
        p.sleep = false;
        p.life = p.t + rand(1.5, 2.6);
      }
    } else {
      p.x += p.vx * this.dt;
      p.z += p.vz * this.dt;
      p.y += (p.vy - 0.5 * p.g * this.dt) * this.dt;
      p.vy -= p.g * this.dt;
      p.probe -= this.dt;
      if (p.probe <= 0) {
        p.floor = this.height(p.x, p.z, p.floor);
        p.probe = p.y - p.floor > 7 ? 0.11 : 0.064;
      }
    }
  }
  const k =
    smooth((p.life - p.t) / (p.wind ? 0.32 : 0.58)) * (1 - (1 - p.shrink) * smooth((p.t - 0.07) / 0.42));
  if (p.sleep && p.t - p.landed >= 0.24) quat.copy(p.rest);
  else {
    quat.setFromEuler(rot.set(p.rx, p.ry, p.rz));
    if (p.sleep) quat.slerp(p.rest, smooth((p.t - p.landed) / 0.24));
  }
  matrix.makeRotationFromQuaternion(quat);
  const e = matrix.elements;
  if (p.mesh === this.roofs) {
    for (let i = 0; i < 3; i++) {
      const x = e[i],
        z = e[8 + i];
      e[i] = (x * p.ax + z * p.az) * k;
      e[4 + i] *= p.sy * k;
      e[8 + i] = (x * p.dx + z * p.dz) * k;
    }
  } else matrix.scale(scale.set(p.sx * k, p.sy * k, p.sz * k));
  const bottom =
    p.mesh === this.roofs
      ? (e[1] + e[9]) / 3 - Math.min(0, e[1], e[9]) + 0.5 * Math.abs(e[5])
      : 0.5 * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]));
  if (!p.wind && (p.sleep || p.y <= p.floor + bottom)) {
    p.y = p.floor + bottom + 0.07;
    if (!p.sleep && p.vy < 0) {
      if (p.hits === 0 && p.vy < -14 && Math.random() < 0.22)
        this.dust(
          p.x,
          p.floor + 1,
          p.z,
          p.vx * 0.43,
          5,
          p.vz * 0.43,
          rand(5, 13),
          0.66,
          smoke,
          p.bx,
          p.bz,
          true,
        );
      p.vy *= -0.31;
      p.vx *= 0.61;
      p.vz *= 0.61;
      p.wx *= 0.48;
      p.wy *= 0.55;
      p.wz *= 0.48;
      p.sleep = ++p.hits >= 3 || p.vy < 2;
      if (p.sleep) {
        // Resolve the last edge contact onto a broad face instead of
        // leaving a thin wall implausibly balanced on one corner.
        p.landed = p.t;
        p.rest = p.rest || new T.Quaternion();
        if (p.mesh === this.panels) axis.set(0, 0, 1);
        else axis.set(0, 1, 0);
        axis.applyQuaternion(quat);
        aim.set(rand(-0.18, 0.18), axis.y >= 0 ? 1 : -1, rand(-0.18, 0.18)).normalize();
        p.rest.setFromUnitVectors(axis, aim).multiply(quat);
      }
    }
  }
  // Only shape the rendered piece after bounce tests. Changing the physical
  // hull would shift contacts and the game's shared random sequence.
  const panel = p.mesh === this.panels, roof = p.mesh === this.roofs;
  const glass = panel && p.finish === 'glass';
  let px = p.x, py = p.y, pz = p.z;
  let tint = p.c;
  if ((panel || roof) && p.finish && p.finish !== 'plain') {
    if (this.slowFrames >= 3 || this.reducedMotion || this.limitDetails) p.glintOff = true;
    if (glass) {
      const split = smooth(p.t / 0.19);
      matrix.scale(scale.set(1 - split * 0.32, 1 - split * 0.16, 0.18));
      // A short specular sweep on the rotating front or back face.
      if (this.shardSun && this.camera && !p.glintOff && !p.sleep && p.t < 0.36) {
        aim.copy(this.camera.position).sub(p).normalize().add(this.shardSun).normalize();
        const facing = Math.abs(axis.set(e[8], e[9], e[10]).normalize().dot(aim));
        const shine = smooth((facing - 0.91) / 0.09) * (1 - p.t / 0.36);
        tint = shade.copy(p.c).lerp(white, shine).multiplyScalar(1 + 1.5 * shine);
      }
    } else if (panel && p.finish === 'concrete') {
      // Flat exposed floor edges break up otherwise uniform wall rectangles.
      if (p.wx < 0) matrix.scale(scale.set(1, 1 - 0.69 * smooth(p.t / 0.32), 1));
    } else if (roof && p.finish === 'tile') {
      const chip = 1 - 0.54 * smooth(p.t / 0.23);
      matrix.scale(scale.set(chip, 0.62, chip));
    } else if (roof && p.finish === 'metal') {
      matrix.scale(scale.set(1, 0.22, 1));
    }
    if (!p.sleep && !p.hits && !this.reducedMotion && !this.limitDetails && p.t < 0.68) {
      const lift = p.t * (1 - p.t / 0.68) * 5.88;
      if (roof && p.finish === 'metal') py += 3.4 * lift;
      if (glass || roof) {
        if (p.wind || p.strike === 'singularity') py += 4 * lift;
        else if (p.strike === 'meteor' || p.strike === 'smash') {
          px += p.vx * lift * 0.13;
          pz += p.vz * lift * 0.13;
        }
      }
      // Redirect existing airborne debris toward the newest combo only.
      for (let i = this.fusions.live.length - 1; i >= 0; i--) {
        const f = this.fusions.live[i], dx = f.x - px, dz = f.z - pz;
        if (f.dimmed || dx * dx + dz * dz > f.r * f.r) continue;
        const bend = lift * smooth(f.t / 0.16) * (f.id === 'collapse' ? 0.17 : -0.075);
        px += dx * bend;
        pz += dz * bend;
        break;
      }
    }
  }
  matrix.setPosition(px, py, pz);
  p.mesh.push(tint);
  // A brief sky reflection as a glazed panel tumbles. Only the upper
  // corner catches light; use the existing additive batch, no new shards.
  if (panel && (!p.finish || p.finish === 'plain') && p.t < 0.34 && p.wx > 2.3 && !this.reducedMotion &&
      !p.sleep && this.mobileLoad < 0.7) {
    const glint = sat(1 - Math.abs(Math.abs(e[9]) - 0.42) * 10);
    const size = Math.min(p.sx, p.sy, 8) * glint * (1 - p.t / 0.34);
    if (size > 0.15) {
      const gx = p.x + (e[0] + e[4]) * 0.49;
      const gy = p.y + (e[1] + e[5]) * 0.49;
      const gz = p.z + (e[2] + e[6]) * 0.49;
      this.flares.add(gx, gy, gz, size * 0.18, size, size * 0.18, ice);
      this.flares.add(gx, gy, gz, size * 0.65, size * 0.13, size * 0.65, white);
    }
  }
  const above = p.y - p.floor;
  if (above < 17 && (!this.limitDetails || p.sx > 3 || p.sy > 4)) {
    const w = Math.min(25, 2 + Math.abs(e[0]) + Math.abs(e[4]) + Math.abs(e[8]));
    const d = Math.min(25, 2 + Math.abs(e[2]) + Math.abs(e[6]) + Math.abs(e[10]));
    this.shadows.add(px, p.floor + 0.19, pz, w, d, 1, shadow, 0.27 * k * sat(1 - above / 17));
  }
  return true;
};
