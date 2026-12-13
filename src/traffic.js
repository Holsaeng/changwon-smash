/* Living Changwon miniature traffic: streets, Machang Bridge, Masan Bay boats & OSM trains. */
(() => {
  const T = THREE,
    limit = 74,
    trainLimit = 6;
  const spacing = {
    primary: 145,
    secondary: 177,
    tertiary: 235,
    trunk: 200,
    residential: 485,
    unclassified: 475,
  };
  const paint = [0xfbf9f1, 0xe8664d, 0x47b4f1, 0xffce49, 0xfaf6ed, 0x66d4bb, 0xb8c7df, 0x43546e, 0xfff5ea];
  const buses = [0x1dc5bb, 0x4892ed, 0xffa03d, 0x68b64a];
  const boatColors = [0xe75a4b, 0x2788d8, 0xf6b63b, 0x22b5a3, 0x345582, 0xf5f8fb, 0xeb7844, 0x42a7e5];
  const excluded = new Set(['water', 'riverbank', 'wetland', 'forest', 'wood']);
  const modulo = (v, m) => v - Math.floor(v / m) * m;
  const matrix = new T.Matrix4(),
    tint = new T.Color();

  // Scenic Masan Bay & Jinhae Bay boat route seeds (validated against surface(x,z)<=0.1 at runtime).
  const BOAT_SEEDS = [
    // Main shipping lanes passing right under Machang Bridge
    { mode: 'lane', x: -590, z: 4050, dx: 140, dz: 980, type: 'ferry', speed: 11.5, color: 0x2788d8 },
    { mode: 'lane', x: -510, z: 4020, dx: 120, dz: -920, type: 'ferry', speed: 10.2, color: 0xe75a4b },
    { mode: 'lane', x: -720, z: 3960, dx: 180, dz: 760, type: 'fishing', speed: 7.4, color: 0xf6b63b },
    // Inner Masan Bay & Masan Port
    { mode: 'loop', x: -1180, z: 1920, rx: 320, rz: 460, type: 'ferry', speed: 9.6, color: 0x22b5a3 },
    { mode: 'loop', x: -1450, z: 1120, rx: 240, rz: 320, type: 'fishing', speed: 6.8, color: 0xeb7844 },
    { mode: 'loop', x: -860, z: 2720, rx: 360, rz: 420, type: 'yacht', speed: 9.1, color: 0xf5f8fb },
    { mode: 'loop', x: -1320, z: 3120, rx: 280, rz: 350, type: 'fishing', speed: 6.4, color: 0x42a7e5 },
    { mode: 'loop', x: -420, z: 2350, rx: 280, rz: 340, type: 'yacht', speed: 8.6, color: 0xf5f8fb },
    // South of Machang Bridge & Outer Masan Bay
    { mode: 'loop', x: -620, z: 5280, rx: 460, rz: 380, type: 'ferry', speed: 10.8, color: 0x345582 },
    { mode: 'loop', x: 380, z: 5540, rx: 520, rz: 420, type: 'yacht', speed: 9.4, color: 0xf5f8fb },
    { mode: 'loop', x: -1150, z: 5920, rx: 380, rz: 340, type: 'fishing', speed: 7.1, color: 0xe75a4b },
    // Jinhae Bay coastal patrol routes
    { mode: 'loop', x: 2250, z: 6900, rx: 620, rz: 440, type: 'ferry', speed: 11.2, color: 0x2788d8 },
    { mode: 'loop', x: 4750, z: 7350, rx: 580, rz: 420, type: 'fishing', speed: 7.5, color: 0x22b5a3 },
    { mode: 'loop', x: 6850, z: 8450, rx: 540, rz: 420, type: 'yacht', speed: 9.2, color: 0xf6b63b },
  ];

  function pathFor(road) {
    const [kind, p] = road,
      n = p.length / 2;
    if (!spacing[kind] || n < 2) return null;
    const dist = new Float32Array(n);
    for (let i = 1; i < n; i++)
      dist[i] = dist[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
    const len = dist[n - 1];
    if (len < 49) return null;
    const seed = Math.round(p[0] * 71 + p[1] * 31 + len * 137) ^ 0x8db36c3a;
    const random = rng(seed),
      count = Math.floor(len / spacing[kind] + random());
    if (!count) return null;
    const width = roadW[kind],
      fleet = [],
      gap = len / count;
    const initial = random() * gap,
      fast = width >= 10;
    // Reverse the lane as well as the arc-length direction for opposing cars.
    for (let i = 0; i < count; i++) {
      const bus = fast && random() < 0.17,
        colors = bus ? buses : paint;
      fleet.push({
        start: initial + gap * (i + 0.24 * random()),
        dir: random() < 0.5 ? 1 : -1,
        speed: (fast ? 10 : 6) + random() * 3,
        bus,
        color: colors[Math.floor(random() * colors.length)],
        lane: width * (width > 11 ? (random() < 0.49 ? 0.125 : 0.34) : 0.237),
        deadUntil: 0,
      });
    }
    return { p, dist, len, fleet, clearFlags: new Uint8Array(Math.ceil(len / 6) + 1) };
  }

  function railPathFor(road) {
    const [kind, p] = road,
      n = p.length / 2;
    if (kind !== 'rail' || n < 2) return null;
    const dist = new Float32Array(n);
    for (let i = 1; i < n; i++)
      dist[i] = dist[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
    const len = dist[n - 1];
    if (len < 115) return null;
    const seed = Math.round(p[0] * 53 + p[1] * 97 + len * 191) ^ 0x4b545831;
    const random = rng(seed);
    const count = Math.max(1, Math.min(2, Math.floor(len / 680) + 1));
    const trains = [],
      cycle = len + 92;
    for (let i = 0; i < count; i++) {
      const ktx = random() < 0.58;
      trains.push({
        start: (i / count + random() * 0.35) * cycle,
        dir: random() < 0.5 ? 1 : -1,
        speed: ktx ? 26 + random() * 6 : 19 + random() * 4.5,
        ktx,
        cars: 4,
        deadUntil: 0,
      });
    }
    return { p, dist, len, cycle, trains };
  }

  function sample(path, d, out) {
    const { p, dist } = path;
    let lo = 0,
      hi = dist.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (d < dist[mid]) hi = mid;
      else lo = mid;
    }
    const f = (d - dist[lo]) / Math.max(0.001, dist[hi] - dist[lo]);
    out.x = p[lo * 2] + (p[hi * 2] - p[lo * 2]) * f;
    out.z = p[lo * 2 + 1] + (p[hi * 2 + 1] - p[lo * 2 + 1]) * f;
    return out;
  }

  // Match the ground mesh triangle, including the tilt of each road.
  function grade(t, x, z, out) {
    const g = t.ground.geometry,
      n = g.parameters.widthSegments,
      step = tileSize / n;
    const u = (x - t.x) / step,
      v = (z - t.z) / step;
    const i = clamp(u | 0, 0, n - 1),
      j = clamp(v | 0, 0, n - 1);
    const a = clamp(u - i, 0, 1),
      b = clamp(v - j, 0, 1),
      h = g.attributes.position.array,
      stride = (n + 1) * 3;
    const k = j * stride + i * 3 + 1;
    if (a + b <= 1) {
      const dx = h[k + 3] - h[k],
        dz = h[k + stride] - h[k];
      out.y = h[k] + a * dx + b * dz;
      out.gx = dx / step;
      out.gz = dz / step;
    } else {
      const y = h[k + stride + 3],
        dx = y - h[k + stride],
        dz = y - h[k + 3];
      out.y = y - (1 - a) * dx - (1 - b) * dz;
      out.gx = dx / step;
      out.gz = dz / step;
    }
  }
  const inside = (x, z, b, r) => x >= b.l - r && x <= b.r + r && z >= b.u - r && z <= b.v + r;
  function clearRoad(mask, x, z, r) {
    const cover = land(x, z);
    if (cover === 10 || cover === 80 || cover === 90) return false;
    for (const a of mask.areas) if (inside(x, z, a.bb, 0) && pointIn(x, z, a[2])) return false;
    for (const road of mask.crossings) {
      const d = roadW[road[0]] * 0.5 + r;
      if (!inside(x, z, road.bb, d)) continue;
      const p = road[1];
      for (let i = 2; i < p.length; i += 2) {
        const dx = p[i] - p[i - 2],
          dz = p[i + 1] - p[i - 1],
          u = x - p[i - 2],
          v = z - p[i - 1];
        const f = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1), 0, 1);
        if ((u - f * dx) ** 2 + (v - f * dz) ** 2 < d * d) return false;
      }
    }
    return true;
  }

  function isOpenWater(x, z, pad = 24) {
    if (typeof surface !== 'function' || typeof heights === 'undefined' || !heights) return false;
    if (surface(x, z) > 0.1) return false;
    if (
      pad > 0 &&
      (surface(x + pad, z) > 0.12 ||
        surface(x - pad, z) > 0.12 ||
        surface(x, z + pad) > 0.12 ||
        surface(x, z - pad) > 0.12)
    )
      return false;
    return true;
  }

  window.MiniTraffic = class MiniTraffic {
    constructor(scene) {
      this.time = 0;
      this.next = 0;
      this.routes = [];
      this.railRoutes = [];
      this.cache = new WeakMap();
      this.railCache = new WeakMap();
      this.masks = new WeakMap();
      this.samples = Array.from({ length: 3 }, () => ({}));
      const cube = new T.BoxGeometry();
      const batch = (geom, material, count) => {
        const m = new T.InstancedMesh(geom, material, count);
        m.setColorAt(0, tint);
        m.instanceColor.setUsage(T.DynamicDrawUsage);
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);
        m.frustumCulled = false;
        m.raycast = () => {};
        m.count = 0;
        scene.add(m);
        return m;
      };
      this.body = batch(cube, new T.MeshLambertMaterial(), limit * 12 + 520);
      this.body.receiveShadow = true;
      this.lamps = batch(cube, new T.MeshBasicMaterial(), limit * 4 + 180);
      const wakeGeo = new T.PlaneGeometry(1, 1);
      wakeGeo.rotateX(-Math.PI / 2);
      this.wakes = batch(
        wakeGeo,
        new T.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          side: T.DoubleSide,
        }),
        84,
      );
      this.wakes.renderOrder = 2;
      this.bridgeFleet = this.buildBridgeFleet();
      this.boats = null;
      this.activeTrain = null;
    }
    getTrainTarget() {
      return this.activeTrain
        ? { x: this.activeTrain.x, y: this.activeTrain.y, z: this.activeTrain.z }
        : null;
    }
    buildBridgeFleet() {
      const random = rng(0x4d434252),
        list = [];
      for (let i = 0; i < 12; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const bus = i % 5 === 0,
          colors = bus ? buses : paint;
        list.push({
          frac: (i + random() * 0.42) / 12,
          dir,
          lane: dir * 5.5,
          speed: (bus ? 13.5 : 16.5) + random() * 4.5,
          bus,
          color: colors[Math.floor(random() * colors.length)],
          deadUntil: 0,
          wasIntact: false,
          lx: 0,
          ly: 0,
          lz: 0,
          lfx: 1,
          lfz: 0,
        });
      }
      return list;
    }
    buildBoats() {
      if (typeof surface !== 'function' || typeof heights === 'undefined' || !heights) return [];
      const random = rng(0x4d534259),
        out = [];
      for (let idx = 0; idx < BOAT_SEEDS.length; idx++) {
        const s = BOAT_SEEDS[idx];
        let cx = s.x,
          cz = s.z;
        if (!isOpenWater(cx, cz, 26)) {
          let found = false;
          search: for (let rad = 120; rad <= 840; rad += 120) {
            for (let k = 0; k < 8; k++) {
              const a = (k * Math.PI) / 4,
                tx = cx + Math.cos(a) * rad,
                tz = cz + Math.sin(a) * rad;
              if (isOpenWater(tx, tz, 26)) {
                cx = tx;
                cz = tz;
                found = true;
                break search;
              }
            }
          }
          if (!found) continue;
        }
        const phase = random() * Math.PI * 2;
        if (s.mode === 'lane') {
          let k = 1;
          for (; k >= 0.25; k -= 0.15) {
            let ok = true;
            for (let j = 0; j <= 12; j++) {
              const u = -1 + (2 * j) / 12;
              if (!isOpenWater(cx + s.dx * k * u, cz + s.dz * k * u, 20)) {
                ok = false;
                break;
              }
            }
            if (ok) break;
          }
          if (k < 0.25) continue;
          const dx = s.dx * k,
            dz = s.dz * k,
            len = Math.max(120, Math.hypot(dx, dz) * 2);
          out.push({
            mode: 'lane',
            x: cx,
            z: cz,
            dx,
            dz,
            len,
            type: s.type,
            speed: s.speed,
            color: s.color || boatColors[idx % boatColors.length],
            phase,
            dir: idx % 2 ? 1 : -1,
            deadUntil: 0,
          });
        } else {
          let k = 1;
          for (; k >= 0.25; k -= 0.15) {
            let ok = true;
            for (let j = 0; j < 16; j++) {
              const a = (j * Math.PI) / 8;
              if (!isOpenWater(cx + Math.cos(a) * s.rx * k, cz + Math.sin(a) * s.rz * k, 20)) {
                ok = false;
                break;
              }
            }
            if (ok) break;
          }
          if (k < 0.25) continue;
          const rx = s.rx * k,
            rz = s.rz * k;
          const perim = Math.max(200, Math.PI * (3 * (rx + rz) - Math.sqrt((3 * rx + rz) * (rx + 3 * rz))));
          out.push({
            mode: 'loop',
            x: cx,
            z: cz,
            rx,
            rz,
            omega: (s.speed / perim) * Math.PI * 2 * (idx % 2 ? 1 : -1),
            type: s.type,
            speed: s.speed,
            color: s.color || boatColors[idx % boatColors.length],
            phase,
            deadUntil: 0,
          });
        }
      }
      return out;
    }
    collect(range) {
      this.x = cam.x;
      this.z = cam.z;
      this.range = range;
      this.next = this.time + 1;
      const paths = new Set(),
        rails = new Set(),
        r = range + 103,
        rr = range + 220;
      between(cam.x - rr, cam.z - rr, cam.x + rr, cam.z + rr, (t) => {
        for (const road of t.rs) {
          const kind = road[0];
          if (kind === 'rail') {
            if (!inside(cam.x, cam.z, road.bb, rr)) continue;
            if (!this.railCache.has(road)) this.railCache.set(road, railPathFor(road));
            const rp = this.railCache.get(road);
            if (rp) rails.add(rp);
            continue;
          }
          if (!spacing[kind] || !inside(cam.x, cam.z, road.bb, r)) continue;
          if (!this.cache.has(road)) this.cache.set(road, pathFor(road));
          const path = this.cache.get(road);
          if (path) paths.add(path);
        }
      });
      this.routes = Array.from(paths);
      this.railRoutes = Array.from(rails);
    }
    part(mesh, dx, dy, dz, w, h, length, c) {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      const k = this.scale,
        a = this.fx,
        b = this.fz;
      const x = k * (-b * dx - a * dz),
        z = k * (a * dx - b * dz);
      const gx = this.gx,
        gz = this.gz;
      matrix.set(
        -b * w * k,
        0,
        -a * length * k,
        this.x0 + x,
        (a * gz - b * gx) * w * k,
        h * k,
        -(a * gx + b * gz) * length * k,
        this.y + gx * x + gz * z + dy * k,
        a * w * k,
        0,
        -b * length * k,
        this.z0 + z,
        0,
        0,
        0,
        1,
      );
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count++, tint.setHex(c));
    }
    wakePart(dx, dz, w, length, yawOff, c) {
      const m = this.wakes;
      if (m.count >= m.instanceMatrix.count) return;
      const k = this.scale,
        a = this.fx,
        b = this.fz;
      const x = this.x0 + k * (-b * dx - a * dz),
        z = this.z0 + k * (a * dx - b * dz);
      const cs = Math.cos(yawOff),
        sn = Math.sin(yawOff);
      const rx = a * cs - b * sn,
        rz = a * sn + b * cs;
      matrix.set(
        -rz * w * k,
        0,
        -rx * length * k,
        x,
        0,
        1,
        0,
        0.24,
        rx * w * k,
        0,
        -rz * length * k,
        z,
        0,
        0,
        0,
        1,
      );
      m.setMatrixAt(m.count, matrix);
      m.setColorAt(m.count++, tint.setHex(c));
    }
    hitBlast(x, z, blasts, mult = 1.05) {
      for (let ci = 0; ci < blasts.length; ci++) {
        const c = blasts[ci];
        if (c.tool === 'restore' || c.tool === 'ripple' || c.tool === 'firework' || c.t < 0) continue;
        if (c.tool === 'meteor' && !c.hit && c.t < 0.45) continue;
        const dx = x - c.x,
          dz = z - c.z,
          q = Math.hypot(dx, dz);
        if (q < c.r * mult) return { c, dx, dz, q };
      }
      return null;
    }
    draw(v) {
      const b = this.body,
        bus = v.bus,
        w = bus ? 2.74 : 2.14,
        d = bus ? 10.8 : 4.97;
      const bottom = bus ? 1.21 : 0.86,
        top = bus ? 2.92 : 1.78,
        half = w * 0.5;
      this.part(b, 0, 0.19, 0, w * 0.95, 0.33, d * 0.94, 0x323a4a);
      this.part(b, 0, 0.3 + bottom * 0.5, 0, w, bottom, d, v.color);
      this.part(
        b,
        0,
        (top + 0.3 + bottom) * 0.5,
        bus ? 0 : 0.17,
        w * 0.91,
        top - 0.3 - bottom,
        bus ? d - 0.1 : d * 0.62,
        0x304659,
      );
      this.part(
        b,
        0,
        top + 0.067,
        bus ? 0 : 0.24,
        w * 0.9,
        0.18,
        bus ? d : d * 0.53,
        bus ? 0xe6eee8 : v.color,
      );
      if (bus) {
        this.part(b, 0, top + 0.29, 0.92, w * 0.58, 0.32, 2.98, 0xb4c4cc);
        for (let j = -2; j <= 2; j++) this.part(b, 0, 2.17, j * 1.79, w * 0.94, 1.42, 0.13, v.color);
      } else this.part(b, 0, 1.44, 0.26, w * 0.94, 0.62, 0.13, v.color);
      const dark =
        (typeof night !== 'undefined' && night) || (typeof weather !== 'undefined' && weather !== 'day');
      for (const s of [-1, 1]) {
        this.part(
          b,
          0,
          bus ? 0.53 : 0.39,
          s * d * 0.31,
          w + 0.08,
          bus ? 0.9 : 0.63,
          bus ? 0.99 : 0.7,
          0x263441,
        );
        this.part(
          this.lamps,
          s * half * 0.64,
          bus ? 0.99 : 0.82,
          -d * 0.5,
          dark ? 0.58 : 0.42,
          0.27,
          0.12,
          0xfff4bc,
        );
        this.part(this.lamps, s * half * 0.64, bus ? 0.99 : 0.82, d * 0.5, 0.39, 0.24, 0.12, 0xff4435);
      }
    }
    drawBoat(bt, dark) {
      const b = this.body,
        ferry = bt.type === 'ferry',
        yacht = bt.type === 'yacht';
      const w = ferry ? 5.4 : yacht ? 3.2 : 3.7,
        d = ferry ? 17.8 : yacht ? 9.6 : 11.2;
      const hullH = ferry ? 1.65 : yacht ? 1.05 : 1.2;
      // Lower hull & waterline trim
      this.part(b, 0, hullH * 0.45, 0, w, hullH, d, ferry ? 0x264461 : bt.color);
      // Tapered bow block
      this.part(b, 0, hullH * 0.52, -d * 0.56, w * 0.54, hullH * 0.9, d * 0.26, ferry ? 0x264461 : bt.color);
      // Deck / white superstructure
      this.part(
        b,
        0,
        hullH + 0.48,
        ferry ? 0.4 : 0.55,
        w * 0.88,
        ferry ? 1.45 : 0.82,
        d * (ferry ? 0.72 : 0.56),
        0xf8f9fb,
      );
      // Bridge glass band
      this.part(
        b,
        0,
        hullH + (ferry ? 1.52 : 1.12),
        ferry ? -1.4 : -0.35,
        w * 0.74,
        ferry ? 0.95 : 0.62,
        d * (ferry ? 0.42 : 0.34),
        0x213b54,
      );
      // Upper roof / funnel or mast
      if (ferry) {
        this.part(b, 0, hullH + 2.18, -1.1, w * 0.76, 0.32, d * 0.46, 0xffffff);
        this.part(b, 0, hullH + 3.1, 2.6, 1.3, 1.8, 2.1, bt.color);
      } else if (yacht) {
        this.part(b, 0, hullH + 1.52, 0.1, w * 0.62, 0.24, d * 0.34, bt.color);
      } else {
        this.part(b, 0, hullH + 1.52, -0.35, w * 0.68, 0.26, d * 0.32, 0xeef3f6);
        this.part(b, 0, hullH + 2.5, -0.2, 0.32, 2.1, 0.32, 0xd8e0e6);
      }
      // Navigation lights (port red, starboard green, mast/cabin warm at sunset/night)
      if (dark) {
        this.part(this.lamps, -w * 0.46, hullH + 1.05, -d * 0.2, 0.42, 0.42, 0.42, 0xff473e);
        this.part(this.lamps, w * 0.46, hullH + 1.05, -d * 0.2, 0.42, 0.42, 0.42, 0x3ff09c);
        this.part(
          this.lamps,
          0,
          hullH + (ferry ? 3.9 : 2.6),
          ferry ? -1.4 : -0.2,
          0.52,
          0.52,
          0.52,
          0xfff2ba,
        );
      } else if (ferry) {
        this.part(this.lamps, 0, hullH + 3.85, -1.4, 0.4, 0.4, 0.4, 0xfff2ba);
      }
      // Crisp translucent white V-wake behind stern
      const pulse = 1 + 0.1 * Math.sin(this.time * 4.2 + bt.phase);
      const armLen = (ferry ? 24 : yacht ? 14 : 16) * pulse,
        armW = ferry ? 1.65 : 1.1;
      const wakeCol = dark ? 0x9cb9ce : 0xffffff;
      const ang = 0.28,
        sn = Math.sin(ang),
        cs = Math.cos(ang);
      for (const side of [-1, 1]) {
        this.wakePart(
          side * (w * 0.34 + sn * armLen * 0.5),
          d * 0.42 + cs * armLen * 0.5,
          armW,
          armLen,
          -side * ang,
          wakeCol,
        );
      }
      this.wakePart(0, d * 0.5 + armLen * 0.34, w * 0.42, armLen * 0.62, 0, dark ? 0x8eaac0 : 0xeaf9ff);
    }
    drawTrainCar(tr, isHead, isTail, dark) {
      const b = this.body,
        w = 3.1,
        len = 14.2,
        ktx = tr.ktx;
      const bodyCol = ktx ? 0xf6f9fd : 0xf3f0e8;
      const stripeCol = ktx ? 0x1b62d4 : 0xe25345;
      // Undercarriage / bogies
      this.part(b, 0, 0.42, 0, w * 0.88, 0.76, len * 0.92, 0x2a3442);
      // Lower body
      this.part(b, 0, 1.52, 0, w, 1.55, len, bodyCol);
      // Signature KTX blue / commuter coral stripe
      this.part(b, 0, 1.58, 0, w + 0.08, 0.48, len + 0.04, stripeCol);
      // Dark tinted panoramic window band
      this.part(b, 0, 2.52, 0, w + 0.03, 0.76, len * 0.92, 0x1f354a);
      // Curved roof cap
      this.part(b, 0, 3.12, 0, w * 0.88, 0.48, len * 0.96, ktx ? 0xe3ecf5 : 0xdcd9d0);
      // Streamlined nose on head/tail cars
      if (isHead) {
        this.part(b, 0, 1.45, -len * 0.56, w * 0.78, 1.55, 2.4, ktx ? 0x1b62d4 : bodyCol);
        this.part(b, 0, 2.22, -len * 0.52, w * 0.68, 0.75, 1.8, 0x1b2e40);
        for (const s of [-1, 1])
          this.part(this.lamps, s * 0.82, 1.18, -len * 0.66, dark ? 0.62 : 0.46, 0.34, 0.18, 0xfff6c8);
      }
      if (isTail) {
        this.part(b, 0, 1.45, len * 0.56, w * 0.78, 1.55, 2.4, ktx ? 0x1b62d4 : bodyCol);
        for (const s of [-1, 1]) this.part(this.lamps, s * 0.82, 1.18, len * 0.66, 0.46, 0.3, 0.18, 0xff3b30);
      }
    }
    updateBridge(blasts) {
      if (
        typeof machangBridge === 'undefined' ||
        !machangBridge ||
        typeof machangBridge.sampleDeck !== 'function'
      )
        return;
      const bdx = cam.x + 576,
        bdz = cam.z - 4042;
      if (cam.dist >= 1850 || bdx * bdx + bdz * bdz >= 1600 * 1600) return;
      const len = machangBridge.length || 2200;
      const bridgeFar = clamp((1850 - cam.dist) / 280, 0, 1);
      if (bridgeFar < 0.04) return;
      for (const v of this.bridgeFleet) {
        if (v.deadUntil > this.time) {
          v.wasIntact = false;
          continue;
        }
        const d = modulo(v.frac * len + v.dir * v.speed * this.time, len);
        const edge = Math.min(d, len - d);
        if (edge < 8) {
          v.wasIntact = false;
          continue;
        }
        const s = machangBridge.sampleDeck(d, v.lane);
        const intact = !!(
          s &&
          s.intact !== false &&
          (!machangBridge.isIntactAt || machangBridge.isIntactAt(d))
        );
        if (!intact) {
          if (v.wasIntact) {
            v.deadUntil = this.time + 10;
            v.wasIntact = false;
            const kx = s && Number.isFinite(s.x) ? s.x : v.lx;
            const ky = s && Number.isFinite(s.y) ? s.y : v.ly;
            const kz = s && Number.isFinite(s.z) ? s.z : v.lz;
            if (typeof fx !== 'undefined' && fx) {
              if (fx.spawnCarDebris) {
                const vx = v.lfx * v.speed * 0.85 + (Math.random() - 0.5) * 18;
                const vz = v.lfz * v.speed * 0.85 + (Math.random() - 0.5) * 18;
                fx.spawnCarDebris(kx, ky + 1.3, kz, v.color, vx, 10 + Math.random() * 16, vz, v.bus);
              }
              if (fx.splash && typeof surface === 'function' && surface(kx, kz) <= 2) {
                fx.splash(kx, kz, v.bus ? 24 : 16);
              }
            }
          }
          continue;
        }
        const x = s.x,
          y = s.y,
          z = s.z;
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        if (
          Number.isFinite(s.fx) &&
          Number.isFinite(s.fz) &&
          Number.isFinite(s.gx) &&
          Number.isFinite(s.gz)
        ) {
          this.fx = s.fx * v.dir;
          this.fz = s.fz * v.dir;
          this.gx = s.gx;
          this.gz = s.gz;
        } else {
          const sA = machangBridge.sampleDeck(Math.max(0, d - 2.5), v.lane);
          const sB = machangBridge.sampleDeck(Math.min(len, d + 2.5), v.lane);
          if (sA && sB && Number.isFinite(sA.x) && Number.isFinite(sB.x)) {
            const dx = sB.x - sA.x,
              dy = sB.y - sA.y,
              dz = sB.z - sA.z;
            const horiz = Math.max(0.001, Math.hypot(dx, dz));
            const ux = dx / horiz,
              uz = dz / horiz,
              slope = dy / horiz;
            this.fx = ux * v.dir;
            this.fz = uz * v.dir;
            this.gx = ux * slope;
            this.gz = uz * slope;
          } else {
            this.fx = v.dir;
            this.fz = 0;
            this.gx = 0;
            this.gz = 0;
          }
        }
        const hit = this.hitBlast(x, z, blasts, 1.08);
        if (hit) {
          v.deadUntil = this.time + 10;
          v.wasIntact = false;
          if (typeof fx !== 'undefined' && fx) {
            if (fx.spawnCarDebris) {
              const invD = 1 / Math.max(2, hit.q);
              const spd = clamp((1 - hit.q / (hit.c.r * 1.15)) * 58 + 22, 22, 72);
              const swirl = hit.c.tool === 'vortex' || hit.c.tool === 'singularity' || hit.c.tool === 'ufo';
              const vx = (swirl ? -hit.dz : hit.dx) * invD * spd + (Math.random() - 0.5) * 14;
              const vz = (swirl ? hit.dx : hit.dz) * invD * spd + (Math.random() - 0.5) * 14;
              fx.spawnCarDebris(x, y + 1.4, z, v.color, vx, 24 + Math.random() * 24, vz, v.bus);
            }
            if (fx.splash && typeof surface === 'function' && surface(x, z) <= 2) {
              fx.splash(x, z, v.bus ? 24 : 16);
            }
          }
          continue;
        }
        v.wasIntact = true;
        v.lx = x;
        v.ly = y;
        v.lz = z;
        v.lfx = this.fx;
        v.lfz = this.fz;
        this.x0 = x;
        this.y = y + 0.06;
        this.z0 = z;
        this.scale = bridgeFar * Math.min(1, (edge - 8) / 14);
        if (this.scale < 0.06) continue;
        this.draw(v);
      }
    }
    updateBoats(blasts, dark) {
      if (this.boats === null) this.boats = this.buildBoats();
      if (!this.boats.length) return;
      const boatFar = clamp((2250 - cam.dist) / 380, 0, 1);
      if (boatFar < 0.04) return;
      const maxR = clamp(cam.dist * 1.45, 700, 2400),
        maxR2 = maxR * maxR;
      for (const bt of this.boats) {
        if (bt.deadUntil > this.time) continue;
        let x, z, vx, vz;
        if (bt.mode === 'lane') {
          const cyc = (this.time * bt.speed) / bt.len + bt.phase / (Math.PI * 2);
          const ping = modulo(cyc, 2);
          const fwd = ping < 1;
          const t = fwd ? ping : 2 - ping;
          // Smooth turn-around ease at lane endpoints
          const u = -1 + 2 * (0.5 - 0.5 * Math.cos(t * Math.PI));
          x = bt.x + bt.dx * u;
          z = bt.z + bt.dz * u;
          const sgn = fwd ? 1 : -1;
          vx = bt.dx * sgn;
          vz = bt.dz * sgn;
        } else {
          const a = bt.phase + bt.omega * this.time;
          x = bt.x + Math.cos(a) * bt.rx;
          z = bt.z + Math.sin(a) * bt.rz;
          vx = -Math.sin(a) * bt.rx * bt.omega;
          vz = Math.cos(a) * bt.rz * bt.omega;
        }
        const d2 = (x - cam.x) ** 2 + (z - cam.z) ** 2;
        if (d2 > maxR2) continue;
        if (typeof surface === 'function' && surface(x, z) > 0.15) continue;
        const hit = this.hitBlast(x, z, blasts, 1.1);
        if (hit) {
          bt.deadUntil = this.time + 12;
          if (typeof fx !== 'undefined' && fx) {
            if (fx.spawnCarDebris) {
              const invD = 1 / Math.max(2, hit.q);
              const spd = clamp((1 - hit.q / (hit.c.r * 1.15)) * 54 + 20, 20, 66);
              const swirl = hit.c.tool === 'vortex' || hit.c.tool === 'singularity' || hit.c.tool === 'ufo';
              const dvx = (swirl ? -hit.dz : hit.dx) * invD * spd + (Math.random() - 0.5) * 14;
              const dvz = (swirl ? hit.dx : hit.dz) * invD * spd + (Math.random() - 0.5) * 14;
              fx.spawnCarDebris(x, 1.8, z, bt.color, dvx, 22 + Math.random() * 24, dvz, bt.type === 'ferry');
            }
            if (fx.splash) fx.splash(x, z, bt.type === 'ferry' ? 28 : 18);
          }
          continue;
        }
        const spd = Math.max(0.001, Math.hypot(vx, vz));
        this.fx = vx / spd;
        this.fz = vz / spd;
        this.gx = 0;
        this.gz = 0;
        this.x0 = x;
        this.y = 0.12 + 0.14 * Math.sin(this.time * 2.6 + bt.phase);
        this.z0 = z;
        this.scale = boatFar * Math.min(1, (maxR - Math.sqrt(d2)) / 140);
        if (this.scale < 0.06) continue;
        this.drawBoat(bt, dark);
      }
    }
    updateTrains(range, far, blasts, dark) {
      if (!far || !this.railRoutes.length) return;
      const [p, a, b] = this.samples;
      const rLim = range + 180,
        rLim2 = rLim * rLim;
      let drawn = 0,
        bestD2 = Infinity;
      rails: for (const path of this.railRoutes) {
        for (const tr of path.trains) {
          if (tr.deadUntil > this.time) continue;
          const pos = modulo(tr.start + tr.speed * this.time, path.cycle) - 46;
          const dHead = tr.dir > 0 ? pos : path.len - pos;
          // Quick visibility & blast check around train midpoint
          const dMid = clamp(dHead - tr.dir * 22, 0, path.len);
          sample(path, dMid, p);
          const midR2 = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2;
          if (midR2 > rLim2) continue;
          const hit = this.hitBlast(p.x, p.z, blasts, 1.15);
          if (hit) {
            tr.deadUntil = this.time + 14;
            if (typeof fx !== 'undefined' && fx && fx.spawnCarDebris) {
              const col = tr.ktx ? 0x1b62d4 : 0xe25345;
              const invD = 1 / Math.max(2, hit.q);
              const spd = clamp((1 - hit.q / (hit.c.r * 1.2)) * 60 + 24, 24, 74);
              for (let ci = 0; ci < tr.cars; ci++) {
                const dc = clamp(dHead - tr.dir * ci * 15.2, 0, path.len);
                sample(path, dc, a);
                const py = typeof surface === 'function' ? surface(a.x, a.z) + 2 : 2;
                fx.spawnCarDebris(
                  a.x,
                  py,
                  a.z,
                  col,
                  hit.dx * invD * spd + (Math.random() - 0.5) * 18,
                  22 + Math.random() * 26,
                  hit.dz * invD * spd + (Math.random() - 0.5) * 18,
                  true,
                );
              }
            }
            continue;
          }
          let anyCar = false,
            tx = 0,
            ty = 0,
            tz = 0,
            td2 = Infinity;
          for (let ci = 0; ci < tr.cars; ci++) {
            const dc = dHead - tr.dir * ci * 15.2;
            if (dc < 4 || dc > path.len - 4) continue;
            sample(path, dc, p);
            const r2 = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2;
            if (r2 > rLim2) continue;
            sample(path, Math.max(0, dc - 3), a);
            sample(path, Math.min(path.len, dc + 3), b);
            const inv = tr.dir / Math.max(0.001, Math.hypot(b.x - a.x, b.z - a.z));
            this.fx = (b.x - a.x) * inv;
            this.fz = (b.z - a.z) * inv;
            this.x0 = p.x;
            this.z0 = p.z;
            const t = tiles.get(key(Math.floor(p.x / tileSize), Math.floor(p.z / tileSize)));
            if (t && t.ground && t.lod) {
              grade(t, p.x, p.z, this);
            } else if (typeof surface === 'function') {
              this.y = surface(p.x, p.z);
              this.gx = 0;
              this.gz = 0;
            } else continue;
            if (this.y < 0.35) continue;
            const edge = Math.min(dc - 4, path.len - 4 - dc);
            this.scale = far * Math.min(1, edge / 14, (rLim - Math.sqrt(r2)) / 90);
            if (this.scale < 0.06) continue;
            this.drawTrainCar(tr, ci === 0, ci === tr.cars - 1, dark);
            if (!anyCar) {
              tx = p.x;
              ty = this.y + 3;
              tz = p.z;
              td2 = r2;
            }
            anyCar = true;
          }
          if (anyCar) {
            if (td2 < bestD2) {
              bestD2 = td2;
              this.activeTrain = { x: tx, y: ty, z: tz };
            }
            if (++drawn >= trainLimit) break rails;
          }
        }
      }
    }
    update(dt) {
      this.time += dt;
      this.activeTrain = null;
      this.body.count = this.lamps.count = this.wakes.count = 0;
      const range = clamp(cam.dist * 0.88, 225, 808),
        far = clamp((1760 - cam.dist) / 330, 0, 1);
      const dark =
        (typeof night !== 'undefined' && night) || (typeof weather !== 'undefined' && weather !== 'day');
      const blasts = typeof fx !== 'undefined' && fx && fx.casts ? fx.casts.live : [];
      if (far) {
        if (
          this.time >= this.next ||
          Math.abs(this.range - range) > 78 ||
          (this.x - cam.x) ** 2 + (this.z - cam.z) ** 2 > 8500
        )
          this.collect(range);
        const [p, a, b] = this.samples;
        let count = 0;
        routes: for (const path of this.routes)
          for (const v of path.fleet) {
            if (v.deadUntil > this.time) continue;
            const d = modulo(v.start + v.dir * v.speed * this.time, path.len),
              edge = Math.min(d, path.len - d);
            if (edge < 2) continue;
            sample(path, d, p);
            const radius = (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2;
            if (radius > range * range) continue;
            sample(path, d - 2, a);
            sample(path, d + 2, b);
            const inv = v.dir / Math.max(0.001, Math.hypot(b.x - a.x, b.z - a.z));
            this.fx = (b.x - a.x) * inv;
            this.fz = (b.z - a.z) * inv;
            const x = (this.x0 = p.x - this.fz * v.lane),
              z = (this.z0 = p.z + this.fx * v.lane);
            const t = tiles.get(key(Math.floor(x / tileSize), Math.floor(z / tileSize)));
            if (!t || !t.ground || !t.lod) continue;
            const cf = path.clearFlags;
            const bin = Math.min(cf.length - 1, (d * (1 / 6)) | 0);
            const shift = (v.bus ? 4 : 0) + (v.dir < 0 ? 2 : 0);
            let flags = cf[bin];
            if (!(flags & (1 << shift))) {
              if (!this.masks.has(t))
                this.masks.set(t, {
                  areas: t.as.filter((a) => excluded.has(a[0])),
                  crossings: t.rs.filter((a) => a[0] === 'bridge' || waterWay(a[0])),
                });
              const ok = clearRoad(this.masks.get(t), x, z, v.bus ? 5 : 2.5);
              flags |= (1 << shift) | (ok ? 2 << shift : 0);
              cf[bin] = flags;
            }
            if (!(flags & (2 << shift))) continue;
            grade(t, x, z, this);
            if (this.y < 0.43 || this.gx * this.gx + this.gz * this.gz > 0.09) continue;
            const hit = this.hitBlast(x, z, blasts, 1.05);
            if (hit) {
              v.deadUntil = this.time + 9;
              if (typeof fx !== 'undefined' && fx && fx.spawnCarDebris) {
                const invD = 1 / Math.max(2, hit.q);
                const spd = clamp((1 - hit.q / (hit.c.r * 1.15)) * 58 + 20, 20, 70);
                const swirl = hit.c.tool === 'vortex' || hit.c.tool === 'singularity' || hit.c.tool === 'ufo';
                const vx = (swirl ? -hit.dz : hit.dx) * invD * spd + (Math.random() - 0.5) * 14;
                const vz = (swirl ? hit.dx : hit.dz) * invD * spd + (Math.random() - 0.5) * 14;
                const vy = swirl ? 34 + Math.random() * 28 : 22 + Math.random() * 26;
                fx.spawnCarDebris(x, this.y + 1.1, z, v.color, vx, vy, vz, v.bus);
              }
              continue;
            }
            this.scale = far * Math.min(1, (edge - 2) / 6, (range - Math.sqrt(radius)) / 75);
            if (this.scale < 0.06) continue;
            this.draw(v);
            if (++count >= limit) break routes;
          }
        this.updateTrains(range, far, blasts, dark);
      }
      this.updateBridge(blasts);
      this.updateBoats(blasts, dark);
      for (const mesh of [this.body, this.lamps, this.wakes]) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.clearUpdateRanges();
        mesh.instanceColor.addUpdateRange(0, mesh.count * 3);
        mesh.instanceColor.needsUpdate = true;
      }
    }
  };
})();
