/* Global Three.js r160. World coordinates are in meters with Y up. */
(() => {
  'use strict';
  const T = THREE;
  const TAU = 2 * Math.PI;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  const sat = (t) => Math.min(1, Math.max(0, t));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (t) => sat(t) ** 2 * (3 - 2 * sat(t));
  const easeOut = (t) => 1 - (1 - sat(t)) ** 2;
  const color = (n) => new T.Color(n);
  const gold = color(0xffb121),
    cream = color(0xfffbd5),
    white = color(0xffffff);
  const flame = color(0xff672d),
    lemon = color(0xffdc65),
    smoke = color(0xeacfb3);
  const smokeNight = color(0x3a3440),
    amber = color(0xff9f38),
    terra = color(0xe05d28);
  const cyan = color(0x43f0ff),
    ice = color(0xd8ffff),
    aqua = color(0x9af4ff);
  const violet = color(0x9266ff),
    lilac = color(0xd7c3ff),
    magenta = color(0xd86bff);
  const mint = color(0x36f4c9),
    shadow = color(0x423833),
    obsidian = color(0x070511);
  const bark = color(0x7d5d3e),
    coral = color(0xff5c77),
    emerald = color(0x28f2a8);
  const charcoal = color(0x1f2b34),
    tealArmor = color(0x255f6d),
    belly = color(0x3a4e57);
  const neonPink = color(0xff38b8),
    chrome = color(0x3a4956),
    silver = color(0x9fb5c4);
  const blossom1 = color(0xffb7cc),
    blossom2 = color(0xffd7e3);
  const electric = color(0x5040ec),
    arcEdge = color(0x311079),
    ion = color(0x66dbff);
  const matrix = new T.Matrix4(),
    rot = new T.Euler(),
    scale = new T.Vector3();
  const _bossEuler = new T.Euler(0, 0, 0, 'YXZ'),
    _bossPos = new T.Vector3(),
    _bossScale = new T.Vector3();
  const up = new T.Vector3(0, 1, 0),
    axis = new T.Vector3(),
    quat = new T.Quaternion();
  const aim = new T.Vector3(),
    _proj = new T.Vector3(),
    _camPos = new T.Vector3();
  const shade = new T.Color();

  function outline(b) {
    const p = b.poly,
      pts = [];
    if (p && p.length >= 6) {
      for (let i = 0; i < p.length - 1; i += 2) {
        const x = p[i],
          z = p[i + 1],
          prev = pts[pts.length - 1];
        if (isFinite(x) && isFinite(z) && (!prev || Math.abs(prev.x - x) + Math.abs(prev.y - z) > 0.01))
          pts.push(new T.Vector2(x, z));
      }
      if (pts.length > 3 && pts[0].distanceToSquared(pts[pts.length - 1]) < 0.0001) pts.pop();
      if (pts.length >= 3) return pts;
    }
    const c = Math.cos(b.angle || 0),
      s = Math.sin(b.angle || 0),
      w = b.w * 0.5,
      d = b.d * 0.5;
    return [
      [-w, -d],
      [w, -d],
      [w, d],
      [-w, d],
    ].map(([x, z]) => new T.Vector2(b.x + c * x + s * z, b.z - s * x + c * z));
  }

  class CityFX {
    constructor(scene, camera) {
      const group = (this.group = new T.Group());
      group.name = 'CityFX';
      scene.add(group);
      this.camera = camera;
      this.ground = null;
      this.onImpact = null;
      this.onBossStep = null;
      this.activeWells = [];
      this.activeBeams = [];
      this.mobileLoad = 0;
      this.reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      this.isDark = false;
      this.smokeColor = smoke;
      this.audio = new AudioFX();
      this.audio.camera = camera;
      this.casts = new Pool(28);
      // A combination must never recycle a boss, pending meteor or other live cast.
      this.fusions = new Pool(6);
      this.pieces = new Pool(2250);
      this.puffs = new Pool(520);
      this.dustCoverage = new Float32Array(4096);
      this.dustCells = new Int32Array(4096);
      this.stars = new Pool(660);
      this.scans = new Pool(96);
      this.decals = new Pool(192);
      this.collapses = new Pool(16);
      this.pools = [this.casts, this.fusions, this.pieces, this.puffs, this.stars, this.scans, this.decals, this.collapses];
      const solid = new T.MeshLambertMaterial();
      const glow = new T.MeshBasicMaterial({
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
      });
      this.panels = new Batch(
        group,
        2250,
        panelGeometry(),
        new T.MeshLambertMaterial({ vertexColors: true }),
      );
      this.roofs = new Batch(group, 1500, roofGeometry(), solid);
      this.cubes = new Batch(group, 1350, new T.BoxGeometry(), solid);
      this.flares = new Batch(group, 1500, new T.OctahedronGeometry(0.5), glow, 5);
      this.rocks = new Batch(group, 48, crustGeometry(), new T.MeshLambertMaterial({ vertexColors: true }));
      this.fire = new Batch(group, 260, new T.IcosahedronGeometry(0.5), glow, 5);
      this.puffMesh = softBatch(group, 960, false);
      this.shadows = softBatch(group, 1050, true);
      this.decalBatch = decalBatch(group, 192);
      this.strips = new Strips(group);
      this.batches = [
        this.panels,
        this.roofs,
        this.cubes,
        this.flares,
        this.rocks,
        this.fire,
        this.puffMesh,
        this.shadows,
        this.decalBatch,
      ];
    }
    unlock() {
      this.audio.unlock();
    }
    setSound(on) {
      this.audio.set(on);
    }
    setBgm(on) {
      this.audio.setBgm(on);
    }
    updateAmbient(camDist, nearWater, isNight, loud) {
      this.audio.updateAmbient(camDist, nearWater, isNight, loud);
    }
    getActiveBoss() {
      const a = this.casts.live;
      for (let i = a.length - 1; i >= 0; i--) {
        const c = a[i];
        if (c.tool === 'kaiju' || c.tool === 'ufo') return { x: c.x, y: c.y, z: c.z, tool: c.tool };
      }
      return null;
    }
    spawnBlossom(cx, cz, dist = 600) {
      const n = Math.random() < 0.55 ? 2 : 1;
      const span = Math.min(260, Math.max(85, dist * 0.42));
      for (let i = 0; i < n; i++) {
        const p = this.allocStar();
        const px = cx + rand(-span, span),
          pz = cz + rand(-span, span);
        const gy = this.height(px, pz, 0);
        p.plus = false;
        p.petal = true;
        p.t = 0;
        p.life = rand(3.2, 5.6);
        p.x = px;
        p.y = gy + rand(18, 92);
        p.z = pz;
        p.vx = rand(5, 14);
        p.vy = -rand(4.5, 9.2);
        p.vz = rand(-4.5, 8.5);
        p.g = 0;
        p.size = rand(1.05, 2.15);
        p.phase = rand(0, TAU);
        p.c = Math.random() < 0.55 ? blossom1 : blossom2;
      }
    }
    fireworks(x, y, z) {
      const bx = Number.isFinite(x) ? x : typeof cam !== 'undefined' ? cam.x : 0;
      const bz = Number.isFinite(z) ? z : typeof cam !== 'undefined' ? cam.z : 0;
      const by = Number.isFinite(y) ? y : this.height(bx, bz, 0);
      const palette = [gold, coral, cyan, magenta];
      for (let i = 0; i < 4; i++) {
        const c = this.casts.alloc();
        const ang = (TAU * i) / 4 + rand(-0.35, 0.35),
          rad = rand(18, 68);
        c.tool = 'firework';
        c.x = bx + Math.cos(ang) * rad;
        c.z = bz + Math.sin(ang) * rad;
        c.y = by + rand(78, 142);
        c.y0 = by + 4;
        c.r = rand(38, 58);
        c.t = -i * 0.27;
        c.hit = false;
        c.seed = rand(0, TAU);
        c.col = palette[i % palette.length];
      }
    }
    setNight(isDark) {
      this.isDark = !!isDark;
      this.smokeColor = this.isDark ? smokeNight : smoke;
    }
    clear() {
      this.audio.stop();
      this.clearStreet?.();
      if (typeof clearLandmarkFx === 'function') clearLandmarkFx();
      this.pools.forEach((p) => p.clear());
      this.batches.forEach((b) => {
        b.mesh.visible = false;
        b.mesh.count = 0;
      });
      this.strips.mesh.visible = false;
      this.strips.n = 0;
    }
    dispose() {
      this.clear();
      this.group.removeFromParent();
      const materials = new Set();
      this.group.children.forEach((m) => {
        m.geometry.dispose();
        materials.add(m.material);
        if (m.isInstancedMesh) m.dispose();
      });
      materials.forEach((m) => m.dispose());
      if (this.decalBatch && this.decalBatch.tex) this.decalBatch.tex.dispose();
      this.audio.disposeAmbient();
      this.audio.disposeBgm();
      if (this.audio.ctx) this.audio.ctx.close().catch(() => {});
    }
    height(x, z, fallback) {
      const y = this.ground && this.ground(x, z);
      return Number.isFinite(y) ? y : fallback;
    }
    isWater(x, z) {
      return this.height(x, z, 1) <= 0.3;
    }
    addDecal(x, z, r, mode = 0) {
      const y = this.height(x, z, 0);
      if (y <= 0.32) return;
      // Reheat a nearby burn instead of stacking nearly opaque black layers.
      // Scan newest first so repeated taps on one block usually cost one check.
      r = clamp(r, 4, 180);
      const marks = this.decals.live;
      for (let i = marks.length - 1; i >= 0; i--) {
        const d = marks[i];
        const overlap = Math.max(r, d.r) * 0.41;
        if (d.t >= d.life || (d.x - x) ** 2 + (d.z - z) ** 2 > overlap * overlap) continue;
        if (r >= d.r) {
          d.x = x;
          d.z = z;
          d.y = y + 0.24;
          d.r = r;
          d.mode = mode;
        }
        d.t = Math.min(d.t, 0.15);
        d.life = 25;
        return;
      }
      const p = this.decals.alloc();
      p.x = x;
      p.y = y + 0.24;
      p.z = z;
      p.r = r;
      p.mode = mode;
      p.rot = rand(0, 1);
      p.t = 0;
      p.life = rand(22, 28);
    }
    clearScorch(x, z, r) {
      for (const d of this.decals.live)
        if ((d.x - x) ** 2 + (d.z - z) ** 2 <= r * r) d.life = 0;
    }
    splash(x, z, r, deckZone) {
      // Keep the same pool and random sequence over water. On a bridge the
      // first burst comes from concrete; the falling slab owns the splash.
      const deckY = deckZone?.y;
      const deck = deckZone != null;
      const n = Math.min(44, Math.max(14, Math.round(r * 0.45)));
      const rad = Math.max(10, r);
      for (let i = 0; i < n; i++) {
        const a = (TAU * i) / n + rand(-0.14, 0.14),
          v = rand(0.25, 1.05) * rad;
        const p = this.allocStar();
        p.plus = false;
        p.petal = false;
        p.t = 0;
        p.life = rand(0.36, 0.82);
        p.x = x + Math.cos(a) * rad * 0.12;
        p.y = deckY ?? 0.5;
        p.z = z + Math.sin(a) * rad * 0.12;
        p.vx = Math.cos(a) * v * 0.72;
        p.vy = rad * rand(0.85, 2.25);
        p.vz = Math.sin(a) * v * 0.72;
        p.g = rad * 3.2 + 40;
        p.size = Math.max(0.9, rad * rand(0.018, 0.045));
        p.c = deck ? (i % 2 ? flame : amber) : i % 2 === 0 ? white : aqua;
        if (i % 2 === 0)
          this.dust(
            x + Math.cos(a) * rad * 0.18,
            deckY ?? 1.5,
            z + Math.sin(a) * rad * 0.18,
            Math.cos(a) * v * 0.45,
            rad * rand(0.32, 0.9),
            Math.sin(a) * v * 0.45,
            Math.max(5, rad * rand(0.18, 0.42)),
            rand(0.55, 1.05),
            deck ? smoke : i % 4 === 0 ? white : aqua,
          );
      }
      const rip = this.casts.alloc();
      rip.tool = 'ripple';
      // A pooled ripple belongs to one fall, even if repair and another hit
      // happen between frames. Open-water splashes always clear this link.
      rip.deckZone = deckZone;
      rip.fallId = deckZone?.fallId;
      rip.x = x;
      rip.y = 0.48;
      rip.z = z;
      rip.r = Math.max(18, rad * 1.15);
      rip.t = deck ? -0.49 : 0;
      rip.hit = true;
      rip.seed = rand(0, TAU);
      if (!deck) this.audio.play('splash', x, 0, z);
    }
    dimensions(b) {
      if (b.w > 0 && b.d > 0 && b.h > 0 && Number.isFinite(b.y)) return b;
      let minX = Infinity,
        minZ = Infinity,
        maxX = -Infinity,
        maxZ = -Infinity;
      if (b.poly)
        for (let i = 0; i < b.poly.length - 1; i += 2) {
          minX = Math.min(minX, b.poly[i]);
          maxX = Math.max(maxX, b.poly[i]);
          minZ = Math.min(minZ, b.poly[i + 1]);
          maxZ = Math.max(maxZ, b.poly[i + 1]);
        }
      return {
        x: b.x,
        z: b.z,
        y: Number.isFinite(b.y) ? b.y : this.height(b.x, b.z, 0),
        poly: b.poly,
        angle: b.angle,
        finish: b.finish,
        color: b.color,
        roof: b.roof,
        w: b.w > 0 ? b.w : Math.max(2, maxX - minX),
        d: b.d > 0 ? b.d : Math.max(2, maxZ - minZ),
        h: b.h > 0 ? b.h : 6,
      };
    }
    cast(tool, x, y, z, r, targets = [], deckZone) {
      if (tool === 'kaiju' || tool === 'ufo') {
        const existing = this.casts.live.find((k) => k.tool === tool);
        if (existing) {
          existing.tx = x;
          existing.tz = z;
          existing.hasTarget = true;
          existing.r = Math.max(existing.r, r || 46);
          existing.life = Math.min(existing.t + 16, Math.max(existing.life, existing.t + 10));
          this.audio.play(tool, existing.x, existing.y + 35, existing.z);
          return;
        }
        const c = this.casts.alloc();
        c.tool = tool;
        c.x = x;
        c.y = this.height(x, z, y);
        c.z = z;
        c.r = Math.max(26, r || 48);
        c.t = 0;
        c.life = 18;
        c.hit = false;
        c.seed = rand(0, TAU);
        c.yaw = rand(0, TAU);
        c.tx = x + Math.sin(c.yaw) * 180;
        c.tz = z + Math.cos(c.yaw) * 180;
        c.hasTarget = false;
        c.stepTimer = 0.26;
        c.breathTimer = 2.5;
        c.breathLeft = 0;
        c.breathHits = 0;
        c.walkPhase = 0;
        c.bankX = 0;
        c.bankZ = 0;
        c.stompT = 1;
        c.stompX = x;
        c.stompY = c.y;
        c.stompZ = z;
        c.stompR = c.r;
        this.audio.play(tool, x, c.y + 40, z);
        this.burst(
          x,
          c.y + (tool === 'ufo' ? 88 : 12),
          z,
          Math.min(48, c.r * 0.85),
          false,
          tool === 'ufo' ? emerald : magenta,
        );
        return;
      }
      const c = this.casts.alloc();
      const e =
        this.camera && this.camera.matrixWorld
          ? this.camera.matrixWorld.elements
          : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      c.tool = tool;
      c.deckZone = deckZone;
      c.x = x;
      c.y = y;
      c.z = z;
      c.r = r;
      c.t = 0;
      c.hit = false;
      c.seed = rand(0, TAU);
      c.impactState = null;
      c.dx = -1.64 * e[0] - 0.79 * e[8];
      c.dz = -1.64 * e[2] - 0.79 * e[10];
      if (tool === 'bolt') {
        this.initBolt(c, targets);
        this.audio.play(tool, x, y, z);
        return;
      }
      const water = tool !== 'restore' && tool !== 'meteor' && tool !== 'singularity' && this.isWater(x, z);
      this.audio.play(tool, x, y, z);
      if (water) this.splash(x, z, r);
      if (tool === 'smash') {
        this.burst(x, y, z, r, false);
        this.addDecal(x, z, r * 0.72, 0);
        if (this.onImpact) this.onImpact('smash', x, y, z, r);
      } else if (tool === 'restore') {
        this.bless(x, y, z, r, 27);
        this.onImpact?.('restore', x, y, z, r);
        this.clearScorch(x, z, r);
        this.clearDust(x, z, r);
      } else if (tool === 'vortex') {
        if (this.onImpact) this.onImpact('vortex', x, y, z, r);
      } else if (tool === 'quake') {
        this.addDecal(x, z, r * 0.52, 0);
        for (let i = 0; i < 24; i++) {
          const a = (TAU * i) / 24 + rand(-0.1, 0.1),
            dist = rand(0.12, 0.82) * r;
          this.dust(
            x + Math.cos(a) * dist,
            this.height(x + Math.cos(a) * dist, z + Math.sin(a) * dist, y) + 2,
            z + Math.sin(a) * dist,
            Math.cos(a) * rand(6, 18),
            rand(12, 28),
            Math.sin(a) * rand(6, 18),
            rand(14, 28),
            rand(0.85, 1.55),
            i % 3 ? smoke : amber,
            undefined, undefined, true,
          );
        }
        c.hit = true;
        if (this.onImpact) this.onImpact('quake', x, y, z, r);
      } else if (tool === 'laser') {
        this.burst(x, y, z, r, false, cyan);
        this.addDecal(x, z, r * 0.92, 0.5);
        c.hit = true;
        if (this.onImpact) this.onImpact('laser', x, y, z, r);
      }
    }
    allocStar(building) {
      // Stars share slots with petals, splashes and fireworks.
      const star = this.stars.alloc();
      star.building = building;
      return star;
    }
    clearBuildingDebris(x, z, radius) {
      // Match the source, not the moving fragment. A shard can cross the
      // repair boundary in either direction before the player presses undo.
      this.clearCollapse(x, z, radius);
      const r2 = radius * radius;
      const outside = (p) => p.bx == null || (p.bx - x) ** 2 + (p.bz - z) ** 2 > r2;
      this.pieces.sweep(outside);
      this.puffs.sweep(outside);
      this.stars.sweep((s) => !s.building || (s.building.x - x) ** 2 + (s.building.z - z) ** 2 > r2);
      // Factory aftershocks are decorative and must not spawn fresh debris
      // on repaired lots. Leave the player's other casts alone.
      this.casts.sweep((c) => c.tool !== 'chain' || (c.x - x) ** 2 + (c.z - z) ** 2 > r2);
    }
    restoreBuilding(b) {
      const building = b;
      b = this.dimensions(b);
      this.clearBuildingDebris(b.x, b.z, 0);
      const p = this.scans.alloc();
      p.building = building;
      p.simple = !!this.reducedMotion;
      p.poly = outline(b);
      p.h = b.h;
      p.y = b.y;
      p.t = 0;
      this.bless(b.x, b.y + b.h, b.z, Math.max(4, Math.min(35, 0.5 * Math.hypot(b.w, b.d))), 5, building);
    }
    bless(x, y, z, r, n, building) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU),
          d = rand(0.1, 1) * r,
          p = this.allocStar(building);
        p.plus = true;
        p.petal = false;
        p.t = -rand(0, 0.25);
        p.life = rand(0.39, 0.89);
        p.x = x + Math.cos(a) * d;
        p.y = y + rand(0.07, 0.28) * r;
        p.z = z + Math.sin(a) * d;
        p.vy = rand(0.22, 0.54) * r + 8;
        p.size = 0.15 * r + rand(1.6, 3.4);
        p.c = i % 3 === 0 ? mint : white;
      }
    }
    // Keep the lead impact intact. Throttle only the secondary dust and rubble
    // that normally cover one another when a whole block is hit at once.
    debrisLimit() {
      return this.mobileLoad ? Math.round(1660 - 760 * this.mobileLoad) : this.pieces.max;
    }
    clearDust(x, z, r) {
      for (const p of this.puffs.live) {
        if (((p.bx ?? p.x) - x) ** 2 + ((p.bz ?? p.z) - z) ** 2 <= r * r) p.life = 0;
      }
      for (const c of this.fusions.live) {
        if ((c.x - x) ** 2 + (c.z - z) ** 2 <= r * r) c.t = 1.14;
      }
    }
    dust(x, y, z, dx, dy, dz, size, life, c, bx, bz, groundDust = false) {
      const limit = this.limitDetails ? 140 : this.mobileLoad ? Math.round(420 - 180 * this.mobileLoad) : this.puffs.max;
      const p = this.puffs.alloc(limit);
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = dx;
      p.vy = dy;
      p.vz = dz;
      p.size = size;
      p.life = life;
      p.t = 0;
      p.c = c;
      p.bx = bx;
      p.bz = bz;
      p.groundDust = groundDust;
      p.opacity = 1;
    }
    burst(x, y, z, r, big, tint) {
      const n = big ? 58 : 28,
        main = tint || (big ? flame : gold);
      for (let i = 0; i < n; i++) {
        const p = this.allocStar(),
          a = (TAU * i) / n + rand(-0.1, 0.1),
          v = rand(0.57, 1.86) * r;
        p.plus = false;
        p.petal = false;
        p.t = 0;
        p.life = rand(0.23, 0.61) * (big ? 1.4 : 1);
        p.x = x;
        p.y = y + r * 0.06;
        p.z = z;
        p.vx = v * Math.cos(a);
        p.vy = r * rand(0.28, 2.17);
        p.vz = v * Math.sin(a);
        p.g = r * 3.64;
        p.size = r * rand(0.019, 0.057);
        p.c = i % 3 === 0 ? cream : main;
        if (i % 2 === 0)
          this.dust(
            x,
            y + 0.028 * r,
            z,
            p.vx * 0.65,
            r * rand(0.04, 0.2),
            p.vz * 0.65,
            r * rand(0.23, 0.54),
            rand(0.57, 1.18),
            i % 6 === 0 ? cream : smoke,
            undefined, undefined, i % 4 === 0,
          );
      }
    }
    drawStar(p) {
      if (p.plus && p.building?.dead) return false;
      if (p.t >= p.life) {
        p.petal = false;
        return false;
      }
      if (p.t < 0) return true;
      // Trim only small sparks, preserving petals, repair crosses and RNG order.
      if (this.mobileLoad && this.slowFrames >= 3 && !p.petal && !p.plus && p.size < 3) return false;
      const t = p.t,
        k = sat(t / p.life);
      if (p.petal) {
        const px = p.x + p.vx * t + Math.sin(t * 2.4 + p.phase) * 5.5;
        const py = p.y + p.vy * t + Math.cos(t * 3.1 + p.phase) * 1.4;
        const pz = p.z + p.vz * t + Math.cos(t * 2.1 + p.phase) * 5.5;
        const fade = smooth(k * 8) * (1 - smooth((k - 0.78) / 0.22));
        const s = p.size * fade;
        if (s < 0.05) return true;
        quat.setFromEuler(rot.set(t * 2.8 + p.phase, t * 1.9, Math.sin(t * 3.6 + p.phase) * 1.2));
        scale.set(s * 1.45, s * 0.24, s * 0.95);
        matrix.compose(axis.set(px, py, pz), quat, scale);
        (this.isDark ? this.flares : this.cubes).push(p.c);
        return true;
      }
      if (p.plus) {
        const w = p.size * Math.sin(k * Math.PI);
        const e =
          this.camera && this.camera.matrixWorld
            ? this.camera.matrixWorld.elements
            : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
        for (let j = 0; j < 2; j++) {
          const i = j * 4;
          axis.set(e[i], e[i + 1], e[i + 2]).normalize();
          quat.setFromUnitVectors(up, axis);
          scale.set(w * 0.24, w, w * 0.24);
          matrix.compose(axis.set(p.x, p.y + p.vy * t, p.z), quat, scale);
          this.flares.push(p.c);
        }
      } else {
        const s = p.size * (1 - k * k);
        axis.set(p.vx, p.vy - p.g * t, p.vz).normalize();
        quat.setFromUnitVectors(up, axis);
        scale.set(s, s * (3 + 5 * (1 - k)), s);
        matrix.compose(
          axis.set(p.x + p.vx * t, p.y + t * (p.vy - 0.5 * p.g * t), p.z + p.vz * t),
          quat,
          scale,
        );
        this.flares.push(shade.copy(white).lerp(p.c, sat(k * 3)));
      }
      return true;
    }
    drawDust(p) {
      if (p.t >= p.life) return false;
      const t = p.t,
        u = t / p.life,
        d = t * (1 - 0.44 * u);
      const s = p.size * (0.13 + 0.87 * easeOut(u));
      if (this.limitDetails && (u > 0.84 || s < 2)) return true;
      const rising = !p.groundDust && (p.c === smoke || p.c === smokeNight);
      const col = p.c === smoke ? this.smokeColor : p.c;
      const motion = this.reducedMotion ? 0.35 : 1;
      const spread = d * (p.groundDust ? 1.58 : 1) * motion;
      // Clouds sample UV + (-.006, .002) * clock across 1280 world units.
      const drift = rising ? 2.56 * u * t * motion : 0;
      const x = p.x + p.vx * spread + 3 * drift;
      const z = p.z + p.vz * spread - drift;
      const lift = p.groundDust ? Math.min(3, p.vy * t * 0.28) : p.vy * t + (rising ? s * u * 0.45 : 0);
      let alpha = p.opacity * 0.52 * (1 - smooth(u)) * (0.55 + 0.45 * sat(u * 4));
      if (rising || p.groundDust) {
        // Budget overlapping puffs per 24 m cell. Check the key so distant
        // impacts sharing a hash bucket cannot hide each other.
        const key = (Math.floor(x / 24) << 16) | (Math.floor(z / 24) & 65535);
        const slot = (key ^ (key >>> 10)) & 4095;
        const used = this.dustCells[slot] === key ? this.dustCoverage[slot] : 0;
        alpha = Math.min(alpha, 0.86 - used);
        if (alpha < 0.01) return true;
        this.dustCells[slot] = key;
        this.dustCoverage[slot] = used + alpha;
      }
      this.puffMesh.add(
        x,
        p.y + lift * motion,
        z,
        s,
        s * (p.groundDust ? 0.38 : 0.86),
        rising && !this.limitDetails && !this.reducedMotion ? 2 + u : 1,
        col,
        alpha,
      );
      return true;
    }
    drawDecal(p) {
      if (p.t >= p.life) return false;
      const heat = Math.pow(sat(1 - p.t / 3.8), 1.6);
      const fade = smooth(p.t * 7) * (1 - smooth((p.t - (p.life - 5)) / 5)) * 0.84;
      shade.setRGB(heat, p.mode, p.rot);
      this.decalBatch.add(p.x, p.y, p.z, p.r * 2.15, p.r * 2.15, 1, shade, fade);
      return true;
    }
    drawScan(p) {
      if (p.building?.dead) return false;
      const u = p.t / 0.71;
      if (u >= 1) return false;
      const a = p.poly,
        n = a.length;
      const y = p.y + easeOut(u) * (p.h + 4);
      const fade = 1 - smooth((u - 0.58) / 0.42);
      this.strips.start(a[0].x, y, a[0].y);
      for (let i = 0; i <= n; i++) {
        const v = a[i % n];
        this.strips.pair(v.x, y, v.y, v.x, Math.max(p.y, y - 5 - 0.34 * p.h), v.y, mint, 0.83 * fade, 0);
      }
      this.strips.end();
      return true;
    }
    impact(c, t, big, tint) {
      const x = c.x,
        z = c.z,
        r = c.r,
        y = c.y + Math.min(r * 0.057, 4);
      const u = t / (big ? 0.85 : 0.49),
        size = r * easeOut(u) * 1.17,
        a = 1 - smooth(u);
      if (u >= 1) return;
      const warm = tint || (big ? flame : gold);
      if (t < 0.08 && !this.reducedMotion) {
        const flash = 1 - smooth(t / 0.08);
        this.puffMesh.add(x, y + 0.12 * r, z, r * 1.25, r * 0.65, 1, cream, flash * 0.9);
      }
      this.strips.ring(x, y, z, size, size * 0.22, warm, 0.94 * a, 0, TAU, r * 0.086);
      this.strips.ring(x, y + 0.3, z, size * 0.95, size * 0.055, cream, a);
      if (u > 0.11) {
        const s = r * easeOut((u - 0.11) * 1.4) * 0.79;
        this.strips.ring(x, y, z, s, s * 0.081, tint ? white : lemon, a);
      }
      const shine = sat(1 - u * 2.17);
      if (!shine) return;
      const w = r * (0.26 + 0.58 * easeOut(u * 4)) * shine;
      this.fire.add(x, y + w * 0.22, z, w, w * 1.17, w, white);
      this.fire.add(x, y + w * 0.2, z, w * 1.32, w * 1.4, w * 1.32, warm);
      this.puffMesh.add(x, y + 0.22 * r, z, w * 3.6, w * 3, 1, warm, 0.72 * shine);
      for (let i = 0; i < 11; i++) {
        const ang = i * 2.399 + c.seed,
          k = 1.1 + 0.23 * Math.sin(i * 2.97);
        axis.set(Math.cos(ang), 0.5 + Math.sin(i * 6.78) * 0.41, Math.sin(ang)).normalize();
        quat.setFromUnitVectors(up, axis);
        scale.set(w * 0.238, w * k, w * 0.238);
        axis.multiplyScalar(r * (0.15 + u));
        axis.x += x;
        axis.y += y;
        axis.z += z;
        matrix.compose(axis, quat, scale);
        this.flares.push(i % 2 ? tint || lemon : cream);
      }
    }
    meteor(c) {
      const r = c.r,
        t = c.t / 0.48,
        f = 1 - t ** 1.33;
      const y = c.y + (0.115 + 3.12 * f) * r,
        x = c.x + c.dx * f * r,
        z = c.z + c.dz * f * r;
      const s = 0.345 * r;
      this.strips.ring(c.x, c.y + 3, c.z, r * (1.1 - 0.49 * t), r * 0.087, flame, 0.85);
      this.strips.ring(c.x, c.y + 4, c.z, r * (1.07 - 0.49 * t), r * 0.024, lemon, 0.92);
      // Follow the falling rock on the ground, converging on the fixed
      // telegraph. Tint the ground with a low, soft reflection ahead of it.
      const side = (0.53 + t * 0.47) * r;
      const sx = c.x + (x - c.x) * 0.42, sz = c.z + (z - c.z) * 0.42;
      const sy = this.height(sx, sz, c.y) + 0.55;
      this.shadows.add(sx, sy, sz, side, side, 1, obsidian, 0.58 * t);
      const heat = smooth((t - 0.25) / 0.75);
      this.shadows.add(c.x, c.y + 0.7, c.z, side * 1.62, side * 1.62, 1, flame, heat * 0.5);
      this.shadows.add(c.x, c.y + 0.8, c.z, side * 0.81, side * 0.81, 1, lemon, heat * 0.68);
      this.puffMesh.add(x, y, z, s * 2.74, s * 2.74, 1, flame, 0.87);
      matrix
        .makeRotationFromEuler(rot.set(t * 6, t * 4, t * 3))
        .scale(scale.set(s, s, s))
        .setPosition(x, y, z);
      this.rocks.push(shade.setHex(0x93504a));
      matrix.scale(scale.set(0.97, 0.97, 0.97));
      this.fire.push(gold);
      for (let j = 0; j < 17; j++) {
        const k = j / 17,
          f = (k * 0.38 + 0.039) * r,
          a = c.seed + j * 2.4 + 6 * t;
        const w = s * (0.83 - 0.78 * k);
        this.fire.add(
          x + c.dx * f + Math.cos(a) * w * 0.15,
          y + 3.12 * f,
          z + c.dz * f + Math.sin(a) * w * 0.12,
          w,
          w,
          w,
          j % 3 === 0 ? flame : j < 9 ? lemon : gold,
        );
      }
      for (let j = 0; j < 10; j++) {
        const a = j * 2.4 + c.seed,
          w = s * (0.25 + 0.16 * Math.sin(j * 6.81));
        axis.set(c.dx + Math.cos(a) * 0.59, 3.12, c.dz + Math.sin(a) * 0.59).normalize();
        quat.setFromUnitVectors(up, axis);
        axis.multiplyScalar(s * (1.02 + 0.41 * Math.sin(a)));
        axis.x += x + Math.cos(a) * s * 0.29;
        axis.y += y;
        axis.z += z + Math.sin(a) * s * 0.29;
        scale.set(w, s * 1.71, w);
        matrix.compose(axis, quat, scale);
        this.flares.push(j % 2 ? flame : lemon);
      }
      for (let j = 0; j < 12; j++) {
        const k = (j * 0.618 + t * 2) % 1,
          a = j * 2.4,
          f = k * 0.48 * r,
          w = s * (0.32 - 0.2 * k);
        this.puffMesh.add(
          x + c.dx * f + Math.cos(a) * s * 0.49,
          y + 3.12 * f,
          z + c.dz * f + Math.sin(a) * s * 0.49,
          w,
          w,
          1,
          j % 2 ? lemon : flame,
          1 - k,
        );
      }
    }
    quake(c) {
      const t = c.t,
        x = c.x,
        y = c.y + 1.8,
        z = c.z,
        r = c.r;
      for (let j = 0; j < 4; j++) {
        const u = (t - j * 0.26) / 1.25;
        if (u <= 0 || u >= 1) continue;
        const size = r * easeOut(u) * 1.16,
          a = (1 - smooth(u)) * 0.92;
        this.strips.ring(
          x,
          y + j * 0.35,
          z,
          size,
          size * 0.13,
          j % 2 ? amber : terra,
          a,
          c.seed + j * 1.2,
          TAU,
          r * 0.045,
        );
        this.strips.ring(x, y + j * 0.35 + 0.4, z, size * 0.96, size * 0.032, cream, a * 0.85);
      }
      if (t < 1.45) {
        const u = t / 1.45,
          waveR = r * easeOut(u) * 0.95;
        for (let i = 0; i < 14; i++) {
          const ang = (i * TAU) / 14 + c.seed + t * 1.1;
          const px = x + Math.cos(ang) * waveR,
            pz = z + Math.sin(ang) * waveR;
          const py = this.height(px, pz, c.y) + 2.5;
          const s = r * (0.08 + 0.06 * Math.sin(i * 3.1)) * (1 - u * 0.6);
          this.puffMesh.add(
            px,
            py + s * 0.3,
            pz,
            s * 2.1,
            s * 1.5,
            1,
            i % 3 ? this.smokeColor : amber,
            (1 - u) * 0.55,
          );
        }
      }
    }
    blastFromSingularity(c) {
      const a = this.pieces.live,
        cy = c.cy || c.y + 24,
        maxR = c.r * 1.6;
      for (let i = 0; i < a.length; i++) {
        const p = a[i],
          dx = p.x - c.x,
          dy = p.y - cy,
          dz = p.z - c.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < maxR * maxR) {
          const d = Math.max(2, Math.sqrt(d2)),
            spd = rand(55, 125);
          p.sleep = false;
          p.wind = false;
          p.hits = 0;
          p.vx = (dx / d) * spd;
          p.vz = (dz / d) * spd;
          p.vy = Math.max(22, (dy / d) * spd + 32);
          p.life = Math.max(p.life, p.t + rand(2.0, 3.4));
        }
      }
    }
    boxPart(px, py, pz, yaw, pitch, roll, ox, oy, oz, sx, sy, sz, col, batch = this.cubes) {
      const cy = Math.cos(yaw),
        syw = Math.sin(yaw);
      _bossPos.set(px + cy * ox + syw * oz, py + oy, pz - syw * ox + cy * oz);
      quat.setFromEuler(_bossEuler.set(pitch, yaw, roll, 'YXZ'));
      _bossScale.set(sx, sy, sz);
      matrix.compose(_bossPos, quat, _bossScale);
      batch.push(col);
    }
    drawFirework(c) {
      if (c.t < 0) return true;
      if (c.t < 0.34) {
        const u = c.t / 0.34,
          py = c.y0 + (c.y - c.y0) * easeOut(u);
        this.flares.add(c.x, py, c.z, 3.4, 10.5, 3.4, c.col);
        this.flares.add(c.x, py - 4, c.z, 1.8, 5.5, 1.8, cream);
        return true;
      }
      if (!c.hit) {
        c.hit = true;
        this.audio.play('firework', c.x, c.y, c.z);
        const n = 40;
        for (let i = 0; i < n; i++) {
          const st = this.allocStar();
          // Fibonacci sphere burst for crisp 3D peony firework shape
          const fy = 1 - (i / (n - 1)) * 2,
            rad = Math.sqrt(Math.max(0, 1 - fy * fy));
          const theta = i * 2.39996 + c.seed;
          const spd = c.r * rand(0.82, 1.26);
          st.plus = false;
          st.petal = false;
          st.t = 0;
          st.life = rand(0.85, 1.45);
          st.x = c.x;
          st.y = c.y;
          st.z = c.z;
          st.vx = Math.cos(theta) * rad * spd;
          st.vy = fy * spd + 12;
          st.vz = Math.sin(theta) * rad * spd;
          st.g = 34;
          st.size = rand(1.4, 2.7);
          st.c = i % 4 === 0 ? cream : i % 5 === 0 ? white : c.col;
        }
      }
      const u = (c.t - 0.34) / 0.72;
      if (u >= 1) return false;
      const a = (1 - smooth(u)) * 0.85;
      if (u < 0.25)
        this.fire.add(
          c.x,
          c.y,
          c.z,
          c.r * 0.55 * (1 - u * 4),
          c.r * 0.55 * (1 - u * 4),
          c.r * 0.55 * (1 - u * 4),
          c.col,
        );
      this.strips.ring(c.x, c.y, c.z, c.r * easeOut(u) * 1.15, c.r * 0.08, c.col, a * 0.75, c.seed, TAU);
      return true;
    }
    drawCast(c) {
      if (c.tool === 'bolt') return this.drawBolt(c);
      if (c.tool === 'kaiju') return this.drawKaiju(c);
      if (c.tool === 'ufo') return this.drawUfo(c);
      if (c.tool === 'firework') return this.drawFirework(c);
      if (c.tool === 'smash') {
        this.impact(c, c.t, false);
        drawSmashAccent(this, c);
        return c.t < 0.49;
      }
      if (c.tool === 'chain') {
        if (c.t < 0) return true;
        if (!c.hit) {
          c.hit = true;
          this.audio.play('chain', c.x, c.y, c.z);
          this.burst(c.x, c.y, c.z, c.r, true, flame);
          this.addDecal(c.x, c.z, c.r * 0.72, 0);
        }
        this.impact(c, c.t, true);
        return c.t < 0.72;
      }
      if (c.tool === 'ripple') {
        if (c.deckZone && (!c.deckZone.dead || c.deckZone.fallId !== c.fallId)) return false;
        if (c.t < 0) return true;
        const u = c.t / 1.15;
        if (u >= 1) return false;
        const a = (1 - smooth(u)) * 0.82;
        this.strips.ring(c.x, c.y, c.z, c.r * easeOut(u), c.r * 0.09, white, a);
        if (u < 0.72 && !this.reducedMotion && this.strips.n < this.strips.pos.count * 0.6) {
          const front = c.r * easeOut(u);
          for (let j = 0; j < 6; j++) {
            const arc = c.seed + j * TAU / 6;
            this.strips.ring(c.x, c.y + 0.24, c.z, front * (1.03 + (j % 2) * 0.035),
              front * 0.078, white, a * 0.95, arc, 0.72, c.r * 0.055 * a);
          }
        }
        if (u > 0.16)
          this.strips.ring(
            c.x,
            c.y + 0.05,
            c.z,
            c.r * easeOut((u - 0.16) * 1.2) * 0.78,
            c.r * 0.065,
            aqua,
            a * 0.85,
          );
        return true;
      }
      if (c.tool === 'meteor') {
        if (c.t < 0.48) this.meteor(c);
        else {
          if (!c.hit) {
            c.hit = true;
            this.audio.play('impact', c.x, c.y, c.z);
            if (impactState(this, c).water) this.splash(c.x, c.z, c.r * 1.15, c.deckZone);
            else {
              this.burst(c.x, c.y, c.z, c.r, true);
              this.addDecal(c.x, c.z, c.r * 0.88, 0);
            }
            if (this.onImpact) this.onImpact('meteor', c.x, c.y, c.z, c.r);
          }
          // The foam crest and spray replace the fiery land shockwave.
          if (!impactState(this, c).water) this.impact(c, c.t - 0.48, true);
        }
        drawMeteorAccent(this, c);
        return c.t < 1.33;
      }
      if (c.tool === 'vortex') {
        this.vortex(c);
        return c.t < 2.26;
      }
      if (c.tool === 'quake') {
        this.quake(c);
        drawQuakeAccent(this, c);
        return c.t < 2.1;
      }
      if (c.tool === 'laser') {
        this.laser(c);
        return c.t < 1.55;
      }
      if (c.tool === 'singularity') {
        if (c.t < 2.15) this.singularity(c);
        else {
          if (!c.hit) {
            c.hit = true;
            this.audio.play('singularity_boom', c.x, c.y, c.z);
            this.blastFromSingularity(c);
            if (this.isWater(c.x, c.z)) this.splash(c.x, c.z, c.r * 1.2);
            else {
              this.burst(c.x, c.y + 18, c.z, c.r * 1.12, true, magenta);
              this.addDecal(c.x, c.z, c.r * 0.9, 1);
            }
            if (this.onImpact) this.onImpact('singularity', c.x, c.y, c.z, c.r);
          }
          this.singularityRelease(c);
        }
        return c.t < 3.1;
      }
      return drawRepairWave(this, c);
    }
    update(dt) {
      this.dt = Math.max(0, Math.min(0.12, dt));
      if (!this.group.visible && this.pools.every((p) => !p.live.length)) return;
      this.group.visible = true;
      this.strips.n = 0;
      for (const b of this.batches) b.mesh.count = 0;
      for (const pool of this.pools) for (const p of pool.live) p.t += this.dt;
      this.activeWells.length = this.activeBeams.length = 0;
      for (const c of this.casts.live) {
        if (c.tool === 'singularity' && c.t < 2.15) {
          c.cy = c.y + Math.max(24, c.r * 0.24);
          this.activeWells.push(c);
        }
      }
      this.fusions.sweep((c) => drawFusion(this, c));
      this.casts.sweep((c) => this.drawCast(c));
      this.scans.sweep((p) => this.drawScan(p));
      trimCollapses(this);
      this.collapses.sweep((p) => drawCollapse(this, p));
      this.pieces.sweep((p) => this.drawPiece(p));
      if (this.puffs.live.length) this.dustCoverage.fill(0);
      this.puffs.sweep((p) => this.drawDust(p));
      this.stars.sweep((p) => this.drawStar(p));
      this.decals.sweep((p) => this.drawDecal(p));
      this.strips.finish();
      for (const b of this.batches) b.finish();
      if (this.pools.every((p) => !p.live.length)) this.group.visible = false;
    }
  }
  // @tool-effects
  const root = typeof window !== 'undefined' ? window : globalThis;
  root.CityFX = CityFX;
})();
