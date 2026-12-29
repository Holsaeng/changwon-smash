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
    for (let s = 1; s <= 4; s++) {
      const f = s / 4,
        jitter = (((i * 19 + s * 29) % 11) - 5) * 1.9;
      const px = Math.cos(a) * len * f - Math.sin(a) * jitter;
      const py = Math.sin(a) * len * f + Math.cos(a) * jitter;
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
