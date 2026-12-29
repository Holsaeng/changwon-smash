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

  // Recycle the oldest slots on bursts. Compact only the live part of the pool.
  class Pool {
    constructor(max) {
      this.max = max;
      this.live = [];
      this.free = [];
      this.cursor = 0;
    }
    alloc(limit = this.max) {
      if (this.live.length >= limit) return this.live[this.cursor++ % this.live.length];
      const p = this.free.pop() || {};
      this.live.push(p);
      return p;
    }
    sweep(draw) {
      const a = this.live;
      let n = 0;
      for (let i = 0; i < a.length; i++) {
        if (draw(a[i])) a[n++] = a[i];
        else this.free.push(a[i]);
      }
      a.length = n;
    }
    clear() {
      this.free.push(...this.live);
      this.live.length = this.cursor = 0;
    }
  }

  // One draw call per geometry. Keep uploads proportional to visible pieces.
  class Batch {
    constructor(group, max, geom, material, order = 0) {
      const mesh = (this.mesh = new T.InstancedMesh(geom, material, max));
      this.max = max;
      if (geom.attributes.fade) this.fade = geom.attributes.fade;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.setColorAt(0, white);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      mesh.raycast = () => {};
      mesh.frustumCulled = mesh.visible = false;
      mesh.renderOrder = order;
      mesh.count = 0;
      group.add(mesh);
    }
    push(c, alpha = 1) {
      const m = this.mesh;
      if (m.count >= this.max) return;
      m.setMatrixAt(m.count, matrix);
      m.setColorAt(m.count, c);
      if (this.fade) this.fade.setX(m.count, alpha);
      m.count++;
    }
    add(x, y, z, w, h, d, c, alpha) {
      matrix.makeScale(w, h, d).setPosition(x, y, z);
      this.push(c, alpha);
    }
    finish() {
      const m = this.mesh;
      m.visible = m.count > 0;
      if (!m.visible) return;
      upload(m.instanceMatrix, m.count);
      upload(m.instanceColor, m.count);
      if (this.fade) upload(this.fade, m.count);
    }
  }
  function upload(attr, n) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, n * attr.itemSize);
    attr.needsUpdate = true;
  }

  // Wall panels keep dark blue window insets on both faces while tumbling.
  function panelGeometry() {
    const box = new T.BoxGeometry().toNonIndexed();
    const v = Array.from(box.attributes.position.array),
      c = [];
    for (let i = 0; i < v.length; i += 3) {
      const a = Math.abs(v[i + 2]) > 0.49 && Math.abs(box.attributes.normal.array[i + 2]) > 0.9 ? 1 : 0.65;
      c.push(a, a, a);
    }
    for (const side of [-1, 1]) {
      for (const left of [-0.405, 0.055]) {
        const right = left + 0.35;
        const corners = [
          [left, -0.23],
          [right, -0.23],
          [right, 0.24],
          [left, 0.24],
        ];
        for (const j of [0, 1, 2, 0, 2, 3]) {
          const [x, y] = corners[j];
          v.push(side * x, y, side * 0.507);
          c.push(0.11, 0.24, 0.38);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
  }
  // A centered unit triangular prism is transformed into each roof fragment.
  function roofGeometry() {
    const v = [];
    for (const j of [0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0]) {
      v.push(+(j % 3 === 1) - 1 / 3, j >= 3 ? 0.5 : -0.5, +(j % 3 === 2) - 1 / 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  }
  // Inset the angular crust to reveal a thin hot seam around each facet.
  function crustGeometry() {
    const g = new T.IcosahedronGeometry(0.5),
      p = g.attributes.position;
    const c = [];
    for (let i = 0; i < p.count; i += 3) {
      const mid = new T.Vector3();
      for (let j = 0; j < 3; j++) mid.add(axis.fromBufferAttribute(p, i + j));
      mid.multiplyScalar(1 / 3);
      const light = rand(0.58, 1.14);
      for (let j = 0; j < 3; j++) {
        axis.fromBufferAttribute(p, i + j).lerp(mid, 0.061);
        p.setXYZ(i + j, axis.x, axis.y, axis.z);
        c.push(light, light, light);
      }
    }
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    return g;
  }

  // Soft, slightly scalloped dust, or a feathered horizontal contact shadow.
  function softBatch(group, max, flat) {
    const geom = new T.PlaneGeometry();
    geom.setAttribute(
      'fade',
      new T.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(T.DynamicDrawUsage),
    );
    const material = new T.ShaderMaterial({
      defines: { ON_GROUND: +flat },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float fade;
        varying vec4 ink;
        varying vec2 xy;
        varying float smokeAge;
        void main() {
          xy=position.xy*2.;
          // Billboard depth is unused. Only lit smoke carries 2 + normalized age.
          smokeAge=instanceMatrix[2].z-2.;
          ink=vec4(instanceColor,fade);
          vec4 p=modelViewMatrix*instanceMatrix[3];
          #if ON_GROUND
            p+=modelViewMatrix*vec4(position.x*instanceMatrix[0].x,0.,-position.y*instanceMatrix[1].y,0.);
          #else
            p.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
          #endif
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader: `
        varying vec4 ink;
        varying vec2 xy;
        varying float smokeAge;
        void main() {
          float d=dot(xy,xy);
          vec3 tint=ink.rgb;
          #if ON_GROUND
            float a=1.-smoothstep(.08,1.,d);
          #else
            d+=.065*sin(11.*xy.x+5.*xy.y)*sin(8.*xy.y);
            float a=1.-smoothstep(.22,1.,d);
            if(smokeAge>=0.){
              float edge=smoothstep(.12,.72,d);
              float lit=clamp(.52+.48*xy.y-.27*xy.x,0.,1.);
              tint*=.61+.36*lit;
              tint+=vec3(.48,.23,.08)*lit*edge*(1.-smokeAge);
              a*=1.-smoothstep(.25,.88,smokeAge)*(1.-edge);
            }
          #endif
          gl_FragColor=vec4(tint,a*ink.a);
          #include <colorspace_fragment>
        }`,
    });
    return new Batch(group, max, geom, material, flat ? 1 : 3);
  }

  // Procedural scorch & molten crater decal texture (Node/headless safe).
  function createDecalTexture() {
    if (typeof document === 'undefined') {
      const data = new Uint8Array([200, 220, 80, 255]);
      const tex = new T.DataTexture(data, 1, 1, T.RGBAFormat);
      tex.needsUpdate = true;
      return tex;
    }
    const size = 128,
      c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d'),
      half = size * 0.5;
    g.clearRect(0, 0, size, size);
    // Green channel = charred soot alpha; Red channel = molten radial cracks.
    const grad = g.createRadialGradient(half, half, 4, half, half, half * 0.92);
    grad.addColorStop(0, 'rgba(255,240,80,1)');
    grad.addColorStop(0.35, 'rgba(120,210,40,1)');
    grad.addColorStop(0.72, 'rgba(15,135,20,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    // Jagged radial scorch streaks & molten fissures.
    g.save();
    g.translate(half, half);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + (i % 3) * 0.19;
      const len = half * (0.48 + ((i * 37) % 10) * 0.042);
      g.strokeStyle = i % 2 === 0 ? 'rgba(255,95,0,0.85)' : 'rgba(210,130,0,0.55)';
      g.lineWidth = i % 3 === 0 ? 3.2 : 1.8;
      g.beginPath();
      g.moveTo(0, 0);
      let px = 0,
        py = 0;
      for (let s = 1; s <= 4; s++) {
        const f = s / 4,
          jitter = (((i * 19 + s * 29) % 11) - 5) * 1.9;
        px = Math.cos(a) * len * f - Math.sin(a) * jitter;
        py = Math.sin(a) * len * f + Math.cos(a) * jitter;
        g.lineTo(px, py);
      }
      g.stroke();
    }
    g.restore();
    const tex = new T.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function decalBatch(group, max) {
    const geom = new T.PlaneGeometry();
    geom.setAttribute(
      'fade',
      new T.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(T.DynamicDrawUsage),
    );
    const tex = createDecalTexture();
    const material = new T.ShaderMaterial({
      uniforms: { map: { value: tex } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: `
        attribute float fade;
        varying vec4 ink;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          ink = vec4(instanceColor, fade);
          float ang = instanceColor.b * 6.2831853;
          float cs = cos(ang), sn = sin(ang);
          vec2 rpos = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
          vec4 p = modelViewMatrix * instanceMatrix[3];
          p += modelViewMatrix * vec4(rpos.x * instanceMatrix[0].x, 0., -rpos.y * instanceMatrix[1].y, 0.);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform sampler2D map;
        varying vec4 ink;
        varying vec2 vUv;
        void main() {
          vec4 tx = texture2D(map, vUv);
          float soot = tx.g;
          float crack = tx.r;
          float heat = ink.r;
          vec3 glow = ink.g < .25 ? vec3(1.55, .52, .10) : (ink.g < .75 ? vec3(.32, 1.38, 1.65) : vec3(1.18, .42, 1.58));
          vec3 col = mix(vec3(.07, .06, .06), glow, clamp(crack * heat * 1.45, 0., 1.));
          float a = clamp(soot * .92 + crack * heat * .75, 0., 1.) * ink.a;
          if (a < .01) discard;
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }`,
    });
    const b = new Batch(group, max, geom, material, 2);
    b.tex = tex;
    return b;
  }

  // Shared triangle strip buffer for shock waves, swirling ribbons, restore scans.
  class Strips {
    constructor(group) {
      const g = new T.BufferGeometry(),
        max = 16384;
      this.pos = new T.BufferAttribute(new Float32Array(max * 3), 3).setUsage(T.DynamicDrawUsage);
      this.rgb = new T.BufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage);
      const index = [];
      for (let i = 0; i < max - 2; i += 2) index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      g.setIndex(index);
      g.setAttribute('position', this.pos);
      g.setAttribute('color', this.rgb);
      const mat = new T.MeshBasicMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
      });
      mat.forceSinglePass = true;
      const mesh = (this.mesh = new T.Mesh(g, mat));
      mesh.renderOrder = 4;
      mesh.frustumCulled = mesh.visible = false;
      mesh.raycast = () => {};
      group.add(mesh);
      this.n = 0;
    }
    pair(x, y, z, bx, by, bz, c, a, b) {
      if (this.n >= this.pos.count) return;
      this.pos.setXYZ(this.n, x, y, z);
      this.rgb.setXYZW(this.n++, c.r, c.g, c.b, a);
      this.pos.setXYZ(this.n, bx, by, bz);
      this.rgb.setXYZW(this.n++, c.r, c.g, c.b, b);
    }
    end() {
      // Zero-length, zero-alpha joints let all curves share a single draw.
      if (this.n < 2 || this.n >= this.pos.count) return;
      const i = this.n - 1;
      const x = this.pos.getX(i),
        y = this.pos.getY(i),
        z = this.pos.getZ(i);
      this.pair(x, y, z, x, y, z, white, 0, 0);
    }
    start(x, y, z) {
      this.pair(x, y, z, x, y, z, white, 0, 0);
    }
    ring(x, y, z, r, w, c, a, offset = 0, sweep = TAU, slope = 0) {
      if (a <= 0.002 || r <= 0) return;
      // Preserve space for later casts. Never leave a clipped ring at the cap.
      const steps = this.n > this.pos.count * 0.6 ? 24 : 56;
      const segments = Math.max(12, Math.ceil((steps * sweep) / TAU));
      if (this.n + 2 * segments + 6 > this.pos.count) return;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments,
          ang = offset + sweep * t;
        const dx = Math.cos(ang),
          dz = Math.sin(ang),
          k = sweep < TAU ? Math.sin(t * Math.PI) : 1;
        if (!i) this.start(x + dx * r, y, z + dz * r);
        this.pair(
          x + dx * r,
          y,
          z + dz * r,
          x + dx * (r - w * k),
          y + slope * k,
          z + dz * (r - w * k),
          c,
          a * k,
          0.03 * a * k,
        );
      }
      this.end();
    }
    finish() {
      this.mesh.visible = this.n > 0;
      if (!this.n) return;
      this.mesh.geometry.setDrawRange(0, (this.n - 2) * 3);
      upload(this.pos, this.n);
      upload(this.rgb, this.n);
    }
  }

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

  // All sounds are synthesized locally, including spatialized & delayed impacts.
  class AudioFX {
    constructor() {
      this.enabled = true;
      this.voices = new Set();
      this.nextCrack = 0;
      this.camera = null;
      this.heavy = null;
      this.amb = null;
      this.lastLoud = -10;
      this.bgmOn = false;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.bgmGain = null;
    }
    unlock() {
      if (!this.enabled || typeof window === 'undefined') return;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          const ctx = (this.ctx = new AC());
          const out = (this.out = ctx.createGain());
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.knee.value = 9;
          comp.ratio.value = 6;
          comp.attack.value = 0.003;
          comp.release.value = 0.22;
          out.gain.value = 0.52;
          out.connect(comp).connect(ctx.destination);
          // Soft-saturation bus for punchy heavy impacts.
          if (typeof ctx.createWaveShaper === 'function') {
            const shaper = ctx.createWaveShaper();
            const curve = new Float32Array(256);
            for (let i = 0; i < 256; i++) {
              const x = (i * 2) / 255 - 1;
              curve[i] = Math.tanh(x * 1.85);
            }
            shaper.curve = curve;
            shaper.oversample = '2x';
            const hg = ctx.createGain();
            hg.gain.value = 0.86;
            shaper.connect(hg).connect(out);
            this.heavy = shaper;
          }
          this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2.5), ctx.sampleRate);
          const a = this.noise.getChannelData(0);
          for (let i = 0; i < a.length; i++) a[i] = rand(-1, 1);
        }
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      } catch (e) {
        this.enabled = false;
        this.ctx = null;
      }
    }
    set(enabled) {
      this.enabled = !!enabled;
      if (!enabled) {
        this.stop();
        if (this.amb && this.ctx) {
          const t = this.ctx.currentTime;
          this.amb.master.gain.cancelScheduledValues(t);
          this.amb.master.gain.setValueAtTime(0, t);
        }
        if (this.bgmGain && this.ctx) {
          this.bgmGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
        }
      }
      if (this.ctx) this.out.gain.setTargetAtTime(enabled ? 0.52 : 0, this.ctx.currentTime, 0.012);
    }
    bgmNote(type, freq, gain, dur, delay = 0) {
      if (!this.ctx || !this.bgmGain || !this.enabled || !this.bgmOn) return;
      try {
        const ctx = this.ctx,
          t = ctx.currentTime + delay;
        const osc = ctx.createOscillator(),
          amp = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(gain, t + 0.014);
        amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(amp).connect(this.bgmGain);
        osc.onended = () => {
          try {
            osc.disconnect();
            amp.disconnect();
          } catch (e) {}
        };
        osc.start(t);
        osc.stop(t + dur + 0.02);
      } catch (e) {}
    }
    bgmTick() {
      if (!this.bgmOn || !this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      if (!this.bgmGain) {
        try {
          this.bgmGain = this.ctx.createGain();
          this.bgmGain.gain.value = 0.09;
          this.bgmGain.connect(this.out);
        } catch (e) {
          return;
        }
      }
      const now = this.ctx.currentTime;
      const ducked = now - this.lastLoud < 0.9;
      this.bgmGain.gain.setTargetAtTime(ducked ? 0.026 : 0.09, now, ducked ? 0.06 : 0.35);
      // Warm 4-bar C-major pentatonic arcade/lo-fi groove (32 eighth-note steps)
      const step = this.bgmStep++ % 32;
      const bar = (step >> 3) & 3,
        beat = step & 7;
      const bass = [174.61, 196.0, 164.81, 220.0][bar] * 0.5; // F2, G2, E2, A2
      if (beat === 0 || beat === 3 || beat === 6) this.bgmNote('triangle', bass, 0.55, 0.26);
      const chords = [
        [261.63, 329.63, 440.0], // C4 E4 A4
        [293.66, 392.0, 493.88], // D4 G4 B4
        [261.63, 329.63, 392.0], // C4 E4 G4
        [220.0, 329.63, 392.0], // A3 E4 G4
      ][bar];
      if (beat === 0) {
        for (const f of chords) this.bgmNote('sine', f, 0.16, 0.72);
      }
      const mel = [
        523.25, 0, 587.33, 659.25, 0, 783.99, 659.25, 0, 587.33, 0, 659.25, 783.99, 880.0, 0, 783.99, 0,
        659.25, 0, 587.33, 523.25, 0, 659.25, 587.33, 0, 523.25, 587.33, 659.25, 0, 440.0, 0, 523.25, 0,
      ][step];
      if (mel) this.bgmNote('triangle', mel, 0.22, 0.22);
    }
    setBgm(on) {
      this.bgmOn = !!on;
      if (typeof window === 'undefined' || typeof setInterval === 'undefined') return;
      if (this.bgmOn) {
        if (this.enabled) this.unlock();
        if (!this.bgmTimer) {
          this.bgmStep = 0;
          this.bgmTimer = setInterval(() => this.bgmTick(), 240);
        }
        if (this.bgmGain && this.ctx && this.enabled) {
          this.bgmGain.gain.setTargetAtTime(0.09, this.ctx.currentTime, 0.08);
        }
      } else {
        if (this.bgmTimer) {
          clearInterval(this.bgmTimer);
          this.bgmTimer = null;
        }
        if (this.bgmGain && this.ctx) {
          this.bgmGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
        }
      }
    }
    disposeBgm() {
      this.bgmOn = false;
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      if (this.bgmGain) {
        try {
          this.bgmGain.disconnect();
        } catch (e) {}
        this.bgmGain = null;
      }
    }
    initAmbient() {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || this.amb) return;
      try {
        const ctx = this.ctx,
          sr = ctx.sampleRate,
          len = Math.ceil(sr * 3);
        const buf = ctx.createBuffer(1, len, sr),
          d = buf.getChannelData(0);
        let b0 = 0,
          b1 = 0,
          b2 = 0;
        for (let i = 0; i < len; i++) {
          const w = rand(-1, 1);
          b0 = 0.99765 * b0 + w * 0.099046;
          b1 = 0.963 * b1 + w * 0.2965164;
          b2 = 0.57 * b2 + w * 1.0526913;
          d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
        }
        const fade = Math.min(Math.floor(sr * 0.1), Math.floor(len * 0.1));
        for (let i = 0; i < fade; i++) {
          const u = i / fade;
          d[i] = d[i] * u + d[len - fade + i] * (1 - u);
        }
        const master = ctx.createGain();
        master.gain.value = 0;
        master.connect(this.out);
        const breezeSrc = ctx.createBufferSource();
        breezeSrc.buffer = buf;
        breezeSrc.loop = true;
        const breezeFilter = ctx.createBiquadFilter();
        breezeFilter.type = 'bandpass';
        breezeFilter.frequency.value = 340;
        breezeFilter.Q.value = 1.55;
        const breezeGain = ctx.createGain();
        breezeGain.gain.value = 0;
        breezeSrc.connect(breezeFilter).connect(breezeGain).connect(master);
        breezeSrc.start();
        const waterSrc = ctx.createBufferSource();
        waterSrc.buffer = buf;
        waterSrc.loop = true;
        const waterFilter = ctx.createBiquadFilter();
        waterFilter.type = 'lowpass';
        waterFilter.frequency.value = 190;
        waterFilter.Q.value = 0.7;
        const waterGain = ctx.createGain();
        waterGain.gain.value = 0;
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.18;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = 55;
        lfo.connect(lfoDepth).connect(waterFilter.frequency);
        lfo.start();
        waterSrc.connect(waterFilter).connect(waterGain).connect(master);
        waterSrc.start(0, 1.25);
        this.amb = {
          master,
          breezeSrc,
          breezeFilter,
          breezeGain,
          waterSrc,
          waterFilter,
          waterGain,
          lfo,
          lfoDepth,
        };
      } catch (e) {
        this.amb = null;
      }
    }
    updateAmbient(camDist, nearWater, isNight, loud) {
      if (!this.ctx || !this.enabled) {
        if (this.amb && this.ctx) this.amb.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
        return;
      }
      if (this.ctx.state !== 'running') return;
      if (!this.amb) this.initAmbient();
      if (!this.amb) return;
      const now = this.ctx.currentTime;
      const dist = Number.isFinite(camDist) ? camDist : 600;
      const high = sat((dist - 700) / 1350);
      const breezeG = (0.005 + high * 0.052) * (isNight ? 0.76 : 1);
      const breezeF = 285 + high * 175;
      const waterG = nearWater ? (isNight ? 0.042 : 0.054) : 0;
      const ducked = !!loud || now - this.lastLoud < 0.85;
      const masterG = ducked ? 0.14 : 1;
      this.amb.breezeFilter.frequency.setTargetAtTime(breezeF, now, 0.35);
      this.amb.breezeGain.gain.setTargetAtTime(breezeG, now, 0.4);
      this.amb.waterGain.gain.setTargetAtTime(waterG, now, 0.55);
      this.amb.master.gain.setTargetAtTime(masterG, now, ducked ? 0.08 : 0.55);
    }
    disposeAmbient() {
      if (!this.amb) return;
      const a = this.amb;
      this.amb = null;
      for (const n of [a.breezeSrc, a.waterSrc, a.lfo]) {
        try {
          n.stop();
        } catch (e) {}
      }
      for (const n of [
        a.breezeSrc,
        a.breezeFilter,
        a.breezeGain,
        a.waterSrc,
        a.waterFilter,
        a.waterGain,
        a.lfo,
        a.lfoDepth,
        a.master,
      ]) {
        try {
          n.disconnect();
        } catch (e) {}
      }
    }
    stop() {
      for (const v of this.voices) {
        try {
          v.stop();
        } catch (e) {}
      }
      this.voices.clear();
      this.nextCrack = 0;
    }
    spatial(x, y, z) {
      const cam = this.camera;
      if (!cam || !cam.matrixWorld || !Number.isFinite(x) || !Number.isFinite(z)) return null;
      _proj.set(x, Number.isFinite(y) ? y : 0, z);
      const dist = _camPos.setFromMatrixPosition(cam.matrixWorld).distanceTo(_proj);
      _proj.project(cam);
      const pan = Math.max(-0.85, Math.min(0.85, _proj.z > 1 ? -_proj.x : _proj.x));
      const distGain = Math.max(0.24, Math.min(1.06, 1.16 / (1 + dist / 950)));
      const distFreq = Math.max(1200, Math.min(18000, 18000 / (1 + dist / 480)));
      return { pan, distGain, distFreq };
    }
    // Envelope with a short attack and an exponential tail. Bounded polyphony.
    note(type, f0, f1, gain, duration, delay = 0, attack = 0.005, q = 0.8, opts = null) {
      if (!this.ctx || !this.enabled || this.voices.size > 72) return;
      const ctx = this.ctx,
        dur = Math.max(0.025, duration),
        att = Math.min(attack, dur * 0.85);
      const t = ctx.currentTime + Math.max(0, delay),
        amp = ctx.createGain();
      const noisy = type === 'lowpass' || type === 'bandpass';
      const v = noisy ? ctx.createBufferSource() : ctx.createOscillator();
      let f,
        filter = null,
        panner = null;
      let startF = Math.max(20, f0),
        endF = Math.max(20, f1);
      if (noisy && opts && opts.distFreq) {
        startF = Math.min(startF, opts.distFreq);
        endF = Math.min(endF, opts.distFreq);
      }
      if (noisy) {
        v.buffer = this.noise;
        filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.Q.value = q;
        f = filter.frequency;
        v.connect(filter).connect(amp);
      } else {
        v.type = type;
        f = v.frequency;
        v.connect(amp);
      }
      const gFinal = Math.max(0.0002, gain * (opts && opts.distGain ? opts.distGain : 1));
      f.setValueAtTime(startF, t);
      f.exponentialRampToValueAtTime(endF, t + dur);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(gFinal, t + att);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const dest = opts && opts.heavy && this.heavy ? this.heavy : this.out;
      if (opts && Math.abs(opts.pan || 0) > 0.02 && typeof ctx.createStereoPanner === 'function') {
        panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(opts.pan, t);
        amp.connect(panner).connect(dest);
      } else {
        amp.connect(dest);
      }
      this.voices.add(v);
      v.onended = () => {
        this.voices.delete(v);
        try {
          amp.disconnect();
          v.disconnect();
          if (filter) filter.disconnect();
          if (panner) panner.disconnect();
        } catch (e) {}
      };
      if (noisy) v.start(t, rand(0, Math.max(0.01, 2.44 - dur)));
      else v.start(t);
      v.stop(t + dur + 0.02);
    }
    play(kind, x, y, z, meta) {
      if (!this.enabled || !this.ctx) return;
      if (kind === 'crack' && this.ctx.currentTime <= this.nextCrack) return;
      if (kind !== 'restore' && kind !== 'crack') this.lastLoud = this.ctx.currentTime;
      const p = rand(0.91, 1.1),
        sp = this.spatial(x, y, z);
      const heavy = sp
        ? { pan: sp.pan, distGain: sp.distGain, distFreq: sp.distFreq, heavy: true }
        : { heavy: true };
      if (kind === 'smash') {
        this.note('triangle', 196 * p, 41, 0.64, 0.29, 0, 0.005, 0.8, heavy);
        this.note('lowpass', 4800, 200, 0.7, 0.29, 0, 0.005, 0.8, heavy);
        this.note('bandpass', 990 * p, 120, 0.39, 0.36, 0.035, 0.005, 0.8, sp);
        this.note('sine', 76 * p, 36, 0.47, 0.47, 0.012, 0.005, 0.8, heavy);
      } else if (kind === 'meteor') {
        this.note('bandpass', 420, 4100, 0.58, 0.74, 0, 0.444, 1.7, sp);
        this.note('sine', 425, 80, 0.21, 0.62, 0.04, 0.364, 0.8, sp);
      } else if (kind === 'impact') {
        this.note('lowpass', 7200, 120, 0.94, 0.82, 0, 0.005, 0.8, heavy);
        this.note('triangle', 190, 33, 0.53, 0.62, 0, 0.005, 0.8, heavy);
        this.note('sine', 91, 30, 0.77, 0.99, 0.04, 0.036, 0.8, heavy);
        this.note('lowpass', 460, 70, 0.85, 1.39, 0.09, 0.14, 0.8, heavy);
        this.note('bandpass', 1300, 180, 0.47, 0.99, 0.13, 0.03, 0.8, sp);
      } else if (kind === 'vortex') {
        this.note('lowpass', 760, 139, 0.72, 2.32, 0, 0.74, 0.8, sp);
        this.note('triangle', 64, 178, 0.17, 1.56, 0, 0.75, 0.8, sp);
        for (let i = 0; i < 4; i++)
          this.note('bandpass', 220 + 140 * i, 1400 + 500 * i, 0.31, 0.83, 0.29 * i, 0.29, 2.25, sp);
      } else if (kind === 'quake') {
        this.note('lowpass', 280, 52, 0.92, 1.95, 0, 0.12, 1.2, heavy);
        this.note('sine', 64 * p, 24, 0.82, 1.65, 0.02, 0.08, 0.8, heavy);
        this.note('triangle', 92 * p, 28, 0.55, 1.35, 0.06, 0.06, 0.8, heavy);
        for (let i = 0; i < 5; i++)
          this.note('bandpass', rand(480, 1450), rand(90, 260), 0.36, 0.42, 0.18 * i + 0.04, 0.02, 1.6, sp);
      } else if (kind === 'bolt') {
        this.note('triangle', 210 * p, 1600, 0.2, 0.15, 0, 0.103, 0.8, sp);
        this.note('bandpass', 640, 5300, 0.36, 0.15, 0, 0.102, 2.2, sp);
      } else if (kind === 'thunder') {
        this.note('bandpass', 6800, 310, 0.85, 0.28, 0, 0.002, 1.2, sp);
        this.note('triangle', 224 * p, 37, 0.65, 0.46, 0, 0.004, 0.8, heavy);
        this.note('lowpass', 1300, 52, 0.76, 1.08, 0.018, 0.027, 1.25, heavy);
        this.note('lowpass', 310, 74, 0.36, 0.84, 0.21, 0.13, 0.9, heavy);
      } else if (kind === 'arc') {
        this.note('bandpass', 3600, 820, 0.3, 0.115, 0, 0.002, 2.7, sp);
        this.note('triangle', meta.pitch, meta.pitch * 0.52, 0.19, 0.14, 0, 0.002, 0.8, sp);
      } else if (kind === 'bolt_end') {
        this.note('bandpass', 3800, 165, 0.68, 0.36, 0, 0.002, 1.5, sp);
        this.note('triangle', 196 * p, 42, 0.64, 0.5, 0, 0.004, 0.8, heavy);
        this.note('sine', 96, 31, 0.65, 0.86, 0.01, 0.019, 0.8, heavy);
        this.note('lowpass', 770, 78, 0.68, 1.26, 0.047, 0.092, 1, heavy);
      } else if (kind === 'laser') {
        this.note('sawtooth', 1280 * p, 290, 0.36, 1.18, 0, 0.02, 0.8, sp);
        this.note('sine', 2400 * p, 620, 0.26, 1.05, 0.01, 0.015, 0.8, sp);
        this.note('bandpass', 3800, 820, 0.58, 1.15, 0.03, 0.03, 2.4, sp);
        this.note('triangle', 155, 44, 0.52, 0.45, 0, 0.01, 0.8, heavy);
      } else if (kind === 'singularity') {
        this.note('sine', 48, 185, 0.44, 2.05, 0, 0.65, 0.8, sp);
        this.note('triangle', 118, 390, 0.24, 2.05, 0.08, 0.75, 0.8, sp);
        this.note('bandpass', 180, 1900, 0.48, 2.05, 0, 0.8, 2.8, sp);
      } else if (kind === 'singularity_boom') {
        this.note('sine', 120, 22, 0.96, 1.35, 0, 0.012, 0.8, heavy);
        this.note('lowpass', 6800, 80, 0.98, 1.25, 0, 0.008, 0.8, heavy);
        this.note('triangle', 260, 34, 0.62, 0.85, 0.02, 0.01, 0.8, heavy);
        this.note('bandpass', 2400, 220, 0.54, 1.05, 0.05, 0.02, 1.8, sp);
      } else if (kind === 'splash') {
        this.note('lowpass', 3400, 280, 0.56, 0.58, 0, 0.018, 0.9, sp);
        this.note('bandpass', 1600 * p, 420, 0.44, 0.42, 0.02, 0.012, 1.9, sp);
        this.note('sine', 320 * p, 92, 0.22, 0.19, 0, 0.008, 0.8, sp);
      } else if (kind === 'steel') {
        this.note('triangle', 142 * p, 44 * p, 0.78, 0.92, 0, 0.004, 0.8, heavy);
        this.note('sawtooth', 268 * p, 72 * p, 0.34, 1.38, 0.04, 0.03, 0.8, heavy);
        this.note('sine', 418 * p, 295 * p, 0.24, 1.15, 0.01, 0.005, 0.8, sp);
        this.note('sine', 692 * p, 510 * p, 0.16, 0.88, 0.02, 0.004, 0.8, sp);
        this.note('triangle', 1620 * p, 520 * p, 0.22, 0.24, 0.015, 0.003, 0.8, sp);
        this.note('bandpass', 2200 * p, 320, 0.62, 1.12, 0.05, 0.015, 2.2, heavy);
        this.note('lowpass', 3800, 110, 0.82, 1.45, 0.08, 0.02, 0.9, heavy);
      } else if (kind === 'chain') {
        this.note('lowpass', 5200, 140, 0.72, 0.58, 0, 0.006, 0.8, heavy);
        this.note('sine', 95 * p, 32, 0.62, 0.66, 0.01, 0.012, 0.8, heavy);
        this.note('bandpass', 1700 * p, 240, 0.35, 0.48, 0.04, 0.01, 1.4, sp);
      } else if (kind === 'kaiju') {
        this.note('sawtooth', 138 * p, 54, 0.42, 1.15, 0, 0.06, 0.8, heavy);
        this.note('bandpass', 760 * p, 180, 0.68, 1.1, 0.04, 0.08, 2.1, heavy);
        this.note('sine', 74 * p, 28, 0.75, 1.2, 0, 0.05, 0.8, heavy);
      } else if (kind === 'kaiju_step') {
        this.note('sine', 78 * p, 24, 0.78, 0.42, 0, 0.008, 0.8, heavy);
        this.note('lowpass', 920, 95, 0.66, 0.36, 0, 0.006, 0.9, heavy);
        this.note('triangle', 124 * p, 34, 0.45, 0.32, 0.01, 0.005, 0.8, heavy);
      } else if (kind === 'kaiju_breath') {
        this.note('sawtooth', 340 * p, 145, 0.38, 0.92, 0, 0.04, 0.8, heavy);
        this.note('bandpass', 2800 * p, 580, 0.62, 0.95, 0.02, 0.04, 2.4, sp);
        this.note('sine', 1480 * p, 520, 0.26, 0.88, 0.02, 0.03, 0.8, sp);
        this.note('sine', 92, 32, 0.64, 0.82, 0, 0.02, 0.8, heavy);
      } else if (kind === 'ufo') {
        this.note('sine', 320 * p, 740 * p, 0.28, 0.65, 0, 0.04, 0.8, sp);
        this.note('triangle', 690 * p, 310 * p, 0.22, 0.62, 0.06, 0.04, 0.8, sp);
        this.note('sine', 1180 * p, 1560 * p, 0.14, 0.42, 0.12, 0.03, 0.8, sp);
      } else if (kind === 'ufo_pulse') {
        this.note('sine', 480 * p, 860 * p, 0.22, 0.34, 0, 0.02, 0.8, sp);
        this.note('bandpass', 1900 * p, 580, 0.32, 0.36, 0.01, 0.02, 2.2, sp);
        this.note('triangle', 180 * p, 88, 0.26, 0.28, 0, 0.01, 0.8, sp);
      } else if (kind === 'firework') {
        this.note('sine', 185 * p, 62, 0.36, 0.24, 0, 0.004, 0.8, sp);
        this.note('bandpass', 2600 * p, 460, 0.44, 0.32, 0, 0.004, 1.3, sp);
        for (let i = 0; i < 4; i++)
          this.note(
            'bandpass',
            rand(4200, 7200),
            rand(1600, 2900),
            0.14,
            0.11,
            0.06 + i * 0.055 + rand(0, 0.03),
            0.003,
            2.2,
            sp,
          );
      } else if (kind === 'restore') {
        // The scan can miss. Reserve the resolving chime for repairSuccess().
        this.note('bandpass', 390, 2100, 0.16, 0.28, 0, 0.065, 1.8, sp);
      } else if (kind === 'crack') {
        this.nextCrack = this.ctx.currentTime + rand(0.055, 0.118);
        const vol = meta && meta.vol ? meta.vol : 1;
        const combo = meta && meta.combo ? meta.combo : 1;
        const pitchScale = Math.max(0.68, Math.min(1.25, 1.12 - Math.log10(Math.max(1, vol)) * 0.12));
        const comboShift = Math.pow(2, Math.min(Math.max(0, combo - 1), 14) / 24);
        [0, 0.037, 0.064, 0.136].forEach((t, i) => {
          this.note(
            'bandpass',
            rand(1500, 4900) * pitchScale,
            rand(200, 900) * pitchScale,
            (0.16 - i * 0.023) * Math.min(1.25, 0.85 + vol * 0.004),
            rand(0.06, 0.21),
            t + 0.045,
            0.005,
            0.8,
            sp,
          );
        });
        this.note(
          'triangle',
          rand(540, 910) * pitchScale * comboShift,
          135 * pitchScale,
          0.052,
          0.072,
          0.086,
          0.005,
          0.8,
          sp,
        );
        if (vol > 14)
          this.note('sine', Math.max(40, 96 * pitchScale), 32, 0.26, 0.24, 0.02, 0.008, 0.8, heavy);
        if (combo >= 3)
          this.note('sine', 440 * comboShift, 660 * comboShift, 0.045, 0.13, 0.01, 0.004, 0.8, sp);
      }
    }
  }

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
    get bgmEnabled() {
      return !!this.audio.bgmOn;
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
    spawnTreeDebris(x, y, z, col, ox, oz) {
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
    }
    spawnCarDebris(x, y, z, col, vx, vy, vz, bus = false) {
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
    }
    spawnSteelCollapse(x, y, z, r = 50, isBridge = false) {
      const palette = [0x526e87, 0xc6d1da, 0xf8f3e7, 0x2b6681];
      const rad = Math.max(16, r || 50);
      const n = Math.min(42, Math.max(26, Math.round(24 + rad * 0.28)));
      for (let i = 0; i < n; i++) {
        const p = this.pieces.alloc();
        const a = (TAU * i) / n + rand(-0.22, 0.22),
          dist = rand(0.08, 0.68) * rad;
        const px = x + Math.cos(a) * dist,
          pz = z + Math.sin(a) * dist;
        const girder = i % 3 !== 0;
        p.mesh = this.cubes;
        p.x = px;
        p.y = y + rand(-3, 8);
        p.z = pz;
        p.bx = x;
        p.bz = z;
        p.sx = girder ? rand(1.1, 2.4) : rand(2.4, 5.4);
        p.sy = girder ? rand(0.9, 2.1) : rand(1.0, 2.4);
        p.sz = girder ? rand(4.5, 11.5) : rand(2.4, 5.4);
        p.rx = rand(0, TAU);
        p.ry = rand(0, TAU);
        p.rz = rand(0, TAU);
        p.wx = rand(-7.5, 7.5);
        p.wy = rand(-6.5, 6.5);
        p.wz = rand(-7.5, 7.5);
        p.t = 0;
        p.sleep = false;
        p.hits = 0;
        p.probe = 0;
        p.shrink = 1;
        p.floor = this.height(px, pz, isBridge ? 0 : Math.max(0, y - 20));
        p.g = 108;
        p.c = (p.c || new T.Color()).setHex(palette[i % palette.length]).multiplyScalar(rand(0.86, 1.12));
        const spd = rand(12, Math.min(54, rad * 0.92 + 14));
        p.vx = Math.cos(a) * spd + rand(-6, 6);
        p.vz = Math.sin(a) * spd + rand(-6, 6);
        p.vy = rand(12, 42);
        p.wind = false;
        p.life = rand(2.8, 4.4);
      }
      // Bright cyan/white snapping-cable electric sparks.
      const sparkN = Math.min(34, Math.max(22, Math.round(rad * 0.55)));
      for (let i = 0; i < sparkN; i++) {
        const s = this.allocStar();
        const a = (TAU * i) / sparkN + rand(-0.18, 0.18),
          spd = rand(24, Math.min(82, rad * 1.25 + 22));
        s.plus = false;
        s.petal = false;
        s.t = 0;
        s.life = rand(0.28, 0.74);
        s.x = x + Math.cos(a) * rand(0, rad * 0.35);
        s.y = y + rand(1, 12);
        s.z = z + Math.sin(a) * rand(0, rad * 0.35);
        s.vx = Math.cos(a) * spd;
        s.vy = rand(18, 58);
        s.vz = Math.sin(a) * spd;
        s.g = 98;
        s.size = rand(1.1, 2.7);
        s.c = i % 4 === 0 ? white : i % 4 === 1 ? cyan : i % 4 === 2 ? ice : lemon;
      }
      // Dramatic dust, smoke & fire burst.
      for (let i = 0; i < 18; i++) {
        const a = (TAU * i) / 18 + rand(-0.14, 0.14),
          dist = rand(0.05, 0.45) * rad,
          spd = rand(8, 26);
        const col = i % 4 === 0 ? flame : i % 4 === 1 ? amber : i % 4 === 2 ? cream : smoke;
        this.dust(
          x + Math.cos(a) * dist,
          y + rand(0, 6),
          z + Math.sin(a) * dist,
          Math.cos(a) * spd,
          rand(8, 24),
          Math.sin(a) * spd,
          rand(0.26, 0.58) * rad + 6,
          rand(0.75, 1.48),
          col,
          x,
          z,
        );
      }
      if (isBridge || this.isWater(x, z)) this.splash(x, z, rad * 1.15);
      this.audio.play('steel', x, y, z);
    }
    // An action near the edge of a loaded tile can reach buildings whose
    // high-detail render fields have not been computed yet.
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
    breakBuilding(b, tool, x, z, combo = 1) {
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
    }
    drawPiece(p) {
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
    initBolt(c, targets) {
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
    }
    // A camera-facing strip stays visible both overhead and at street level.
    arcRibbon(path, fraction, width, tint, alpha, tail = 0) {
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
    }
    boltHit(c, p, index) {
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
    }
    drawBoltBurst(c, p, age, last, unit) {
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
    }
    drawBolt(c) {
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
    pickLandTarget(x, z, yaw, minD, maxD) {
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
    }
    drawKaiju(c) {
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
    }
    drawUfo(c) {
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
