/* Global Three.js r160. World coordinates are in meters with Y up. */
;(() => {
  'use strict';
  const T = THREE;
  const TAU = 2 * Math.PI;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  const sat = t => Math.min(1, Math.max(0, t));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = t => sat(t) ** 2 * (3 - 2 * sat(t));
  const easeOut = t => 1 - (1 - sat(t)) ** 2;
  const color = n => new T.Color(n);
  const gold = color(0xffb121), cream = color(0xfffbd5), white = color(0xffffff);
  const flame = color(0xff672d), lemon = color(0xffdc65), smoke = color(0xeacfb3);
  const smokeNight = color(0x3a3440), amber = color(0xff9f38), terra = color(0xe05d28);
  const cyan = color(0x43f0ff), ice = color(0xd8ffff), aqua = color(0x9af4ff);
  const violet = color(0x9266ff), lilac = color(0xd7c3ff), magenta = color(0xd86bff);
  const mint = color(0x36f4c9), shadow = color(0x423833), obsidian = color(0x070511);
  const bark = color(0x7d5d3e), coral = color(0xff5c77), emerald = color(0x28f2a8);
  const charcoal = color(0x1f2b34), tealArmor = color(0x255f6d), belly = color(0x3a4e57);
  const neonPink = color(0xff38b8), chrome = color(0x3a4956), silver = color(0x9fb5c4);
  const blossom1 = color(0xffb7cc), blossom2 = color(0xffd7e3);
  const matrix = new T.Matrix4(), rot = new T.Euler(), scale = new T.Vector3();
  const _bossEuler = new T.Euler(0, 0, 0, 'YXZ'), _bossPos = new T.Vector3(), _bossScale = new T.Vector3();
  const up = new T.Vector3(0, 1, 0), axis = new T.Vector3(), quat = new T.Quaternion();
  const aim = new T.Vector3(), _proj = new T.Vector3(), _camPos = new T.Vector3();
  const shade = new T.Color();

  // Recycle the oldest slots on bursts. Compact only the live part of the pool.
  class Pool {
    constructor(max) { this.max = max; this.live = []; this.free = []; this.cursor = 0; }
    alloc() {
      if (this.live.length >= this.max) return this.live[this.cursor++ % this.max];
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
    clear() { this.free.push(...this.live); this.live.length = this.cursor = 0; }
  }

  // One draw call per geometry. Keep uploads proportional to visible pieces.
  class Batch {
    constructor(group, max, geom, material, order = 0) {
      const mesh = this.mesh = new T.InstancedMesh(geom, material, max);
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
    add(x,y,z,w,h,d,c,alpha) {
      matrix.makeScale(w,h,d).setPosition(x,y,z);
      this.push(c,alpha);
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
  function upload(attr,n) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,n*attr.itemSize);
    attr.needsUpdate = true;
  }

  // Wall panels keep dark blue window insets on both faces while tumbling.
  function panelGeometry() {
    const box = new T.BoxGeometry().toNonIndexed();
    const v = Array.from(box.attributes.position.array), c = [];
    for (let i = 0; i < v.length; i+=3) {
      const a = Math.abs(v[i+2]) > .49 && Math.abs(box.attributes.normal.array[i+2]) > .9 ? 1 : .65;
      c.push(a,a,a);
    }
    for (const side of [-1,1]) {
      for (const left of [-.405,.055]) {
        const right = left + .35;
        const corners = [[left,-.23],[right,-.23],[right,.24],[left,.24]];
        for (const j of [0,1,2,0,2,3]) {
          const [x,y] = corners[j];
          v.push(side*x, y, side*.507);
          c.push(.11,.24,.38);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v,3));
    g.setAttribute('color', new T.Float32BufferAttribute(c,3));
    g.computeVertexNormals();
    return g;
  }
  // A centered unit triangular prism is transformed into each roof fragment.
  function roofGeometry() {
    const v = [];
    for (const j of [0,1,2, 3,5,4, 0,3,4, 0,4,1, 1,4,5, 1,5,2, 2,5,3, 2,3,0]) {
      v.push(+(j%3 === 1)-1/3, j>=3 ? .5 : -.5, +(j%3 === 2)-1/3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v,3));
    g.computeVertexNormals();
    return g;
  }
  // Inset the angular crust to reveal a thin hot seam around each facet.
  function crustGeometry() {
    const g = new T.IcosahedronGeometry(.5), p=g.attributes.position;
    const c=[];
    for(let i=0;i<p.count;i+=3) {
      const mid=new T.Vector3();
      for(let j=0;j<3;j++) mid.add(axis.fromBufferAttribute(p,i+j));
      mid.multiplyScalar(1/3);
      const light=rand(.58,1.14);
      for(let j=0;j<3;j++) {
        axis.fromBufferAttribute(p,i+j).lerp(mid,.061);
        p.setXYZ(i+j,axis.x,axis.y,axis.z);
        c.push(light,light,light);
      }
    }
    g.setAttribute('color',new T.Float32BufferAttribute(c,3));
    return g;
  }

  // Soft, slightly scalloped dust, or a feathered horizontal contact shadow.
  function softBatch(group,max,flat) {
    const geom = new T.PlaneGeometry();
    geom.setAttribute('fade',new T.InstancedBufferAttribute(new Float32Array(max),1).setUsage(T.DynamicDrawUsage));
    const material = new T.ShaderMaterial({
      defines: { ON_GROUND: +flat },
      transparent:true, depthWrite:false,
      vertexShader:`
        attribute float fade;
        varying vec4 ink;
        varying vec2 xy;
        void main() {
          xy=position.xy*2.;
          ink=vec4(instanceColor,fade);
          vec4 p=modelViewMatrix*instanceMatrix[3];
          #if ON_GROUND
            p+=modelViewMatrix*vec4(position.x*instanceMatrix[0].x,0.,-position.y*instanceMatrix[1].y,0.);
          #else
            p.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
          #endif
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec4 ink;
        varying vec2 xy;
        void main() {
          float d=dot(xy,xy);
          #if ON_GROUND
            float a=1.-smoothstep(.08,1.,d);
          #else
            d+=.065*sin(11.*xy.x+5.*xy.y)*sin(8.*xy.y);
            float a=1.-smoothstep(.22,1.,d);
          #endif
          gl_FragColor=vec4(ink.rgb,a*ink.a);
          #include <colorspace_fragment>
        }`
    });
    return new Batch(group,max,geom,material,flat ? 1 : 3);
  }

  // Procedural scorch & molten crater decal texture (Node/headless safe).
  function createDecalTexture() {
    if (typeof document === 'undefined') {
      const data = new Uint8Array([200, 220, 80, 255]);
      const tex = new T.DataTexture(data, 1, 1, T.RGBAFormat);
      tex.needsUpdate = true;
      return tex;
    }
    const size = 128, c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d'), half = size * .5;
    g.clearRect(0, 0, size, size);
    // Green channel = charred soot alpha; Red channel = molten radial cracks.
    const grad = g.createRadialGradient(half, half, 4, half, half, half * .92);
    grad.addColorStop(0, 'rgba(255,240,80,1)');
    grad.addColorStop(.35, 'rgba(120,210,40,1)');
    grad.addColorStop(.72, 'rgba(15,135,20,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    // Jagged radial scorch streaks & molten fissures.
    g.save();
    g.translate(half, half);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + (i % 3) * .19;
      const len = half * (.48 + ((i * 37) % 10) * .042);
      g.strokeStyle = i % 2 === 0 ? 'rgba(255,95,0,0.85)' : 'rgba(210,130,0,0.55)';
      g.lineWidth = i % 3 === 0 ? 3.2 : 1.8;
      g.beginPath();
      g.moveTo(0, 0);
      let px = 0, py = 0;
      for (let s = 1; s <= 4; s++) {
        const f = s / 4, jitter = ((i * 19 + s * 29) % 11 - 5) * 1.9;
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
    geom.setAttribute('fade', new T.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(T.DynamicDrawUsage));
    const tex = createDecalTexture();
    const material = new T.ShaderMaterial({
      uniforms: { map: { value: tex } },
      transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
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
        }`
    });
    const b = new Batch(group, max, geom, material, 2);
    b.tex = tex;
    return b;
  }

  // Shared triangle strip buffer for shock waves, swirling ribbons, restore scans.
  class Strips {
    constructor(group) {
      const g = new T.BufferGeometry(), max = 16384;
      this.pos = new T.BufferAttribute(new Float32Array(max*3),3).setUsage(T.DynamicDrawUsage);
      this.rgb = new T.BufferAttribute(new Float32Array(max*4),4).setUsage(T.DynamicDrawUsage);
      const index = [];
      for (let i=0;i<max-2;i+=2) index.push(i,i+1,i+2,i+1,i+3,i+2);
      g.setIndex(index);
      g.setAttribute('position',this.pos);
      g.setAttribute('color',this.rgb);
      const mat = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false});
      mat.forceSinglePass = true;
      const mesh = this.mesh = new T.Mesh(g,mat);
      mesh.renderOrder = 4;
      mesh.frustumCulled = mesh.visible = false;
      mesh.raycast = () => {};
      group.add(mesh);
      this.n = 0;
    }
    pair(x,y,z,bx,by,bz,c,a,b) {
      if (this.n>=this.pos.count) return;
      this.pos.setXYZ(this.n,x,y,z);
      this.rgb.setXYZW(this.n++,c.r,c.g,c.b,a);
      this.pos.setXYZ(this.n,bx,by,bz);
      this.rgb.setXYZW(this.n++,c.r,c.g,c.b,b);
    }
    end() {
      // Zero-length, zero-alpha joints let all curves share a single draw.
      if (this.n<2 || this.n>=this.pos.count) return;
      const i=this.n-1;
      const x=this.pos.getX(i), y=this.pos.getY(i), z=this.pos.getZ(i);
      this.pair(x,y,z,x,y,z,white,0,0);
    }
    start(x,y,z) { this.pair(x,y,z,x,y,z,white,0,0); }
    ring(x,y,z,r,w,c,a,offset=0,sweep=TAU,slope=0) {
      const segments=Math.max(12,Math.ceil(56*sweep/TAU));
      for(let i=0;i<=segments;i++) {
        const t=i/segments, ang=offset+sweep*t;
        const dx=Math.cos(ang), dz=Math.sin(ang), k=sweep<TAU ? Math.sin(t*Math.PI) : 1;
        if(!i) this.start(x+dx*r,y,z+dz*r);
        this.pair(x+dx*r,y,z+dz*r,x+dx*(r-w*k),y+slope*k,z+dz*(r-w*k),c,a*k,.03*a*k);
      }
      this.end();
    }
    finish() {
      this.mesh.visible=this.n>0;
      if(!this.n) return;
      this.mesh.geometry.setDrawRange(0,(this.n-2)*3);
      upload(this.pos,this.n);
      upload(this.rgb,this.n);
    }
  }

  // All sounds are synthesized locally, including spatialized & delayed impacts.
  class AudioFX {
    constructor() { this.enabled=true; this.voices=new Set(); this.nextCrack=0; this.camera=null; this.heavy=null; this.amb=null; this.lastLoud=-10; this.bgmOn=false; this.bgmTimer=null; this.bgmStep=0; this.bgmGain=null; }
    unlock() {
      if (!this.enabled || typeof window === 'undefined') return;
      try {
        if (!this.ctx) {
          const AC=window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          const ctx=this.ctx=new AC();
          const out=this.out=ctx.createGain();
          const comp=ctx.createDynamicsCompressor();
          comp.threshold.value=-14; comp.knee.value=9; comp.ratio.value=6;
          comp.attack.value=.003; comp.release.value=.22;
          out.gain.value=.52;
          out.connect(comp).connect(ctx.destination);
          // Soft-saturation bus for punchy heavy impacts.
          if (typeof ctx.createWaveShaper === 'function') {
            const shaper=ctx.createWaveShaper();
            const curve=new Float32Array(256);
            for(let i=0;i<256;i++){const x=i*2/255-1;curve[i]=Math.tanh(x*1.85);}
            shaper.curve=curve; shaper.oversample='2x';
            const hg=ctx.createGain(); hg.gain.value=.86;
            shaper.connect(hg).connect(out);
            this.heavy=shaper;
          }
          this.noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*2.5),ctx.sampleRate);
          const a=this.noise.getChannelData(0);
          for(let i=0;i<a.length;i++) a[i]=rand(-1,1);
        }
        if(this.ctx.state==='suspended') this.ctx.resume().catch(()=>{});
      } catch(e) { this.enabled=false; this.ctx=null; }
    }
    set(enabled) {
      this.enabled=!!enabled;
      if(!enabled) {
        this.stop();
        if(this.amb && this.ctx) {
          const t=this.ctx.currentTime;
          this.amb.master.gain.cancelScheduledValues(t);
          this.amb.master.gain.setValueAtTime(0,t);
        }
        if(this.bgmGain && this.ctx) {
          this.bgmGain.gain.setTargetAtTime(0,this.ctx.currentTime,.02);
        }
      }
      if(this.ctx) this.out.gain.setTargetAtTime(enabled ? .52 : 0,this.ctx.currentTime,.012);
    }
    bgmNote(type,freq,gain,dur,delay=0) {
      if(!this.ctx || !this.bgmGain || !this.enabled || !this.bgmOn) return;
      try {
        const ctx=this.ctx, t=ctx.currentTime+delay;
        const osc=ctx.createOscillator(), amp=ctx.createGain();
        osc.type=type; osc.frequency.setValueAtTime(freq,t);
        amp.gain.setValueAtTime(.0001,t);
        amp.gain.linearRampToValueAtTime(gain,t+.014);
        amp.gain.exponentialRampToValueAtTime(.0001,t+dur);
        osc.connect(amp).connect(this.bgmGain);
        osc.onended=()=>{ try { osc.disconnect(); amp.disconnect(); } catch(e) {} };
        osc.start(t); osc.stop(t+dur+.02);
      } catch(e) {}
    }
    bgmTick() {
      if(!this.bgmOn || !this.enabled || !this.ctx || this.ctx.state!=='running') return;
      if(!this.bgmGain) {
        try {
          this.bgmGain=this.ctx.createGain();
          this.bgmGain.gain.value=.09;
          this.bgmGain.connect(this.out);
        } catch(e) { return; }
      }
      const now=this.ctx.currentTime;
      const ducked=(now-this.lastLoud)<.9;
      this.bgmGain.gain.setTargetAtTime(ducked?.026:.09,now,ducked?.06:.35);
      // Warm 4-bar C-major pentatonic arcade/lo-fi groove (32 eighth-note steps)
      const step=this.bgmStep++%32;
      const bar=(step>>3)&3, beat=step&7;
      const bass=[174.61,196.00,164.81,220.00][bar]*.5; // F2, G2, E2, A2
      if(beat===0 || beat===3 || beat===6) this.bgmNote('triangle',bass,.55,.26);
      const chords=[
        [261.63,329.63,440.00], // C4 E4 A4
        [293.66,392.00,493.88], // D4 G4 B4
        [261.63,329.63,392.00], // C4 E4 G4
        [220.00,329.63,392.00]  // A3 E4 G4
      ][bar];
      if(beat===0) {
        for(const f of chords) this.bgmNote('sine',f,.16,.72);
      }
      const mel=[
        523.25,0,587.33,659.25,0,783.99,659.25,0,
        587.33,0,659.25,783.99,880.00,0,783.99,0,
        659.25,0,587.33,523.25,0,659.25,587.33,0,
        523.25,587.33,659.25,0,440.00,0,523.25,0
      ][step];
      if(mel) this.bgmNote('triangle',mel,.22,.22);
    }
    setBgm(on) {
      this.bgmOn=!!on;
      if(typeof window==='undefined' || typeof setInterval==='undefined') return;
      if(this.bgmOn) {
        if(this.enabled) this.unlock();
        if(!this.bgmTimer) {
          this.bgmStep=0;
          this.bgmTimer=setInterval(()=>this.bgmTick(),240);
        }
        if(this.bgmGain && this.ctx && this.enabled) {
          this.bgmGain.gain.setTargetAtTime(.09,this.ctx.currentTime,.08);
        }
      } else {
        if(this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer=null; }
        if(this.bgmGain && this.ctx) {
          this.bgmGain.gain.setTargetAtTime(.0001,this.ctx.currentTime,.06);
        }
      }
    }
    disposeBgm() {
      this.bgmOn=false;
      if(this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer=null; }
      if(this.bgmGain) { try { this.bgmGain.disconnect(); } catch(e) {} this.bgmGain=null; }
    }
    initAmbient() {
      if(!this.enabled || !this.ctx || this.ctx.state!=='running' || this.amb) return;
      try {
        const ctx=this.ctx, sr=ctx.sampleRate, len=Math.ceil(sr*3);
        const buf=ctx.createBuffer(1,len,sr), d=buf.getChannelData(0);
        let b0=0, b1=0, b2=0;
        for(let i=0;i<len;i++) {
          const w=rand(-1,1);
          b0=.99765*b0+w*.099046;
          b1=.963*b1+w*.2965164;
          b2=.57*b2+w*1.0526913;
          d[i]=(b0+b1+b2+w*.1848)*.16;
        }
        const fade=Math.min(Math.floor(sr*.1),Math.floor(len*.1));
        for(let i=0;i<fade;i++) {
          const u=i/fade;
          d[i]=d[i]*u+d[len-fade+i]*(1-u);
        }
        const master=ctx.createGain();
        master.gain.value=0;
        master.connect(this.out);
        const breezeSrc=ctx.createBufferSource();
        breezeSrc.buffer=buf; breezeSrc.loop=true;
        const breezeFilter=ctx.createBiquadFilter();
        breezeFilter.type='bandpass'; breezeFilter.frequency.value=340; breezeFilter.Q.value=1.55;
        const breezeGain=ctx.createGain();
        breezeGain.gain.value=0;
        breezeSrc.connect(breezeFilter).connect(breezeGain).connect(master);
        breezeSrc.start();
        const waterSrc=ctx.createBufferSource();
        waterSrc.buffer=buf; waterSrc.loop=true;
        const waterFilter=ctx.createBiquadFilter();
        waterFilter.type='lowpass'; waterFilter.frequency.value=190; waterFilter.Q.value=.7;
        const waterGain=ctx.createGain();
        waterGain.gain.value=0;
        const lfo=ctx.createOscillator();
        lfo.type='sine'; lfo.frequency.value=.18;
        const lfoDepth=ctx.createGain();
        lfoDepth.gain.value=55;
        lfo.connect(lfoDepth).connect(waterFilter.frequency);
        lfo.start();
        waterSrc.connect(waterFilter).connect(waterGain).connect(master);
        waterSrc.start(0,1.25);
        this.amb={master,breezeSrc,breezeFilter,breezeGain,waterSrc,waterFilter,waterGain,lfo,lfoDepth};
      } catch(e) { this.amb=null; }
    }
    updateAmbient(camDist,nearWater,isNight,loud) {
      if(!this.ctx || !this.enabled) {
        if(this.amb && this.ctx) this.amb.master.gain.setTargetAtTime(0,this.ctx.currentTime,.02);
        return;
      }
      if(this.ctx.state!=='running') return;
      if(!this.amb) this.initAmbient();
      if(!this.amb) return;
      const now=this.ctx.currentTime;
      const dist=Number.isFinite(camDist)?camDist:600;
      const high=sat((dist-700)/1350);
      const breezeG=(.005+high*.052)*(isNight?.76:1);
      const breezeF=285+high*175;
      const waterG=nearWater?(isNight?.042:.054):0;
      const ducked=!!loud || (now-this.lastLoud<.85);
      const masterG=ducked?.14:1;
      this.amb.breezeFilter.frequency.setTargetAtTime(breezeF,now,.35);
      this.amb.breezeGain.gain.setTargetAtTime(breezeG,now,.4);
      this.amb.waterGain.gain.setTargetAtTime(waterG,now,.55);
      this.amb.master.gain.setTargetAtTime(masterG,now,ducked?.08:.55);
    }
    disposeAmbient() {
      if(!this.amb) return;
      const a=this.amb; this.amb=null;
      for(const n of [a.breezeSrc,a.waterSrc,a.lfo]) { try { n.stop(); } catch(e) {} }
      for(const n of [a.breezeSrc,a.breezeFilter,a.breezeGain,a.waterSrc,a.waterFilter,a.waterGain,a.lfo,a.lfoDepth,a.master]) {
        try { n.disconnect(); } catch(e) {}
      }
    }
    stop() {
      for(const v of this.voices) { try { v.stop(); } catch(e) {} }
      this.voices.clear();
      this.nextCrack=0;
    }
    spatial(x,y,z) {
      const cam=this.camera;
      if(!cam || !cam.matrixWorld || !Number.isFinite(x) || !Number.isFinite(z)) return null;
      _proj.set(x,Number.isFinite(y)?y:0,z);
      const dist=_camPos.setFromMatrixPosition(cam.matrixWorld).distanceTo(_proj);
      _proj.project(cam);
      const pan=Math.max(-.85,Math.min(.85,_proj.z>1?-_proj.x:_proj.x));
      const distGain=Math.max(.24,Math.min(1.06,1.16/(1+dist/950)));
      const distFreq=Math.max(1200,Math.min(18000,18000/(1+dist/480)));
      return {pan,distGain,distFreq};
    }
    // Envelope with a short attack and an exponential tail. Bounded polyphony.
    note(type,f0,f1,gain,duration,delay=0,attack=.005,q=.8,opts=null) {
      if(!this.ctx || !this.enabled || this.voices.size>72) return;
      const ctx=this.ctx, dur=Math.max(.025,duration), att=Math.min(attack,dur*.85);
      const t=ctx.currentTime+Math.max(0,delay), amp=ctx.createGain();
      const noisy=type==='lowpass'||type==='bandpass';
      const v=noisy ? ctx.createBufferSource() : ctx.createOscillator();
      let f, filter=null, panner=null;
      let startF=Math.max(20,f0), endF=Math.max(20,f1);
      if(noisy && opts && opts.distFreq) {
        startF=Math.min(startF,opts.distFreq);
        endF=Math.min(endF,opts.distFreq);
      }
      if(noisy) {
        v.buffer=this.noise;
        filter=ctx.createBiquadFilter();
        filter.type=type; filter.Q.value=q;
        f=filter.frequency;
        v.connect(filter).connect(amp);
      } else {
        v.type=type; f=v.frequency;
        v.connect(amp);
      }
      const gFinal=Math.max(.0002,gain*(opts&&opts.distGain?opts.distGain:1));
      f.setValueAtTime(startF,t);
      f.exponentialRampToValueAtTime(endF,t+dur);
      amp.gain.setValueAtTime(.0001,t);
      amp.gain.linearRampToValueAtTime(gFinal,t+att);
      amp.gain.exponentialRampToValueAtTime(.0001,t+dur);
      const dest=(opts&&opts.heavy&&this.heavy)?this.heavy:this.out;
      if(opts && Math.abs(opts.pan||0)>.02 && typeof ctx.createStereoPanner==='function') {
        panner=ctx.createStereoPanner();
        panner.pan.setValueAtTime(opts.pan,t);
        amp.connect(panner).connect(dest);
      } else {
        amp.connect(dest);
      }
      this.voices.add(v);
      v.onended=()=>{
        this.voices.delete(v);
        try { amp.disconnect(); v.disconnect(); if(filter) filter.disconnect(); if(panner) panner.disconnect(); } catch(e) {}
      };
      if(noisy) v.start(t,rand(0,Math.max(.01,2.44-dur))); else v.start(t);
      v.stop(t+dur+.02);
    }
    play(kind,x,y,z,meta) {
      if(!this.enabled || !this.ctx) return;
      if(kind!=='restore' && kind!=='crack') this.lastLoud=this.ctx.currentTime;
      const p=rand(.91,1.1), sp=this.spatial(x,y,z);
      const heavy=sp ? {pan:sp.pan,distGain:sp.distGain,distFreq:sp.distFreq,heavy:true} : {heavy:true};
      if(kind==='smash') {
        this.note('triangle',196*p,41,.64,.29,0,.005,.8,heavy);
        this.note('lowpass',4800,200,.7,.29,0,.005,.8,heavy);
        this.note('bandpass',990*p,120,.39,.36,.035,.005,.8,sp);
        this.note('sine',76*p,36,.47,.47,.012,.005,.8,heavy);
      } else if(kind==='meteor') {
        this.note('bandpass',420,4100,.58,.74,0,.444,1.7,sp);
        this.note('sine',425,80,.21,.62,.04,.364,.8,sp);
      } else if(kind==='impact') {
        this.note('lowpass',7200,120,.94,.82,0,.005,.8,heavy);
        this.note('triangle',190,33,.53,.62,0,.005,.8,heavy);
        this.note('sine',91,30,.77,.99,.04,.036,.8,heavy);
        this.note('lowpass',460,70,.85,1.39,.09,.14,.8,heavy);
        this.note('bandpass',1300,180,.47,.99,.13,.03,.8,sp);
      } else if(kind==='vortex') {
        this.note('lowpass',760,139,.72,2.32,0,.74,.8,sp);
        this.note('triangle',64,178,.17,1.56,0,.75,.8,sp);
        for(let i=0;i<4;i++) this.note('bandpass',220+140*i,1400+500*i,.31,.83,.29*i,.29,2.25,sp);
      } else if(kind==='quake') {
        this.note('lowpass',280,52,.92,1.95,0,.12,1.2,heavy);
        this.note('sine',64*p,24,.82,1.65,.02,.08,.8,heavy);
        this.note('triangle',92*p,28,.55,1.35,.06,.06,.8,heavy);
        for(let i=0;i<5;i++) this.note('bandpass',rand(480,1450),rand(90,260),.36,.42,.18*i+.04,.02,1.6,sp);
      } else if(kind==='laser') {
        this.note('sawtooth',1280*p,290,.36,1.18,0,.02,.8,sp);
        this.note('sine',2400*p,620,.26,1.05,.01,.015,.8,sp);
        this.note('bandpass',3800,820,.58,1.15,.03,.03,2.4,sp);
        this.note('triangle',155,44,.52,.45,0,.01,.8,heavy);
      } else if(kind==='singularity') {
        this.note('sine',48,185,.44,2.05,0,.65,.8,sp);
        this.note('triangle',118,390,.24,2.05,.08,.75,.8,sp);
        this.note('bandpass',180,1900,.48,2.05,0,.8,2.8,sp);
      } else if(kind==='singularity_boom') {
        this.note('sine',120,22,.96,1.35,0,.012,.8,heavy);
        this.note('lowpass',6800,80,.98,1.25,0,.008,.8,heavy);
        this.note('triangle',260,34,.62,.85,.02,.01,.8,heavy);
        this.note('bandpass',2400,220,.54,1.05,.05,.02,1.8,sp);
      } else if(kind==='splash') {
        this.note('lowpass',3400,280,.56,.58,0,.018,.9,sp);
        this.note('bandpass',1600*p,420,.44,.42,.02,.012,1.9,sp);
        this.note('sine',320*p,92,.22,.19,0,.008,.8,sp);
      } else if(kind==='steel') {
        this.note('triangle',142*p,44*p,.78,.92,0,.004,.8,heavy);
        this.note('sawtooth',268*p,72*p,.34,1.38,.04,.03,.8,heavy);
        this.note('sine',418*p,295*p,.24,1.15,.01,.005,.8,sp);
        this.note('sine',692*p,510*p,.16,.88,.02,.004,.8,sp);
        this.note('triangle',1620*p,520*p,.22,.24,.015,.003,.8,sp);
        this.note('bandpass',2200*p,320,.62,1.12,.05,.015,2.2,heavy);
        this.note('lowpass',3800,110,.82,1.45,.08,.02,.9,heavy);
      } else if(kind==='chain') {
        this.note('lowpass',5200,140,.72,.58,0,.006,.8,heavy);
        this.note('sine',95*p,32,.62,.66,.01,.012,.8,heavy);
        this.note('bandpass',1700*p,240,.35,.48,.04,.01,1.4,sp);
      } else if(kind==='kaiju') {
        this.note('sawtooth',138*p,54,.42,1.15,0,.06,.8,heavy);
        this.note('bandpass',760*p,180,.68,1.1,.04,.08,2.1,heavy);
        this.note('sine',74*p,28,.75,1.2,0,.05,.8,heavy);
      } else if(kind==='kaiju_step') {
        this.note('sine',78*p,24,.78,.42,0,.008,.8,heavy);
        this.note('lowpass',920,95,.66,.36,0,.006,.9,heavy);
        this.note('triangle',124*p,34,.45,.32,.01,.005,.8,heavy);
      } else if(kind==='kaiju_breath') {
        this.note('sawtooth',340*p,145,.38,.92,0,.04,.8,heavy);
        this.note('bandpass',2800*p,580,.62,.95,.02,.04,2.4,sp);
        this.note('sine',1480*p,520,.26,.88,.02,.03,.8,sp);
        this.note('sine',92,32,.64,.82,0,.02,.8,heavy);
      } else if(kind==='ufo') {
        this.note('sine',320*p,740*p,.28,.65,0,.04,.8,sp);
        this.note('triangle',690*p,310*p,.22,.62,.06,.04,.8,sp);
        this.note('sine',1180*p,1560*p,.14,.42,.12,.03,.8,sp);
      } else if(kind==='ufo_pulse') {
        this.note('sine',480*p,860*p,.22,.34,0,.02,.8,sp);
        this.note('bandpass',1900*p,580,.32,.36,.01,.02,2.2,sp);
        this.note('triangle',180*p,88,.26,.28,0,.01,.8,sp);
      } else if(kind==='firework') {
        this.note('sine',185*p,62,.36,.24,0,.004,.8,sp);
        this.note('bandpass',2600*p,460,.44,.32,0,.004,1.3,sp);
        for(let i=0;i<4;i++) this.note('bandpass',rand(4200,7200),rand(1600,2900),.14,.11,.06+i*.055+rand(0,.03),.003,2.2,sp);
      } else if(kind==='restore') {
        [523.25,659.25,783.99,1046.5].forEach((f,i)=>{
          this.note('sine',f*.986,f,.139,.55,.063*i,.012,.8,sp);
          this.note('sine',f*2,f*2.008,.028,.24,.063*i,.002,.8,sp);
        });
      } else if(kind==='crack' && this.ctx.currentTime>this.nextCrack) {
        this.nextCrack=this.ctx.currentTime+rand(.055,.118);
        const vol=meta&&meta.vol?meta.vol:1;
        const combo=meta&&meta.combo?meta.combo:1;
        const pitchScale=Math.max(.68,Math.min(1.25,1.12-Math.log10(Math.max(1,vol))*.12));
        const comboShift=Math.pow(2,Math.min(Math.max(0,combo-1),14)/24);
        [0,.037,.064,.136].forEach((t,i)=>{
          this.note('bandpass',rand(1500,4900)*pitchScale,rand(200,900)*pitchScale,(.16-i*.023)*Math.min(1.25,.85+vol*.004),rand(.06,.21),t+.045,.005,.8,sp);
        });
        this.note('triangle',rand(540,910)*pitchScale*comboShift,135*pitchScale,.052,.072,.086,.005,.8,sp);
        if(vol>14) this.note('sine',Math.max(40,96*pitchScale),32,.26,.24,.02,.008,.8,heavy);
        if(combo>=3) this.note('sine',440*comboShift,660*comboShift,.045,.13,.01,.004,.8,sp);
      }
    }
  }

  function outline(b) {
    const p=b.poly, pts=[];
    if (p && p.length>=6) {
      for(let i=0;i<p.length-1;i+=2) {
        const x=p[i], z=p[i+1], prev=pts[pts.length-1];
        if (isFinite(x) && isFinite(z) && (!prev || Math.abs(prev.x-x)+Math.abs(prev.y-z)>.01))
          pts.push(new T.Vector2(x,z));
      }
      if(pts.length>3 && pts[0].distanceToSquared(pts[pts.length-1])<.0001) pts.pop();
      if(pts.length>=3) return pts;
    }
    const c=Math.cos(b.angle||0), s=Math.sin(b.angle||0), w=b.w*.5, d=b.d*.5;
    return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,z])=>new T.Vector2(b.x+c*x+s*z,b.z-s*x+c*z));
  }

  class CityFX {
    constructor(scene,camera) {
      const group=this.group=new T.Group();
      group.name='CityFX';
      scene.add(group);
      this.camera=camera;
      this.ground=null;
      this.onImpact=null;
      this.onBossStep=null;
      this.activeBeams=[];
      this.isDark=false;
      this.smokeColor=smoke;
      this.audio=new AudioFX();
      this.audio.camera=camera;
      this.casts=new Pool(28);
      this.pieces=new Pool(2250);
      this.puffs=new Pool(520);
      this.stars=new Pool(660);
      this.scans=new Pool(96);
      this.decals=new Pool(192);
      this.pools=[this.casts,this.pieces,this.puffs,this.stars,this.scans,this.decals];
      const solid=new T.MeshLambertMaterial();
      const glow=new T.MeshBasicMaterial({blending:T.AdditiveBlending,depthWrite:false,transparent:true});
      this.panels=new Batch(group,2250,panelGeometry(),new T.MeshLambertMaterial({vertexColors:true}));
      this.roofs=new Batch(group,1500,roofGeometry(),solid);
      this.cubes=new Batch(group,1350,new T.BoxGeometry(),solid);
      this.flares=new Batch(group,1500,new T.OctahedronGeometry(.5),glow,5);
      this.rocks=new Batch(group,48,crustGeometry(),new T.MeshLambertMaterial({vertexColors:true}));
      this.fire=new Batch(group,260,new T.IcosahedronGeometry(.5),glow,5);
      this.puffMesh=softBatch(group,960,false);
      this.shadows=softBatch(group,1050,true);
      this.decalBatch=decalBatch(group,192);
      this.strips=new Strips(group);
      this.batches=[this.panels,this.roofs,this.cubes,this.flares,this.rocks,this.fire,this.puffMesh,this.shadows,this.decalBatch];
    }
    unlock() { this.audio.unlock(); }
    setSound(on) { this.audio.set(on); }
    setBgm(on) { this.audio.setBgm(on); }
    get bgmEnabled() { return !!this.audio.bgmOn; }
    updateAmbient(camDist,nearWater,isNight,loud) { this.audio.updateAmbient(camDist,nearWater,isNight,loud); }
    getActiveBoss() {
      const a=this.casts.live;
      for(let i=a.length-1;i>=0;i--) {
        const c=a[i];
        if(c.tool==='kaiju'||c.tool==='ufo') return {x:c.x,y:c.y,z:c.z,tool:c.tool};
      }
      return null;
    }
    spawnBlossom(cx,cz,dist=600) {
      const n=Math.random()<.55?2:1;
      const span=Math.min(260,Math.max(85,dist*.42));
      for(let i=0;i<n;i++) {
        const p=this.stars.alloc();
        const px=cx+rand(-span,span), pz=cz+rand(-span,span);
        const gy=this.height(px,pz,0);
        p.plus=false; p.petal=true; p.t=0; p.life=rand(3.2,5.6);
        p.x=px; p.y=gy+rand(18,92); p.z=pz;
        p.vx=rand(5,14); p.vy=-rand(4.5,9.2); p.vz=rand(-4.5,8.5);
        p.g=0; p.size=rand(1.05,2.15); p.phase=rand(0,TAU);
        p.c=Math.random()<.55?blossom1:blossom2;
      }
    }
    fireworks(x,y,z) {
      const bx=Number.isFinite(x)?x:(typeof cam!=='undefined'?cam.x:0);
      const bz=Number.isFinite(z)?z:(typeof cam!=='undefined'?cam.z:0);
      const by=Number.isFinite(y)?y:this.height(bx,bz,0);
      const palette=[gold,coral,cyan,magenta];
      for(let i=0;i<4;i++) {
        const c=this.casts.alloc();
        const ang=TAU*i/4+rand(-.35,.35), rad=rand(18,68);
        c.tool='firework';
        c.x=bx+Math.cos(ang)*rad;
        c.z=bz+Math.sin(ang)*rad;
        c.y=by+rand(78,142);
        c.y0=by+4;
        c.r=rand(38,58);
        c.t=-i*.27;
        c.hit=false;
        c.seed=rand(0,TAU);
        c.col=palette[i%palette.length];
      }
    }
    setNight(isDark) {
      this.isDark=!!isDark;
      this.smokeColor=this.isDark ? smokeNight : smoke;
    }
    clear() {
      this.audio.stop();
      this.pools.forEach(p=>p.clear());
      this.batches.forEach(b=>{ b.mesh.visible=false; b.mesh.count=0; });
      this.strips.mesh.visible=false;
      this.strips.n=0;
      if(typeof resetAllTrees==='function') resetAllTrees();
    }
    dispose() {
      this.clear();
      this.group.removeFromParent();
      const materials=new Set();
      this.group.children.forEach(m=>{m.geometry.dispose(); materials.add(m.material); if(m.isInstancedMesh)m.dispose();});
      materials.forEach(m=>m.dispose());
      if(this.decalBatch && this.decalBatch.tex) this.decalBatch.tex.dispose();
      this.audio.disposeAmbient();
      this.audio.disposeBgm();
      if(this.audio.ctx) this.audio.ctx.close().catch(()=>{});
    }
    height(x,z,fallback) {
      const y=this.ground && this.ground(x,z);
      return Number.isFinite(y) ? y : fallback;
    }
    isWater(x,z) {
      return this.height(x,z,1)<=.3;
    }
    addDecal(x,z,r,mode=0) {
      const y=this.height(x,z,0);
      if(y<=.32) return;
      const p=this.decals.alloc();
      p.x=x; p.y=y+.24; p.z=z; p.r=Math.max(4,Math.min(180,r));
      p.mode=mode; p.rot=rand(0,1); p.t=0; p.life=rand(22,28);
    }
    splash(x,z,r) {
      const n=Math.min(44,Math.max(14,Math.round(r*.45)));
      const rad=Math.max(10,r);
      for(let i=0;i<n;i++) {
        const a=TAU*i/n+rand(-.14,.14), v=rand(.25,1.05)*rad;
        const p=this.stars.alloc();
        p.plus=false; p.petal=false; p.t=0; p.life=rand(.36,.82);
        p.x=x+Math.cos(a)*rad*.12; p.y=.5; p.z=z+Math.sin(a)*rad*.12;
        p.vx=Math.cos(a)*v*.72; p.vy=rad*rand(.85,2.25); p.vz=Math.sin(a)*v*.72;
        p.g=rad*3.2+40; p.size=Math.max(.9,rad*rand(.018,.045));
        p.c=i%2===0 ? white : aqua;
        if(i%2===0) this.dust(x+Math.cos(a)*rad*.18,1.5,z+Math.sin(a)*rad*.18,
          Math.cos(a)*v*.45,rad*rand(.32,.9),Math.sin(a)*v*.45,
          Math.max(5,rad*rand(.18,.42)),rand(.55,1.05),i%4===0 ? white : aqua);
      }
      const rip=this.casts.alloc();
      rip.tool='ripple'; rip.x=x; rip.y=.48; rip.z=z; rip.r=Math.max(18,rad*1.15);
      rip.t=0; rip.hit=true; rip.seed=rand(0,TAU);
      this.audio.play('splash',x,0,z);
    }
    spawnTreeDebris(x,y,z,col,ox,oz) {
      const away=Math.atan2(z-oz,x-ox);
      const leafCol=color(col??0x5eb66a);
      for(let i=0;i<3;i++) {
        const p=this.pieces.alloc();
        const isTrunk=i===2;
        p.mesh=this.cubes; p.x=x+rand(-1.2,1.2); p.y=isTrunk?y*.65:y+rand(0,2.5); p.z=z+rand(-1.2,1.2);
        p.bx=x; p.bz=z;
        p.sx=isTrunk?.65:rand(1.4,2.6); p.sy=isTrunk?rand(2.4,4.2):rand(1.3,2.3); p.sz=isTrunk?.65:rand(1.4,2.6);
        p.rx=rand(0,TAU); p.ry=rand(0,TAU); p.rz=rand(0,TAU);
        p.wx=rand(-8,8); p.wy=rand(-6,6); p.wz=rand(-8,8);
        p.t=0; p.sleep=false; p.hits=0; p.probe=0; p.shrink=1;
        p.floor=this.height(x,z,0); p.g=88;
        p.c=(p.c||new T.Color()).copy(isTrunk?bark:leafCol).multiplyScalar(rand(.85,1.12));
        const a=away+rand(-.65,.65), spd=rand(12,34);
        p.vx=Math.cos(a)*spd; p.vz=Math.sin(a)*spd; p.vy=rand(14,32);
        p.wind=false; p.life=rand(1.9,3.2);
      }
      this.dust(x,y,z,Math.cos(away)*8,rand(5,10),Math.sin(away)*8,rand(4,8),rand(.45,.85),leafCol,x,z);
    }
    spawnCarDebris(x,y,z,col,vx,vy,vz,bus=false) {
      const bodyCol=color(col??0xe8664d);
      const p=this.pieces.alloc();
      p.mesh=this.cubes; p.x=x; p.y=y; p.z=z; p.bx=x; p.bz=z;
      p.sx=bus?2.7:2.1; p.sy=bus?2.2:1.25; p.sz=bus?9.4:4.7;
      p.rx=rand(0,TAU); p.ry=rand(0,TAU); p.rz=rand(0,TAU);
      p.wx=rand(-9,9); p.wy=rand(-7,7); p.wz=rand(-9,9);
      p.t=0; p.sleep=false; p.hits=0; p.probe=0; p.shrink=1;
      p.floor=this.height(x,z,0); p.g=98;
      p.c=(p.c||new T.Color()).copy(bodyCol);
      p.vx=vx; p.vy=vy; p.vz=vz; p.wind=false; p.life=rand(2.6,3.9);
      for(let i=0;i<2;i++) {
        const w=this.pieces.alloc();
        w.mesh=this.cubes; w.x=x+rand(-1,1); w.y=y+.5; w.z=z+rand(-1,1); w.bx=x; w.bz=z;
        w.sx=.8; w.sy=.8; w.sz=.8; w.rx=0; w.ry=0; w.rz=0;
        w.wx=rand(-12,12); w.wy=rand(-10,10); w.wz=rand(-12,12);
        w.t=0; w.sleep=false; w.hits=0; w.probe=0; w.shrink=1;
        w.floor=p.floor; w.g=95;
        w.c=(w.c||new T.Color()).setHex(0x263441);
        w.vx=vx*rand(.7,1.25)+rand(-8,8); w.vy=vy*rand(.8,1.2)+6; w.vz=vz*rand(.7,1.25)+rand(-8,8);
        w.wind=false; w.life=rand(1.8,2.9);
      }
      this.dust(x,y+1,z,vx*.2,8,vz*.2,rand(5,9),rand(.45,.75),flame,x,z);
    }
    spawnSteelCollapse(x,y,z,r=50,isBridge=false) {
      const palette=[0x526e87,0xc6d1da,0xf8f3e7,0x2b6681];
      const rad=Math.max(16,r||50);
      const n=Math.min(42,Math.max(26,Math.round(24+rad*.28)));
      for(let i=0;i<n;i++) {
        const p=this.pieces.alloc();
        const a=TAU*i/n+rand(-.22,.22), dist=rand(.08,.68)*rad;
        const px=x+Math.cos(a)*dist, pz=z+Math.sin(a)*dist;
        const girder=i%3!==0;
        p.mesh=this.cubes; p.x=px; p.y=y+rand(-3,8); p.z=pz;
        p.bx=x; p.bz=z;
        p.sx=girder?rand(1.1,2.4):rand(2.4,5.4);
        p.sy=girder?rand(.9,2.1):rand(1.0,2.4);
        p.sz=girder?rand(4.5,11.5):rand(2.4,5.4);
        p.rx=rand(0,TAU); p.ry=rand(0,TAU); p.rz=rand(0,TAU);
        p.wx=rand(-7.5,7.5); p.wy=rand(-6.5,6.5); p.wz=rand(-7.5,7.5);
        p.t=0; p.sleep=false; p.hits=0; p.probe=0; p.shrink=1;
        p.floor=this.height(px,pz,isBridge?0:Math.max(0,y-20));
        p.g=108;
        p.c=(p.c||new T.Color()).setHex(palette[i%palette.length]).multiplyScalar(rand(.86,1.12));
        const spd=rand(12,Math.min(54,rad*.92+14));
        p.vx=Math.cos(a)*spd+rand(-6,6);
        p.vz=Math.sin(a)*spd+rand(-6,6);
        p.vy=rand(12,42);
        p.wind=false; p.life=rand(2.8,4.4);
      }
      // Bright cyan/white snapping-cable electric sparks.
      const sparkN=Math.min(34,Math.max(22,Math.round(rad*.55)));
      for(let i=0;i<sparkN;i++) {
        const s=this.stars.alloc();
        const a=TAU*i/sparkN+rand(-.18,.18), spd=rand(24,Math.min(82,rad*1.25+22));
        s.plus=false; s.petal=false; s.t=0; s.life=rand(.28,.74);
        s.x=x+Math.cos(a)*rand(0,rad*.35); s.y=y+rand(1,12); s.z=z+Math.sin(a)*rand(0,rad*.35);
        s.vx=Math.cos(a)*spd; s.vy=rand(18,58); s.vz=Math.sin(a)*spd;
        s.g=98; s.size=rand(1.1,2.7);
        s.c=i%4===0?white:(i%4===1?cyan:(i%4===2?ice:lemon));
      }
      // Dramatic dust, smoke & fire burst.
      for(let i=0;i<18;i++) {
        const a=TAU*i/18+rand(-.14,.14), dist=rand(.05,.45)*rad, spd=rand(8,26);
        const col=i%4===0?flame:(i%4===1?amber:(i%4===2?cream:smoke));
        this.dust(x+Math.cos(a)*dist,y+rand(0,6),z+Math.sin(a)*dist,
          Math.cos(a)*spd,rand(8,24),Math.sin(a)*spd,
          rand(.26,.58)*rad+6,rand(.75,1.48),col,x,z);
      }
      if(isBridge || this.isWater(x,z)) this.splash(x,z,rad*1.15);
      this.audio.play('steel',x,y,z);
    }
    // An action near the edge of a loaded tile can reach buildings whose
    // high-detail render fields have not been computed yet.
    dimensions(b) {
      if(b.w>0 && b.d>0 && b.h>0 && Number.isFinite(b.y)) return b;
      let minX=Infinity, minZ=Infinity, maxX=-Infinity, maxZ=-Infinity;
      if(b.poly) for(let i=0;i<b.poly.length-1;i+=2) {
        minX=Math.min(minX,b.poly[i]); maxX=Math.max(maxX,b.poly[i]);
        minZ=Math.min(minZ,b.poly[i+1]); maxZ=Math.max(maxZ,b.poly[i+1]);
      }
      return {
        x:b.x,z:b.z,y:Number.isFinite(b.y) ? b.y : this.height(b.x,b.z,0),
        poly:b.poly,angle:b.angle,color:b.color,roof:b.roof,
        w:b.w>0 ? b.w : Math.max(2,maxX-minX), d:b.d>0 ? b.d : Math.max(2,maxZ-minZ),
        h:b.h>0 ? b.h : 6
      };
    }
    cast(tool,x,y,z,r) {
      if(tool==='kaiju'||tool==='ufo') {
        const existing=this.casts.live.find(k=>k.tool===tool);
        if(existing) {
          existing.tx=x; existing.tz=z; existing.hasTarget=true;
          existing.r=Math.max(existing.r,r||46);
          existing.life=Math.min(existing.t+16,Math.max(existing.life,existing.t+10));
          this.audio.play(tool,existing.x,existing.y+35,existing.z);
          return;
        }
        const c=this.casts.alloc();
        c.tool=tool; c.x=x; c.y=this.height(x,z,y); c.z=z; c.r=Math.max(26,r||48);
        c.t=0; c.life=18; c.hit=false; c.seed=rand(0,TAU);
        c.yaw=rand(0,TAU);
        c.tx=x+Math.sin(c.yaw)*180; c.tz=z+Math.cos(c.yaw)*180;
        c.hasTarget=false; c.stepTimer=.26; c.breathTimer=2.5; c.breathLeft=0; c.breathHits=0;
        c.walkPhase=0; c.bankX=0; c.bankZ=0; c.stompT=1; c.stompX=x; c.stompY=c.y; c.stompZ=z; c.stompR=c.r;
        this.audio.play(tool,x,c.y+40,z);
        this.burst(x,c.y+(tool==='ufo'?88:12),z,Math.min(48,c.r*.85),false,tool==='ufo'?emerald:magenta);
        return;
      }
      const c=this.casts.alloc();
      const e=this.camera && this.camera.matrixWorld ? this.camera.matrixWorld.elements : [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
      c.tool=tool; c.x=x; c.y=y; c.z=z; c.r=r;
      c.t=0; c.hit=false; c.seed=rand(0,TAU);
      c.dx=-1.64*e[0]-.79*e[8]; c.dz=-1.64*e[2]-.79*e[10];
      const water=tool!=='restore'&&tool!=='meteor'&&tool!=='singularity'&&this.isWater(x,z);
      this.audio.play(tool,x,y,z);
      if(water) this.splash(x,z,r);
      if(tool==='smash') {
        this.burst(x,y,z,r,false);
        this.addDecal(x,z,r*.72,0);
        if(this.onImpact) this.onImpact('smash',x,y,z,r);
      } else if(tool==='restore') {
        this.bless(x,y,z,r,27);
        const r2=r*r;
        for(const d of this.decals.live) if((d.x-x)**2+(d.z-z)**2<=r2) d.life=Math.min(d.life,d.t+.6);
        if(typeof restoreTreesInRadius==='function') restoreTreesInRadius(x,z,r);
      } else if(tool==='vortex') {
        if(this.onImpact) this.onImpact('vortex',x,y,z,r);
      } else if(tool==='quake') {
        this.addDecal(x,z,r*.52,0);
        for(let i=0;i<24;i++) {
          const a=TAU*i/24+rand(-.1,.1), dist=rand(.12,.82)*r;
          this.dust(x+Math.cos(a)*dist,this.height(x+Math.cos(a)*dist,z+Math.sin(a)*dist,y)+2,z+Math.sin(a)*dist,
            Math.cos(a)*rand(6,18),rand(12,28),Math.sin(a)*rand(6,18),rand(14,28),rand(.85,1.55),i%3?smoke:amber);
        }
        c.hit=true;
        if(this.onImpact) this.onImpact('quake',x,y,z,r);
      } else if(tool==='laser') {
        this.burst(x,y,z,r,false,cyan);
        this.addDecal(x,z,r*.92,.5);
        c.hit=true;
        if(this.onImpact) this.onImpact('laser',x,y,z,r);
      }
    }
    restoreBuilding(b) {
      b=this.dimensions(b);
      for(const pool of [this.pieces,this.puffs]) {
        const a=pool.live;
        for(let i=0;i<a.length;i++) if(a[i].bx===b.x && a[i].bz===b.z) a[i].life=0;
      }
      const p=this.scans.alloc();
      p.poly=outline(b); p.h=b.h; p.y=b.y; p.t=0;
      this.bless(b.x,b.y+b.h,b.z,Math.max(4,Math.min(35,.5*Math.hypot(b.w,b.d))),5);
    }
    bless(x,y,z,r,n) {
      for(let i=0;i<n;i++) {
        const a=rand(0,TAU), d=rand(.1,1)*r, p=this.stars.alloc();
        p.plus=true; p.petal=false; p.t=-rand(0,.25); p.life=rand(.39,.89);
        p.x=x+Math.cos(a)*d; p.y=y+rand(.07,.28)*r; p.z=z+Math.sin(a)*d;
        p.vy=rand(.22,.54)*r+8; p.size=.15*r+rand(1.6,3.4);
        p.c=i%3===0 ? mint : white;
      }
    }
    dust(x,y,z,dx,dy,dz,size,life,c,bx,bz) {
      const p=this.puffs.alloc();
      p.x=x; p.y=y; p.z=z; p.vx=dx; p.vy=dy; p.vz=dz;
      p.size=size; p.life=life; p.t=0; p.c=c; p.bx=bx; p.bz=bz;
    }
    burst(x,y,z,r,big,tint) {
      const n=big?58:28, main=tint||(big?flame:gold);
      for(let i=0;i<n;i++) {
        const p=this.stars.alloc(), a=TAU*i/n+rand(-.1,.1), v=rand(.57,1.86)*r;
        p.plus=false; p.petal=false; p.t=0; p.life=rand(.23,.61)*(big?1.4:1);
        p.x=x; p.y=y+r*.06; p.z=z;
        p.vx=v*Math.cos(a); p.vy=r*rand(.28,2.17); p.vz=v*Math.sin(a);
        p.g=r*3.64; p.size=r*rand(.019,.057); p.c=i%3===0 ? cream : main;
        if(i%2===0) this.dust(x,y+.028*r,z,p.vx*.65,r*rand(.04,.2),p.vz*.65,
          r*rand(.23,.54),rand(.57,1.18),i%6===0 ? cream : smoke);
      }
    }
    breakBuilding(b,tool,x,z,combo=1) {
      const isInd=!!(b.industrial||b.type==='industrial'||b.type==='factory'||b.type==='warehouse');
      b=this.dimensions(b);
      const pts=outline(b), n=pts.length;
      const scaleB=Math.min(38,Math.max(5,Math.sqrt(b.w*b.d)));
      const budget=this.pieces.live.length<700 ? 36 : this.pieces.live.length<1600 ? 17 : 8;
      const wall=color(b.color??0xdbcdbb), roof=color(b.roof??0x96a9ad);
      const h=Math.max(1,b.h), big=tool==='meteor'||tool==='singularity', wind=tool==='vortex';
      const quake=tool==='quake', laser=tool==='laser', sing=tool==='singularity';
      const kick=big?25:quake?17:laser?20:11, away=Math.atan2(b.z-z,b.x-x);
      const cast=wind && this.casts.live.find(c=>c.x===x&&c.z===z&&c.tool==='vortex');
      const r=cast ? cast.r : 165;
      let spent=0;
      const piece=(mesh,px,py,pz,w,height,d,angle,tint)=>{
        const p=this.pieces.alloc();
        p.mesh=mesh; p.x=px; p.y=py; p.z=pz; p.bx=b.x; p.bz=b.z;
        p.sx=w; p.sy=height; p.sz=d;
        p.rx=0; p.ry=angle; p.rz=0;
        p.wx=rand(-4,4); p.wy=rand(-3,3); p.wz=rand(-4,4);
        p.t=0; p.sleep=false; p.hits=0; p.probe=0;
        p.shrink=Math.min(1,14/Math.max(w,height,d));
        p.floor=b.y; p.g=106+1.28*h;
        p.c=(p.c||new T.Color()).copy(tint).multiplyScalar(rand(.82,1.08));
        const dir=Math.atan2(pz-b.z,px-b.x)+rand(-.52,.52);
        const v=kick*rand(.44,1.23);
        if(sing) {
          p.vx=(x-px)*.45+Math.cos(dir)*8;
          p.vz=(z-pz)*.45+Math.sin(dir)*8;
          p.vy=rand(14,38);
        } else {
          p.vx=Math.cos(away)*kick*.43+Math.cos(dir)*v;
          p.vz=Math.sin(away)*kick*.43+Math.sin(dir)*v;
          p.vy=kick*rand(quake?.35:-.2,big||laser?1.85:quake?1.55:1.25);
        }
        p.wind=wind;
        if(wind) {
          p.cx=x; p.cz=z;
          p.radius=Math.hypot(px-x,pz-z); p.r=r;
          p.y0=py; p.phi=Math.atan2(pz-z,px-x);
          p.turn=rand(5.7,8.6); p.lift=r*rand(.59,1.13); p.life=rand(.93,1.4);
        } else {
          p.life=rand(2.68,4.45);
        }
        spent++;
        return p;
      };
      // Subdivide the largest roof triangles first. The initial silhouette
      // follows the actual polygon, including concave footprints.
      const faces=T.ShapeUtils.triangulateShape(pts,[]).map(f=>f.map(i=>pts[i]));
      const tgt=Math.min(Math.floor(budget*.33),Math.max(3,Math.floor(scaleB/2.6)));
      while(faces.length && faces.length<tgt) {
        let best=0, edge=0, longest=9;
        faces.forEach((face,i)=>{
          for(let k=0;k<3;k++) {
            const len=face[k].distanceToSquared(face[(k+1)%3]);
            if(len>longest) {longest=len; edge=k; best=i;}
          }
        });
        if(longest===9) break;
        const tri=faces[best], a=tri[edge], u=tri[(edge+1)%3], v=tri[(edge+2)%3];
        const center=new T.Vector2().addVectors(a,u).multiplyScalar(.5);
        faces[best]=[a,center,v]; faces.push([center,u,v]);
      }
      if(faces.length>tgt) {
        const area=f=>Math.abs((f[1].x-f[0].x)*(f[2].y-f[0].y)-(f[2].x-f[0].x)*(f[1].y-f[0].y));
        faces.sort((a,b)=>area(b)-area(a));
      }
      for(let i=0;i<Math.min(faces.length,tgt);i++) {
        let [a,u,v]=faces[i];
        if((u.x-a.x)*(v.y-a.y)<(u.y-a.y)*(v.x-a.x)) [u,v]=[v,u];
        const p=piece(this.roofs,(a.x+u.x+v.x)/3,b.y+h-.25,(a.y+u.y+v.y)/3,1,.59,1,0,roof);
        p.ax=u.x-a.x; p.az=u.y-a.y; p.dx=v.x-a.x; p.dz=v.y-a.y;
        p.shrink=Math.min(1,21/Math.max(1,u.distanceTo(a),v.distanceTo(a),v.distanceTo(u)));
      }
      // Preserve wall lengths and orientations. Reduce panel density in
      // crowded scenes instead of emitting a full tower for every footprint.
      let perimeter=0;
      for(let i=0;i<n;i++) perimeter+=pts[i].distanceTo(pts[(i+1)%n]);
      const wallBudget=Math.max(4,budget-spent-Math.floor(.14*budget));
      const rows=Math.max(1,Math.min(Math.ceil(h/6),Math.floor(wallBudget/Math.max(4,n))));
      const height=h/rows, start=Math.floor(rand(0,n));
      let available=wallBudget;
      for(let i=0;i<n && available>=rows;i++) {
        const a=pts[(start+i)%n], u=pts[(start+i+1)%n];
        const dx=u.x-a.x, dz=u.y-a.y, length=Math.hypot(dx,dz);
        if(length<.18) continue;
        const columns=Math.max(1,Math.min(Math.ceil(length/7),Math.round(length/perimeter*wallBudget/rows),
          Math.floor(available/rows)-Math.min(n-i-1,Math.floor(available/rows)-1)));
        const angle=-Math.atan2(dz,dx);
        for(let j=0;j<columns;j++) {
          const f=(j+.5)/columns;
          for(let k=0;k<rows;k++) {
            piece(this.panels,a.x+dx*f,b.y+height*(k+.5),a.y+dz*f,
              length/columns*.99,height*.98,.73,angle,wall);
          }
          available-=rows;
        }
      }
      for(let i=0;i<.15*budget;i++) {
        const a=pts[i%n], s=rand(.43,1.35)+scaleB*.03;
        const p=piece(this.cubes,a.x,b.y+h*rand(.3,.92),a.y,s,s*rand(.3,1),s*.64,rand(0,TAU),i%2 ? wall : roof);
        p.vy+=kick*.67; p.wx*=2; p.wz*=2;
      }
      const count=budget>17 ? 11 : 5;
      const puffCol=wind||sing ? lilac : laser ? ice : smoke;
      for(let i=0;i<count;i++) {
        const a=TAU*i/count, v=rand(5,14);
        this.dust(b.x+Math.cos(a)*scaleB*.37,b.y+scaleB*.1,b.z+Math.sin(a)*scaleB*.37,
          v*Math.cos(a),rand(4,11),v*Math.sin(a),scaleB*rand(.56,1.16)+5,
          rand(.62,1.34),i%3 ? puffCol : cream,b.x,b.z);
      }
      if(!big && !wind) {
        const speed=36+scaleB*1.3, sparkCol=laser?cyan:quake?amber:gold;
        for(let i=0;i<9;i++) {
          const a=TAU*i/9+rand(-.08,.08), p=this.stars.alloc();
          p.x=b.x+Math.cos(a)*scaleB*.21; p.z=b.z+Math.sin(a)*scaleB*.21;
          p.y=b.y+h*.93; p.vy=speed*rand(.1,.63);
          p.vx=Math.cos(a)*speed; p.vz=Math.sin(a)*speed; p.g=speed*3;
          p.plus=false; p.petal=false; p.t=0; p.size=rand(.036,.064)*speed;
          p.life=rand(.18,.34); p.c=i%3 ? sparkCol : cream;
        }
      }
      if(!wind && (tool==='smash' || Math.random()<.32)) {
        this.addDecal(b.x,b.z,scaleB*.72,laser?.5:sing?1:0);
      }
      if(isInd && !wind) {
        const ch=this.casts.alloc();
        ch.tool='chain'; ch.x=b.x; ch.y=b.y+Math.min(h*.5,8); ch.z=b.z;
        ch.r=Math.max(16,Math.min(44,scaleB*1.45));
        ch.t=-rand(.16,.44); ch.hit=false; ch.seed=rand(0,TAU);
      }
      const vol=Math.max(1,b.w*b.d*h/350);
      this.audio.play('crack',b.x,b.y+h*.5,b.z,{vol,combo});
    }
    drawPiece(p) {
      if(p.t>=p.life) return false;
      // Active singularity gravity pull wakes & spirals nearby debris inward.
      const wells=this.activeWells;
      if(wells && wells.length && !p.wind) {
        for(let wi=0;wi<wells.length;wi++) {
          const w=wells[wi], dx=w.x-p.x, dy=w.cy-p.y, dz=w.z-p.z;
          const dist2=dx*dx+dy*dy+dz*dz, maxR=w.r*1.45;
          if(dist2<maxR*maxR) {
            p.sleep=false; p.hits=0;
            const dist=Math.max(4,Math.sqrt(dist2));
            const pull=(1-dist/maxR)*210+45;
            const inv=1/dist;
            p.vx+=(dx*inv*pull-dz*inv*pull*.62)*this.dt;
            p.vz+=(dz*inv*pull+dx*inv*pull*.62)*this.dt;
            p.vy+=(dy*inv*pull+p.g*.75)*this.dt;
            p.vx*=Math.max(.7,1-1.2*this.dt);
            p.vz*=Math.max(.7,1-1.2*this.dt);
            p.vy*=Math.max(.7,1-1.2*this.dt);
            p.life=Math.max(p.life,p.t+1.4);
          }
        }
      }
      // Active UFO tractor beam pulls nearby debris upward in a swirling cone before dropping.
      const beams=this.activeBeams;
      if(beams && beams.length && !p.wind) {
        for(let bi=0;bi<beams.length;bi++) {
          const u=beams[bi], dx=u.x-p.x, dz=u.z-p.z, d2=dx*dx+dz*dz;
          if(d2<u.beamR*u.beamR && p.y<u.uy) {
            p.sleep=false; p.hits=0;
            const d=Math.max(2,Math.sqrt(d2)), inv=1/d;
            if(p.y>u.uy-14) {
              // Eject outward near the saucer belly so debris rains down!
              p.vx=-dx*inv*rand(26,48); p.vz=-dz*inv*rand(26,48); p.vy=rand(-4,10);
            } else {
              const pull=56*(1-d/u.beamR)+18;
              p.vx+=(dx*inv*pull-dz*inv*46)*this.dt;
              p.vz+=(dz*inv*pull+dx*inv*46)*this.dt;
              p.vy+=(p.g+148)*this.dt;
              p.vx*=Math.max(.75,1-1.4*this.dt);
              p.vz*=Math.max(.75,1-1.4*this.dt);
              p.vy=Math.min(58,p.vy);
            }
            p.life=Math.max(p.life,p.t+1.3);
          }
        }
      }
      if(!p.sleep) {
        p.rx+=p.wx*this.dt; p.ry+=p.wy*this.dt; p.rz+=p.wz*this.dt;
        if(p.wind) {
          const u=p.t/p.life, a=p.phi+p.turn*p.t*(.51+.6*u);
          const r=p.radius*(1-smooth(u*1.72))+p.r*(.047+.34*u*u)*smooth(u*3);
          p.x=p.cx+Math.cos(a)*r; p.z=p.cz+Math.sin(a)*r;
          p.y=p.y0+p.lift*u*(.42+.58*u);
          if(u>.72) {
            const omega=p.turn*(.51+1.2*u);
            const vTan=Math.min(95,r*omega*.46+28), vOut=rand(22,48);
            p.vx=-Math.sin(a)*vTan+Math.cos(a)*vOut;
            p.vz=Math.cos(a)*vTan+Math.sin(a)*vOut;
            p.vy=rand(18,44);
            p.wind=false; p.hits=0; p.sleep=false;
            p.life=p.t+rand(1.5,2.6);
          }
        } else {
          p.x+=p.vx*this.dt; p.z+=p.vz*this.dt;
          p.y+=(p.vy-.5*p.g*this.dt)*this.dt; p.vy-=p.g*this.dt;
          p.probe-=this.dt;
          if(p.probe<=0) {
            p.floor=this.height(p.x,p.z,p.floor);
            p.probe=p.y-p.floor>7 ? .11 : .064;
          }
        }
      }
      const k=smooth((p.life-p.t)/(p.wind ? .32 : .58))*(1-(1-p.shrink)*smooth((p.t-.07)/.42));
      quat.setFromEuler(rot.set(p.rx,p.ry,p.rz));
      if(p.sleep) quat.slerp(p.rest,smooth((p.t-p.landed)/.24));
      matrix.makeRotationFromQuaternion(quat);
      const e=matrix.elements;
      if(p.mesh===this.roofs) {
        for(let i=0;i<3;i++) {
          const x=e[i], z=e[8+i];
          e[i]=(x*p.ax+z*p.az)*k;
          e[4+i]*=p.sy*k;
          e[8+i]=(x*p.dx+z*p.dz)*k;
        }
      } else matrix.scale(scale.set(p.sx*k,p.sy*k,p.sz*k));
      const bottom=p.mesh===this.roofs ?
        (e[1]+e[9])/3-Math.min(0,e[1],e[9])+.5*Math.abs(e[5]) :
        .5*(Math.abs(e[1])+Math.abs(e[5])+Math.abs(e[9]));
      if(!p.wind && (p.sleep || p.y<=p.floor+bottom)) {
        p.y=p.floor+bottom+.07;
        if(!p.sleep && p.vy<0) {
          if(p.hits===0 && p.vy<-14 && Math.random()<.22)
            this.dust(p.x,p.floor+1,p.z,p.vx*.43,5,p.vz*.43,rand(5,13),.66,smoke,p.bx,p.bz);
          p.vy*=-.31; p.vx*=.61; p.vz*=.61;
          p.wx*=.48; p.wy*=.55; p.wz*=.48;
          p.sleep=++p.hits>=3 || p.vy<2;
          if(p.sleep) {
            // Resolve the last edge contact onto a broad face instead of
            // leaving a thin wall implausibly balanced on one corner.
            p.landed=p.t;
            p.rest=p.rest||new T.Quaternion();
            if(p.mesh===this.panels) axis.set(0,0,1);
            else axis.set(0,1,0);
            axis.applyQuaternion(quat);
            aim.set(rand(-.18,.18),axis.y>=0 ? 1 : -1,rand(-.18,.18)).normalize();
            p.rest.setFromUnitVectors(axis,aim).multiply(quat);
          }
        }
      }
      matrix.setPosition(p.x,p.y,p.z);
      p.mesh.push(p.c);
      const above=p.y-p.floor;
      if(above<17) {
        const w=Math.min(25,2+Math.abs(e[0])+Math.abs(e[4])+Math.abs(e[8]));
        const d=Math.min(25,2+Math.abs(e[2])+Math.abs(e[6])+Math.abs(e[10]));
        this.shadows.add(p.x,p.floor+.19,p.z,w,d,1,shadow,.27*k*sat(1-above/17));
      }
      return true;
    }
    drawStar(p) {
      if(p.t>=p.life) { p.petal=false; return false; }
      if(p.t<0) return true;
      const t=p.t, k=sat(t/p.life);
      if(p.petal) {
        const px=p.x+p.vx*t+Math.sin(t*2.4+p.phase)*5.5;
        const py=p.y+p.vy*t+Math.cos(t*3.1+p.phase)*1.4;
        const pz=p.z+p.vz*t+Math.cos(t*2.1+p.phase)*5.5;
        const fade=smooth(k*8)*(1-smooth((k-.78)/.22));
        const s=p.size*fade;
        if(s<.05) return true;
        quat.setFromEuler(rot.set(t*2.8+p.phase,t*1.9,Math.sin(t*3.6+p.phase)*1.2));
        scale.set(s*1.45,s*.24,s*.95);
        matrix.compose(axis.set(px,py,pz),quat,scale);
        (this.isDark?this.flares:this.cubes).push(p.c);
        return true;
      }
      if(p.plus) {
        const w=p.size*Math.sin(k*Math.PI);
        const e=this.camera&&this.camera.matrixWorld?this.camera.matrixWorld.elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
        for(let j=0;j<2;j++) {
          const i=j*4;
          axis.set(e[i],e[i+1],e[i+2]).normalize();
          quat.setFromUnitVectors(up,axis);
          scale.set(w*.24,w,w*.24);
          matrix.compose(axis.set(p.x,p.y+p.vy*t,p.z),quat,scale);
          this.flares.push(p.c);
        }
      } else {
        const s=p.size*(1-k*k);
        axis.set(p.vx,p.vy-p.g*t,p.vz).normalize();
        quat.setFromUnitVectors(up,axis);
        scale.set(s,s*(3+5*(1-k)),s);
        matrix.compose(axis.set(p.x+p.vx*t,p.y+t*(p.vy-.5*p.g*t),p.z+p.vz*t),quat,scale);
        this.flares.push(shade.copy(white).lerp(p.c,sat(k*3)));
      }
      return true;
    }
    drawDust(p) {
      if(p.t>=p.life) return false;
      const t=p.t, u=t/p.life, d=t*(1-.44*u);
      const s=p.size*(.13+.87*easeOut(u));
      const col=p.c===smoke ? this.smokeColor : p.c;
      this.puffMesh.add(p.x+p.vx*d,p.y+p.vy*t,p.z+p.vz*d,s,s*.86,1,col,
        .52*(1-smooth(u))*(.55+.45*sat(u*4)));
      return true;
    }
    drawDecal(p) {
      if(p.t>=p.life) return false;
      const heat=Math.pow(sat(1-p.t/3.8),1.6);
      const fade=smooth(p.t*7)*(1-smooth((p.t-(p.life-5))/5))*.84;
      shade.setRGB(heat,p.mode,p.rot);
      this.decalBatch.add(p.x,p.y,p.z,p.r*2.15,p.r*2.15,1,shade,fade);
      return true;
    }
    drawScan(p) {
      const u=p.t/.71;
      if(u>=1) return false;
      const a=p.poly, n=a.length;
      const y=p.y+easeOut(u)*(p.h+4);
      const fade=1-smooth((u-.58)/.42);
      this.strips.start(a[0].x,y,a[0].y);
      for(let i=0;i<=n;i++) {
        const v=a[i%n];
        this.strips.pair(v.x,y,v.y,v.x,Math.max(p.y,y-5-.34*p.h),v.y,mint,.83*fade,0);
      }
      this.strips.end();
      return true;
    }
    impact(c,t,big,tint) {
      const x=c.x, z=c.z, r=c.r, y=c.y+Math.min(r*.057,4);
      const u=t/(big ? .85 : .49), size=r*easeOut(u)*1.17, a=1-smooth(u);
      if(u>=1) return;
      const warm=tint||(big?flame:gold);
      this.strips.ring(x,y,z,size,size*.22,warm,.94*a,0,TAU,r*.086);
      this.strips.ring(x,y+.3,z,size*.95,size*.055,cream,a);
      if(u>.11) {
        const s=r*easeOut((u-.11)*1.4)*.79;
        this.strips.ring(x,y,z,s,s*.081,tint?white:lemon,a);
      }
      const shine=sat(1-u*2.17);
      if(!shine) return;
      const w=r*(.26+.58*easeOut(u*4))*shine;
      this.fire.add(x,y+w*.22,z,w,w*1.17,w,white);
      this.fire.add(x,y+w*.2,z,w*1.32,w*1.4,w*1.32,warm);
      this.puffMesh.add(x,y+.22*r,z,w*3.6,w*3,1,warm,.72*shine);
      for(let i=0;i<11;i++) {
        const ang=i*2.399+c.seed, k=1.1+.23*Math.sin(i*2.97);
        axis.set(Math.cos(ang),.5+Math.sin(i*6.78)*.41,Math.sin(ang)).normalize();
        quat.setFromUnitVectors(up,axis);
        scale.set(w*.238,w*k,w*.238);
        axis.multiplyScalar(r*(.15+u));
        axis.x+=x; axis.y+=y; axis.z+=z;
        matrix.compose(axis,quat,scale);
        this.flares.push(i%2 ? (tint||lemon) : cream);
      }
    }
    meteor(c) {
      const r=c.r, t=c.t/.48, f=1-t**1.33;
      const y=c.y+(.115+3.12*f)*r, x=c.x+c.dx*f*r, z=c.z+c.dz*f*r;
      const s=.345*r;
      this.strips.ring(c.x,c.y+3,c.z,r*(1.1-.49*t),r*.087,flame,.85);
      this.strips.ring(c.x,c.y+4,c.z,r*(1.07-.49*t),r*.024,lemon,.92);
      this.shadows.add(c.x,c.y+.35,c.z,.85*r,.85*r,1,shadow,.42*t);
      this.puffMesh.add(x,y,z,s*2.74,s*2.74,1,flame,.87);
      matrix.makeRotationFromEuler(rot.set(t*6,t*4,t*3)).scale(scale.set(s,s,s)).setPosition(x,y,z);
      this.rocks.push(shade.setHex(0x93504a));
      matrix.scale(scale.set(.97,.97,.97));
      this.fire.push(gold);
      for(let j=0;j<17;j++) {
        const k=j/17, f=(k*.38+.039)*r, a=c.seed+j*2.4+6*t;
        const w=s*(.83-.78*k);
        this.fire.add(x+c.dx*f+Math.cos(a)*w*.15,y+3.12*f,z+c.dz*f+Math.sin(a)*w*.12,
          w,w,w,j%3===0 ? flame : j<9 ? lemon : gold);
      }
      for(let j=0;j<10;j++) {
        const a=j*2.4+c.seed, w=s*(.25+.16*Math.sin(j*6.81));
        axis.set(c.dx+Math.cos(a)*.59,3.12,c.dz+Math.sin(a)*.59).normalize();
        quat.setFromUnitVectors(up,axis);
        axis.multiplyScalar(s*(1.02+.41*Math.sin(a)));
        axis.x+=x+Math.cos(a)*s*.29; axis.y+=y; axis.z+=z+Math.sin(a)*s*.29;
        scale.set(w,s*1.71,w);
        matrix.compose(axis,quat,scale);
        this.flares.push(j%2 ? flame : lemon);
      }
      for(let j=0;j<12;j++) {
        const k=(j*.618+t*2)%1, a=j*2.4, f=k*.48*r, w=s*(.32-.2*k);
        this.puffMesh.add(x+c.dx*f+Math.cos(a)*s*.49,y+3.12*f,z+c.dz*f+Math.sin(a)*s*.49,
          w,w,1,j%2 ? lemon : flame,1-k);
      }
    }
    vortex(c) {
      const t=c.t, x=c.x, z=c.z, y=c.y+2, a=c.seed+t*7.3;
      const fade=smooth(t*6)*(1-smooth((t-1.47)/.79));
      const r=c.r*(.42+.58*fade), h=r*1.04;
      for(let j=0;j<4;j++) {
        this.strips.ring(x,y,z,r*(.36+.19*j),r*(.064+.024*j),j%2 ? violet : lilac,
          fade*.86,a+j*1.7,3.65,.089*r);
      }
      for(let j=0;j<6;j++) {
        for(let i=0;i<=61;i++) {
          const f=i/61, a0=a+j*TAU/6-10*f;
          const radius=r*(.08+.38*f*f+.027*(j%3));
          const dx=Math.cos(a0), dz=Math.sin(a0);
          const px=x+radius*dx+.078*r*f*Math.sin(a*.37-f*5);
          const pz=z+radius*dz+.078*r*f*Math.cos(a*.37-f*5);
          const w=.051+.082*f, py=y+h*f;
          if(i===0) this.strips.start(px,py,pz);
          const k=Math.sin(f*Math.PI)**.44;
          this.strips.pair(px,py,pz,px+w*r*dx,py+h*w,pz+w*r*dz,
            j%3===0 ? white : j%2 ? violet : lilac,fade*k*.88,0);
        }
        this.strips.end();
      }
      for(let j=0;j<43;j++) {
        const f=(j*.618+t*.71)%1, a0=a+j*2.4-f*5;
        const radius=r*(.11+.45*f*f+.043*(j%3));
        const w=r*(.12+.13*f);
        this.puffMesh.add(x+Math.cos(a0)*radius,y+h*f,z+Math.sin(a0)*radius,
          w,w*.87,1,j%3===0 ? violet : lilac,fade*Math.sin(f*Math.PI)*.5);
      }
    }
    quake(c) {
      const t=c.t, x=c.x, y=c.y+1.8, z=c.z, r=c.r;
      for(let j=0;j<4;j++) {
        const u=(t-j*.26)/1.25;
        if(u<=0||u>=1) continue;
        const size=r*easeOut(u)*1.16, a=(1-smooth(u))*.92;
        this.strips.ring(x,y+j*.35,z,size,size*.13,j%2?amber:terra,a,c.seed+j*1.2,TAU,r*.045);
        this.strips.ring(x,y+j*.35+.4,z,size*.96,size*.032,cream,a*.85);
      }
      if(t<1.45) {
        const u=t/1.45, waveR=r*easeOut(u)*.95;
        for(let i=0;i<14;i++) {
          const ang=i*TAU/14+c.seed+t*1.1;
          const px=x+Math.cos(ang)*waveR, pz=z+Math.sin(ang)*waveR;
          const py=this.height(px,pz,c.y)+2.5;
          const s=r*(.08+.06*Math.sin(i*3.1))*(1-u*.6);
          this.puffMesh.add(px,py+s*.3,pz,s*2.1,s*1.5,1,i%3?this.smokeColor:amber,(1-u)*.55);
        }
      }
    }
    laser(c) {
      const t=c.t, x=c.x, y=c.y, z=c.z, r=c.r;
      const env=smooth(t*12)*(1-smooth((t-.92)/.63));
      if(env<=.001) return;
      const pulse=1+.14*Math.sin(t*42);
      const beamR=Math.max(4,r*.22)*env*pulse, topY=y+1150;
      const segs=12;
      // Outer cyan ion column
      for(let i=0;i<=segs;i++) {
        const ang=c.seed+t*2.4+TAU*i/segs;
        const dx=Math.cos(ang)*beamR, dz=Math.sin(ang)*beamR;
        if(!i) this.strips.start(x+dx,topY,z+dz);
        this.strips.pair(x+dx,topY,z+dz,x+dx,y,z+dz,i%2?cyan:ice,.68*env,.88*env);
      }
      this.strips.end();
      // Inner blazing white core
      const coreR=beamR*.44;
      for(let i=0;i<=8;i++) {
        const ang=-t*3.1+TAU*i/8;
        const dx=Math.cos(ang)*coreR, dz=Math.sin(ang)*coreR;
        if(!i) this.strips.start(x+dx,topY,z+dz);
        this.strips.pair(x+dx,topY,z+dz,x+dx,y,z+dz,white,.95*env,.98*env);
      }
      this.strips.end();
      // Concentric ground burn rings & rising plasma flares
      for(let j=0;j<3;j++) {
        const u=((t*1.9+j*.33)%1);
        const rad=r*(.2+u*.95);
        this.strips.ring(x,y+1.8+j*.4,z,rad,rad*.14,j?cyan:ice,(1-u)*env*.92,0,TAU,r*.06);
      }
      const w=beamR*2.4;
      this.fire.add(x,y+w*.28,z,w,w*1.1,w,white);
      this.fire.add(x,y+w*.32,z,w*1.55,w*1.55,w*1.55,cyan);
      for(let i=0;i<10;i++) {
        const k=(t*2.4+i*.1)%1, ang=i*2.399+t*5;
        const dist=beamR*(1.1+k*1.6), py=y+k*r*2.4;
        axis.set(Math.cos(ang)*.35,1,Math.sin(ang)*.35).normalize();
        quat.setFromUnitVectors(up,axis);
        const s=beamR*.32*(1-k);
        scale.set(s,s*5.5,s);
        matrix.compose(axis.set(x+Math.cos(ang)*dist,py,z+Math.sin(ang)*dist),quat,scale);
        this.flares.push(i%2?cyan:white);
      }
    }
    singularity(c) {
      const t=c.t, x=c.x, z=c.z, r=c.r, cy=c.cy=c.y+Math.max(24,r*.24);
      const u=sat(t/2.15), grow=smooth(t*3.2)*(1+.28*u);
      const coreR=Math.max(9,r*.14)*grow;
      // Pitch-black rotating event horizon core surrounded by bright accretion rings
      matrix.makeRotationFromEuler(rot.set(t*2.1,t*3.4,t*1.7)).scale(scale.set(coreR*2.15,coreR*2.15,coreR*2.15)).setPosition(x,cy,z);
      this.rocks.push(obsidian);
      // Glowing photon halo & accretion disc rings
      this.strips.ring(x,cy,z,coreR*1.45,coreR*.34,white,.96*grow,t*5.2,TAU);
      this.strips.ring(x,cy+.4,z,coreR*2.85,coreR*.72,magenta,.88*grow,-t*3.2,TAU,coreR*.22);
      this.strips.ring(x,cy-.4,z,coreR*4.4,coreR*.88,gold,.72*grow,t*2.1,TAU,-coreR*.24);
      // Inward-spiraling gravity streams
      for(let j=0;j<6;j++) {
        const baseA=c.seed+j*TAU/6+t*4.6;
        for(let i=0;i<=26;i++) {
          const f=i/26, rad=coreR*1.4+r*.88*(1-f)*(1-u*.35);
          const ang=baseA+f*5.8;
          const px=x+Math.cos(ang)*rad, pz=z+Math.sin(ang)*rad;
          const py=cy+Math.sin(ang*2+j)*r*.12*(1-f);
          if(!i) this.strips.start(px,py,pz);
          const w=coreR*(.12+.22*f), a=Math.sin(f*Math.PI)*.78*grow;
          this.strips.pair(px,py,pz,px,py+w,pz,j%3===0?gold:(j%2?magenta:lilac),a,0);
        }
        this.strips.end();
      }
      // Ground gravity distortion ring
      const pullR=r*(1.12-.78*((t*1.35)%1));
      this.strips.ring(x,c.y+2,z,pullR,r*.065,violet,.72*grow);
    }
    blastFromSingularity(c) {
      const a=this.pieces.live, cy=c.cy||(c.y+24), maxR=c.r*1.6;
      for(let i=0;i<a.length;i++) {
        const p=a[i], dx=p.x-c.x, dy=p.y-cy, dz=p.z-c.z;
        const d2=dx*dx+dy*dy+dz*dz;
        if(d2<maxR*maxR) {
          const d=Math.max(2,Math.sqrt(d2)), spd=rand(55,125);
          p.sleep=false; p.wind=false; p.hits=0;
          p.vx=dx/d*spd; p.vz=dz/d*spd; p.vy=Math.max(22,dy/d*spd+32);
          p.life=Math.max(p.life,p.t+rand(2.0,3.4));
        }
      }
    }
    boxPart(px,py,pz,yaw,pitch,roll,ox,oy,oz,sx,sy,sz,col,batch=this.cubes) {
      const cy=Math.cos(yaw), syw=Math.sin(yaw);
      _bossPos.set(px+cy*ox+syw*oz,py+oy,pz-syw*ox+cy*oz);
      quat.setFromEuler(_bossEuler.set(pitch,yaw,roll,'YXZ'));
      _bossScale.set(sx,sy,sz);
      matrix.compose(_bossPos,quat,_bossScale);
      batch.push(col);
    }
    pickLandTarget(x,z,yaw,minD,maxD) {
      for(let i=0;i<7;i++) {
        const a=yaw+rand(-1.25,1.25), d=rand(minD,maxD);
        const nx=x+Math.sin(a)*d, nz=z+Math.cos(a)*d;
        if(this.height(nx,nz,0)>1.2) return {x:nx,z:nz};
      }
      const a=yaw+rand(-1.6,1.6), d=rand(minD,maxD);
      return {x:x+Math.sin(a)*d,z:z+Math.cos(a)*d};
    }
    drawKaiju(c) {
      const dt=this.dt, life=c.life||18;
      if(c.t>=life) return false;
      const intro=smooth(c.t/.55), outro=1-smooth((c.t-(life-1))/1);
      const sc=intro*outro;
      if(sc<=.01) return true;
      // Steer toward target waypoint (pauses briefly while firing Atomic Breath)
      const dx=c.tx-c.x, dz=c.tz-c.z, dist=Math.hypot(dx,dz);
      if(dist<26) {
        const next=this.pickLandTarget(c.x,c.z,c.yaw,160,290);
        c.tx=next.x; c.tz=next.z; c.hasTarget=false;
      }
      const desiredYaw=Math.atan2(dx,dz);
      let dYaw=Math.atan2(Math.sin(desiredYaw-c.yaw),Math.cos(desiredYaw-c.yaw));
      const breathing=c.breathLeft>0;
      c.yaw+=clamp(dYaw,-1.8*dt,1.8*dt)*(breathing?.32:1);
      if(!breathing) {
        const spd=36*intro;
        c.x+=Math.sin(c.yaw)*spd*dt;
        c.z+=Math.cos(c.yaw)*spd*dt;
        c.walkPhase+=dt*4.85;
      }
      c.y=Math.max(0,this.height(c.x,c.z,c.y));
      // Footstep stomps every ~0.65s
      if(!breathing && c.t<life-.8) {
        c.stepTimer-=dt;
        if(c.stepTimer<=0) {
          c.stepTimer=.65;
          const stompR=Math.max(26,c.r);
          if(this.onBossStep) this.onBossStep(c.x,c.z,stompR,'kaiju');
          if(this.onImpact) this.onImpact('kaiju_step',c.x,c.y,c.z,stompR);
          this.audio.play('kaiju_step',c.x,c.y+10,c.z);
          this.addDecal(c.x,c.z,stompR*.55,0);
          for(let i=0;i<10;i++) {
            const a=TAU*i/10+rand(-.2,.2), v=rand(10,26);
            this.dust(c.x+Math.cos(a)*10,c.y+2,c.z+Math.sin(a)*10,Math.cos(a)*v,rand(6,16),Math.sin(a)*v,rand(10,20),rand(.55,1.05),i%3?this.smokeColor:amber);
          }
          c.stompT=0; c.stompX=c.x; c.stompY=c.y+1.4; c.stompZ=c.z; c.stompR=stompR*1.2;
        }
      }
      if(c.stompT<.6) {
        c.stompT+=dt;
        const u=sat(c.stompT/.6), a=(1-smooth(u))*.85;
        this.strips.ring(c.stompX,c.stompY,c.stompZ,c.stompR*easeOut(u),c.stompR*.14,amber,a,c.seed,TAU);
        this.strips.ring(c.stompX,c.stompY+.3,c.stompZ,c.stompR*easeOut(u)*.92,c.stompR*.04,cream,a*.85);
      }
      // Atomic Breath every ~3.2s
      c.breathTimer-=dt;
      if(c.breathTimer<=0 && c.t<life-1.4) {
        c.breathTimer=3.2; c.breathLeft=.95; c.breathHits=0;
        this.audio.play('kaiju_breath',c.x,c.y+48,c.z);
        if(this.onImpact) this.onImpact('kaiju_breath',c.x,c.y+46,c.z,c.r*1.1);
      }
      if(c.breathLeft>0) c.breathLeft=Math.max(0,c.breathLeft-dt);
      const breathFrac=c.breathLeft>0?1-c.breathLeft/.95:0;
      const chargeGlow=c.breathLeft>0?1:sat(1-c.breathTimer/.55);
      // Articulated ~58m tall stylized armored Kaiju (0 extra draw calls)
      const s=sc, wp=c.walkPhase;
      const lStep=Math.sin(wp), rStep=-lStep;
      const bob=Math.abs(Math.cos(wp))*2.4*s;
      const gy=c.y-(1-intro)*24-(1-outro)*26;
      const px=c.x, pz=c.z, yaw=c.yaw;
      // Legs (thigh, shin, heavy clawed foot)
      for(const side of [-1,1]) {
        const ph=side<0?lStep:rStep, lift=Math.max(0,ph)*5.5*s, fwd=ph*6.5*s;
        const lx=side*7.2*s;
        this.boxPart(px,gy,pz,yaw,ph*.28,0,lx,17*s+lift*.5+bob*.3,fwd*.5,6.4*s,12.5*s,7.6*s,charcoal);
        this.boxPart(px,gy,pz,yaw,-ph*.22,0,lx,8.2*s+lift*.85,fwd*.85-1.2*s,5.4*s,11*s,6.6*s,tealArmor);
        this.boxPart(px,gy,pz,yaw,0,0,lx,2*s+lift,fwd+2*s,8.4*s,3.8*s,12.8*s,charcoal);
      }
      // Pelvis & armored torso
      this.boxPart(px,gy,pz,yaw,.12,0,0,22.5*s+bob,0,16.5*s,8.5*s,13.5*s,charcoal);
      this.boxPart(px,gy,pz,yaw,.22,Math.sin(wp)*.04,0,32*s+bob,2.4*s,19.5*s,14.5*s,15*s,charcoal);
      this.boxPart(px,gy,pz,yaw,.18,Math.sin(wp)*.05,0,41*s+bob,4.4*s,22*s,12.5*s,16*s,tealArmor);
      for(let k=0;k<3;k++) {
        this.boxPart(px,gy,pz,yaw,.2,0,0,(28+k*5.2)*s+bob,(10.2+k*.9)*s,13.5*s,3.4*s,2.2*s,belly);
      }
      // Articulated arms
      for(const side of [-1,1]) {
        const sw=(side<0?rStep:lStep)*.35;
        this.boxPart(px,gy,pz,yaw,.35+sw,side*.24,side*13.2*s,38.5*s+bob,5.5*s,5.8*s,10.5*s,6.2*s,tealArmor);
        this.boxPart(px,gy,pz,yaw,.85+sw,side*.12,side*14.2*s,30.5*s+bob,10.8*s,4.6*s,9.5*s,5.2*s,charcoal);
      }
      // Neck, fierce head, hinged jaw & glowing eyes
      const jawOpen=c.breathLeft>0?.52:.08+chargeGlow*.24;
      this.boxPart(px,gy,pz,yaw,.28,0,0,48.5*s+bob,7.8*s,10.5*s,8.8*s,10.5*s,charcoal);
      this.boxPart(px,gy,pz,yaw,.08,0,0,54.8*s+bob,12.5*s,11.6*s,7.2*s,15.5*s,tealArmor);
      this.boxPart(px,gy,pz,yaw,.15+jawOpen,0,0,49.8*s+bob,13.5*s,9.2*s,3.8*s,13*s,charcoal);
      for(const side of [-1,1]) {
        this.boxPart(px,gy,pz,yaw,0,0,side*6*s,55.8*s+bob,15.2*s,2.2*s,2.2*s,2.6*s,chargeGlow>.3?cyan:neonPink,this.flares);
      }
      // Segmented sweeping tail
      for(let k=0;k<5;k++) {
        const f=k/4, sway=Math.sin(wp*.85-k*.68)*(3.5+k*2.6)*s;
        const w=(11.5-k*1.9)*s, h=(9.5-k*1.5)*s, d=9.5*s;
        this.boxPart(px,gy,pz,yaw,-.15-f*.08,0,sway,(18.5-k*2.9)*s+bob*.4,(-10.5-k*8.2)*s,w,h,d,k%2?tealArmor:charcoal);
      }
      // Glowing neon-magenta dorsal spines (shift vivid violet/cyan during Atomic Breath!)
      const spineCol=chargeGlow>.25?(Math.sin(c.t*28)>0?cyan:magenta):neonPink;
      const spinePulse=1+chargeGlow*.55+.14*Math.sin(c.t*8);
      for(let k=0;k<7;k++) {
        const sy=(54-k*5.6)*s+bob, sz=(4-k*4.8)*s;
        const spSize=(3.6+Math.sin(k/6*Math.PI)*3.8)*s*spinePulse;
        this.boxPart(px,gy,pz,yaw,-.65,0,0,sy,sz,spSize*.62,spSize*2.15,spSize*.92,spineCol,this.flares);
        this.boxPart(px,gy,pz,yaw,-.65,0,0,sy,sz+1.2*s,spSize*.36,spSize*1.25,spSize*.55,charcoal);
      }
      // Ground shadow under Kaiju
      this.shadows.add(px,c.y+.24,pz,42*s,42*s,1,shadow,.42*s);
      // Atomic Breath sweeping beam (~140m forward!)
      if(c.breathLeft>0) {
        const cy=Math.cos(yaw), syw=Math.sin(yaw);
        const mx=px+syw*20*s, my=gy+51.5*s+bob, mz=pz+cy*20*s;
        const sweepYaw=yaw+(breathFrac-.5)*.56;
        const reach=140*(.45+.55*smooth(breathFrac*2.4));
        const bx=mx+Math.sin(sweepYaw)*reach, bz=mz+Math.cos(sweepYaw)*reach;
        const by=this.height(bx,bz,c.y)+1.5;
        // Beam ribbon (crossed strips + glowing core)
        const beamW=5.2*s*(1+.18*Math.sin(c.t*45));
        const rx=Math.cos(sweepYaw)*beamW, rz=-Math.sin(sweepYaw)*beamW;
        this.strips.start(mx-rx,my,mz-rz);
        this.strips.pair(mx-rx,my,mz-rz,mx+rx,my,mz+rz,cyan,.92,.92);
        this.strips.pair(bx-rx*1.45,by,bz-rz*1.45,bx+rx*1.45,by,bz+rz*1.45,violet,.95,.95);
        this.strips.end();
        this.strips.start(mx,my+beamW*.8,mz);
        this.strips.pair(mx,my+beamW*.8,mz,mx,my-beamW*.8,mz,white,.98,.98);
        this.strips.pair(bx,by+beamW*1.1,bz,bx,by-beamW*1.1,bz,ice,.95,.95);
        this.strips.end();
        this.fire.add(mx,my,mz,8*s,8*s,8*s,cyan);
        this.fire.add(bx,by+5,bz,18*s,18*s,18*s,violet);
        this.fire.add(bx,by+5,bz,10*s,10*s,10*s,white);
        this.strips.ring(bx,by+.8,bz,24*s,6*s,cyan,.85,c.t*6,TAU);
        // Trigger destruction along the sweeping beam path (3 hits per breath)
        const targetHits=Math.floor(breathFrac*3)+1;
        if(targetHits>c.breathHits) {
          c.breathHits=targetHits;
          if(this.onBossStep) this.onBossStep(bx,bz,Math.max(26,c.r*.88),'kaiju');
          this.addDecal(bx,bz,28,.5);
          this.dust(bx,by+3,bz,rand(-12,12),rand(12,26),rand(-12,12),22,1.1,violet);
        }
      }
      return true;
    }
    drawUfo(c) {
      const dt=this.dt, life=c.life||18;
      if(c.t>=life) return false;
      const intro=smooth(c.t/.55), outro=1-smooth((c.t-(life-1))/1);
      const sc=intro*outro;
      if(sc<=.01) return true;
      const dx=c.tx-c.x, dz=c.tz-c.z, dist=Math.hypot(dx,dz);
      if(dist<28) {
        const next=this.pickLandTarget(c.x,c.z,c.yaw,180,340);
        c.tx=next.x; c.tz=next.z; c.hasTarget=false;
      }
      const desiredYaw=Math.atan2(dx,dz);
      let dYaw=Math.atan2(Math.sin(desiredYaw-c.yaw),Math.cos(desiredYaw-c.yaw));
      c.yaw+=clamp(dYaw,-2.4*dt,2.4*dt);
      const spd=48*intro;
      const vx=Math.sin(c.yaw)*spd, vz=Math.cos(c.yaw)*spd;
      c.x+=vx*dt; c.z+=vz*dt;
      c.y=Math.max(0,this.height(c.x,c.z,c.y));
      const uy=c.y+95+Math.sin(c.t*2.4)*3.5+(1-intro)*140+(1-outro)*160;
      const px=c.x, pz=c.z, s=sc;
      const beamR=Math.max(22,c.r*.72)*s;
      // Trigger tractor beam destruction every ~0.42s
      if(c.t<life-.8) {
        c.stepTimer-=dt;
        if(c.stepTimer<=0) {
          c.stepTimer=.42;
          const hitR=Math.max(22,c.r*.85);
          if(this.onBossStep) this.onBossStep(px,pz,hitR,'ufo');
          if(this.onImpact) this.onImpact('ufo_beam',px,c.y+20,pz,hitR);
          this.audio.play('ufo_pulse',px,uy*.5,pz);
          for(let i=0;i<7;i++) {
            const a=rand(0,TAU), d=rand(2,beamR*.85);
            const st=this.stars.alloc();
            st.plus=false; st.petal=false; st.t=0; st.life=rand(.45,.9);
            st.x=px+Math.cos(a)*d; st.y=c.y+2; st.z=pz+Math.sin(a)*d;
            st.vx=-Math.cos(a)*10; st.vy=rand(75,115); st.vz=-Math.sin(a)*10;
            st.g=0; st.size=rand(1.2,2.4); st.c=i%2?emerald:cyan;
          }
          this.dust(px+rand(-8,8),c.y+2,pz+rand(-8,8),rand(-8,8),rand(18,34),rand(-8,8),16,.9,aqua);
        }
      }
      // Sleek ~44m dark chrome saucer disc (4 overlapping rotated slabs = 16-sided silhouette!)
      const spin=c.t*1.2, tiltX=-Math.sin(c.yaw)*.08, tiltZ=Math.cos(c.yaw)*.08;
      for(let i=0;i<4;i++) {
        const a=spin+i*(Math.PI/4);
        this.boxPart(px,uy,pz,a,tiltX,tiltZ,0,0,0,44*s,4.2*s,18.2*s,chrome);
        this.boxPart(px,uy,pz,a+.2,tiltX,tiltZ,0,2.4*s,0,32*s,3.2*s,13.5*s,silver);
      }
      // Lower emitter ring & glowing cyan glass dome
      for(let i=0;i<2;i++) {
        const a=spin+i*(Math.PI/2);
        this.boxPart(px,uy,pz,a,0,0,0,-3.2*s,0,17*s,2.6*s,17*s,charcoal);
        this.boxPart(px,uy,pz,a,0,0,0,6.2*s,0,16*s,5.6*s,16*s,aqua);
      }
      this.fire.add(px,uy+7.5*s,pz,12*s,7*s,12*s,cyan);
      this.fire.add(px,uy-4.2*s,pz,11*s,4.5*s,11*s,emerald);
      // 12 rotating neon emerald/cyan rim lights
      for(let i=0;i<12;i++) {
        const a=c.t*3.6+TAU*i/12;
        const lx=px+Math.cos(a)*21.6*s, lz=pz+Math.sin(a)*21.6*s;
        this.flares.add(lx,uy+.4*s,lz,3.4*s,2.8*s,3.4*s,i%2?emerald:cyan);
      }
      // Huge translucent conical tractor beam sweeping down to the street
      const segs=18, topR=8.5*s, botR=beamR;
      for(let i=0;i<=segs;i++) {
        const a=c.t*1.8+TAU*i/segs, cs=Math.cos(a), sn=Math.sin(a);
        if(!i) this.strips.start(px+cs*topR,uy-4*s,pz+sn*topR);
        this.strips.pair(px+cs*topR,uy-4*s,pz+sn*topR,px+cs*botR,c.y+1.2,pz+sn*botR,i%2?emerald:cyan,.42*s,.22*s);
      }
      this.strips.end();
      // Ascending tractor beam energy rings
      for(let j=0;j<4;j++) {
        const u=((c.t*1.35+j*.25)%1);
        const ry=c.y+2+u*(uy-c.y-6);
        const rr=botR*(1-u)+topR*u;
        this.strips.ring(px,ry,pz,rr,rr*.12,j%2?cyan:emerald,Math.sin(u*Math.PI)*.68*s,c.t*2.5+j,TAU);
      }
      this.strips.ring(px,c.y+1.6,pz,botR*1.08,botR*.16,emerald,.76*s,-c.t*3.2,TAU);
      this.shadows.add(px,c.y+.24,pz,48*s,48*s,1,shadow,.28*s);
      return true;
    }
    drawFirework(c) {
      if(c.t<0) return true;
      if(c.t<.34) {
        const u=c.t/.34, py=c.y0+(c.y-c.y0)*easeOut(u);
        this.flares.add(c.x,py,c.z,3.4,10.5,3.4,c.col);
        this.flares.add(c.x,py-4,c.z,1.8,5.5,1.8,cream);
        return true;
      }
      if(!c.hit) {
        c.hit=true;
        this.audio.play('firework',c.x,c.y,c.z);
        const n=40;
        for(let i=0;i<n;i++) {
          const st=this.stars.alloc();
          // Fibonacci sphere burst for crisp 3D peony firework shape
          const fy=1-(i/(n-1))*2, rad=Math.sqrt(Math.max(0,1-fy*fy));
          const theta=i*2.39996+c.seed;
          const spd=c.r*rand(.82,1.26);
          st.plus=false; st.petal=false; st.t=0; st.life=rand(.85,1.45);
          st.x=c.x; st.y=c.y; st.z=c.z;
          st.vx=Math.cos(theta)*rad*spd;
          st.vy=fy*spd+12;
          st.vz=Math.sin(theta)*rad*spd;
          st.g=34; st.size=rand(1.4,2.7);
          st.c=i%4===0?cream:(i%5===0?white:c.col);
        }
      }
      const u=(c.t-.34)/.72;
      if(u>=1) return false;
      const a=(1-smooth(u))*.85;
      if(u<.25) this.fire.add(c.x,c.y,c.z,c.r*.55*(1-u*4),c.r*.55*(1-u*4),c.r*.55*(1-u*4),c.col);
      this.strips.ring(c.x,c.y,c.z,c.r*easeOut(u)*1.15,c.r*.08,c.col,a*.75,c.seed,TAU);
      return true;
    }
    drawCast(c) {
      if(c.tool==='kaiju') return this.drawKaiju(c);
      if(c.tool==='ufo') return this.drawUfo(c);
      if(c.tool==='firework') return this.drawFirework(c);
      if(c.tool==='smash') {
        this.impact(c,c.t,false);
        return c.t<.49;
      }
      if(c.tool==='chain') {
        if(c.t<0) return true;
        if(!c.hit) {
          c.hit=true;
          this.audio.play('chain',c.x,c.y,c.z);
          this.burst(c.x,c.y,c.z,c.r,true,flame);
          this.addDecal(c.x,c.z,c.r*.72,0);
        }
        this.impact(c,c.t,true);
        return c.t<.72;
      }
      if(c.tool==='ripple') {
        const u=c.t/1.15;
        if(u>=1) return false;
        const a=(1-smooth(u))*.82;
        this.strips.ring(c.x,c.y,c.z,c.r*easeOut(u),c.r*.09,white,a);
        if(u>.16) this.strips.ring(c.x,c.y+.05,c.z,c.r*easeOut((u-.16)*1.2)*.78,c.r*.065,aqua,a*.85);
        return true;
      }
      if(c.tool==='meteor') {
        if(c.t<.48) this.meteor(c);
        else {
          if(!c.hit) {
            c.hit=true;
            this.audio.play('impact',c.x,c.y,c.z);
            if(this.isWater(c.x,c.z)) this.splash(c.x,c.z,c.r*1.15);
            else {
              this.burst(c.x,c.y,c.z,c.r,true);
              this.addDecal(c.x,c.z,c.r*.88,0);
            }
            if(this.onImpact) this.onImpact('meteor',c.x,c.y,c.z,c.r);
          }
          this.impact(c,c.t-.48,true);
        }
        return c.t<1.33;
      }
      if(c.tool==='vortex') {
        this.vortex(c);
        return c.t<2.26;
      }
      if(c.tool==='quake') {
        this.quake(c);
        return c.t<2.1;
      }
      if(c.tool==='laser') {
        this.laser(c);
        return c.t<1.55;
      }
      if(c.tool==='singularity') {
        if(c.t<2.15) this.singularity(c);
        else {
          if(!c.hit) {
            c.hit=true;
            this.audio.play('singularity_boom',c.x,c.y,c.z);
            this.blastFromSingularity(c);
            if(this.isWater(c.x,c.z)) this.splash(c.x,c.z,c.r*1.2);
            else {
              this.burst(c.x,c.y+18,c.z,c.r*1.12,true,magenta);
              this.addDecal(c.x,c.z,c.r*.9,1);
            }
            if(this.onImpact) this.onImpact('singularity',c.x,c.y,c.z,c.r);
          }
          this.impact(c,c.t-2.15,true,magenta);
        }
        return c.t<3.1;
      }
      const t=c.t/.67, s=c.r*easeOut(t)*1.1, a=1-smooth(t);
      this.strips.ring(c.x,c.y+1,c.z,s,s*.16,mint,a,0,TAU,s*.3);
      this.strips.ring(c.x,c.y+2,c.z,s,s*.045,white,a);
      return t<1;
    }
    update(dt) {
      this.dt=Math.max(0,Math.min(.12,dt));
      if(!this.group.visible && this.pools.every(p=>!p.live.length)) return;
      this.group.visible=true;
      this.strips.n=0;
      for(const b of this.batches) b.mesh.count=0;
      for(const pool of this.pools) for(const p of pool.live) p.t+=this.dt;
      this.activeWells=[];
      this.activeBeams=[];
      for(const c of this.casts.live) {
        if(c.tool==='singularity' && c.t<2.15) {
          c.cy=c.y+Math.max(24,c.r*.24);
          this.activeWells.push(c);
        } else if(c.tool==='ufo' && c.t<(c.life||18)) {
          const uy=c.y+95+Math.sin(c.t*2.4)*3.5;
          this.activeBeams.push({x:c.x,y:c.y,uy,z:c.z,beamR:Math.max(22,c.r*.72)});
        }
      }
      this.casts.sweep(c=>this.drawCast(c));
      this.scans.sweep(p=>this.drawScan(p));
      this.pieces.sweep(p=>this.drawPiece(p));
      this.puffs.sweep(p=>this.drawDust(p));
      this.stars.sweep(p=>this.drawStar(p));
      this.decals.sweep(p=>this.drawDecal(p));
      this.strips.finish();
      for(const b of this.batches) b.finish();
      if(this.pools.every(p=>!p.live.length)) this.group.visible=false;
    }
  }
  const root=typeof window!=='undefined'?window:globalThis;
  root.CityFX=CityFX;
})();

;
/* Living Changwon miniature traffic: streets, Machang Bridge, Masan Bay boats & OSM trains. */
;(() => {
  const T=THREE, limit=74, trainLimit=6;
  const spacing={primary:145,secondary:177,tertiary:235,trunk:200,residential:485,unclassified:475};
  const paint=[0xfbf9f1,0xe8664d,0x47b4f1,0xffce49,0xfaf6ed,0x66d4bb,0xb8c7df,0x43546e,0xfff5ea];
  const buses=[0x1dc5bb,0x4892ed,0xffa03d,0x68b64a];
  const boatColors=[0xe75a4b,0x2788d8,0xf6b63b,0x22b5a3,0x345582,0xf5f8fb,0xeb7844,0x42a7e5];
  const excluded=new Set(['water','riverbank','wetland','forest','wood']);
  const modulo=(v,m)=>v-Math.floor(v/m)*m;
  const matrix=new T.Matrix4(), tint=new T.Color();

  // Scenic Masan Bay & Jinhae Bay boat route seeds (validated against surface(x,z)<=0.1 at runtime).
  const BOAT_SEEDS=[
    // Main shipping lanes passing right under Machang Bridge
    {mode:'lane',x:-590,z:4050,dx:140,dz:980,type:'ferry',speed:11.5,color:0x2788d8},
    {mode:'lane',x:-510,z:4020,dx:120,dz:-920,type:'ferry',speed:10.2,color:0xe75a4b},
    {mode:'lane',x:-720,z:3960,dx:180,dz:760,type:'fishing',speed:7.4,color:0xf6b63b},
    // Inner Masan Bay & Masan Port
    {mode:'loop',x:-1180,z:1920,rx:320,rz:460,type:'ferry',speed:9.6,color:0x22b5a3},
    {mode:'loop',x:-1450,z:1120,rx:240,rz:320,type:'fishing',speed:6.8,color:0xeb7844},
    {mode:'loop',x:-860,z:2720,rx:360,rz:420,type:'yacht',speed:9.1,color:0xf5f8fb},
    {mode:'loop',x:-1320,z:3120,rx:280,rz:350,type:'fishing',speed:6.4,color:0x42a7e5},
    {mode:'loop',x:-420,z:2350,rx:280,rz:340,type:'yacht',speed:8.6,color:0xf5f8fb},
    // South of Machang Bridge & Outer Masan Bay
    {mode:'loop',x:-620,z:5280,rx:460,rz:380,type:'ferry',speed:10.8,color:0x345582},
    {mode:'loop',x:380,z:5540,rx:520,rz:420,type:'yacht',speed:9.4,color:0xf5f8fb},
    {mode:'loop',x:-1150,z:5920,rx:380,rz:340,type:'fishing',speed:7.1,color:0xe75a4b},
    // Jinhae Bay coastal patrol routes
    {mode:'loop',x:2250,z:6900,rx:620,rz:440,type:'ferry',speed:11.2,color:0x2788d8},
    {mode:'loop',x:4750,z:7350,rx:580,rz:420,type:'fishing',speed:7.5,color:0x22b5a3},
    {mode:'loop',x:6850,z:8450,rx:540,rz:420,type:'yacht',speed:9.2,color:0xf6b63b}
  ];

  function pathFor(road) {
    const [kind,p]=road, n=p.length/2;
    if(!spacing[kind] || n<2) return null;
    const dist=new Float32Array(n);
    for(let i=1;i<n;i++) dist[i]=dist[i-1]+Math.hypot(p[i*2]-p[i*2-2],p[i*2+1]-p[i*2-1]);
    const len=dist[n-1];
    if(len<49) return null;
    const seed=(Math.round(p[0]*71+p[1]*31+len*137)^0x8db36c3a);
    const random=rng(seed), count=Math.floor(len/spacing[kind]+random());
    if(!count) return null;
    const width=roadW[kind], fleet=[], gap=len/count;
    const initial=random()*gap, fast=width>=10;
    // Reverse the lane as well as the arc-length direction for opposing cars.
    for(let i=0;i<count;i++) {
      const bus=fast && random()<.17, colors=bus?buses:paint;
      fleet.push({start:initial+gap*(i+.24*random()),dir:random()<.5?1:-1,
        speed:(fast?10:6)+random()*3, bus, color:colors[Math.floor(random()*colors.length)],
        lane:width*(width>11?(random()<.49?.125:.34):.237), deadUntil:0});
    }
    return {p,dist,len,fleet,clearFlags:new Uint8Array(Math.ceil(len/6)+1)};
  }

  function railPathFor(road) {
    const [kind,p]=road, n=p.length/2;
    if(kind!=='rail' || n<2) return null;
    const dist=new Float32Array(n);
    for(let i=1;i<n;i++) dist[i]=dist[i-1]+Math.hypot(p[i*2]-p[i*2-2],p[i*2+1]-p[i*2-1]);
    const len=dist[n-1];
    if(len<115) return null;
    const seed=(Math.round(p[0]*53+p[1]*97+len*191)^0x4b545831);
    const random=rng(seed);
    const count=Math.max(1,Math.min(2,Math.floor(len/680)+1));
    const trains=[], cycle=len+92;
    for(let i=0;i<count;i++) {
      const ktx=random()<.58;
      trains.push({
        start:(i/count+random()*.35)*cycle,
        dir:random()<.5?1:-1,
        speed:ktx?26+random()*6:19+random()*4.5,
        ktx,
        cars:4,
        deadUntil:0
      });
    }
    return {p,dist,len,cycle,trains};
  }

  function sample(path,d,out) {
    const {p,dist}=path;
    let lo=0, hi=dist.length-1;
    while(hi-lo>1) {
      const mid=(lo+hi)>>1;
      if(d<dist[mid]) hi=mid; else lo=mid;
    }
    const f=(d-dist[lo])/Math.max(.001,dist[hi]-dist[lo]);
    out.x=p[lo*2]+(p[hi*2]-p[lo*2])*f;
    out.z=p[lo*2+1]+(p[hi*2+1]-p[lo*2+1])*f;
    return out;
  }

  // Match the ground mesh triangle, including the tilt of each road.
  function grade(t,x,z,out) {
    const g=t.ground.geometry, n=g.parameters.widthSegments, step=tileSize/n;
    const u=(x-t.x)/step, v=(z-t.z)/step;
    const i=clamp(u|0,0,n-1), j=clamp(v|0,0,n-1);
    const a=clamp(u-i,0,1), b=clamp(v-j,0,1), h=g.attributes.position.array, stride=(n+1)*3;
    const k=j*stride+i*3+1;
    if(a+b<=1) {
      const dx=h[k+3]-h[k], dz=h[k+stride]-h[k];
      out.y=h[k]+a*dx+b*dz; out.gx=dx/step; out.gz=dz/step;
    } else {
      const y=h[k+stride+3], dx=y-h[k+stride], dz=y-h[k+3];
      out.y=y-(1-a)*dx-(1-b)*dz; out.gx=dx/step; out.gz=dz/step;
    }
  }
  const inside=(x,z,b,r)=>x>=b.l-r && x<=b.r+r && z>=b.u-r && z<=b.v+r;
  function clearRoad(mask,x,z,r) {
    const cover=land(x,z);
    if(cover===10 || cover===80 || cover===90) return false;
    for(const a of mask.areas)
      if(inside(x,z,a.bb,0) && pointIn(x,z,a[2])) return false;
    for(const road of mask.crossings) {
      const d=roadW[road[0]]*.5+r;
      if(!inside(x,z,road.bb,d)) continue;
      const p=road[1];
      for(let i=2;i<p.length;i+=2) {
        const dx=p[i]-p[i-2], dz=p[i+1]-p[i-1], u=x-p[i-2], v=z-p[i-1];
        const f=clamp((u*dx+v*dz)/(dx*dx+dz*dz || 1),0,1);
        if((u-f*dx)**2+(v-f*dz)**2<d*d) return false;
      }
    }
    return true;
  }

  function isOpenWater(x,z,pad=24) {
    if(typeof surface!=='function' || typeof heights==='undefined' || !heights) return false;
    if(surface(x,z)>.1) return false;
    if(pad>0 && (surface(x+pad,z)>.12 || surface(x-pad,z)>.12 || surface(x,z+pad)>.12 || surface(x,z-pad)>.12)) return false;
    return true;
  }

  window.MiniTraffic=class MiniTraffic {
    constructor(scene) {
      this.time=0; this.next=0; this.routes=[]; this.railRoutes=[];
      this.cache=new WeakMap(); this.railCache=new WeakMap(); this.masks=new WeakMap();
      this.samples=Array.from({length:3},()=>({}));
      const cube=new T.BoxGeometry();
      const batch=(geom,material,count)=>{
        const m=new T.InstancedMesh(geom,material,count);
        m.setColorAt(0,tint);
        m.instanceColor.setUsage(T.DynamicDrawUsage);
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);
        m.frustumCulled=false; m.raycast=()=>{}; m.count=0;
        scene.add(m);
        return m;
      };
      this.body=batch(cube,new T.MeshLambertMaterial(),limit*12+520);
      this.body.receiveShadow=true;
      this.lamps=batch(cube,new T.MeshBasicMaterial(),limit*4+180);
      const wakeGeo=new T.PlaneGeometry(1,1);
      wakeGeo.rotateX(-Math.PI/2);
      this.wakes=batch(wakeGeo,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide}),84);
      this.wakes.renderOrder=2;
      this.bridgeFleet=this.buildBridgeFleet();
      this.boats=null;
      this.activeTrain=null;
    }
    getTrainTarget() {
      return this.activeTrain ? {x:this.activeTrain.x,y:this.activeTrain.y,z:this.activeTrain.z} : null;
    }
    buildBridgeFleet() {
      const random=rng(0x4d434252), list=[];
      for(let i=0;i<12;i++) {
        const dir=i%2===0?1:-1;
        const bus=i%5===0, colors=bus?buses:paint;
        list.push({
          frac:(i+random()*.42)/12,
          dir,
          lane:dir*5.5,
          speed:(bus?13.5:16.5)+random()*4.5,
          bus,
          color:colors[Math.floor(random()*colors.length)],
          deadUntil:0,
          wasIntact:false,
          lx:0,ly:0,lz:0,lfx:1,lfz:0
        });
      }
      return list;
    }
    buildBoats() {
      if(typeof surface!=='function' || typeof heights==='undefined' || !heights) return [];
      const random=rng(0x4d534259), out=[];
      for(let idx=0;idx<BOAT_SEEDS.length;idx++) {
        const s=BOAT_SEEDS[idx];
        let cx=s.x, cz=s.z;
        if(!isOpenWater(cx,cz,26)) {
          let found=false;
          search: for(let rad=120;rad<=840;rad+=120) {
            for(let k=0;k<8;k++) {
              const a=k*Math.PI/4, tx=cx+Math.cos(a)*rad, tz=cz+Math.sin(a)*rad;
              if(isOpenWater(tx,tz,26)) { cx=tx; cz=tz; found=true; break search; }
            }
          }
          if(!found) continue;
        }
        const phase=random()*Math.PI*2;
        if(s.mode==='lane') {
          let k=1;
          for(;k>=.25;k-=.15) {
            let ok=true;
            for(let j=0;j<=12;j++) {
              const u=-1+2*j/12;
              if(!isOpenWater(cx+s.dx*k*u,cz+s.dz*k*u,20)) { ok=false; break; }
            }
            if(ok) break;
          }
          if(k<.25) continue;
          const dx=s.dx*k, dz=s.dz*k, len=Math.max(120,Math.hypot(dx,dz)*2);
          out.push({
            mode:'lane',x:cx,z:cz,dx,dz,len,
            type:s.type,speed:s.speed,color:s.color||boatColors[idx%boatColors.length],
            phase,dir:idx%2?1:-1,deadUntil:0
          });
        } else {
          let k=1;
          for(;k>=.25;k-=.15) {
            let ok=true;
            for(let j=0;j<16;j++) {
              const a=j*Math.PI/8;
              if(!isOpenWater(cx+Math.cos(a)*s.rx*k,cz+Math.sin(a)*s.rz*k,20)) { ok=false; break; }
            }
            if(ok) break;
          }
          if(k<.25) continue;
          const rx=s.rx*k, rz=s.rz*k;
          const perim=Math.max(200,Math.PI*(3*(rx+rz)-Math.sqrt((3*rx+rz)*(rx+3*rz))));
          out.push({
            mode:'loop',x:cx,z:cz,rx,rz,omega:(s.speed/perim)*Math.PI*2*(idx%2?1:-1),
            type:s.type,speed:s.speed,color:s.color||boatColors[idx%boatColors.length],
            phase,deadUntil:0
          });
        }
      }
      return out;
    }
    collect(range) {
      this.x=cam.x;this.z=cam.z;this.range=range;this.next=this.time+1;
      const paths=new Set(), rails=new Set(), r=range+103, rr=range+220;
      between(cam.x-rr,cam.z-rr,cam.x+rr,cam.z+rr,t=>{
        for(const road of t.rs) {
          const kind=road[0];
          if(kind==='rail') {
            if(!inside(cam.x,cam.z,road.bb,rr)) continue;
            if(!this.railCache.has(road)) this.railCache.set(road,railPathFor(road));
            const rp=this.railCache.get(road);
            if(rp) rails.add(rp);
            continue;
          }
          if(!spacing[kind] || !inside(cam.x,cam.z,road.bb,r)) continue;
          if(!this.cache.has(road)) this.cache.set(road,pathFor(road));
          const path=this.cache.get(road);
          if(path) paths.add(path);
        }
      });
      this.routes=Array.from(paths);
      this.railRoutes=Array.from(rails);
    }
    part(mesh,dx,dy,dz,w,h,length,c) {
      if(mesh.count>=mesh.instanceMatrix.count) return;
      const k=this.scale, a=this.fx, b=this.fz;
      const x=k*(-b*dx-a*dz), z=k*(a*dx-b*dz);
      const gx=this.gx, gz=this.gz;
      matrix.set(-b*w*k,0,-a*length*k,this.x0+x,
        (a*gz-b*gx)*w*k,h*k,-(a*gx+b*gz)*length*k,this.y+gx*x+gz*z+dy*k,
        a*w*k,0,-b*length*k,this.z0+z,
        0,0,0,1);
      mesh.setMatrixAt(mesh.count,matrix);
      mesh.setColorAt(mesh.count++,tint.setHex(c));
    }
    wakePart(dx,dz,w,length,yawOff,c) {
      const m=this.wakes;
      if(m.count>=m.instanceMatrix.count) return;
      const k=this.scale, a=this.fx, b=this.fz;
      const x=this.x0+k*(-b*dx-a*dz), z=this.z0+k*(a*dx-b*dz);
      const cs=Math.cos(yawOff), sn=Math.sin(yawOff);
      const rx=a*cs-b*sn, rz=a*sn+b*cs;
      matrix.set(-rz*w*k,0,-rx*length*k,x,
        0,1,0,.24,
        rx*w*k,0,-rz*length*k,z,
        0,0,0,1);
      m.setMatrixAt(m.count,matrix);
      m.setColorAt(m.count++,tint.setHex(c));
    }
    hitBlast(x,z,blasts,mult=1.05) {
      for(let ci=0;ci<blasts.length;ci++) {
        const c=blasts[ci];
        if(c.tool==='restore'||c.tool==='ripple'||c.tool==='firework'||c.t<0) continue;
        if(c.tool==='meteor' && !c.hit && c.t<.45) continue;
        const dx=x-c.x, dz=z-c.z, q=Math.hypot(dx,dz);
        if(q<c.r*mult) return {c,dx,dz,q};
      }
      return null;
    }
    draw(v) {
      const b=this.body, bus=v.bus, w=bus?2.74:2.14, d=bus?10.8:4.97;
      const bottom=bus?1.21:.86, top=bus?2.92:1.78, half=w*.5;
      this.part(b,0,.19,0,w*.95,.33,d*.94,0x323a4a);
      this.part(b,0,.3+bottom*.5,0,w,bottom,d,v.color);
      this.part(b,0,(top+.3+bottom)*.5,bus?0:.17,w*.91,top-.3-bottom,bus?d-.1:d*.62,0x304659);
      this.part(b,0,top+.067,bus?0:.24,w*.9,.18,bus?d:d*.53,bus?0xe6eee8:v.color);
      if(bus) {
        this.part(b,0,top+.29,.92,w*.58,.32,2.98,0xb4c4cc);
        for(let j=-2;j<=2;j++) this.part(b,0,2.17,j*1.79,w*.94,1.42,.13,v.color);
      } else this.part(b,0,1.44,.26,w*.94,.62,.13,v.color);
      const dark=(typeof night!=='undefined'&&night)||(typeof weather!=='undefined'&&weather!=='day');
      for(const s of [-1,1]) {
        this.part(b,0,bus?.53:.39,s*d*.31,w+.08,bus?.9:.63,bus?.99:.7,0x263441);
        this.part(this.lamps,s*half*.64,bus?.99:.82,-d*.5,dark?.58:.42,.27,.12,0xfff4bc);
        this.part(this.lamps,s*half*.64,bus?.99:.82,d*.5,.39,.24,.12,0xff4435);
      }
    }
    drawBoat(bt,dark) {
      const b=this.body, ferry=bt.type==='ferry', yacht=bt.type==='yacht';
      const w=ferry?5.4:yacht?3.2:3.7, d=ferry?17.8:yacht?9.6:11.2;
      const hullH=ferry?1.65:yacht?1.05:1.2;
      // Lower hull & waterline trim
      this.part(b,0,hullH*.45,0,w,hullH,d,ferry?0x264461:bt.color);
      // Tapered bow block
      this.part(b,0,hullH*.52,-d*.56,w*.54,hullH*.9,d*.26,ferry?0x264461:bt.color);
      // Deck / white superstructure
      this.part(b,0,hullH+.48,ferry?.4:.55,w*.88,ferry?1.45:.82,d*(ferry?.72:.56),0xf8f9fb);
      // Bridge glass band
      this.part(b,0,hullH+(ferry?1.52:1.12),ferry?-1.4:-.35,w*.74,ferry?.95:.62,d*(ferry?.42:.34),0x213b54);
      // Upper roof / funnel or mast
      if(ferry) {
        this.part(b,0,hullH+2.18,-1.1,w*.76,.32,d*.46,0xffffff);
        this.part(b,0,hullH+3.1,2.6,1.3,1.8,2.1,bt.color);
      } else if(yacht) {
        this.part(b,0,hullH+1.52,.1,w*.62,.24,d*.34,bt.color);
      } else {
        this.part(b,0,hullH+1.52,-.35,w*.68,.26,d*.32,0xeef3f6);
        this.part(b,0,hullH+2.5,-.2,.32,2.1,.32,0xd8e0e6);
      }
      // Navigation lights (port red, starboard green, mast/cabin warm at sunset/night)
      if(dark) {
        this.part(this.lamps,-w*.46,hullH+1.05,-d*.2,.42,.42,.42,0xff473e);
        this.part(this.lamps,w*.46,hullH+1.05,-d*.2,.42,.42,.42,0x3ff09c);
        this.part(this.lamps,0,hullH+(ferry?3.9:2.6),ferry?-1.4:-.2,.52,.52,.52,0xfff2ba);
      } else if(ferry) {
        this.part(this.lamps,0,hullH+3.85,-1.4,.4,.4,.4,0xfff2ba);
      }
      // Crisp translucent white V-wake behind stern
      const pulse=1+.1*Math.sin(this.time*4.2+bt.phase);
      const armLen=(ferry?24:yacht?14:16)*pulse, armW=ferry?1.65:1.1;
      const wakeCol=dark?0x9cb9ce:0xffffff;
      const ang=.28, sn=Math.sin(ang), cs=Math.cos(ang);
      for(const side of [-1,1]) {
        this.wakePart(side*(w*.34+sn*armLen*.5),d*.42+cs*armLen*.5,armW,armLen,-side*ang,wakeCol);
      }
      this.wakePart(0,d*.5+armLen*.34,w*.42,armLen*.62,0,dark?0x8eaac0:0xeaf9ff);
    }
    drawTrainCar(tr,isHead,isTail,dark) {
      const b=this.body, w=3.1, len=14.2, ktx=tr.ktx;
      const bodyCol=ktx?0xf6f9fd:0xf3f0e8;
      const stripeCol=ktx?0x1b62d4:0xe25345;
      // Undercarriage / bogies
      this.part(b,0,.42,0,w*.88,.76,len*.92,0x2a3442);
      // Lower body
      this.part(b,0,1.52,0,w,1.55,len,bodyCol);
      // Signature KTX blue / commuter coral stripe
      this.part(b,0,1.58,0,w+.08,.48,len+.04,stripeCol);
      // Dark tinted panoramic window band
      this.part(b,0,2.52,0,w+.03,.76,len*.92,0x1f354a);
      // Curved roof cap
      this.part(b,0,3.12,0,w*.88,.48,len*.96,ktx?0xe3ecf5:0xdcd9d0);
      // Streamlined nose on head/tail cars
      if(isHead) {
        this.part(b,0,1.45,-len*.56,w*.78,1.55,2.4,ktx?0x1b62d4:bodyCol);
        this.part(b,0,2.22,-len*.52,w*.68,.75,1.8,0x1b2e40);
        for(const s of [-1,1])
          this.part(this.lamps,s*.82,1.18,-len*.66,dark?.62:.46,.34,.18,0xfff6c8);
      }
      if(isTail) {
        this.part(b,0,1.45,len*.56,w*.78,1.55,2.4,ktx?0x1b62d4:bodyCol);
        for(const s of [-1,1])
          this.part(this.lamps,s*.82,1.18,len*.66,.46,.3,.18,0xff3b30);
      }
    }
    updateBridge(blasts) {
      if(typeof machangBridge==='undefined' || !machangBridge || typeof machangBridge.sampleDeck!=='function') return;
      const bdx=cam.x+576, bdz=cam.z-4042;
      if(cam.dist>=1850 || bdx*bdx+bdz*bdz>=1600*1600) return;
      const len=machangBridge.length || 2200;
      const bridgeFar=clamp((1850-cam.dist)/280,0,1);
      if(bridgeFar<.04) return;
      for(const v of this.bridgeFleet) {
        if(v.deadUntil>this.time) { v.wasIntact=false; continue; }
        const d=modulo(v.frac*len+v.dir*v.speed*this.time,len);
        const edge=Math.min(d,len-d);
        if(edge<8) { v.wasIntact=false; continue; }
        const s=machangBridge.sampleDeck(d,v.lane);
        const intact=!!(s && s.intact!==false && (!machangBridge.isIntactAt || machangBridge.isIntactAt(d)));
        if(!intact) {
          if(v.wasIntact) {
            v.deadUntil=this.time+10;
            v.wasIntact=false;
            const kx=(s&&Number.isFinite(s.x))?s.x:v.lx;
            const ky=(s&&Number.isFinite(s.y))?s.y:v.ly;
            const kz=(s&&Number.isFinite(s.z))?s.z:v.lz;
            if(typeof fx!=='undefined' && fx) {
              if(fx.spawnCarDebris) {
                const vx=v.lfx*v.speed*.85+(Math.random()-.5)*18;
                const vz=v.lfz*v.speed*.85+(Math.random()-.5)*18;
                fx.spawnCarDebris(kx,ky+1.3,kz,v.color,vx,10+Math.random()*16,vz,v.bus);
              }
              if(fx.splash && typeof surface==='function' && surface(kx,kz)<=2) {
                fx.splash(kx,kz,v.bus?24:16);
              }
            }
          }
          continue;
        }
        const x=s.x, y=s.y, z=s.z;
        if(!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        if(Number.isFinite(s.fx) && Number.isFinite(s.fz) && Number.isFinite(s.gx) && Number.isFinite(s.gz)) {
          this.fx=s.fx*v.dir; this.fz=s.fz*v.dir;
          this.gx=s.gx; this.gz=s.gz;
        } else {
          const sA=machangBridge.sampleDeck(Math.max(0,d-2.5),v.lane);
          const sB=machangBridge.sampleDeck(Math.min(len,d+2.5),v.lane);
          if(sA && sB && Number.isFinite(sA.x) && Number.isFinite(sB.x)) {
            const dx=sB.x-sA.x, dy=sB.y-sA.y, dz=sB.z-sA.z;
            const horiz=Math.max(.001,Math.hypot(dx,dz));
            const ux=dx/horiz, uz=dz/horiz, slope=dy/horiz;
            this.fx=ux*v.dir; this.fz=uz*v.dir;
            this.gx=ux*slope; this.gz=uz*slope;
          } else {
            this.fx=v.dir; this.fz=0; this.gx=0; this.gz=0;
          }
        }
        const hit=this.hitBlast(x,z,blasts,1.08);
        if(hit) {
          v.deadUntil=this.time+10;
          v.wasIntact=false;
          if(typeof fx!=='undefined' && fx) {
            if(fx.spawnCarDebris) {
              const invD=1/Math.max(2,hit.q);
              const spd=clamp((1-hit.q/(hit.c.r*1.15))*58+22,22,72);
              const swirl=hit.c.tool==='vortex'||hit.c.tool==='singularity'||hit.c.tool==='ufo';
              const vx=(swirl?-hit.dz:hit.dx)*invD*spd+(Math.random()-.5)*14;
              const vz=(swirl?hit.dx:hit.dz)*invD*spd+(Math.random()-.5)*14;
              fx.spawnCarDebris(x,y+1.4,z,v.color,vx,24+Math.random()*24,vz,v.bus);
            }
            if(fx.splash && typeof surface==='function' && surface(x,z)<=2) {
              fx.splash(x,z,v.bus?24:16);
            }
          }
          continue;
        }
        v.wasIntact=true; v.lx=x; v.ly=y; v.lz=z; v.lfx=this.fx; v.lfz=this.fz;
        this.x0=x; this.y=y+.06; this.z0=z;
        this.scale=bridgeFar*Math.min(1,(edge-8)/14);
        if(this.scale<.06) continue;
        this.draw(v);
      }
    }
    updateBoats(blasts,dark) {
      if(this.boats===null) this.boats=this.buildBoats();
      if(!this.boats.length) return;
      const boatFar=clamp((2250-cam.dist)/380,0,1);
      if(boatFar<.04) return;
      const maxR=clamp(cam.dist*1.45,700,2400), maxR2=maxR*maxR;
      for(const bt of this.boats) {
        if(bt.deadUntil>this.time) continue;
        let x, z, vx, vz;
        if(bt.mode==='lane') {
          const cyc=this.time*bt.speed/bt.len+bt.phase/(Math.PI*2);
          const ping=modulo(cyc,2);
          const fwd=ping<1;
          const t=fwd?ping:2-ping;
          // Smooth turn-around ease at lane endpoints
          const u=-1+2*(.5-.5*Math.cos(t*Math.PI));
          x=bt.x+bt.dx*u; z=bt.z+bt.dz*u;
          const sgn=fwd?1:-1;
          vx=bt.dx*sgn; vz=bt.dz*sgn;
        } else {
          const a=bt.phase+bt.omega*this.time;
          x=bt.x+Math.cos(a)*bt.rx; z=bt.z+Math.sin(a)*bt.rz;
          vx=-Math.sin(a)*bt.rx*bt.omega; vz=Math.cos(a)*bt.rz*bt.omega;
        }
        const d2=(x-cam.x)**2+(z-cam.z)**2;
        if(d2>maxR2) continue;
        if(typeof surface==='function' && surface(x,z)>.15) continue;
        const hit=this.hitBlast(x,z,blasts,1.1);
        if(hit) {
          bt.deadUntil=this.time+12;
          if(typeof fx!=='undefined' && fx) {
            if(fx.spawnCarDebris) {
              const invD=1/Math.max(2,hit.q);
              const spd=clamp((1-hit.q/(hit.c.r*1.15))*54+20,20,66);
              const swirl=hit.c.tool==='vortex'||hit.c.tool==='singularity'||hit.c.tool==='ufo';
              const dvx=(swirl?-hit.dz:hit.dx)*invD*spd+(Math.random()-.5)*14;
              const dvz=(swirl?hit.dx:hit.dz)*invD*spd+(Math.random()-.5)*14;
              fx.spawnCarDebris(x,1.8,z,bt.color,dvx,22+Math.random()*24,dvz,bt.type==='ferry');
            }
            if(fx.splash) fx.splash(x,z,bt.type==='ferry'?28:18);
          }
          continue;
        }
        const spd=Math.max(.001,Math.hypot(vx,vz));
        this.fx=vx/spd; this.fz=vz/spd;
        this.gx=0; this.gz=0;
        this.x0=x; this.y=.12+.14*Math.sin(this.time*2.6+bt.phase); this.z0=z;
        this.scale=boatFar*Math.min(1,(maxR-Math.sqrt(d2))/140);
        if(this.scale<.06) continue;
        this.drawBoat(bt,dark);
      }
    }
    updateTrains(range,far,blasts,dark) {
      if(!far || !this.railRoutes.length) return;
      const [p,a,b]=this.samples;
      const rLim=range+180, rLim2=rLim*rLim;
      let drawn=0, bestD2=Infinity;
      rails: for(const path of this.railRoutes) {
        for(const tr of path.trains) {
          if(tr.deadUntil>this.time) continue;
          const pos=modulo(tr.start+tr.speed*this.time,path.cycle)-46;
          const dHead=tr.dir>0?pos:path.len-pos;
          // Quick visibility & blast check around train midpoint
          const dMid=clamp(dHead-tr.dir*22,0,path.len);
          sample(path,dMid,p);
          const midR2=(p.x-cam.x)**2+(p.z-cam.z)**2;
          if(midR2>rLim2) continue;
          const hit=this.hitBlast(p.x,p.z,blasts,1.15);
          if(hit) {
            tr.deadUntil=this.time+14;
            if(typeof fx!=='undefined' && fx && fx.spawnCarDebris) {
              const col=tr.ktx?0x1b62d4:0xe25345;
              const invD=1/Math.max(2,hit.q);
              const spd=clamp((1-hit.q/(hit.c.r*1.2))*60+24,24,74);
              for(let ci=0;ci<tr.cars;ci++) {
                const dc=clamp(dHead-tr.dir*ci*15.2,0,path.len);
                sample(path,dc,a);
                const py=typeof surface==='function'?surface(a.x,a.z)+2:2;
                fx.spawnCarDebris(a.x,py,a.z,col,hit.dx*invD*spd+(Math.random()-.5)*18,22+Math.random()*26,hit.dz*invD*spd+(Math.random()-.5)*18,true);
              }
            }
            continue;
          }
          let anyCar=false, tx=0, ty=0, tz=0, td2=Infinity;
          for(let ci=0;ci<tr.cars;ci++) {
            const dc=dHead-tr.dir*ci*15.2;
            if(dc<4 || dc>path.len-4) continue;
            sample(path,dc,p);
            const r2=(p.x-cam.x)**2+(p.z-cam.z)**2;
            if(r2>rLim2) continue;
            sample(path,Math.max(0,dc-3),a);
            sample(path,Math.min(path.len,dc+3),b);
            const inv=tr.dir/Math.max(.001,Math.hypot(b.x-a.x,b.z-a.z));
            this.fx=(b.x-a.x)*inv; this.fz=(b.z-a.z)*inv;
            this.x0=p.x; this.z0=p.z;
            const t=tiles.get(key(Math.floor(p.x/tileSize),Math.floor(p.z/tileSize)));
            if(t && t.ground && t.lod) {
              grade(t,p.x,p.z,this);
            } else if(typeof surface==='function') {
              this.y=surface(p.x,p.z); this.gx=0; this.gz=0;
            } else continue;
            if(this.y<.35) continue;
            const edge=Math.min(dc-4,path.len-4-dc);
            this.scale=far*Math.min(1,edge/14,(rLim-Math.sqrt(r2))/90);
            if(this.scale<.06) continue;
            this.drawTrainCar(tr,ci===0,ci===tr.cars-1,dark);
            if(!anyCar){tx=p.x;ty=this.y+3;tz=p.z;td2=r2}
            anyCar=true;
          }
          if(anyCar) {
            if(td2<bestD2){bestD2=td2;this.activeTrain={x:tx,y:ty,z:tz}}
            if(++drawn>=trainLimit) break rails;
          }
        }
      }
    }
    update(dt) {
      this.time+=dt;
      this.activeTrain=null;
      this.body.count=this.lamps.count=this.wakes.count=0;
      const range=clamp(cam.dist*.88,225,808), far=clamp((1760-cam.dist)/330,0,1);
      const dark=(typeof night!=='undefined'&&night)||(typeof weather!=='undefined'&&weather!=='day');
      const blasts=typeof fx!=='undefined'&&fx&&fx.casts?fx.casts.live:[];
      if(far) {
        if(this.time>=this.next || Math.abs(this.range-range)>78 || (this.x-cam.x)**2+(this.z-cam.z)**2>8500)
          this.collect(range);
        const [p,a,b]=this.samples;
        let count=0;
        routes: for(const path of this.routes) for(const v of path.fleet) {
          if(v.deadUntil>this.time) continue;
          const d=modulo(v.start+v.dir*v.speed*this.time,path.len), edge=Math.min(d,path.len-d);
          if(edge<2) continue;
          sample(path,d,p);
          const radius=(p.x-cam.x)**2+(p.z-cam.z)**2;
          if(radius>range*range) continue;
          sample(path,d-2,a); sample(path,d+2,b);
          const inv=v.dir/Math.max(.001,Math.hypot(b.x-a.x,b.z-a.z));
          this.fx=(b.x-a.x)*inv; this.fz=(b.z-a.z)*inv;
          const x=this.x0=p.x-this.fz*v.lane, z=this.z0=p.z+this.fx*v.lane;
          const t=tiles.get(key(Math.floor(x/tileSize),Math.floor(z/tileSize)));
          if(!t || !t.ground || !t.lod) continue;
          const cf=path.clearFlags;
          const bin=Math.min(cf.length-1,(d*(1/6))|0);
          const shift=(v.bus?4:0)+(v.dir<0?2:0);
          let flags=cf[bin];
          if(!(flags&(1<<shift))) {
            if(!this.masks.has(t)) this.masks.set(t,{
              areas:t.as.filter(a=>excluded.has(a[0])),
              crossings:t.rs.filter(a=>a[0]==='bridge' || waterWay(a[0]))
            });
            const ok=clearRoad(this.masks.get(t),x,z,v.bus?5:2.5);
            flags|=(1<<shift)|(ok?(2<<shift):0);
            cf[bin]=flags;
          }
          if(!(flags&(2<<shift))) continue;
          grade(t,x,z,this);
          if(this.y<.43 || this.gx*this.gx+this.gz*this.gz>.09) continue;
          const hit=this.hitBlast(x,z,blasts,1.05);
          if(hit) {
            v.deadUntil=this.time+9;
            if(typeof fx!=='undefined'&&fx&&fx.spawnCarDebris) {
              const invD=1/Math.max(2,hit.q);
              const spd=clamp((1-hit.q/(hit.c.r*1.15))*58+20,20,70);
              const swirl=hit.c.tool==='vortex'||hit.c.tool==='singularity'||hit.c.tool==='ufo';
              const vx=(swirl?-hit.dz:hit.dx)*invD*spd+(Math.random()-.5)*14;
              const vz=(swirl?hit.dx:hit.dz)*invD*spd+(Math.random()-.5)*14;
              const vy=swirl?34+Math.random()*28:22+Math.random()*26;
              fx.spawnCarDebris(x,this.y+1.1,z,v.color,vx,vy,vz,v.bus);
            }
            continue;
          }
          this.scale=far*Math.min(1,(edge-2)/6,(range-Math.sqrt(radius))/75);
          if(this.scale<.06) continue;
          this.draw(v);
          if(++count>=limit) break routes;
        }
        this.updateTrains(range,far,blasts,dark);
      }
      this.updateBridge(blasts);
      this.updateBoats(blasts,dark);
      for(const mesh of [this.body,this.lamps,this.wakes]) {
        mesh.visible=mesh.count>0;
        if(!mesh.visible) continue;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
        mesh.instanceMatrix.needsUpdate=true;
        mesh.instanceColor.clearUpdateRanges();
        mesh.instanceColor.addUpdateRange(0,mesh.count*3);
        mesh.instanceColor.needsUpdate=true;
      }
    }
  };
})();

;
// OSM alignment, including both approaches. Dimensions inspired by the Machang
// Bridge (https://www.cerik.re.kr/board/debate/1450). Stylized for map scale.
window.createMachangBridge = function createMachangBridge(scene) {
  const T = THREE, V = T.Vector3, up = new V(0,1,0);
  const groundY = (x,z)=>(typeof surface==='function'?surface(x,z):0);
  const path = new T.CatmullRomCurve3([
    [-1707.7,4456],[-1532,4471],[-1420,4477.5],[-1356,4475.2],
    [-1299,4469.4],[-1246,4460],[-1185,4446],[-1100,4419],
    [-1024,4390],[-950,4354],[-858,4303],[-744,4234],
    [-575,4129],[-380,4007.5],[-202,3897],[-95,3831],[-19,3791],
    [72,3751],[168,3727],[252,3718],[326,3717]
  ].map(([x,z])=>new V(x,0,z)));
  path.arcLengthDivisions = 600;
  const length = path.getLength(), center = path.getLengths(600)[360];
  const group = new T.Group();
  group.name = '마창대교';
  const west = groundY(-1707.7,4456)+.6, east = groundY(326,3717)+.6;
  function roadLevel(d) {
    const dc = Math.max(0,Math.min(length,d));
    const spanLen = dc<center ? center : length-center;
    const t = (dc-center)/spanLen;
    return 69-(69-(dc<center ? west : east))*t*t;
  }
  function roadSlope(d) {
    const dc = Math.max(0,Math.min(length,d));
    const spanLen = dc<center ? center : length-center;
    const t = (dc-center)/spanLen;
    const drop = 69-(dc<center ? west : east);
    return -2*drop*t/spanLen;
  }
  function at(d,offset=0,y=roadLevel(d)) {
    const u = Math.max(0,Math.min(1,d/length));
    const v = path.getPointAt(u), f = path.getTangentAt(u);
    return v.set(v.x-f.z*offset,y,v.z+f.x*offset);
  }

  // Partition [0, length] into 10 logical structural zones, with zones 3 and 6
  // centered strictly on the West and East H-pylons (center +- 200).
  const dW = center-200, dE = center+200, halfP = 45;
  const wEnd = dW-halfP, eStart = dE+halfP, eLen = length-eStart;
  const zoneSpecs = [
    ['마창대교 서측 진입교', 0, wEnd*.36, false, 350],
    ['마창대교 서측 접속교', wEnd*.36, wEnd*.72, false, 350],
    ['마창대교 서측 사장교', wEnd*.72, wEnd, false, 350],
    ['마창대교 서측 주탑', dW-halfP, dW+halfP, true, 500],
    ['마창대교 중앙 주경간 서측', dW+halfP, center, false, 350],
    ['마창대교 중앙 주경간 동측', center, dE-halfP, false, 350],
    ['마창대교 동측 주탑', dE-halfP, dE+halfP, true, 500],
    ['마창대교 동측 사장교', eStart, eStart+eLen*.30, false, 350],
    ['마창대교 동측 접속교', eStart+eLen*.30, eStart+eLen*.65, false, 350],
    ['마창대교 동측 진입교', eStart+eLen*.65, length, false, 350]
  ];
  const zones = [];
  const zoneSamples = [];
  for (let id=0; id<zoneSpecs.length; id++) {
    const [name,d0,d1,isPylon,val] = zoneSpecs[id];
    const mid = (d0+d1)*.5;
    const p = at(mid);
    const radius = isPylon ? 54 : Math.max(48,(d1-d0)*.5);
    zones.push({ id, name, x:p.x, y:p.y, z:p.z, d0, d1, radius, isPylon, val, dead:false });
    const pts = [];
    for (let s=0; s<=4; s++) {
      const q = at(d0+(d1-d0)*(s/4));
      pts.push(q.x,q.z);
    }
    zoneSamples.push(pts);
  }
  function zoneIndexAt(d) {
    const dc = Math.max(0,Math.min(length,d));
    for (let i=0; i<zones.length; i++) {
      if (dc <= zones[i].d1 || i === zones.length-1) return i;
    }
    return zones.length-1;
  }

  // Keep the miniature in three draw calls. Posts, signs, facades and stays
  // share one unit cube. Each member records its owning zone, matrix and tint.
  const solids=[], lights=[], stays=[], cube=new T.BoxGeometry(1,1,1);
  const basis = (d)=>path.getTangentAt(Math.max(0, Math.min(1,d/length)));
  let curZone = 0, curPylon = -1, curU = 0;
  function span(a,b,width,depth,color,batch=solids,axis=up,extra=0) {
    const forward = b.clone().sub(a), len = forward.length();
    if (len < .01) return;
    forward.divideScalar(len);
    const right = new V().crossVectors(axis,forward).normalize();
    const vertical = new V().crossVectors(forward,right);
    const mat = new T.Matrix4().makeBasis(right,vertical,forward);
    mat.scale(new V(width,depth,len+extra)).setPosition(a.lerp(b,.5));
    batch.push({ mat, color, zoneId:curZone, pylonZoneId:curPylon, u:curU });
  }
  function column(d,r,lo,hi,width,depth,color,batch=solids) {
    span(at(d,r,lo),at(d,r,hi),width,depth,color,batch,basis(d));
  }
  function cross(d,r1,r2,y,w,h,c,batch=solids) {
    span(at(d,r1,y),at(d,r2,y),w,h,c,batch);
  }
  const chalk=0xf8f3e7, steel=0x526e87, blue=0x2b6681, stone=0xc6d1da;
  const lanes=0x596476, white=0xfff7e0, amber=0xffba43, beacon=0xff5149;
  const segments = Math.ceil(length/26);
  for(let i=0;i<segments;i++) {
    const a=length*i/segments,b=length*(i+1)/segments;
    curZone=zoneIndexAt((a+b)*.5); curPylon=-1;
    const run=(r,y,w,h,c,batch=solids,over=.54)=>
      span(at(a,r,roadLevel(a)+y),at(b,r,roadLevel(b)+y),w,h,c,batch,up,over);
    run(0,-3.7,19,3.5,blue);
    run(0,-1.75,25,2.3,stone);
    run(0,-.36,23.4,.72,lanes);
    run(0,.48,.88,.98,0xd4d9d8);
    for(const side of [-1,1]) {
      run(11.8*side,.43,1.2,1.45,chalk);
      run(12.45*side,-1.83,.47,.78,0xffbe58,lights);
      run(10.25*side,.07,.33,.1,white);
      run(.95*side,.07,.34,.1,amber);
      const mid=(a+b)/2;
      span(at(a,side*5.5,roadLevel(a)+.09),at(mid,side*5.5,roadLevel(mid)+.09),.32,.1,white);
    }
  }
  // Regular concrete piers, with flared capitals, along the curved approaches.
  for(const direction of [-1,1]) {
    const end=direction<0?0:length, base=center+direction*376;
    const count=Math.ceil(Math.abs(end-base)/119);
    for(let i=0;i<count;i++) {
      const d=base+(end-base)*i/count, h=roadLevel(d), p=at(d);
      const y=Math.max(-3,groundY(p.x,p.z)-5);
      if(h-y<9) continue;
      curZone=zoneIndexAt(d); curPylon=-1;
      column(d,0,y,h-6,10,6.7,stone);
      column(d,0,y,y+5,16,11,steel);
      for(let r of [-1,1])
        span(at(d,r*3,h-15),at(d,r*8.7,h-7),6.7,3.5,stone);
      cross(d,-11,11,h-7.1,8,3.6,chalk);
    }
  }
  // A pair of H pylons framing four semi-fans each.
  for(const dir of [-1,1]) {
    const d=center+dir*200, h=roadLevel(d);
    const pZone = dir<0 ? 3 : 6;
    curZone=pZone; curPylon=-1;
    column(d,0,-4,3.6,50,28,steel);
    column(d,0,3.6,6.6,46,25,stone);
    for(const side of [-1,1]) {
      const r=side*15.8;
      curZone=pZone; curPylon=-1;
      column(d,r,6,13,10.6,13,steel);
      column(d,r,12,h-3,7.7,10.5,stone);
      column(d,r,h-4,164,5.7,8.2,chalk);
      column(d,side*18.68,h+2,160,.32,3.9,0x87daff,lights);
      column(d,r,160,163,6.2,8.8,blue);
      column(d,r,163,165,6.2,8.8,chalk);
      column(d,r,165,167,1.85,1.85,beacon,lights);
      for(const fan of [-1,1]) {
        for(let k=0;k<15;k++) {
          const end=d+fan*(29+k*(fan===dir?10:11.75));
          const dZone=zoneIndexAt(end);
          const from=at(d,r,104+k*3.8), to=at(end,side*11.7,roadLevel(end)+.66);
          curZone=dZone; curPylon=pZone; curU=Math.max(0,Math.min(1,((d+end)*.5)/length));
          span(from,to,1,1,0xfffcf5,stays);
          curZone=dZone; curPylon=-1;
          column(end,side*11.7,roadLevel(end)-.15,roadLevel(end)+1.84,1.75,2.25,steel);
        }
      }
    }
    curZone=pZone; curPylon=-1;
    cross(d,-15.8,15.8,h-8,11,7.2,chalk);
    cross(d,-15.8,15.8,99,7.5,6.1,chalk);
    cross(d,-13.2,13.2,96.1,7.65,.8,0x77ceff,lights);
    for(let side of [-1,1]) {
      span(at(d,15*side,85),at(d,8.7*side,98),5.8,2.3,chalk);
      span(at(d,15*side,h-25),at(d,8*side,h-8),7.2,3.8,stone);
    }
  }
  // Slim twin-arm lights and the navigation lights at the waterline.
  for(let d=30;d<length;d+=53) {
    const h=roadLevel(d);
    curZone=zoneIndexAt(d); curPylon=-1;
    column(d,0,h,h+8.1,.38,.38,steel);
    cross(d,-3,3,h+8,.46,.45,steel);
    for (const r of [-3,3]) column(d,r,h+7.4,h+8.25,1.9,.98,0xffe296,lights);
  }
  for (const d of [center-200,center+200]) {
    curZone=zoneIndexAt(d); curPylon=-1;
    for (let side of [-1,1]) column(d,side*21,6.5,8,2.7,2.7,side>0?beacon:0x56ffac,lights);
  }

  // Index instance slots per zone for fast O(zone-size) destruction & restoration.
  const zSolids = Array.from({length:zones.length},()=>[]);
  const zLights = Array.from({length:zones.length},()=>[]);
  const zStays  = Array.from({length:zones.length},()=>[]);
  for (let i=0;i<solids.length;i++) zSolids[solids[i].zoneId].push(i);
  for (let i=0;i<lights.length;i++) zLights[lights[i].zoneId].push(i);
  for (let i=0;i<stays.length;i++) {
    const s = stays[i];
    zStays[s.zoneId].push(i);
    if (s.pylonZoneId >= 0 && s.pylonZoneId !== s.zoneId) zStays[s.pylonZoneId].push(i);
  }

  function draw(items,material,name,shadow=false) {
    const mesh=new T.InstancedMesh(cube,material,items.length);
    const color=new T.Color();
    for (let i=0;i<items.length;i++) {
      mesh.setMatrixAt(i,items[i].mat);
      mesh.setColorAt(i,color.setHex(items[i].color));
    }
    mesh.castShadow=mesh.receiveShadow=shadow;
    mesh.name=name;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  }
  const solidsMesh=draw(solids,new T.MeshLambertMaterial(),'마창대교 · 상판과 주탑',true);
  const lightsMesh=draw(lights,new T.MeshBasicMaterial(),'마창대교 · 조명');
  const cablesMesh=draw(stays,new T.MeshBasicMaterial(),'마창대교 · 케이블');
  lightsMesh.material.color.setRGB(.68,.66,.62);
  scene.add(group);

  const ZERO_MAT = new T.Matrix4().makeScale(0,0,0);
  const _sphere = new T.Sphere();
  const _hitV = new V();
  const _tmpCol = new T.Color();
  const _cCyan = new T.Color(0x45ecff);
  const _cViolet = new T.Color(0xa673ff);
  const _cGold = new T.Color(0xffc957);
  const _cDayCable = new T.Color(0xfffcf5);
  let waveActive = false, animClock = 0, lastLightMode = '';

  function syncZone(id) {
    const dead = zones[id].dead;
    const sList = zSolids[id];
    for (let k=0;k<sList.length;k++) {
      const idx = sList[k];
      solidsMesh.setMatrixAt(idx, dead ? ZERO_MAT : solids[idx].mat);
    }
    const lList = zLights[id];
    for (let k=0;k<lList.length;k++) {
      const idx = lList[k];
      lightsMesh.setMatrixAt(idx, dead ? ZERO_MAT : lights[idx].mat);
    }
    const cList = zStays[id];
    for (let k=0;k<cList.length;k++) {
      const idx = cList[k], st = stays[idx];
      const intact = !zones[st.zoneId].dead && (st.pylonZoneId < 0 || !zones[st.pylonZoneId].dead);
      cablesMesh.setMatrixAt(idx, intact ? st.mat : ZERO_MAT);
    }
  }
  function commitMatrices() {
    solidsMesh.instanceMatrix.needsUpdate = true;
    lightsMesh.instanceMatrix.needsUpdate = true;
    cablesMesh.instanceMatrix.needsUpdate = true;
    if (typeof shadowDirty !== 'undefined') shadowDirty = true;
  }
  function distToZoneDeck(id, x, z) {
    const pts = zoneSamples[id];
    let best2 = Infinity;
    for (let i=2; i<pts.length; i+=2) {
      const ax=pts[i-2], az=pts[i-1], dx=pts[i]-ax, dz=pts[i+1]-az;
      const len2 = dx*dx+dz*dz || 1;
      const t = Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/len2));
      const ex = x-(ax+dx*t), ez = z-(az+dz*t);
      const d2 = ex*ex+ez*ez;
      if (d2 < best2) best2 = d2;
    }
    return Math.sqrt(best2);
  }

  function hit(x, z, r, tool) {
    const destroyed = [];
    for (let i=0; i<zones.length; i++) {
      const zObj = zones[i];
      if (zObj.dead) continue;
      const distCenter = Math.hypot(zObj.x-x, zObj.z-z);
      if (distCenter <= r + zObj.radius*.7 || distToZoneDeck(i,x,z) <= r + 15) {
        zObj.dead = true;
        syncZone(i);
        if (typeof fx !== 'undefined' && fx && fx.spawnSteelCollapse) {
          fx.spawnSteelCollapse(zObj.x, zObj.y, zObj.z, zObj.isPylon ? 72 : 52, true);
        }
        destroyed.push({
          id:zObj.id, name:zObj.name, x:zObj.x, y:zObj.y, z:zObj.z,
          val:zObj.val, isPylon:zObj.isPylon
        });
      }
    }
    if (destroyed.length) commitMatrices();
    return destroyed;
  }

  function restore(x, z, r) {
    const restored = [];
    for (let i=0; i<zones.length; i++) {
      const zObj = zones[i];
      if (!zObj.dead) continue;
      const distCenter = Math.hypot(zObj.x-x, zObj.z-z);
      if (distCenter <= r + zObj.radius*.8 || distToZoneDeck(i,x,z) <= r + 18) {
        zObj.dead = false;
        restored.push(zObj);
      }
    }
    if (restored.length) {
      for (let k=0; k<restored.length; k++) syncZone(restored[k].id);
      commitMatrices();
      return restored.map(zObj=>({
        id:zObj.id, name:zObj.name, x:zObj.x, y:zObj.y, z:zObj.z,
        val:zObj.val, isPylon:zObj.isPylon
      }));
    }
    return restored;
  }

  function reset() {
    for (let i=0; i<zones.length; i++) zones[i].dead = false;
    for (let i=0; i<solids.length; i++) solidsMesh.setMatrixAt(i, solids[i].mat);
    for (let i=0; i<lights.length; i++) lightsMesh.setMatrixAt(i, lights[i].mat);
    for (let i=0; i<stays.length; i++) cablesMesh.setMatrixAt(i, stays[i].mat);
    commitMatrices();
  }

  function brokenCount() {
    let n = 0;
    for (let i=0; i<zones.length; i++) if (zones[i].dead) n++;
    return n;
  }

  function isIntactAt(d) {
    return !zones[zoneIndexAt(d)].dead;
  }

  function sampleDeck(d, laneOffset=0) {
    const dc = Math.max(0,Math.min(length,d));
    const u = dc/length;
    const p = path.getPointAt(u), f = path.getTangentAt(u);
    const fl = Math.hypot(f.x,f.z) || 1;
    const fx = f.x/fl, fz = f.z/fl;
    const slope = roadSlope(dc);
    return {
      x: p.x - fz*laneOffset,
      y: roadLevel(dc) + .06,
      z: p.z + fx*laneOffset,
      fx, fz,
      gx: fx*slope,
      gz: fz*slope,
      intact: !zones[zoneIndexAt(dc)].dead
    };
  }

  function pick(ray) {
    if (!ray) return null;
    let best = null, bestDist = Infinity;
    for (let i=0; i<zones.length; i++) {
      const zObj = zones[i];
      if (zObj.dead) continue;
      _sphere.center.set(zObj.x, zObj.y + (zObj.isPylon ? 45 : 2), zObj.z);
      _sphere.radius = zObj.isPylon ? 68 : zObj.radius*.65;
      if (ray.intersectSphere(_sphere, _hitV)) {
        const dist = ray.origin.distanceTo(_hitV);
        if (dist < bestDist) {
          bestDist = dist;
          best = { x:_hitV.x, y:_hitV.y, z:_hitV.z, dist, name:zObj.name, zone:zObj };
        }
      }
    }
    return best;
  }

  function update(dt, clock) {
    animClock = typeof clock === 'number' ? clock : animClock + (dt || 0);
    const w = typeof weather !== 'undefined' ? weather : (typeof night !== 'undefined' && night ? 'night' : 'day');
    const isNight = (typeof night !== 'undefined' && night) || w === 'night';
    const isSunset = w === 'sunset';
    const isRain = w === 'rain';
    const mode = isNight ? 'night' : isSunset ? 'sunset' : isRain ? 'rain' : 'day';

    if (mode !== lastLightMode) {
      lastLightMode = mode;
      if (mode === 'night') lightsMesh.material.color.setRGB(1,1,1);
      else if (mode === 'sunset') lightsMesh.material.color.setRGB(1,.95,.86);
      else if (mode === 'rain') lightsMesh.material.color.setRGB(.94,.97,1);
      else lightsMesh.material.color.setRGB(.68,.66,.62);
    }

    const darkWave = (isNight || isSunset) && cablesMesh.visible && group.visible;
    if (darkWave) {
      const mixAmt = isNight ? 1 : .68;
      for (let i=0; i<stays.length; i++) {
        const st = stays[i];
        const ph = ((st.u*4.2 - animClock*.62) % 1 + 1) % 1;
        if (ph < 1/3) _tmpCol.copy(_cCyan).lerp(_cViolet, ph*3);
        else if (ph < 2/3) _tmpCol.copy(_cViolet).lerp(_cGold, (ph-1/3)*3);
        else _tmpCol.copy(_cGold).lerp(_cCyan, (ph-2/3)*3);
        const crest = .88 + .12*Math.sin(st.u*24 - animClock*3.1);
        _tmpCol.multiplyScalar(crest);
        if (mixAmt < 1) _tmpCol.lerp(_cDayCable, 1-mixAmt);
        cablesMesh.setColorAt(i, _tmpCol);
      }
      cablesMesh.instanceColor.needsUpdate = true;
      waveActive = true;
    } else if (waveActive) {
      for (let i=0; i<stays.length; i++) cablesMesh.setColorAt(i, _cDayCable);
      cablesMesh.instanceColor.needsUpdate = true;
      waveActive = false;
    }
  }

  return {
    group, zones, length,
    hit, restore, reset, brokenCount,
    isIntactAt, sampleDeck, pick, update
  };
};

;
// Two field outlines simplified from the OpenStreetMap pitches in city.json.
// Work in ground metres so adjacent map tiles share identical field markings.
window.paintBallparks = (() => {
  const turn = Math.PI * 2;
  const fields = [
    {
      x: -1600, z: -2492, home: [-1637.5,-2530.2], heading: 45, scale: .97,
      turf: ['#67b858','#76c45d'], dirt: '#d9885f',
      edge: [-1650.5,-2544,-1652.1,-2538.5,-1652.1,-2516.1,-1650.9,-2501.9,
        -1644.1,-2482,-1638.8,-2472.7,-1638.4,-2444.3,-1633.9,-2443.4,
        -1578.3,-2443.4,-1570.4,-2446.3,-1550.2,-2469.6,-1548.5,-2474.6,
        -1548.8,-2531,-1550.1,-2533.3,-1552.5,-2534.7,-1580.7,-2535.2,
        -1585.1,-2538.3,-1610.1,-2545.7,-1643.2,-2546.7,-1648.3,-2545.6]
    },
    {
      x: -1721, z: -2301, home: [-1736.1,-2351.7], heading: 77.5, scale: 1,
      turf: ['#68b363','#78bf66'], dirt: '#ce784f',
      edge: [-1777.1,-2264.8,-1764.7,-2252.8,-1749,-2243.9,-1738,-2240.5,
        -1729,-2239.6,-1719.6,-2239.3,-1708.7,-2240.9,-1690.6,-2248.2,
        -1682.1,-2253.9,-1674.7,-2260.6,-1668.7,-2268.2,-1664.8,-2275.9,
        -1661.2,-2285.6,-1658.3,-2296.2,-1658.6,-2298.4,-1659.8,-2300.8,
        -1676.6,-2313.9,-1710.5,-2344.5,-1715.8,-2352.3,-1727.5,-2363.1,
        -1731.8,-2364.8,-1736.3,-2364.8,-1740.4,-2363.5,-1746.5,-2355.7,
        -1751,-2344.8,-1753.4,-2332.6,-1762.7,-2314.3,-1762.2,-2309.5,
        -1763.3,-2306.6,-1782.4,-2272.8]
    }
  ];
  function path(g, points) {
    g.beginPath();
    g.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.closePath();
  }
  function disk(g,x,y,r,c) {
    g.fillStyle=c;
    g.beginPath();
    g.arc(x,y,r,0,turn);
    g.fill();
  }
  function stroke(g,width,color) {
    g.lineWidth=width;
    g.strokeStyle=color;
    g.stroke();
  }
  function field(g,f) {
    g.save();
    g.lineJoin='round';
    path(g,f.edge);
    stroke(g,6.4,'#245f59');
    stroke(g,3.4,'#ecd38b');
    g.clip();
    g.translate(...f.home);
    g.rotate((f.heading-90)*Math.PI/180);
    g.scale(f.scale,f.scale);
    for(let j=-10;j<10;j++) {
      g.fillStyle=f.turf[j&1];
      g.fillRect(j*8,-24,8.08,160);
    }
    for(let j=0;j<8;j++) {
      g.fillStyle='#ffffc515';
      g.fillRect(-85,16*j,170,8);
    }
    // The current path is still the field edge in absolute canvas coordinates.
    stroke(g,8.6,'#c17b56');
    stroke(g,1.4,'#ffcf76');
    // Local y points from home plate through the mound to centre field.
    const b=19.40, chalk='#fffbe1';
    path(g,[-1,0,-21,18,-22,25,-16,34,-6,42,0,43,6,42,16,34,22,25,21,18,1,0]);
    g.fillStyle=f.dirt;g.fill();
    stroke(g,2.8,f.dirt);
    path(g,[0,3.3,-16.1,b,0,35.5,16.1,b]);
    g.fillStyle=f.turf[0];g.fill();
    disk(g,0,18.44,3.5,f.dirt);
    disk(g,0,0,5.7,f.dirt);
    for(const side of [-1,1]){
      disk(g,side*13.5,-1.8,2.05,f.dirt);
      g.beginPath();
      g.moveTo(0,0);
      g.lineTo(side*82,82);
      stroke(g,.73,chalk);
      g.lineWidth=.37;
      g.strokeRect(side*.5,-1.4,side*1.4,2.9);
      g.beginPath();g.arc(side*13.5,-1.8,1.66,0,turn);stroke(g,.4,chalk);
      g.beginPath();g.moveTo(side*23.6,16.8);g.lineTo(side*28.6,21.8);
      stroke(g,.55,chalk);
    }
    g.fillStyle=chalk;
    for(const [x,y] of [[b,b],[-b,b],[0,2*b]]) {
      path(g,[x-1.25,y,x,y-1.25,x+1.25,y,x,y+1.25]);g.fill();
    }
    g.fillRect(-.95,18.05,1.9,.75);
    path(g,[-.85,.8,.85,.8,.85,-.1,0,-.85,-.85,-.1]);g.fill();
    g.restore();
  }
  function plaza(g) {
    g.save();
    g.translate(7479.5,-2923.6);
    // The ring road remains outside the lawn. A subtle sunburst follows the
    // directions of the surrounding streets, with no paths across the grass.
    disk(g,0,0,105.1,'#c7bdaa');
    disk(g,0,0,103.8,'#f1e6cb');
    disk(g,0,0,100.1,'#66af56');
    disk(g,0,0,98.5,'#8acc63');
    g.rotate(-.17);
    for(let i=0;i<8;i++){
      g.beginPath();g.moveTo(0,0);g.arc(0,0,98.5,-turn/32,turn/32);g.closePath();
      g.fillStyle='#82c65c';g.fill();
      g.rotate(turn/8);
    }
    for(const r of [29,47,65,83]){
      g.beginPath();g.arc(0,0,r,0,turn);stroke(g,8.7,'#d9f78f24');
    }
    disk(g,0,0,19.4,'#71b858');
    disk(g,0,0,17.6,'#a0d873');
    for(let i=0;i<8;i++){
      g.beginPath();
      g.moveTo(0,-1.5);
      g.quadraticCurveTo(-5,-7.2,0,-15.6);
      g.quadraticCurveTo(5,-7.2,0,-1.5);
      g.fillStyle='#6ab55a';g.fill();
      g.rotate(turn/8);
    }
    disk(g,0,0,3.8,'#e4e68c');
    g.restore();
  }
  return function paintBallparks(g,t) {
    const size=typeof tileSize==='number'?tileSize:512;
    const nearby=(x,z,r)=>t.x<x+r&&t.x+size>x-r&&t.z<z+r&&t.z+size>z-r;
    if(nearby(7479.5,-2923.6,106))plaza(g);
    for(const f of fields)if(nearby(f.x,f.z,72))field(g,f);
  };
})();

// Iconic destructible 3D Changwon landmark set-pieces in 3 instanced draw calls:
// Changwon NC Park (4 floodlight towers + giant scoreboard), Masan Baseball Stadium
// (4 classic floodlight towers), and Changwon Square Central Fountain & Monument.
window.createLandmarkProps = function createLandmarkProps(scene) {
  const T = THREE, V = T.Vector3, up = new V(0,1,0);
  const groundY = (x,z)=>(typeof surface==='function'?surface(x,z):0);
  const group = new T.Group();
  group.name = '창원 랜드마크 구조물';

  const solids = [], rounds = [], glows = [];
  const items = [];
  const _mRot = new T.Matrix4();

  function addItem(name, x, z, radius, val, pickY, pickR, isFountain=false) {
    const id = items.length;
    const y = groundY(x,z);
    items.push({ id, name, x, y, z, radius, val, dead:false, isFountain, pickY, pickR });
    return items[id];
  }

  function makeBasis(cx, cy, cz, targetX, targetZ) {
    let fx = targetX - cx, fz = targetZ - cz;
    const len = Math.hypot(fx, fz) || 1;
    fx /= len; fz /= len;
    const forward = new V(fx, 0, fz);
    const right = new V(fz, 0, -fx);
    const toWorld = (lx, ly, lz) => new V(
      cx + right.x*lx + forward.x*lz,
      cy + ly,
      cz + right.z*lx + forward.z*lz
    );
    return { forward, right, toWorld };
  }

  function pushBox(batch, itemId, basis, lx, ly, lz, sx, sy, sz, color, tiltX=0, role='', phase=0) {
    const mat = new T.Matrix4().makeBasis(basis.right, up, basis.forward);
    if (tiltX) {
      _mRot.makeRotationX(tiltX);
      mat.multiply(_mRot);
    }
    mat.scale(new V(sx, sy, sz));
    mat.setPosition(basis.toWorld(lx, ly, lz));
    batch.push({ mat, color, itemId, role, phase });
    return batch.length - 1;
  }

  function pushSpan(batch, itemId, a, b, w, d, color, role='', phase=0) {
    const forward = b.clone().sub(a), len = forward.length();
    if (len < .01) return -1;
    forward.divideScalar(len);
    const axis = Math.abs(forward.y) > .98 ? new V(1,0,0) : up;
    const right = new V().crossVectors(axis, forward).normalize();
    const vertical = new V().crossVectors(forward, right);
    const mat = new T.Matrix4().makeBasis(right, vertical, forward);
    mat.scale(new V(w, d, len)).setPosition(a.clone().lerp(b, .5));
    batch.push({ mat, color, itemId, role, phase });
    return batch.length - 1;
  }

  function pushCyl(itemId, x, y, z, r, h, color) {
    const mat = new T.Matrix4().makeScale(r, h, r).setPosition(x, y, z);
    rounds.push({ mat, color, itemId });
  }

  // Build either a modern NC Park or classic Masan Stadium floodlight tower.
  function addFloodlightTower(name, x, z, targetX, targetZ, modern, val) {
    const item = addItem(name, x, z, 16, val, modern ? 26 : 22, 26, false);
    const B = makeBasis(x, item.y, z, targetX, targetZ);
    const H = modern ? 44 : 38;
    const baseW = modern ? 2.4 : 2.1, topW = modern ? 1.05 : 1.0;
    const steel = modern ? 0x3b4e66 : 0x5d6e7b;
    const accent = modern ? 0x223247 : 0x455461;
    const concrete = 0xbec5cc;

    // Cylindrical concrete foundation pedestal
    pushCyl(item.id, x, item.y + .8, z, modern ? 3.3 : 2.9, 5.4, concrete);

    // 4 tapered steel lattice corner legs
    const corners = [[-1,-1],[1,-1],[1,1],[-1,1]];
    for (const [sx, sz] of corners) {
      const p0 = B.toWorld(sx*baseW, 3.2, sz*baseW);
      const p1 = B.toWorld(sx*topW, H - 1.5, sz*topW);
      pushSpan(solids, item.id, p0, p1, .46, .46, steel);
    }
    // Horizontal framing & diagonal cross-braces up the mast
    const levels = modern ? 5 : 4;
    for (let lv=0; lv<levels; lv++) {
      const t0 = lv / levels, t1 = (lv + 1) / levels;
      const y0 = 4.5 + (H - 7.5)*t0, y1 = 4.5 + (H - 7.5)*t1;
      const w0 = baseW + (topW - baseW)*t0, w1 = baseW + (topW - baseW)*t1;
      pushBox(solids, item.id, B, 0, y0, 0, w0*2.15, .36, w0*2.15, accent);
      // Front/back X-brace
      pushSpan(solids, item.id, B.toWorld(-w0,y0,w0), B.toWorld(w1,y1,w1), .26, .26, steel);
      pushSpan(solids, item.id, B.toWorld(w0,y0,-w0), B.toWorld(-w1,y1,-w1), .26, .26, steel);
      // Left/right X-brace
      pushSpan(solids, item.id, B.toWorld(w0,y0,w0), B.toWorld(w1,y1,-w1), .26, .26, steel);
      pushSpan(solids, item.id, B.toWorld(-w0,y0,-w0), B.toWorld(-w1,y1,w1), .26, .26, steel);
    }
    // Upper maintenance catwalk & head bracket
    pushBox(solids, item.id, B, 0, H - 2.6, .35, modern ? 9.5 : 8.2, .55, 3.2, accent);
    pushBox(solids, item.id, B, 0, H - .8, -.6, modern ? 5.6 : 4.8, 3.0, 1.4, steel);

    // Angled wide stadium floodlight head housing & glowing lamp array
    const tilt = .34, cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    const headW = modern ? 15.2 : 11.4, headH = modern ? 7.4 : 8.8;
    const headY = H + 2.4, headZ = 1.25;
    pushBox(solids, item.id, B, 0, headY + .55*sinT, headZ - .55*cosT, headW, headH, 1.15, accent, tilt);
    // Top visor hood
    pushBox(solids, item.id, B, 0, headY + headH*.5*cosT - .35*sinT, headZ + headH*.5*sinT + .35*cosT,
      headW + .4, .42, 1.65, steel, tilt);

    const cols = modern ? 4 : 3, rows = modern ? 2 : 3;
    const cellW = (headW - 1.8) / cols, cellH = (headH - 1.4) / rows;
    for (let r=0; r<rows; r++) {
      for (let c=0; c<cols; c++) {
        const lx = (c - (cols - 1)*.5)*cellW;
        const dy = (r - (rows - 1)*.5)*cellH;
        const ly = headY + dy*cosT - .18*sinT;
        const lz = headZ + dy*sinT + .18*cosT;
        pushBox(glows, item.id, B, lx, ly, lz, cellW*.82, cellH*.76, .38,
          0xd4dce4, tilt, 'flood', (item.id*7 + r*3 + c)*.41);
      }
    }
    // Red aviation obstruction beacon at top
    pushBox(glows, item.id, B, 0, headY + headH*.58 + .9, headZ - .3, .95, .95, .95,
      0xff4d45, 0, 'beacon', item.id*1.1);
  }

  // Giant 3D Stadium Scoreboard beyond NC Park center/right field.
  function addScoreboard(name, x, z, targetX, targetZ, val) {
    const item = addItem(name, x, z, 24, val, 20, 26, false);
    const B = makeBasis(x, item.y, z, targetX, targetZ);
    const frameDark = 0x1b2738, navy = 0x163d6f, steel = 0x354961, gold = 0xd9a847;

    // Twin cylindrical bases & heavy support pylons
    for (const sx of [-11.5, 11.5]) {
      const p = B.toWorld(sx, 1.0, 0);
      pushCyl(item.id, p.x, p.y, p.z, 2.5, 5.5, 0xbec5cc);
      pushBox(solids, item.id, B, sx, 16.5, 0, 2.3, 29, 2.6, steel);
    }
    // Lower structural cross-bracing between pylons
    pushBox(solids, item.id, B, 0, 7.5, 0, 21, 1.2, 1.4, steel);
    pushBox(solids, item.id, B, 0, 12.6, 0, 22, 1.3, 1.6, steel);
    pushSpan(solids, item.id, B.toWorld(-10.5,3.5,0), B.toWorld(10.5,12.5,0), .75, .75, steel);
    pushSpan(solids, item.id, B.toWorld(10.5,3.5,0), B.toWorld(-10.5,12.5,0), .75, .75, steel);

    // Giant dark LED scoreboard cabinet & NC Dinos gold/navy fascia trim
    pushBox(solids, item.id, B, 0, 23.0, .2, 36.2, 16.6, 3.0, frameDark);
    pushBox(solids, item.id, B, 0, 31.7, .45, 37.0, 1.05, 3.5, gold);
    pushBox(solids, item.id, B, 0, 14.3, .45, 37.0, 1.0, 3.5, gold);
    pushBox(solids, item.id, B, 0, 33.6, .25, 22.0, 2.6, 2.5, navy);
    pushBox(glows, item.id, B, 0, 33.6, 1.62, 15.5, 1.05, .24, 0xffd252, 0, 'boardAccent', .3);

    // Main backlit cyan-navy LED screen canvas
    pushBox(glows, item.id, B, 0, 23.0, 1.76, 33.4, 14.0, .22, 0x165c8f, 0, 'boardBg', 0);

    // Stylized glowing scoreboard graphics (team rows, center video feed, inning board)
    pushBox(glows, item.id, B, 0, 23.6, 1.94, 12.2, 9.2, .18, 0x45ebff, 0, 'boardMain', 1.0);
    pushBox(glows, item.id, B, 0, 17.5, 1.94, 12.2, 1.35, .18, 0xffd252, 0, 'boardAccent', 2.2);
    for (let r=0; r<3; r++) {
      const ly = 26.8 - r*3.3;
      pushBox(glows, item.id, B, -11.4, ly, 1.94, 8.2, 1.85, .18, r===0 ? 0xffd456 : 0x55e6ff, 0, 'boardCell', r*1.3);
      pushBox(glows, item.id, B, 11.4, ly, 1.94, 8.2, 1.85, .18, r===1 ? 0xfff5d6 : 0x48dcff, 0, 'boardCell', r*1.7 + 2.4);
    }
    pushBox(glows, item.id, B, -11.4, 17.5, 1.94, 8.2, 1.25, .18, 0x9cf7ff, 0, 'boardCell', 4.1);
    pushBox(glows, item.id, B, 11.4, 17.5, 1.94, 8.2, 1.25, .18, 0xffbe42, 0, 'boardAccent', 5.2);
  }

  // Iconic Changwon Square Central Fountain & Monument (7479.5, -2923.6).
  const fountainJets = [];
  function addFountainMonument(name, x, z, val) {
    const item = addItem(name, x, z, 26, val, 12, 26, true);
    const y = item.y;
    const B = makeBasis(x, y, z, x, z + 10);
    const granite = 0xd6d0c4, marble = 0xf2ede3, ivory = 0xfaf6ee, gold = 0xe4b855;

    // Tier 1: Outer stepped circular granite plinth & marble fountain basin
    pushCyl(item.id, x, y - .55, z, 20.5, 2.9, granite);
    pushCyl(item.id, x, y + 1.65, z, 18.8, 1.75, marble);
    // Aqua water pool disk
    pushCyl(item.id, x, y + 1.55, z, 17.4, 1.45, 0x35c9e0);

    // 16-segment glowing aqua water perimeter ring & marble coping pillars
    const segs = 16, ringR = 16.2;
    const chord = 2 * ringR * Math.sin(Math.PI / segs) + .55;
    for (let i=0; i<segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const sx = x + Math.cos(a)*ringR, sz = z + Math.sin(a)*ringR;
      const subB = makeBasis(sx, y, sz, x, z);
      pushBox(glows, item.id, subB, 0, 2.34, 0, chord, .26, 1.9, 0x4ee8ff, 0, 'water', i*.39);
      if (i % 2 === 0) {
        const px = x + Math.cos(a)*18.5, pz = z + Math.sin(a)*18.5;
        const pB = makeBasis(px, y, pz, x, z);
        pushBox(solids, item.id, pB, 0, 2.55, 0, 2.2, .72, 1.5, ivory);
      }
    }

    // Tier 2: Inner marble pedestal & sculpted upper fountain bowl
    pushCyl(item.id, x, y + 3.05, z, 8.2, 2.6, 0xeae3d6);
    pushCyl(item.id, x, y + 5.3, z, 5.2, 2.0, marble);
    for (let i=0; i<8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rx = x + Math.cos(a)*4.4, rz = z + Math.sin(a)*4.4;
      const rB = makeBasis(rx, y, rz, x, z);
      pushBox(glows, item.id, rB, 0, 6.38, 0, 3.6, .24, 1.15, 0x70f4ff, 0, 'water', i*.78 + 1.5);
    }

    // Animated shimmering fountain water jets (8 outer + 8 inner)
    for (let ring=0; ring<2; ring++) {
      const rad = ring === 0 ? 11.8 : 6.2;
      const baseY = ring === 0 ? y + 2.35 : y + 4.35;
      const baseH = ring === 0 ? 4.8 : 6.4;
      const tilt = ring === 0 ? .24 : .14;
      for (let i=0; i<8; i++) {
        const a = ((i + ring*.5) / 8) * Math.PI * 2;
        const jx = x + Math.cos(a)*rad, jz = z + Math.sin(a)*rad;
        const jB = makeBasis(jx, baseY, jz, x, z);
        const phase = i*.78 + ring*2.1;
        const idx = pushBox(glows, item.id, jB, 0, baseH*.5*Math.cos(tilt), baseH*.5*Math.sin(tilt),
          ring === 0 ? .72 : .62, baseH, ring === 0 ? .72 : .62,
          ring === 0 ? 0x7df4ff : 0xc2fcff, tilt, 'jet', phase);
        fountainJets.push({
          idx, itemId:item.id, right:jB.right, forward:jB.forward,
          x:jx, baseY, z:jz, baseH, tilt, w:ring===0?.72:.62, phase
        });
      }
    }

    // Sculpted central Changwon monument spire (fluted core + 4 sweeping obelisk fins + gold rings)
    pushCyl(item.id, x, y + 15.2, z, 1.55, 18.8, ivory);
    for (let i=0; i<4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI*.25;
      const ca = Math.cos(a), sa = Math.sin(a);
      const p0 = new V(x + ca*3.5, y + 6.0, z + sa*3.5);
      const p1 = new V(x + ca*.65, y + 27.6, z + sa*.65);
      pushSpan(solids, item.id, p0, p1, 1.25, 2.05, ivory);
      // Glowing vertical light ribs rising along the spire
      const g0 = new V(x + ca*3.75, y + 7.2, z + sa*3.75);
      const g1 = new V(x + ca*.95, y + 26.2, z + sa*.95);
      pushSpan(glows, item.id, g0, g1, .34, .34, 0x6ef2ff, 'monumentGlow', i*1.57);
    }
    pushCyl(item.id, x, y + 11.2, z, 3.25, .68, gold);
    pushCyl(item.id, x, y + 17.0, z, 2.48, .64, gold);
    pushCyl(item.id, x, y + 22.6, z, 1.75, .60, gold);
    // Radiant crystal finial crown
    pushBox(glows, item.id, B, 0, 29.0, 0, 1.75, 3.3, 1.75, 0xffe280, 0, 'monumentGlow', 0);
  }

  // 1. Changwon NC Park (-1600, -2492): 4 Floodlight Towers + 1 Giant Scoreboard
  const ncX = -1600, ncZ = -2492;
  addFloodlightTower('NC 파크 조명탑', -1660, -2536, ncX, ncZ, true, 140);
  addFloodlightTower('NC 파크 조명탑', -1556, -2546, ncX, ncZ, true, 140);
  addFloodlightTower('NC 파크 조명탑', -1650, -2438, ncX, ncZ, true, 140);
  addFloodlightTower('NC 파크 조명탑', -1536, -2498, ncX, ncZ, true, 140);
  addScoreboard('NC 파크 전광판', -1548, -2448, -1637.5, -2530.2, 220);

  // 2. Masan Baseball Stadium (-1721, -2301): 4 Classic Floodlight Towers
  const msX = -1721, msZ = -2301;
  addFloodlightTower('마산야구장 조명탑', -1774, -2348, msX, msZ, false, 120);
  addFloodlightTower('마산야구장 조명탑', -1668, -2346, msX, msZ, false, 120);
  addFloodlightTower('마산야구장 조명탑', -1784, -2252, msX, msZ, false, 120);
  addFloodlightTower('마산야구장 조명탑', -1660, -2248, msX, msZ, false, 120);

  // 3. Changwon Square Rotary Plaza (7479.5, -2923.6): Central Fountain & Monument
  addFountainMonument('창원광장 분수대', 7479.5, -2923.6, 240);

  // Per-item index lists for instant destruction & restoration
  const iSolids = Array.from({length:items.length},()=>[]);
  const iRounds = Array.from({length:items.length},()=>[]);
  const iGlows  = Array.from({length:items.length},()=>[]);
  for (let i=0;i<solids.length;i++) iSolids[solids[i].itemId].push(i);
  for (let i=0;i<rounds.length;i++) iRounds[rounds[i].itemId].push(i);
  for (let i=0;i<glows.length;i++)  iGlows[glows[i].itemId].push(i);

  function buildMesh(list, geom, material, name, shadow=false, dynamic=false) {
    const mesh = new T.InstancedMesh(geom, material, list.length);
    const col = new T.Color();
    for (let i=0;i<list.length;i++) {
      mesh.setMatrixAt(i, list[i].mat);
      mesh.setColorAt(i, col.setHex(list[i].color));
    }
    if (dynamic) {
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    }
    mesh.castShadow = mesh.receiveShadow = shadow;
    mesh.name = name;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  }

  const cubeGeo = new T.BoxGeometry(1,1,1);
  const cylGeo  = new T.CylinderGeometry(1,1,1,20);
  const solidsMesh = buildMesh(solids, cubeGeo, new T.MeshLambertMaterial(), '랜드마크 · 철골/프레임', true, false);
  const roundsMesh = buildMesh(rounds, cylGeo,  new T.MeshLambertMaterial(), '랜드마크 · 기단/분수대', true, false);
  const glowsMesh  = buildMesh(glows,  cubeGeo, new T.MeshBasicMaterial(),   '랜드마크 · 조명/전광판/분수', false, true);
  scene.add(group);

  const ZERO_MAT = new T.Matrix4().makeScale(0,0,0);
  const _sphere = new T.Sphere();
  const _hitV = new V();
  const _tmpCol = new T.Color();
  const _tmpMat = new T.Matrix4();
  const _tmpScale = new V();
  const _cFloodDay = new T.Color(0xcfd8e2);
  const _cFloodSunset = new T.Color(0xffe5ae);
  const _cFloodNight = new T.Color(0xfffbe8);
  const _cBoardBgDay = new T.Color(0x165682);
  const _cBoardBgLit = new T.Color(0x177ec4);
  const _cCyan = new T.Color(0x42eeff);
  const _cAqua = new T.Color(0x78ffe4);
  const _cGold = new T.Color(0xffd04e);
  const _cWhite = new T.Color(0xfffcf2);
  const _cBeaconOn = new T.Color(0xff4a42);
  const _cBeaconOff = new T.Color(0x7a2b2b);
  let animClock = 0;

  function syncItem(id) {
    const dead = items[id].dead;
    const sL = iSolids[id];
    for (let k=0;k<sL.length;k++) solidsMesh.setMatrixAt(sL[k], dead ? ZERO_MAT : solids[sL[k]].mat);
    const rL = iRounds[id];
    for (let k=0;k<rL.length;k++) roundsMesh.setMatrixAt(rL[k], dead ? ZERO_MAT : rounds[rL[k]].mat);
    const gL = iGlows[id];
    for (let k=0;k<gL.length;k++) glowsMesh.setMatrixAt(gL[k], dead ? ZERO_MAT : glows[gL[k]].mat);
  }
  function commitMatrices() {
    solidsMesh.instanceMatrix.needsUpdate = true;
    roundsMesh.instanceMatrix.needsUpdate = true;
    glowsMesh.instanceMatrix.needsUpdate = true;
    if (typeof shadowDirty !== 'undefined') shadowDirty = true;
  }

  function hit(x, z, r, tool) {
    const destroyed = [];
    for (let i=0; i<items.length; i++) {
      const it = items[i];
      if (it.dead) continue;
      if (Math.hypot(it.x - x, it.z - z) <= r + it.radius) {
        it.dead = true;
        syncItem(i);
        if (typeof fx !== 'undefined' && fx) {
          if (it.isFountain) {
            if (fx.splash) fx.splash(it.x, it.z, 36);
            if (fx.spawnSteelCollapse) fx.spawnSteelCollapse(it.x, it.y + 8, it.z, 28, false);
          } else if (fx.spawnSteelCollapse) {
            fx.spawnSteelCollapse(it.x, it.y + 8, it.z, 34, false);
          }
        }
        destroyed.push(it);
      }
    }
    if (destroyed.length) commitMatrices();
    return destroyed;
  }

  function restore(x, z, r) {
    const restored = [];
    for (let i=0; i<items.length; i++) {
      const it = items[i];
      if (!it.dead) continue;
      if (Math.hypot(it.x - x, it.z - z) <= r + it.radius) {
        it.dead = false;
        syncItem(i);
        restored.push(it);
      }
    }
    if (restored.length) commitMatrices();
    return restored;
  }

  function reset() {
    for (let i=0; i<items.length; i++) items[i].dead = false;
    for (let i=0; i<solids.length; i++) solidsMesh.setMatrixAt(i, solids[i].mat);
    for (let i=0; i<rounds.length; i++) roundsMesh.setMatrixAt(i, rounds[i].mat);
    for (let i=0; i<glows.length; i++)  glowsMesh.setMatrixAt(i, glows[i].mat);
    commitMatrices();
  }

  function brokenCount() {
    let n = 0;
    for (let i=0; i<items.length; i++) if (items[i].dead) n++;
    return n;
  }

  function pick(ray) {
    if (!ray) return null;
    let best = null, bestDist = Infinity;
    for (let i=0; i<items.length; i++) {
      const it = items[i];
      if (it.dead) continue;
      _sphere.center.set(it.x, it.y + it.pickY, it.z);
      _sphere.radius = it.pickR;
      if (ray.intersectSphere(_sphere, _hitV)) {
        const dist = ray.origin.distanceTo(_hitV);
        if (dist < bestDist) {
          bestDist = dist;
          best = { x:_hitV.x, y:_hitV.y, z:_hitV.z, dist, name:it.name, item:it };
        }
      }
    }
    return best;
  }

  function update(dt, clock) {
    if (!group.visible) return;
    animClock = typeof clock === 'number' ? clock : animClock + (dt || 0);
    const w = typeof weather !== 'undefined' ? weather : (typeof night !== 'undefined' && night ? 'night' : 'day');
    const isNight = (typeof night !== 'undefined' && night) || w === 'night';
    const isSunset = w === 'sunset';
    const isRain = w === 'rain';
    const isLit = isNight || isSunset || isRain;

    for (let i=0; i<glows.length; i++) {
      const g = glows[i];
      if (items[g.itemId].dead) continue;
      const role = g.role;
      if (role === 'flood') {
        if (isNight) {
          const sh = .94 + .06*Math.sin(animClock*4.2 + g.phase);
          _tmpCol.copy(_cFloodNight).multiplyScalar(sh);
        } else if (isSunset || isRain) {
          const sh = .92 + .08*Math.sin(animClock*3.1 + g.phase);
          _tmpCol.copy(_cFloodSunset).multiplyScalar(sh);
        } else {
          _tmpCol.copy(_cFloodDay);
        }
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'beacon') {
        const blink = Math.sin(animClock*3.4 + g.phase) > 0;
        glowsMesh.setColorAt(i, blink || isLit ? _cBeaconOn : _cBeaconOff);
      } else if (role === 'boardBg') {
        const p = .5 + .5*Math.sin(animClock*1.6);
        _tmpCol.copy(isLit ? _cBoardBgLit : _cBoardBgDay).multiplyScalar(.92 + .12*p);
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'boardMain') {
        const p = .5 + .5*Math.sin(animClock*2.4 + g.phase);
        _tmpCol.copy(_cCyan).lerp(_cWhite, p*(isLit ? .45 : .22));
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'boardAccent') {
        const p = .5 + .5*Math.sin(animClock*3.0 + g.phase);
        _tmpCol.copy(_cGold).lerp(_cWhite, p*(isLit ? .42 : .18));
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'boardCell') {
        const p = .5 + .5*Math.sin(animClock*2.8 + g.phase);
        _tmpCol.copy(_cCyan).lerp(_cGold, p*.55);
        if (!isLit) _tmpCol.multiplyScalar(.86);
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'water') {
        const p = .5 + .5*Math.sin(animClock*2.9 + g.phase);
        _tmpCol.copy(_cCyan).lerp(_cAqua, p);
        _tmpCol.multiplyScalar(isNight ? 1.0 : isSunset ? .96 : .88);
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'jet') {
        const p = .5 + .5*Math.sin(animClock*4.2 + g.phase);
        _tmpCol.copy(_cAqua).lerp(_cWhite, .35 + .55*p);
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'monumentGlow') {
        const p = .5 + .5*Math.sin(animClock*2.3 + g.phase);
        if (isNight || isSunset) {
          _tmpCol.copy(_cCyan).lerp(_cGold, p);
        } else {
          _tmpCol.copy(_cAqua).lerp(_cWhite, .45 + .25*p).multiplyScalar(.85);
        }
        glowsMesh.setColorAt(i, _tmpCol);
      }
    }
    glowsMesh.instanceColor.needsUpdate = true;

    // Animate Changwon Square fountain spray plumes smoothly when intact
    let jetMoved = false;
    for (let k=0; k<fountainJets.length; k++) {
      const j = fountainJets[k];
      if (items[j.itemId].dead) continue;
      const h = j.baseH * (.68 + .36*Math.sin(animClock*3.8 + j.phase));
      _tmpMat.makeBasis(j.right, up, j.forward);
      _mRot.makeRotationX(j.tilt);
      _tmpMat.multiply(_mRot);
      _tmpScale.set(j.w, h, j.w);
      _tmpMat.scale(_tmpScale);
      const liftY = j.baseY + h*.5*Math.cos(j.tilt);
      const shiftFwd = h*.5*Math.sin(j.tilt);
      _tmpMat.setPosition(j.x + j.forward.x*shiftFwd, liftY, j.z + j.forward.z*shiftFwd);
      glowsMesh.setMatrixAt(j.idx, _tmpMat);
      jetMoved = true;
    }
    if (jetMoved) glowsMesh.instanceMatrix.needsUpdate = true;
  }

  return {
    group, items,
    hit, restore, reset, brokenCount, pick, update
  };
};

;
'use strict';
const T=THREE, $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const V=T.Vector3, pi=Math.PI, tau=pi*2, clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), lerp=(a,b,t)=>a+(b-a)*t;
function rng(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
function canvas(w,h=w){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
const X=lon=>(lon-128.6)*91000,Z=lat=>(35.2-lat)*111000;
const nav={x:-4095,z:2164,dist:627,yaw:0.64,pitch:0.64},cam={...nav};
const start={...nav},tileSize=512,tiles=new Map(),key=(i,j)=>i+j*1024;
let heights,cover,meta,roads,areas,buildings,scene,camera,renderer,fx,sun,ambient,night=false,weather='day',tags=true,shake=true,tool='smash',sfx=true;
const W=()=>innerWidth,H=()=>innerHeight,world=$('#world');
const tools=['smash','meteor','vortex','restore','quake','laser','singularity','kaiju','ufo'];
const radii={smash:24,meteor:115,vortex:165,restore:90,quake:210,laser:58,singularity:185,kaiju:68,ufo:76};
const toolColors=[0xffcf31,0xff713e,0xae79ff,0x29efac,0xff9f38,0x43f0ff,0xc86bff,0xff4d79,0x38ff8c];
const stops=[
 ['경남대학교','마산합포구',-4095,2164,'uni',627,.64],
 ['댓거리','마산합포구',-3690,2160,'shop',665,.53],
 ['월영광장','마산합포구',-3844,2143,'tree',535,-.68],
 ['창원광장','성산구',7479,-2930,'tree',960,.45],
 ['상남시장','성산구',7575,-2456,'shop',674,-.42],
 ['창원대학교','의창구',8500,-4820,'uni',885,.44],
 ['창원 NC 파크','마산회원구',-1608,-2518,'ball',933,.86],
 ['마산역','마산회원구',-2088,-4015,'train',825,.5],
 ['마산어시장','마산합포구',-2280,290,'shop',838,-.51],
 ['진해역','진해구',5473,5165,'train',792,.54],
 ['여좌천','진해구',5490,4440,'tree',740,.7],
 ['창원중앙역','의창구',9220,-4680,'train',910,-.52],
 ['용지공원','성산구',7387,-3624,'tree',1100,.4],
 ['마산대학교','마산회원구',-8720,-6770,'uni',960,.77],
 ['창원역','의창구',585,-6372,'train',940,.22],
 ['진해구청','진해구',10037,7414,'uni',850,-.6],
 ['마창대교','마산합포구',-576,4042,'bridge',1280,.02],
 ['창원축구센터','성산구',9617,-2596,'ball',730,.38]
].map(([name,gu,x,z,icon,dist,yaw])=>({name,gu,x,z,icon,dist,yaw}));
stops[16].pitch=.5;
stops[0].pitch=.64;
const districts=[['마산합포구',-6650,4620],['마산회원구',-4030,-3700],['의창구',3030,-9200],['성산구',7520,-1400],['진해구',11490,6860]];
const guTotals=[0,0,0,0,0],guBroken=[0,0,0,0,0],guRealTotals=[0,0,0,0,0],guRealBroken=[0,0,0,0,0];
let mainAtlas=null,infillReady=Promise.resolve();
window.infillReady=infillReady;
let guPolys=null,lastGu=0;
function findGu(x,z){
 if(!guPolys)guPolys=districts.map(([name])=>(PACK.district[name]||[]).map(poly=>({poly,bb:bounds(poly)})));
 for(let k=0;k<5;k++){
  const g=(lastGu+k)%5;
  for(const {poly,bb} of guPolys[g]){
   if(x>=bb.l&&x<=bb.r&&z>=bb.u&&z<=bb.v&&pointIn(x,z,poly)){lastGu=g;return g}
  }
 }
 let best=1e15,idx=0;
 for(let g=0;g<5;g++){
  const dx=districts[g][1]-x,dz=districts[g][2]-z,d=dx*dx+dz*dz;
  if(d<best){best=d;idx=g}
 }
 return idx
}
function zone(x,z){
 let best=1e15,res;
 for(const a of stops){const m=(a.x-x)**2+(a.z-z)**2;if(m<best){best=m;res=a}}
 if(best<1.7e6)return res;
 for(let [name] of districts)if(PACK.district[name].some(p=>pointIn(x,z,p)))return {name,gu:name};
 let name;best=1e15;
 for(let [n,u,v] of districts){let d=(u-x)**2+(v-z)**2;if(d<best){best=d;name=n}}
 return {name,gu:name}
}
function grid(x,z){
 const m=meta;return [clamp((x-m.x0)*m.sx,0,m.width-1.01),clamp((z-m.z0)*m.sz,0,m.height-1.01)]
}
function surface(x,z){
 const [u,v]=grid(x,z),k=(u|0)+(v|0)*meta.width,a=u%1,b=v%1,j=k+meta.width;
 return lerp(lerp(heights[k],heights[k+1],a),lerp(heights[j],heights[j+1],a),b)*.76
}
function land(x,z){let [u,v]=grid(x,z);return cover[Math.round(u)+meta.width*Math.round(v)]}
function bounds(p){
 let l=Infinity,r=-Infinity,u=Infinity,v=-Infinity;
 for(let i=0;i<p.length;i+=2){l=Math.min(l,p[i]);r=Math.max(r,p[i]);u=Math.min(u,p[i+1]);v=Math.max(v,p[i+1])}
 return {l,r,u,v,x:(l+r)*.5,z:(u+v)*.5}
}
function tile(i,j){
 const id=key(i,j);if(!tiles.has(id))tiles.set(id,{i,j,id,x:i*tileSize,z:j*tileSize,bs:[],rs:[],as:[],lod:0});
 return tiles.get(id)
}
function between(l,u,r,v,fn,build=false){
 for(let i=Math.floor(l/tileSize);i<=Math.floor(r/tileSize);i++)for(let j=Math.floor(u/tileSize);j<=Math.floor(v/tileSize);j++){
   let t=build?tile(i,j):tiles.get(key(i,j));if(t)fn(t)
 }
}
function nearby(x,z,r,fn){between(x-r,z-r,x+r,z+r,t=>{for(let b of t.bs)if(Math.abs(x-b.x)<=r&&Math.abs(z-b.z)<=r)fn(b)})}
function indexData(){
 meta.x0=X(meta.west);meta.z0=Z(meta.north);meta.sx=1/(91000*meta.dx);meta.sz=1/(111000*meta.dy);
 const orders={residential:0,industrial:0,commercial:0,wood:1,forest:1,university:2,school:2,park:3,grass:4,pitch:8,water:9,parking:7};
 areas.sort((a,b)=>(orders[a[0]]??5)-(orders[b[0]]??5));
 roads.sort((a,b)=>(roadW[a[0]]||5)-(roadW[b[0]]||5));
 for(let items of [roads,areas])for(let a of items){
  let p=a[a.length-1],bb=bounds(p);a.bb=bb;
  between(bb.l-20,bb.u-20,bb.r+20,bb.v+20,t=>(items===roads?t.rs:t.as).push(a),true);
 }
 guTotals.fill(0);guBroken.fill(0);guRealTotals.fill(0);guRealBroken.fill(0);
 guPolys=null;lastGu=0;
 buildings=buildings.filter(a=>a[3].length>=6).map(([h,type,name,poly],id)=>{
  let bb=bounds(poly),{x,z}=bb,t=tile(Math.floor(x/tileSize),Math.floor(z/tileSize));
  let rawVol=(bb.r-bb.l)*(bb.v-bb.u)*Math.max(4,h||8);
  let val=clamp(Math.round(rawVol/160*(name?1.35:1)),2,1800);
  let guIdx=findGu(x,z),sim=id>=PACK.real;
  guTotals[guIdx]++;if(!sim)guRealTotals[guIdx]++;
  let b={x,z,h,type,name,poly,id,t,dead:false,sim,val,guIdx};
  t.bs.push(b);return b
 });
}
function mergeInfill(infillList){
 if(!Array.isArray(infillList)||!infillList.length)return;
 const show=typeof showSim==='undefined'||showSim;
 const dirtyTiles=new Set();
 for(let i=0;i<infillList.length;i++){
  const a=infillList[i];
  if(!a||!a[3]||a[3].length<6)continue;
  const [h,type,name,poly]=a;
  const id=buildings.length;
  const bb=bounds(poly),{x,z}=bb,t=tile(Math.floor(x/tileSize),Math.floor(z/tileSize));
  const rawVol=(bb.r-bb.l)*(bb.v-bb.u)*Math.max(4,h||8);
  const val=clamp(Math.round(rawVol/160*(name?1.35:1)),2,1800);
  const guIdx=findGu(x,z);
  guTotals[guIdx]++;
  const b={x,z,h,type,name,poly,id,t,dead:false,sim:true,val,guIdx};
  buildings.push(b);
  if(t.original){
   t.original.push(b);
   if(show&&t.bs!==t.original)t.bs.push(b);
  }else if(!show){
   t.original=t.bs.slice();
   t.original.push(b);
  }else{
   t.bs.push(b);
  }
  if(show&&active.has(t))dirtyTiles.add(t);
 }
 for(let t of dirtyTiles)if(active.has(t)&&t.lod)loadTile(t,t.lod);
 const infoEl=$('#info');
 if(infoEl)infoEl.textContent='창원시 5개 구를 배경으로 만든 미니어처 게임입니다. 공개 지도에서 가져온 건물 '+PACK.real.toLocaleString()+'개와 빈 구역에 배치한 가상 건물 '+(buildings.length-PACK.real).toLocaleString()+'개를 사용합니다. 높이와 외관, 나무, 도로 폭, 지형은 게임에 맞게 추정하거나 단순화했습니다.';
 mapDirty=shadowDirty=true;
 if(typeof onInfillMerged==='function')onInfillMerged();
 else{
  if(typeof setCount==='function')setCount();
  if(typeof updateMapStats==='function'&&$('#map')?.open)updateMapStats();
 }
}
async function decompress(s,format){
 let buf;
 if(typeof s==='string'&&(s.startsWith('./')||s.startsWith('/')||s.startsWith('http'))){
  const res=await fetch(s);
  if(!res.ok)throw new Error('Asset load failed: '+s);
  const rawBuf=await res.arrayBuffer();
  const bytes=new Uint8Array(rawBuf);
  if(bytes.length>=2&&bytes[0]===0x1f&&bytes[1]===0x8b){
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   buf=await new Response(stream).arrayBuffer();
  }else{
   buf=rawBuf;
  }
 }else{
  const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  buf=await new Response(stream).arrayBuffer();
 }
 return format?new format(buf):JSON.parse(new TextDecoder().decode(buf))
}
function progress(p,msg){const bar=$('#load b'),txt=$('#load p');if(bar)bar.style.width=p+'%';if(txt)txt.textContent=msg}
function pointIn(x,z,p){
 let inside=false;
 for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
  let a=p[i],b=p[i+1],c=p[j],d=p[j+1];if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
 }
 return inside
}
function footprint(p){
 let best=0,a=0;
 for(let i=0;i<p.length;i+=2){let j=(i+2)%p.length,dx=p[j]-p[i],dz=p[j+1]-p[i+1];let l=dx*dx+dz*dz;if(l>best){best=l;a=Math.atan2(-dz,dx)}}
 const c=Math.cos(a),s=Math.sin(a);
 let r=[];for(let i=0;i<p.length;i+=2)r.push(p[i]*c-p[i+1]*s,p[i]*s+p[i+1]*c);
 let bb=bounds(r);return {w:bb.r-bb.l,d:bb.v-bb.u,angle:a,c,s,x:bb.x*c+bb.z*s,z:-bb.x*s+bb.z*c}
}
const loading=()=>new Promise(resolve=>setTimeout(resolve,10));
async function main(){
 try{
 progress(12,'산과 바다를 불러오는 중');
 meta=PACK.meta;
 let city,extras,done=0;
 const hasSplitInfill=!!PACK.infill;
 const steps=['지형 데이터 불러오기 완료','토지 피복 불러오기 완료','도시 지도 불러오기 완료','건물 데이터 불러오기 완료'];
 const loadAsset=(src,fmt)=>decompress(src,fmt).then(v=>{
  done++;
  progress(12+done*9,steps[done-1]||'지도 데이터를 불러오는 중');
  return v;
 });
 if(hasSplitInfill){
  [heights,cover,city,extras]=await Promise.all([
   loadAsset(PACK.dem,Int16Array),
   loadAsset(PACK.cover,Uint8Array),
   loadAsset(PACK.city),
   loadAsset(PACK.fills)
  ]);
  PACK.dem=PACK.cover=PACK.city=PACK.fills=null;
 }else{
  [heights,cover,city,extras]=await Promise.all([
   loadAsset(PACK.dem,Int16Array),
   loadAsset(PACK.cover,Uint8Array),
   loadAsset(PACK.city),
   loadAsset(PACK.extras)
  ]);
  PACK.dem=PACK.cover=PACK.city=PACK.extras=null;
 }
 ({roads,areas,buildings}=city);
 buildings=buildings.concat(extras);progress(52,'건물 '+buildings.length.toLocaleString()+'동을 배치하는 중');
 await loading();indexData();initScene();initHUD();initInput();initLabels();
 if(typeof loadSavedState==='function')loadSavedState();
 progress(80,'경남대학교로 이동 중');
 await loading();updateCamera(0);refreshTiles(true);drawMini();tick(performance.now());
 if(hasSplitInfill&&PACK.infill){
  window.infillReady=infillReady=decompress(PACK.infill).then(infillList=>{
   PACK.infill=null;
   mergeInfill(infillList);
  });
 }else{
  window.infillReady=infillReady=Promise.resolve();
 }
 requestAnimationFrame(()=>{const ld=$('#load');if(ld){ld.style.opacity=0;setTimeout(()=>ld.remove(),360)}});
 try{
  if(PACK.web&&'serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
   navigator.serviceWorker.register('./sw.js').catch(()=>{});
  }
 }catch{}
 }catch(e){console.error(e);progress(0,'지도를 열지 못했어요. Chrome 또는 Edge의 그래픽 가속을 확인해 주세요. '+e.message)}
}

;
const roadW={steps:2,footway:2.5,cycleway:2.4,path:1.9,track:3,service:4,unclassified:6,primary:16,secondary:13,tertiary:10,motorway:15,trunk:14,residential:6.3,pedestrian:5,living_street:4.8,bridge:11,rail:5,river:26,stream:7,canal:11};
const areaFill={parking:'#babfc2',grass:'#9cd668',grassland:'#a7d773',garden:'#8bca69',park:'#90d56f',forest:'#70b96a',wood:'#73bc6a',water:'#63cde3',riverbank:'#58c3da',wetland:'#82c797',university:'#d3dfa6',college:'#d9dda8',school:'#e5d3af',residential:'#dedbcb',commercial:'#e5d4c3',industrial:'#c9ced0',track:'#e48361',pitch:'#7bce74',square:'#e3d3b5',sand:'#ecd9a3',playground:'#ecb379',farmland:'#c2d472',beach:'#ffe1a4',stadium:'#b6d683',orchard:'#add369',golf_course:'#96cf6c'};
const biome={10:'#71b768',20:'#90c668',30:'#add975',40:'#cfda7e',50:'#d8d8c6',60:'#ded4b8',80:'#4bbad4',90:'#8ac999'};
const waterWay=k=>k==='river'||k==='stream'||k==='canal';
function trace(g,p,closed=false){
 g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);if(closed)g.closePath();
}
function line(g,p,width,col,dash){
 trace(g,p);g.strokeStyle=col;g.lineWidth=width;
 if(dash)g.setLineDash(dash);g.stroke();if(dash)g.setLineDash([]);
}
function pitch(g,p,bb,name){
 let {w,d,angle,x,z}=footprint(p);if(d>w){let t=w;w=d;d=t;angle+=pi/2}
 if(d<8||w/d>4)return;
 g.save();trace(g,p,true);g.clip();g.translate(x,z);g.rotate(-angle);
 let track=w>70&&d>44;
 if(track){
  g.fillStyle='#dd7652';g.fillRect(-w/2,-d/2,w,d);
  for(let i=0;i<4;i++){
   let r=i*1.45+1;g.strokeStyle='#f7be94';g.lineWidth=.34;g.beginPath();g.roundRect(-w/2+r,-d/2+r,w-2*r,d-2*r,d*.31);g.stroke();
  }
 }
 let a=w*(track?.375:.42),b=d*(track?.36:.41);
 for(let j=0;j<10;j++){g.fillStyle=j%2?'#76c861':'#6fbe5e';g.fillRect(-a+a*j*.2,-b,a*.201,b*2)}
 g.lineWidth=w>60?.65:.34;g.strokeStyle='#fffce6';g.strokeRect(-a,-b,a*2,b*2);
 g.beginPath();g.arc(0,0,b*.31,0,tau);g.moveTo(0,-b);g.lineTo(0,b);g.stroke();
 for(let s of [-1,1]){
  g.strokeRect(s*a,-b*.56,-s*a*.31,b*1.12);
  g.strokeRect(s*a,-b*.25,-s*a*.11,b*.5);
 }
 g.restore();
}
function paintRoads(g,rs,high){
 g.lineJoin='round';g.lineCap='round';
 for(let [k,p] of rs){
  let w=roadW[k]||7;
  if(waterWay(k)){line(g,p,w+6,'#a9d387');line(g,p,w,'#68c4d8')}
  else if(k==='rail'){line(g,p,w,'#a19887');line(g,p,w+.8,'#605e63',[1,1.7]);line(g,p,w-1.5,'#c2b298')}
  else if(w<4){if(high)line(g,p,w,k==='cycleway'?'#ce9175':'#f4e6cb')}
  else line(g,p,w+3.4,'#f2ebd9')
 }
 for(let [k,p] of rs){
  let w=roadW[k]||7;if(waterWay(k)||k==='rail'||w<4)continue;
  line(g,p,w+.5,w>=9?'#747e8b':'#9da5a9');
 }
 if(!high)return;
 g.lineCap='butt';
 for(let [k,p] of rs){
  let w=roadW[k]||7;if(w<8||waterWay(k))continue;
  line(g,p,.37,'#ffe08b');
  for(let i=2;i<p.length;i+=2){
   let x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z,len=Math.hypot(dx,dz);
   if(len<1)continue;
   g.save();g.translate(x,z);g.rotate(Math.atan2(dz,dx));
   for(let s of [-1,1]){
    let y=s*w*.445;line(g,[0,y,len,y],.28,'#e2e7dc');
    if(w>11)line(g,[0,s*w*.24,len,s*w*.24],.25,'#ecefe3',[3,4]);
   }
   if(len>36&&k!=='trunk'&&k!=='motorway'&&i===2){
    g.fillStyle='#f7f5e6';for(let y=-w*.4;y<w*.4;y+=1.38)g.fillRect(9,y,3.8,.71);
   }
   g.restore();
  }
 }
}
let base40,base40Ctx;
const _nrm=new V(),_treeMat=new T.Matrix4(),_treeCol=new T.Color(),_zeroMat=new T.Matrix4().makeScale(0,0,0);
const _treeAxis=new V(),_treeQuat=new T.Quaternion(),_treePos=new V(),_treeScale=new V();
let treeQueue=[];
function paint(t,hi){
 const mobile=(typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches)||Math.min(W(),H())<680;
 const n=hi?(mobile?512:1024):256;
 if(!base40){base40=canvas(40);base40Ctx=base40.getContext('2d')}
 const bg=base40Ctx,c=canvas(n),g=c.getContext('2d'),s=n/tileSize;
 for(let i=0;i<40;i++)for(let j=0;j<40;j++){
  let x=t.x+(i+.5)*12.8,z=t.z+(j+.5)*12.8;
  let cover=land(x,z);bg.fillStyle=biome[cover]||'#adce7a';bg.fillRect(i,j,1,1);
 }
 g.drawImage(base40,0,0,n,n);g.scale(s,s);g.translate(-t.x,-t.z);
 for(let [k,name,p] of t.as){
  const fill=areaFill[k];if(!fill)continue;
  trace(g,p,true);g.fillStyle=fill;g.fill();
  if(k==='water'||k==='riverbank'){g.lineWidth=2;g.strokeStyle='#b7e9ce';g.stroke()}
  if(k==='pitch'&&hi)pitch(g,p,null,name);
 }
 for(let b of t.bs){
  trace(g,b.poly,true);g.lineJoin='round';g.strokeStyle='#c9c6af';g.lineWidth=6;g.stroke();g.fillStyle='#c4bba7';g.fill();
  if(hi){g.strokeStyle='#937c693d';g.lineWidth=3;g.stroke()}
 }
 if(window.paintBallparks)window.paintBallparks(g,t);
 paintRoads(g,t.rs,hi);
 if(hi){
  for(let [k,p] of t.rs)if(k==='bridge')line(g,p,10,'#8e98a1');
 }
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 return tex
}
function makeGround(t,hi){
 let n=hi?40:20,size=tileSize,geo=new T.PlaneGeometry(size,size,n,n);
 geo.rotateX(-pi/2);geo.translate(t.x+size/2,0,t.z+size/2);
 let pos=geo.attributes.position,normal=geo.attributes.normal,minY=Infinity,maxY=-Infinity;
 for(let i=0;i<pos.count;i++){
  let x=pos.getX(i),z=pos.getZ(i),y=surface(x,z);
  if(y<minY)minY=y;if(y>maxY)maxY=y;
  pos.setY(i,y);_nrm.set(surface(x-8,z)-surface(x+8,z),16,surface(x,z-8)-surface(x,z+8)).normalize();normal.setXYZ(i,_nrm.x,_nrm.y,_nrm.z)
 }
 if(hi){
  const s=n+1;
  const snap=(k,a,b)=>{
   pos.setY(k,.5*(pos.getY(a)+pos.getY(b)));
   _nrm.set(normal.getX(a)+normal.getX(b),normal.getY(a)+normal.getY(b),normal.getZ(a)+normal.getZ(b)).normalize();
   normal.setXYZ(k,_nrm.x,_nrm.y,_nrm.z);
  };
  for(let ix=1;ix<n;ix+=2){
   snap(ix,ix-1,ix+1);
   snap(n*s+ix,n*s+ix-1,n*s+ix+1);
  }
  for(let iz=1;iz<n;iz+=2){
   snap(iz*s,(iz-1)*s,(iz+1)*s);
   snap(iz*s+n,(iz-1)*s+n,(iz+1)*s+n);
  }
 }
 t.minY=minY;t.maxY=maxY;
 let m=new T.MeshLambertMaterial({map:paint(t,hi)});
 let ground=new T.Mesh(geo,m);ground.receiveShadow=true;ground.userData.terrain=true;t.group.add(ground);t.ground=ground;
}
let canopyGeo,trunkGeo,leafMat,seaMat;
function forest(t,hi){
 if(!canopyGeo){canopyGeo=new T.DodecahedronGeometry(1,0);trunkGeo=new T.CylinderGeometry(.18,.31,1,5);leafMat=new T.MeshLambertMaterial({flatShading:true})}
 let rand=rng(t.id*87341),trees=[];
 const allowed=(x,z)=>!t.bs.some(b=>Math.abs(x-b.x)<b.radius+2&&Math.abs(z-b.z)<b.radius+2&&pointIn(x,z,b.poly));
 const clear=(x,z)=>!t.as.some(a=>['water','pitch','parking','track','playground','square'].includes(a[0])&&x>=a.bb.l&&x<=a.bb.r&&z>=a.bb.u&&z<=a.bb.v&&pointIn(x,z,a[2]));
 const onRoad=(x,z,r)=>t.rs.some(a=>{
  let w=(roadW[a[0]]||7)*.5+Math.min(2.3,r*.4),{l,u,v,r:right}=a.bb;
  if(x<l-w||z<u-w||x>right+w||z>v+w)return false;
  let p=a[1];for(let i=2;i<p.length;i+=2){
   let dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],f=clamp(((x-p[i-2])*dx+(z-p[i-1])*dz)/(dx*dx+dz*dz||1),0,1);
   if((x-p[i-2]-dx*f)**2+(z-p[i-1]-dz*f)**2<w*w)return true
  }
  return false
 });
 const inside=(x,z)=>x>=t.x&&x<t.x+tileSize&&z>=t.z&&z<t.z+tileSize;
 const add=(x,z,r,isPark=false)=>{
  if(!inside(x,z)||!clear(x,z)||!allowed(x,z)||onRoad(x,z,r))return;
  if((x+1600)**2+(z+2492)**2<10816||(x+1722)**2+(z+2301)**2<6400)return;
  if(x>-4450&&x<-3900&&z>1600&&z<2480)r=Math.min(r,4.7);
  let y=surface(x,z);if(y<.4)return;
  let col=(isPark?[0x95d651,0x61bb60,0x86ce43,0x5eb66a,0xa1ce46,0x66bb4c]:[0x4da25d,0x68b846,0x469454,0x72b747,0x88c651])[Math.floor(rand()*(isPark?6:5))];
  if(Math.abs(x-5450)<85&&z>3960&&z<5550&&rand()<.81)col=rand()<.6?0xffa9bf:0xffc9d3;
  trees.push([x,y,z,r,col,rand()])
 };
 if(hi)for(let [k,p] of t.rs){
  let w=roadW[k]||6;if(w<5||w>17||k==='bridge'||waterWay(k)||k==='motorway'||k==='trunk')continue;
  for(let i=2;i<p.length;i+=2){
   let dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],len=Math.hypot(dx,dz);if(len<14)continue;
   for(let f=7;f<len-4;f+=14+rand()*7){
    let off=(w*.5+1.8)*(rand()<.5?1:-1);add(p[i-2]+(f*dx-off*dz)/len,p[i-1]+(f*dz+off*dx)/len,1.65+rand()*1.65,true);
   }
  }
 }
 let step=hi?10:23;
 for(let u=0;u<tileSize;u+=step)for(let v=0;v<tileSize;v+=step){
  let x=t.x+u+rand()*step,z=t.z+v+rand()*step,k=land(x,z);
  if(k===10&&rand()<.88)add(x,z,(hi?4:8)+rand()*4.7);
  else if(hi&&(k===20||k===30)&&rand()<.17)add(x,z,2.4+rand()*2,true)
 }
 if(hi)for(let a of t.as)if(['park','university','school','garden','grass'].includes(a[0])){
  let {l,u,r,v}=a.bb;
  for(let x=Math.max(l,t.x);x<Math.min(r,t.x+tileSize);x+=11)for(let z=Math.max(u,t.z);z<Math.min(v,t.z+tileSize);z+=11){
   let q=x+rand()*10,w=z+rand()*10;
   if(rand()<(a[0]==='university'||a[0]==='school'?.22:.48)&&pointIn(q,w,a[2]))add(q,w,2.1+rand()*2.4,true)
  }
 }
 t.caps=t.trunks=t.treeData=null;
 if(!trees.length)return;
 let caps=new T.InstancedMesh(canopyGeo,leafMat,trees.length),trunks=hi?new T.InstancedMesh(trunkGeo,leafMat,trees.length):null;
 const treeData=new Array(trees.length);
 trees.forEach(([x,y,z,r,col,f],i)=>{
  let h=r*(1+f*.63);
  treeData[i]={x,y,z,r,h,col,dead:false,falling:false};
  _treeMat.makeScale(r,h,r);_treeMat.setPosition(x,y+h+(hi?r*.65:0),z);caps.setMatrixAt(i,_treeMat);caps.setColorAt(i,_treeCol.set(col));
  if(hi){_treeMat.makeScale(r*.37,h+2.5,r*.37);_treeMat.setPosition(x,y+h*.4,z);trunks.setMatrixAt(i,_treeMat);trunks.setColorAt(i,_treeCol.set(0x927352))}
 });
 caps.castShadow=hi;caps.receiveShadow=hi;t.group.add(caps);if(trunks)t.group.add(trunks);
 t.caps=caps;t.trunks=trunks;t.treeData=treeData;t.treeHi=hi;
}
function destroyTreesInRadius(x,z,r,tool='smash',baseDelay=0){
 if(!r||r<=0)return 0;
 const r2=r*r,invR=1/Math.max(1,r);let total=0;
 between(x-r,z-r,x+r,z+r,t=>{
  if(!t.caps||!t.treeData)return;
  const list=t.treeData;
  for(let i=0;i<list.length;i++){
   const tr=list[i];if(tr.dead||tr.falling)continue;
   const dx=tr.x-x,dz=tr.z-z,d2=dx*dx+dz*dz;
   if(d2<=r2){
    const d=Math.sqrt(d2),u=clamp(d*invR,0,1);
    let delay;
    if(tool==='quake')delay=.08+1.15*u+Math.random()*.08;
    else if(tool==='meteor')delay=.48+.26*u+Math.random()*.05;
    else if(tool==='vortex')delay=.12+.72*u+Math.random()*.06;
    else if(tool==='singularity')delay=.25+1.30*u+Math.random()*.06;
    else if(tool==='laser')delay=.04+.14*u;
    else delay=.02+.16*u;
    let nx,nz;
    if(d>.001){nx=dx/d;nz=dz/d}
    else{const a=(i*2.399)%tau;nx=Math.cos(a);nz=Math.sin(a)}
    tr.falling=true;
    treeQueue.push({t,idx:i,tr,delay:baseDelay+delay,fallT:0,ox:x,oz:z,dx,dz,nx,nz});
    total++;
   }
  }
 });
 return total;
}
function advanceTrees(dt){
 if(!treeQueue.length||dt<=0)return;
 const dirtyTiles=new Set();
 let n=0,debrisCount=0;
 for(let i=0;i<treeQueue.length;i++){
  const item=treeQueue[i],{t,idx,tr}=item;
  if(!t.caps||!t.treeData||t.treeData[idx]!==tr||tr.dead||!tr.falling)continue;
  if(item.delay>0){
   item.delay-=dt;
   treeQueue[n++]=item;
   continue;
  }
  item.fallT+=dt/.20;
  const caps=t.caps,trunks=t.trunks,hi=t.treeHi;
  if(item.fallT<1){
   const theta=item.fallT*item.fallT*1.0123;
   const sinT=Math.sin(theta),cosT=Math.cos(theta);
   _treeAxis.set(item.nz,0,-item.nx);
   _treeQuat.setFromAxisAngle(_treeAxis,theta);
   const capOff=tr.h+(hi?tr.r*.65:0);
   _treePos.set(tr.x+item.nx*sinT*capOff,tr.y+cosT*capOff,tr.z+item.nz*sinT*capOff);
   _treeScale.set(tr.r,tr.h,tr.r);
   _treeMat.compose(_treePos,_treeQuat,_treeScale);
   caps.setMatrixAt(idx,_treeMat);
   if(trunks){
    const trkOff=tr.h*.4;
    _treePos.set(tr.x+item.nx*sinT*trkOff,tr.y+cosT*trkOff,tr.z+item.nz*sinT*trkOff);
    _treeScale.set(tr.r*.37,tr.h+2.5,tr.r*.37);
    _treeMat.compose(_treePos,_treeQuat,_treeScale);
    trunks.setMatrixAt(idx,_treeMat);
   }
   dirtyTiles.add(t);
   treeQueue[n++]=item;
  }else{
   tr.dead=true;tr.falling=false;
   caps.setMatrixAt(idx,_zeroMat);
   if(trunks)trunks.setMatrixAt(idx,_zeroMat);
   dirtyTiles.add(t);
   if(fx&&fx.spawnTreeDebris&&(debrisCount<10||(debrisCount<18&&Math.random()<.35))){
    fx.spawnTreeDebris(tr.x,tr.y+tr.h,tr.z,tr.col,item.ox,item.oz);
    debrisCount++;
   }
  }
 }
 treeQueue.length=n;
 if(dirtyTiles.size){
  for(const t of dirtyTiles){
   if(t.caps)t.caps.instanceMatrix.needsUpdate=true;
   if(t.trunks)t.trunks.instanceMatrix.needsUpdate=true;
  }
  shadowDirty=true;
 }
}
function restoreTreesInRadius(x,z,r){
 if(!r||r<=0)return 0;
 const r2=r*r;let total=0;
 if(treeQueue.length){
  let n=0;
  for(let i=0;i<treeQueue.length;i++){
   const item=treeQueue[i],tr=item.tr;
   if((tr.x-x)**2+(tr.z-z)**2<=r2){tr.falling=false;continue}
   treeQueue[n++]=item;
  }
  treeQueue.length=n;
 }
 between(x-r,z-r,x+r,z+r,t=>{
  if(!t.caps||!t.treeData)return;
  let dirty=false,list=t.treeData,caps=t.caps,trunks=t.trunks,hi=t.treeHi;
  for(let i=0;i<list.length;i++){
   const tr=list[i];if(!tr.dead&&!tr.falling)continue;
   const dx=tr.x-x,dz=tr.z-z;
   if(dx*dx+dz*dz<=r2){
    tr.dead=false;tr.falling=false;
    _treeMat.makeScale(tr.r,tr.h,tr.r);_treeMat.setPosition(tr.x,tr.y+tr.h+(hi?tr.r*.65:0),tr.z);
    caps.setMatrixAt(i,_treeMat);
    if(trunks){_treeMat.makeScale(tr.r*.37,tr.h+2.5,tr.r*.37);_treeMat.setPosition(tr.x,tr.y+tr.h*.4,tr.z);trunks.setMatrixAt(i,_treeMat)}
    dirty=true;total++;
   }
  }
  if(dirty){
   caps.instanceMatrix.needsUpdate=true;
   if(trunks)trunks.instanceMatrix.needsUpdate=true;
   shadowDirty=true;
  }
 });
 return total;
}
function resetAllTrees(){
 treeQueue.length=0;
 for(let t of active){
  if(!t.caps||!t.treeData)continue;
  let dirty=false,list=t.treeData,caps=t.caps,trunks=t.trunks,hi=t.treeHi;
  for(let i=0;i<list.length;i++){
   const tr=list[i];if(!tr.dead&&!tr.falling)continue;
   tr.dead=false;tr.falling=false;
   _treeMat.makeScale(tr.r,tr.h,tr.r);_treeMat.setPosition(tr.x,tr.y+tr.h+(hi?tr.r*.65:0),tr.z);
   caps.setMatrixAt(i,_treeMat);
   if(trunks){_treeMat.makeScale(tr.r*.37,tr.h+2.5,tr.r*.37);_treeMat.setPosition(tr.x,tr.y+tr.h*.4,tr.z);trunks.setMatrixAt(i,_treeMat)}
   dirty=true;
  }
  if(dirty){
   caps.instanceMatrix.needsUpdate=true;
   if(trunks)trunks.instanceMatrix.needsUpdate=true;
   shadowDirty=true;
  }
 }
}
const waterTime={value:0};
const seaUniforms={
 uSeaDeep:{value:new T.Color(0x1a7fa6)},
 uSeaShallow:{value:new T.Color(0x4bcbe0)},
 uSeaHorizon:{value:new T.Color(0xb6e2f0)},
 uSeaGlint:{value:new T.Color(0xfff5d6)},
 uSunDir:{value:new V(-1410,2180,910).normalize()}
};
function makeSea(){
 const geo=new T.PlaneGeometry(75000,64000);geo.rotateX(-pi/2);
 const mat=seaMat=new T.MeshLambertMaterial({color:0xffffff});let sea=new T.Mesh(geo,mat);sea.position.y=0;sea.receiveShadow=true;
 mat.onBeforeCompile=sh=>{
  sh.uniforms.waterTime=waterTime;
  sh.uniforms.uSeaDeep=seaUniforms.uSeaDeep;
  sh.uniforms.uSeaShallow=seaUniforms.uSeaShallow;
  sh.uniforms.uSeaHorizon=seaUniforms.uSeaHorizon;
  sh.uniforms.uSeaGlint=seaUniforms.uSeaGlint;
  sh.uniforms.uSunDir=seaUniforms.uSunDir;
  sh.vertexShader='varying vec3 seaPos;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nseaPos=(modelMatrix*vec4(transformed,1.0)).xyz;');
  const seaHelpers=[
   'varying vec3 seaPos;',
   'uniform float waterTime;',
   'uniform vec3 uSeaDeep,uSeaShallow,uSeaHorizon,uSeaGlint,uSunDir;',
   'float seaHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
   'float seaNoise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.0-2.0*f);return mix(mix(seaHash(i),seaHash(i+vec2(1.0,0.0)),u.x),mix(seaHash(i+vec2(0.0,1.0)),seaHash(i+vec2(1.0,1.0)),u.x),u.y);}'
  ].join('\n');
  const seaColorChunk=[
   '#include <color_fragment>',
   'vec2 seaP=seaPos.xz;',
   'float seaFw=max(fwidth(seaP.x),fwidth(seaP.y));',
   'float seaDetail=1.0-smoothstep(0.6,4.5,seaFw);',
   'float seaMed=1.0-smoothstep(2.2,13.0,seaFw);',
   'float seaT=waterTime;',
   'float seaDepth=seaNoise(seaP*0.0017+vec2(seaT*0.006,-seaT*0.004))*0.65+seaNoise(seaP*0.0042-vec2(seaT*0.008,seaT*0.005))*0.35;',
   'float seaN1=seaNoise(seaP*0.011+vec2(seaT*0.14,seaT*0.09));',
   'vec2 seaRot=mat2(0.8,-0.6,0.6,0.8)*seaP;',
   'float seaN2=seaNoise(seaRot*0.024+vec2(-seaT*0.18,seaT*0.15)+seaN1*1.15);',
   'float seaN3=seaNoise(seaP*0.052+vec2(seaT*0.24,-seaT*0.19)+seaN2*0.85);',
   'vec2 seaW=seaP+vec2(seaN1-0.5,seaN2-0.5)*46.0;',
   'float seaSwell1=sin(dot(seaW,vec2(0.042,0.026))+seaT*0.48);',
   'float seaSwell2=sin(dot(seaW,vec2(-0.036,0.051))-seaT*0.37);',
   'float seaWave=(seaSwell1*0.18+seaSwell2*0.15+(seaN1-0.5)*0.68)*seaMed+(seaN2-0.5)*0.52*seaDetail+(seaN3-0.5)*0.24*seaDetail;',
   'float seaNx=(cos(dot(seaW,vec2(0.042,0.026))+seaT*0.48)*0.042-cos(dot(seaW,vec2(-0.036,0.051))-seaT*0.37)*0.036)*seaMed*0.9+(seaN2-seaN1)*0.22*seaDetail;',
   'float seaNz=(cos(dot(seaW,vec2(0.042,0.026))+seaT*0.48)*0.026+cos(dot(seaW,vec2(-0.036,0.051))-seaT*0.37)*0.051)*seaMed*0.9+(seaN3-seaN2)*0.22*seaDetail;',
   'vec3 seaNorm=normalize(vec3(-seaNx,1.0,-seaNz));',
   'vec3 seaView=normalize(cameraPosition-seaPos);',
   'float seaNdv=clamp(dot(seaNorm,seaView),0.0,1.0);',
   'float seaFres=pow(max(1.0-seaNdv,0.0001),3.1);',
   'float seaCrest=smoothstep(0.36,0.88,seaWave*0.62+0.44)*seaMed;',
   'vec3 seaBase=mix(uSeaDeep,uSeaShallow,clamp(seaDepth*0.76+seaWave*0.16+0.14,0.0,1.0));',
   'seaBase=mix(seaBase,uSeaShallow*1.16+vec3(0.06,0.08,0.09),seaCrest*0.26);',
   'float seaFoam=smoothstep(0.68,0.92,seaN2*0.65+seaN3*0.25+0.20)*seaDetail;',
   'seaBase=mix(seaBase,mix(uSeaShallow,vec3(0.95,0.98,1.0),0.72),seaFoam*0.18);',
   'seaBase=mix(seaBase,uSeaHorizon,seaFres*0.34);',
   'diffuseColor.rgb=seaBase;',
   'vec3 seaSun=normalize(uSunDir);',
   'vec3 seaHalf=normalize(seaSun+seaView);',
   'float seaNdh=max(dot(seaNorm,seaHalf),0.0);',
   'float seaSpec=(pow(max(seaNdh,0.0001),26.0)*0.22+pow(max(seaNdh,0.0001),108.0)*(0.42+0.36*seaDetail))*smoothstep(0.04,0.22,seaSun.y);',
   'vec3 seaEmissive=uSeaGlint*seaSpec*(0.45+0.55*seaMed)+uSeaHorizon*seaFres*0.14;'
  ].join('\n');
  sh.fragmentShader=seaHelpers+'\n'+sh.fragmentShader
   .replace('#include <color_fragment>',seaColorChunk)
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=seaEmissive;');
 };
 scene.add(sea);
}

;
const wallColors=[0xffe5bc,0xfaf5e8,0xddded6,0xfff1d9,0xffcfaa,0xf9ece1,0xfffcde,0xede4cb,0xe4c4ad,0xffdfb9];
const roofColors=[0x73c7ae,0xc4d4db,0xc56c51,0x61afaa,0x98b4cb,0xe5e2d6,0x6d9ec7,0xeea66b,0xd6ddd4,0x88c8b5];
const uniColors=[0xe09b77,0xf2af82,0xd97d5c,0xe5b893,0xf0c199];
const roofContrast=0xf8efd8;
const windowNight={value:0};
let facadeMat;
function shopSigns(){
 const labels=['카페','분식','약국','편의점','베이커리','커피','식당','서점','문구','치킨','꽃집','노래방','국수','디저트','사진관','경남대학교'];
 const signs=canvas(512,2048),g=signs.getContext('2d');
 for(let i=0;i<16;i++){
  g.fillStyle=['#176c60','#e35133','#13925c','#2956bf','#875544','#714137','#df7540','#274554','#146bbb','#e85226','#ce5079','#503ea6','#b95830','#d55c7d','#485474','#385682'][i];
  g.fillRect(0,i*128,512,128);g.fillStyle='#fff9e7';g.font='900 85px Pretendard, Malgun Gothic, sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText(labels[i].split('').join(' '),256,i*128+66,465);
 }
 const tx=new T.CanvasTexture(signs);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=4;return tx
}
function makeFacade(){
 const signs=shopSigns();
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.FrontSide});
 mat.onBeforeCompile=s=>{
  s.uniforms.windowNight=windowNight;s.uniforms.signs={value:signs};
  s.vertexShader='attribute vec3 facade; varying vec3 fUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfUV=facade;');
  s.fragmentShader='varying vec3 fUV;uniform float windowNight;uniform sampler2D signs;\n'+s.fragmentShader.replace('#include <color_fragment>',[
  '#include <color_fragment>',
  'vec2 tile=floor(fUV.xy);vec2 u=fract(fUV.xy); float mode=fUV.z;',
  'float pixel=max(fwidth(fUV.x),fwidth(fUV.y));float lod=1.-smoothstep(.37,1.05,pixel);',
  'float winLight=0.;vec3 winColor=vec3(1.,.64,.22);',
  'if(mode>0.5 && mode<5.5){',
  'float a=fract(sin(dot(mod(tile,vec2(40.)),vec2(40.321,18.545)))*513.7);',
  'float b=fract(sin(dot(mod(tile,vec2(40.)),vec2(17.131,63.719)))*291.3);',
  'vec2 width=mode<1.5?vec2(.31,.295):(mode<2.5?vec2(.42,.30):(mode<3.5?vec2(.462,.436):vec2(.374,.35)));',
  'vec2 border=abs(u-vec2(.5,.503))-width; float frame=max(border.x,border.y);',
  'vec3 pane=mix(vec3(.054,.142,.187),vec3(.254,.47,.61),a*.65+u.y*.35);',
  'if(mode>2.5&&mode<3.5)pane+=vec3(.04,.075,.10);',
  'if(mode>3.5&&mode<4.5)pane*=.77;',
  'float aa=min(.11,pixel*.53+.005);',
  'float mask=1.-smoothstep(-aa,aa,frame);',
  'if(mode<2.5||mode>3.5)pane+=.19*(1.-smoothstep(.015,.025+aa,abs(u.x-.5)))*(1.-smoothstep(.09,.25,pixel));',
  'float shade=mix(1.,.8,smoothstep(.84,1.,u.y));',
  'vec3 baseWall=diffuseColor.rgb*shade;',
  'if(mode>1.5&&mode<2.5)baseWall=mix(baseWall,vec3(.9,.96,.99),1.-smoothstep(.005,.064,abs(u.y-.12)));',
  'diffuseColor.rgb=mix(baseWall,mix(baseWall,pane,mask),lod);',
  'diffuseColor.rgb=mix(diffuseColor.rgb,mix(baseWall,pane,.45),1.-lod);',
  'float office=(mode>2.5&&mode<3.5)?.18:0.;',
  'winColor=b<(.54-office)?vec3(1.,.66,.24):(b<(.84-office*.5)?vec3(.94,.97,1.):vec3(.58,.88,1.));',
  'winLight=(a>.48?(.72+.38*a):0.)*mask*windowNight;',
  '}else if(mode>9.5){',
  'diffuseColor.rgb=texture2D(signs,vec2(fUV.x,1.-(mode-10.+1.-fUV.y)/16.)).rgb;winColor=diffuseColor.rgb*1.12;winLight=windowNight*.64;',
  '}else if(mode>5.5){',
  'float line=min(min(u.x,1.-u.x),min(u.y,1.-u.y));diffuseColor.rgb*=.9+smoothstep(.0,.04,line)*.1;',
  '}'
  ].join('\n')).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=winColor*winLight;');
 };
 return mat;
}
function styleBuilding(b){
 if(b.prepared)return b;
 let p=b.poly,box=footprint(p),rand=rng((b.x*143723+b.z*19201)|0),pick=a=>a[Math.floor(rand()*a.length)];
 let a=0,pts=[],gy=0,ymin=1e5,ymax=-1e5;
 for(let i=0;i<p.length;i+=2){let j=(i+2)%p.length;a+=p[i]*p[j+1]-p[i+1]*p[j]}
 if(a<0){
  for(let i=0,j=p.length-2;i<j;i+=2,j-=2){
   let tx=p[i],tz=p[i+1];p[i]=p[j];p[i+1]=p[j+1];p[j]=tx;p[j+1]=tz;
  }
  a=-a;
 }
 for(let i=0;i<p.length;i+=2){pts.push(new T.Vector2(p[i],p[i+1]));let alt=surface(p[i],p[i+1]);gy+=alt;ymin=Math.min(alt,ymin);ymax=Math.max(alt,ymax)}
 a/=2;
 let y=gy/pts.length,uni=b.type==='university'||b.type==='dormitory'||b.type==='school',apt=b.type==='apartments',industrial=['industrial','warehouse','factory','farm'].includes(b.type);
 let store=['commercial','retail','hotel','office'].includes(b.type);
 let campus=uni&&b.x>-4420&&b.x<-3950&&b.z>1620&&b.z<2460;
 let floors=uni?4+Math.floor(rand()*3):apt?12+Math.floor(rand()*11):industrial?2+Math.floor(rand()*2):store?3+Math.floor(rand()*5):
 a<95?1+Math.round(rand()*2):a<270?2+Math.floor(rand()*3):a<600?3+Math.floor(rand()*4):a>3600?3:4+Math.floor(rand()*4);
 let height=b.h||floors*(industrial?5:uni?4:3.75);
 if(b.type==='stadium')height=b.name==='창원 NC 파크'?17:12;
 if(campus){height=({'본관':21,'중앙도서관':24,'고운관(인문관)':28,'제1공학관':27,'디자인관':22,'한마미래관':25,'제1한마생활관':31,'제2한마생활관':34})[b.name]||height}
 let color=uni?pick(uniColors):apt?pick([0xfffbef,0xfaf4e8,0xe7ecf0]):industrial?0xe9edea:pick(wallColors);
 let roof=uni?pick([0xa5c0c3,0xc2c7c9,0xc7c6bc,0xaeb7ba]):apt?0xbfced3:industrial?pick([0x67a2c9,0xa3c1cc,0x659acc,0xb5c8ce]):pick(roofColors);
 let mode=uni?4:apt?2:store&&rand()<.55?3:1;
 if(b.type==='stadium'){color=0xe5e8e2;roof=b.name==='창원 NC 파크'?0xb2c8dd:0xb9cbd2;mode=3}
 if(campus&&b.name==='본관'){color=0xe4daca;roof=0xb7bec1;mode=1}
 Object.assign(b,{prepared:true,w:box.w,d:box.d,angle:box.angle,radius:.5*Math.hypot(box.w,box.d),y:Math.max(0,y),h:clamp(height,3.6,230),color,roof,
  low:ymin-2,high:ymax,tri:T.ShapeUtils.triangulateShape(pts,[]),floors:Math.max(1,Math.round(height/(uni?4:industrial?6:3.45))),mode,industrial,uni,apt,store,campus});
 return b
}
class Batch{
 constructor(){this.pos=[];this.cl=[];this.uv=[];this.ids=[];this.color=new T.Color()}
 tri(x,y,z,a,b,c,q,r,s,col,mode=0,u=0,v=0,i=0,j=0,m=0,n=0){
  this.pos.push(x,y,z,a,b,c,q,r,s);
  let color=this.color.setHex(col);
  for(let k=0;k<3;k++)this.cl.push(color.r,color.g,color.b);
  this.uv.push(u,v,mode,i,j,mode,m,n,mode);
 }
 face(x,z,a,c,y,b,col,mode=0,w=1,h=1,f=0){
  this.tri(x,y,z,x,b,z,a,y,c,col,mode,w,f,w,h,0,f);
  this.tri(a,y,c,x,b,z,a,b,c,col,mode,0,f,w,h,0,h);
 }
 box(x,y,z,w,h,d,angle,col,roof=col){
  const c=Math.cos(angle),s=Math.sin(angle),a=c*w*.5,b=-s*w*.5,e=s*d*.5,f=c*d*.5;
  let coordinates=[x-a-e,z-b-f,x+a-e,z+b-f,x+a+e,z+b+f,x-a+e,z-b+f];
  for(let i=0;i<8;i+=2){let j=(i+2)%8;this.face(coordinates[i],coordinates[i+1],coordinates[j],coordinates[j+1],y,y+h,col)}
  this.top(coordinates,[[0,1,2],[0,2,3]],y+h,roof);
 }
 top(p,tris,y,col,mode=0){
  for(let [a,b,c] of tris){
   a*=2;b*=2;c*=2;
   if((p[b]-p[a])*(p[c+1]-p[a+1])-(p[b+1]-p[a+1])*(p[c]-p[a])<0){let t=b;b=c;c=t}
   this.tri(p[a],y,p[a+1],p[c],y,p[c+1],p[b],y,p[b+1],col,mode,p[a]/5,p[a+1]/5,p[c]/5,p[c+1]/5,p[b]/5,p[b+1]/5)
  }
 }
 build(b,hi){
  let p=b.poly,y=b.y+b.h,rand=rng(b.id*39603+1678);
  let long=Math.max(b.d,b.w),short=Math.min(b.d,b.w),trim=b.apt?0x87a8be:b.uni?0xffecd1:0xfbf5e9;
  for(let i=0;i<p.length;i+=2){
   let j=(i+2)%p.length,x=p[i],z=p[i+1],u=p[j],v=p[j+1],w=Math.hypot(u-x,v-z);
   let count=Math.max(1,Math.round(w/(b.apt?4.4:b.uni?3.5:3.8)));
   let t=b.low,base=b.y+.55;
   let faceMode=w<1.9||b.industrial&&w<8||b.apt&&w<8?0:b.mode;
   if(hi&&b.w>5){
    this.face(x,z,u,v,t,base,b.uni?0x9f8c81:0x98a2a7);
    this.face(x,z,u,v,base,y-.48,b.color,faceMode,count,b.floors);
    this.face(x,z,u,v,y-.48,y+.22,trim);
    if(b.store&&w>7&&b.h>7){
     let ax=(u-x)/w,az=(v-z)/w,tx=(x+u)/2,tz=(v+z)/2;
     if(pointIn(tx+az*.3,tz-ax*.3,p)){ax=-ax;az=-az}
     let l=Math.min(w*.42,5.5);
     tx+=az*.45;tz-=ax*.45;
     this.face(tx-ax*l,tz-az*l,tx+ax*l,tz+az*l,base+2.6,base+4.65,0xffffff,10+(b.id+i)%15);
     this.box(tx,base+2.3,tz,l*2+.1,.3,1.5,-Math.atan2(az,ax),0xece3c7)
    }
   }else this.face(x,z,u,v,t,y,b.color,faceMode,count,b.floors,-(base-t)/3.5);
  }
  this.top(p,b.tri,y+.018,b.roof,hi?6:0);
  if(!hi||short<5)return;
  const roofBox=(x,z,w,d,h,col,top)=>{
   let a=b.angle,c=Math.cos(a),s=Math.sin(a);
   for(let f of [-.48,.48])for(let l of [-.48,.48]){
    if(!pointIn(x+c*w*f+s*d*l,z-s*w*f+c*d*l,p))return
   }
   this.box(x,y,z,w,h,d,a,col,top)
  };
  if(long>11&&b.type!=='stadium'&&!(b.campus&&b.name==='본관')){
   const k=b.apt||b.uni?1.4:.85;
   let times=Math.min(8,Math.max(1,Math.floor(long/20)));
   for(let i=0;i<times;i++){
    let a=b.angle,f=(i+.5)/times-.5,offx=b.w*f,offz=b.d*(rand()-.5)*.34;
    let x=b.x+Math.cos(a)*offx+Math.sin(a)*offz,z=b.z-Math.sin(a)*offx+Math.cos(a)*offz;
    let w=(2.1+rand()*2.6)*k,d=(2+rand()*2)*k;
    roofBox(x,z,w,d,(1.2+rand()*1.65)*k,0xe9e3d7,b.uni?0x748fa4:0xfcf5dd);
    if(long>26)roofBox(x-1,z+4,w*.7,d*.45,.83,0x566c7c,0x8a9da6)
   }
  }
  if(b.campus&&b.name==='본관'){
   const a=-1.709,at=(r,f)=>[-4142.25+f*.9905-r*.1378,2128.65+f*.1378+r*.9905];
   const block=(r,f,level,w,h,d,shade,top=shade)=>{
    let [x,z]=at(r,f);this.box(x,b.y+level,z,w,h,d,a,shade,top)
   };
   block(0,-12,21,25,2.4,8,0xd6d0bd,0xb3b9b2);
   for(let i=0;i<10;i++)block(0,12.45-i*.72,-5,27,5.38+i*.36,.77,0xbdb4a5,0xeae4d9);
   block(0,2.7,-4,30.8,7.65,5.95,0xe6dac4);
   block(0,2.7,16,31,2,6.5,0xeee1cb);
   block(0,2.7,18,31.7,.6,6.8,0xf5eee2);
   for(let i=-2.5;i<3;i++){
    const o=i*5.02;
    block(o,4.45,3.5,2.3,.8,2.3,0xdbcebd);
    block(o,4.45,4.3,1.64,11.2,1.64,0xfff4df);
    block(o,4.45,15.45,2.1,.55,2.1,0xffefdd);
   }
   let [x1,z1]=at(-6,6.05),[x2,z2]=at(6,6.05);
   this.face(x1,z1,x2,z2,b.y+16,b.y+18,0xffffff,25);
   for(let i=-1;i<=1;i++){
    block(i*6,-2,21,.21,6.4,.21,0x576d7b);block(i*6+1.3,-2,25.5,2.6,1.67,.1,i?0x3067a5:0xfff8f0);
   }
  }
 }
 wreck(b){
  let rand=rng(b.id*23);this.top(b.poly,b.tri,b.y+.15,0x98897c);let n=Math.min(30,Math.round(b.w*b.d/28)+4);
  for(let i=0;i<n;i++){
   let w=.6+rand()*3,x=b.x+(rand()-.5)*b.radius*1.8,z=b.z+(rand()-.5)*b.radius*1.8;
   if(!pointIn(x,z,b.poly))continue;
   this.box(x,Math.max(b.y,surface(x,z)),z,w,rand()*1.7+.4,w*(.6+rand()),rand()*tau,rand()<.5?b.color:b.roof)
  }
 }
 mesh(){
  let geo=new T.BufferGeometry();
  for(let [k,a] of [['position',this.pos],['color',this.cl],['facade',this.uv]])geo.setAttribute(k,new T.Float32BufferAttribute(a,3));
  geo.computeVertexNormals();geo.computeBoundingSphere();
  let n=this.pos.length/3,idx=n>65535?new Uint32Array(n):new Uint16Array(n);
  for(let i=0;i<n;i++)idx[i]=i;
  geo.setIndex(new T.BufferAttribute(idx,1));
  let mesh=new T.Mesh(geo,facadeMat);return mesh;
 }
}
function makeBlocks(t,hi){
 if(!facadeMat)facadeMat=makeFacade();
 if(!t.bs.length)return;
 let batch=new Batch();
 for(let b of t.bs){
  styleBuilding(b);b.first=batch.pos.length/3;
  batch.build(b,hi);b.end=batch.pos.length/3;
 }
 let m=batch.mesh();m.castShadow=hi;m.receiveShadow=hi;m.userData.tile=t;t.group.add(m);t.blocks=m;
 for(let b of t.bs)if(b.dead)m.geometry.index.array.fill(0,b.first,b.end);
 if(t.bs.some(b=>b.dead))debrisDirty.add(t);
}
function updateWreckage(t){
 if(t.wreck){t.wreck.geometry.dispose();t.group.remove(t.wreck);t.wreck=null}
 if(!t.blocks||!t.bs.some(b=>b.dead))return;
 let batch=new Batch();
 for(let b of t.bs)if(b.dead)batch.wreck(b);
 let m=batch.mesh();m.castShadow=m.receiveShadow=(t.lod===2);t.group.add(m);t.wreck=m;
}
const debrisDirty=new Set(),idxDirty=new Set();
function toggle(b,dead){
 b.dead=dead;
 if(!b.t.blocks||b.sim&&!showSim)return;
 let t=b.t,idx=t.blocks.geometry.index;
 if(dead)idx.array.fill(0,b.first,b.end);else for(let i=b.first;i<b.end;i++)idx.array[i]=i;
 if(!idxDirty.has(t)){t.idxMin=b.first;t.idxMax=b.end;idxDirty.add(t)}
 else{if(b.first<t.idxMin)t.idxMin=b.first;if(b.end>t.idxMax)t.idxMax=b.end}
 idx.clearUpdateRanges();idx.addUpdateRange(t.idxMin,t.idxMax-t.idxMin);
 idx.needsUpdate=true;debrisDirty.add(t);shadowDirty=true;
}

;
const active=new Set(),raycaster=new T.Raycaster(),frustum=new T.Frustum(),vp=new T.Matrix4();
const _ndc=new T.Vector2(),_box=new T.Box3(),_minV=new V(),_maxV=new V(),_projV=new V(),_rainMat=new T.Matrix4();
let prev=0,clock=0,lastGrid='',work=[],lastEstimate=-1,impulse=0,shadowDirty=true,hover,aimRing,traffic;
let trauma=0,hitstop=0,fovBoost=0,skyDome,skyUni,rainMesh,rainData,lightningTimer=9,lightningFlash=0;
let machangBridge=null,landmarkProps=null,followMode=false,blossomTimer=0;
const flashLights=[],sunOffset={x:-1410,y:2180,z:910};
const WEATHER_PRESETS={
 day:{sunHex:0xfff3d5,sunInt:2.25,ambSky:0xe0f1ff,ambGnd:0xffeee2,ambInt:1.82,bg:0xb6e2f0,zenith:0x4ea5e2,horizon:0xb6e2f0,sunGlow:0xfff2cf,stars:0,win:0,sea:0x43bfda,seaDeep:0x1a7fa6,seaShallow:0x4bcbe0,seaGlint:0xfff5d6,off:[-1410,2180,910]},
 sunset:{sunHex:0xff9a52,sunInt:2.35,ambSky:0xffb88c,ambGnd:0x8a6478,ambInt:1.28,bg:0xf0a67c,zenith:0x3f4378,horizon:0xf0a67c,sunGlow:0xffbe6b,stars:.22,win:.45,sea:0x3c7d99,seaDeep:0x24466b,seaShallow:0x4b7f96,seaGlint:0xffb366,off:[-2480,620,1220]},
 night:{sunHex:0x9ebeff,sunInt:.72,ambSky:0x7692d6,ambGnd:0x5a5b94,ambInt:.76,bg:0x1b2544,zenith:0x0b1228,horizon:0x1b2544,sunGlow:0xc9dcff,stars:1,win:1,sea:0x1c4566,seaDeep:0x0c1e38,seaShallow:0x1b4266,seaGlint:0x9ec4ff,off:[1220,2080,-1120]},
 rain:{sunHex:0xbcd0e2,sunInt:1.08,ambSky:0x8fa6bd,ambGnd:0x6d7985,ambInt:1.18,bg:0x7b93a8,zenith:0x4d6275,horizon:0x7b93a8,sunGlow:0xb4c6d6,stars:0,win:.35,sea:0x36697d,seaDeep:0x244959,seaShallow:0x427282,seaGlint:0x9eb8cc,off:[-920,2380,620]}
};
function setFollowMode(on){
 followMode=!!on;
 const btn=typeof $==='function'?$('#followBtn'):null;
 if(btn){btn.classList.toggle('on',followMode);btn.setAttribute('aria-pressed',followMode)}
}
function curWeather(){return typeof weather!=='undefined'?weather:(night?'night':'day')}
function setWeatherVar(m){if(typeof weather!=='undefined')weather=m;else globalThis.weather=m}
function applyPixelRatio(){renderer.setPixelRatio(Math.min(devicePixelRatio,1.7,Math.max(1,Math.sqrt(3600000/Math.max(1,W()*H())))))}
function makeSkyDome(){
 skyUni={
  uZenith:{value:new T.Color(0x4ea5e2)},
  uHorizon:{value:new T.Color(0xb6e2f0)},
  uSunDir:{value:new V(-1410,2180,910).normalize()},
  uSunColor:{value:new T.Color(0xfff2cf)},
  uStars:{value:0},
  uTime:{value:0}
 };
 const mat=new T.ShaderMaterial({
  uniforms:skyUni,side:T.BackSide,depthWrite:false,fog:false,
  vertexShader:'varying vec3 vDir;\nvoid main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:[
   'uniform vec3 uZenith,uHorizon,uSunDir,uSunColor;uniform float uStars,uTime;varying vec3 vDir;',
   'void main(){',
   ' vec3 d=normalize(vDir);float h=clamp(d.y,0.,1.);',
   ' vec3 col=mix(uHorizon,uZenith,pow(h,.58));',
   ' col=mix(col,uHorizon,exp(-abs(d.y)*9.)*.45);',
   ' float sd=max(dot(d,normalize(uSunDir)),0.);',
   ' col+=uSunColor*(pow(sd,10.)*.22+pow(sd,96.)*.55+smoothstep(.9982,.9994,sd)*1.1);',
   ' if(uStars>.01&&d.y>.04){',
   '  vec3 p=floor(d*210.);float r=fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);',
   '  float tw=.65+.35*sin(uTime*2.2+r*62.83);',
   '  float st=smoothstep(.9945,.9995,r)*smoothstep(.04,.28,d.y)*tw;',
   '  col+=vec3(.88,.93,1.)*st*uStars;',
   ' }',
   ' gl_FragColor=vec4(col,1.);',
   ' #include <tonemapping_fragment>',
   ' #include <colorspace_fragment>',
   '}'
  ].join('\n')
 });
 skyDome=new T.Mesh(new T.SphereGeometry(8500,20,12),mat);
 skyDome.frustumCulled=false;skyDome.raycast=()=>{};skyDome.renderOrder=-10;
 scene.add(skyDome);
}
function makeRain(){
 const count=450,geo=new T.BoxGeometry(.16,15,.16);
 const mat=new T.MeshBasicMaterial({color:0xd2e7ff,transparent:true,opacity:.36,depthWrite:false});
 rainMesh=new T.InstancedMesh(geo,mat,count);
 rainMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 rainMesh.frustumCulled=false;rainMesh.raycast=()=>{};rainMesh.visible=false;rainMesh.renderOrder=8;
 rainData=Array.from({length:count},()=>({ox:(Math.random()-.5)*460,oy:Math.random()*280,oz:(Math.random()-.5)*460,spd:230+Math.random()*110}));
 scene.add(rainMesh);
}
function updateRain(dt){
 if(!rainMesh||!rainMesh.visible)return;
 const cx=(camera.position.x+cam.x)*.5,cy=camera.position.y,cz=(camera.position.z+cam.z)*.5;
 const span=clamp(cam.dist*.95,240,680),hSpan=Math.max(200,span*.68);
 for(let i=0;i<rainData.length;i++){
  const d=rainData[i];
  d.oy-=d.spd*dt;d.ox+=26*dt;
  if(d.oy<0){d.oy+=hSpan;d.ox=(Math.random()-.5)*span;d.oz=(Math.random()-.5)*span}
  const rx=cx+((d.ox+span*.5)%span+span)%span-span*.5;
  const rz=cz+((d.oz+span*.5)%span+span)%span-span*.5;
  const ry=Math.max(0,cy-hSpan*.6)+d.oy;
  _rainMat.makeRotationZ(.09);_rainMat.setPosition(rx,ry,rz);
  rainMesh.setMatrixAt(i,_rainMat);
 }
 rainMesh.instanceMatrix.needsUpdate=true;
}
function flashLight(x,y,z,col,intensity,distance,duration=.36){
 if(!flashLights.length)return;
 let slot=flashLights[0];
 for(const s of flashLights)if(s.t>=s.dur||s.t/s.dur>slot.t/slot.dur)slot=s;
 slot.light.color.setHex(col);slot.light.position.set(x,y,z);
 slot.light.distance=distance;slot.peak=intensity;slot.dur=duration;slot.t=0;
 slot.light.intensity=intensity;
}
function updateFlashes(dt){
 for(const s of flashLights){
  if(s.t>=s.dur){s.light.intensity=0;continue}
  s.t+=dt;
  const u=clamp(1-s.t/s.dur,0,1);
  s.light.intensity=s.peak*u*u;
 }
 if(curWeather()==='rain'){
  lightningTimer-=dt;
  if(lightningTimer<=0){lightningTimer=7+Math.random()*9;lightningFlash=1}
  if(lightningFlash>0){
   lightningFlash=Math.max(0,lightningFlash-dt*4.5);
   const p=WEATHER_PRESETS.rain;
   ambient.intensity=p.ambInt+lightningFlash*1.65;
   skyUni.uHorizon.value.setHex(p.horizon).offsetHSL(0,0,lightningFlash*.28);
   if(typeof seaUniforms!=='undefined'&&seaUniforms)seaUniforms.uSeaHorizon.value.copy(skyUni.uHorizon.value);
  }
 }else if(lightningFlash>0){lightningFlash=0}
}
function addTrauma(amount,hitstopSec=0,fovKick=0){
 trauma=clamp(trauma+amount,0,1);
 if(hitstopSec>0)hitstop=Math.max(hitstop,hitstopSec);
 if(fovKick)fovBoost=clamp(fovBoost+fovKick,-4,7);
}
function captureCanvasDataURL(){
 if(typeof idxDirty!=='undefined')idxDirty.clear();
 renderer.render(scene,camera);
 return world.toDataURL('image/png');
}
function applyAtmosphere(mode){
 const p=WEATHER_PRESETS[mode]||WEATHER_PRESETS.day;
 sunOffset.x=p.off[0];sunOffset.y=p.off[1];sunOffset.z=p.off[2];
 sun.color.setHex(p.sunHex);sun.intensity=p.sunInt;
 ambient.intensity=p.ambInt;ambient.color.setHex(p.ambSky);ambient.groundColor.setHex(p.ambGnd);
 scene.background.setHex(p.bg);scene.fog.color.setHex(p.bg);
 windowNight.value=p.win;
 if(skyUni){
  skyUni.uZenith.value.setHex(p.zenith);
  skyUni.uHorizon.value.setHex(p.horizon);
  skyUni.uSunColor.value.setHex(p.sunGlow);
  skyUni.uSunDir.value.set(sunOffset.x,sunOffset.y,sunOffset.z).normalize();
  skyUni.uStars.value=p.stars;
 }
 if(typeof seaMat!=='undefined'&&seaMat)seaMat.color.setHex(p.sea);
 if(typeof seaUniforms!=='undefined'&&seaUniforms){
  seaUniforms.uSeaDeep.value.setHex(p.seaDeep??p.sea);
  seaUniforms.uSeaShallow.value.setHex(p.seaShallow??p.sea);
  seaUniforms.uSeaHorizon.value.setHex(p.horizon);
  seaUniforms.uSeaGlint.value.setHex(p.seaGlint??p.sunGlow);
  seaUniforms.uSunDir.value.set(sunOffset.x,sunOffset.y,sunOffset.z).normalize();
 }
 if(rainMesh){rainMesh.visible=(mode==='rain');if(mode==='rain')updateRain(0)}
 if(fx&&fx.setNight)fx.setNight(mode==='night'||mode==='rain');
 const y=typeof heights!=='undefined'&&heights?surface(cam.x,cam.z):0;
 sun.position.set(cam.x+sunOffset.x,sunOffset.y+y,cam.z+sunOffset.z);
 sun.target.position.set(cam.x,y,cam.z);
 shadowDirty=true;
}
function setWeather(mode){
 if(!WEATHER_PRESETS[mode])mode='day';
 setWeatherVar(mode);
 night=(mode==='night');
 applyAtmosphere(mode);
}
function initScene(){
 scene=new T.Scene();camera=new T.PerspectiveCamera(38,W()/H(),1,10000);
 renderer=new T.WebGLRenderer({canvas:world,antialias:true,alpha:false,powerPreference:'high-performance'});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
 applyPixelRatio();renderer.setSize(W(),H(),false);
 scene.background=new T.Color(0xb6e2f0);scene.fog=new T.Fog(0xb6e2f0,1000,2500);
 sun=new T.DirectionalLight(0xfff3d5,2.25);sun.castShadow=true;
 sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.near=20;sun.shadow.camera.far=6200;
 sun.shadow.bias=-.000075;sun.shadow.normalBias=.43;sun.shadow.radius=2;
 ambient=new T.HemisphereLight(0xe0f1ff,0xffeee2,1.82);
 scene.add(ambient,sun,sun.target);
 for(let i=0;i<2;i++){
  const l=new T.PointLight(0xffaa44,0,320,1);
  scene.add(l);flashLights.push({light:l,t:1,dur:1,peak:0});
 }
 makeSkyDome();makeRain();makeSea();
 machangBridge=createMachangBridge(scene);
 landmarkProps=typeof createLandmarkProps==='function'?createLandmarkProps(scene):null;
 traffic=new MiniTraffic(scene);
 fx=new CityFX(scene,camera);fx.ground=surface;fx.setSound(sfx);
 fx.onImpact=(t,x,y,z,r)=>{
  if(t==='meteor'){
   addTrauma(.86,.048,3.2);flashLight(x,y+28,z,0xff862a,420,Math.max(260,r*3.4),.42);
  }else if(t==='quake'){
   addTrauma(.76,.035,1.8);flashLight(x,y+18,z,0xffa838,260,Math.max(240,r*2.2),.38);
  }else if(t==='laser'){
   addTrauma(.6,.032,2.4);flashLight(x,y+32,z,0x4ef4ff,340,Math.max(240,r*4.2),.46);
  }else if(t==='singularity'){
   addTrauma(.95,.052,4.4);flashLight(x,y+34,z,0xd480ff,480,Math.max(320,r*3.6),.52);
  }else if(t==='smash'){
   addTrauma(r>30?.42:.22,0,r>30?.9:.35);flashLight(x,y+12,z,0xffcf45,140,Math.max(120,r*4),.24);
  }else if(t==='vortex'){
   addTrauma(.38,0,.6);
  }else if(t==='kaiju_step'){
   addTrauma(.34,0,.55);flashLight(x,y+16,z,0xff9640,180,Math.max(160,r*3),.26);
  }else if(t==='kaiju_breath'){
   addTrauma(.48,0,1.2);flashLight(x,y+36,z,0x6cf0ff,320,Math.max(240,r*4),.42);
  }else if(t==='ufo_beam'){
   addTrauma(.18,0,.25);flashLight(x,y+22,z,0x36f4c9,210,Math.max(180,r*3.2),.28);
  }
 };
 fx.onBossStep=(x,z,r,tool)=>{if(typeof onBossDestroy==='function')onBossDestroy(x,z,r,tool)};
 aimRing=new T.Mesh(new T.RingGeometry(.963,1,96),new T.MeshBasicMaterial({color:0xffda42,side:T.DoubleSide,transparent:true,opacity:.95,depthWrite:false,depthTest:false}));
 aimRing.rotation.x=-pi/2;aimRing.visible=false;aimRing.renderOrder=20;scene.add(aimRing);
 applyAtmosphere(curWeather());
 addEventListener('resize',()=>{applyPixelRatio();renderer.setSize(W(),H(),false);camera.aspect=W()/H();camera.updateProjectionMatrix();lastGrid='';if($('#map').open)drawAtlas()});
}
function lighting(){
 const w=curWeather();
 if(night&&w!=='night')setWeatherVar('night');
 else if(!night&&w==='night')setWeatherVar('day');
 applyAtmosphere(curWeather());
}
function updateCamera(dt){
 if(followMode){
  let dragging=false;
  if(typeof pointers!=='undefined'&&pointers.size>0){
   for(let p of pointers.values())if(p.moved){dragging=true;break}
  }
  if(dragging){setFollowMode(false)}
  else{
   const tgt=(fx&&typeof fx.getActiveBoss==='function'&&fx.getActiveBoss())||(traffic&&typeof traffic.getTrainTarget==='function'&&traffic.getTrainTarget());
   if(tgt&&Number.isFinite(tgt.x)&&Number.isFinite(tgt.z)){
    const fa=dt===0?1:1-Math.exp(-dt*4.5);
    nav.x=lerp(nav.x,tgt.x,fa);nav.z=lerp(nav.z,tgt.z,fa);
   }else setFollowMode(false);
  }
 }
 nav.pitch=clamp(nav.pitch,.43,1.49);nav.dist=clamp(nav.dist,98,2440);
 nav.x=clamp(nav.x,-22700,22100);nav.z=clamp(nav.z,-21400,18300);
 const a=dt===0?1:1-Math.exp(-dt*14);
 for(let k in cam)cam[k]=lerp(cam[k],nav[k],a);
 let y=surface(cam.x,cam.z),h=cam.dist*Math.cos(cam.pitch),dy=cam.dist*Math.sin(cam.pitch);
 let x=cam.x+h*Math.sin(cam.yaw),z=cam.z+h*Math.cos(cam.yaw);
 const effTrauma=Math.min(1,Math.max(trauma,impulse*.45));
 trauma=Math.max(0,trauma-1.75*dt);
 impulse=Math.max(0,impulse-3.8*dt);
 fovBoost*=dt?Math.exp(-dt*9):0;
 const targetFov=38+fovBoost;
 if(Math.abs(camera.fov-targetFov)>.015){camera.fov=targetFov;camera.updateProjectionMatrix()}
 const s2=shake?effTrauma*effTrauma:0;
 const amp=s2*cam.dist*.014;
 const sx=amp*(Math.sin(clock*47.3)*.6+Math.sin(clock*89.1)*.4);
 const sy=amp*(Math.cos(clock*53.7)*.6+Math.sin(clock*97.4)*.4);
 const sz=amp*(Math.sin(clock*41.9)*.5+Math.cos(clock*73.2)*.5);
 camera.position.set(x+sx,Math.max(y+dy,surface(x,z)+25)+sy,z+sz);
 camera.lookAt(cam.x+sx*.35,y+sy*.2,cam.z+sz*.35);
 if(s2>.001)camera.rotateZ(s2*.032*Math.sin(clock*61.5));
 camera.updateMatrixWorld();
 if(skyDome)skyDome.position.copy(camera.position);
 scene.fog.near=Math.max(390,cam.dist*1.18);scene.fog.far=Math.max(960,cam.dist*2.06);
 const span=Math.min(1570,Math.max(190,cam.dist*.88*clamp(camera.aspect/1.65,.85,1.4)));
 if(Math.hypot(sun.target.position.x-cam.x,sun.target.position.z-cam.z)>span*.12||Math.abs(sun.shadow.camera.right-span)>span*.15||!dt){
  let c=sun.shadow.camera;c.left=c.bottom=-span;c.right=c.top=span;c.updateProjectionMatrix();
  sun.position.set(cam.x+sunOffset.x,sunOffset.y+y,cam.z+sunOffset.z);sun.target.position.set(cam.x,y,cam.z);shadowDirty=true;
 }
 frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
}
function discard(t){
 if(!t.group)return;
 for(let m of t.group.children){
  if(m.isInstancedMesh){m.dispose();continue}
  if(m.userData.terrain){m.material.map.dispose();m.material.dispose()}
  m.geometry.dispose();
 }
 scene.remove(t.group);t.group=t.ground=t.blocks=t.wreck=t.caps=t.trunks=t.treeData=null;t.lod=0;active.delete(t);debrisDirty.delete(t);
 if(typeof idxDirty!=='undefined')idxDirty.delete(t);
}
function loadTile(t,lod){
 if(t.lod)discard(t);t.group=new T.Group();let hi=lod===2;
 t.lod=lod;active.add(t);scene.add(t.group);
 makeGround(t,hi);makeBlocks(t,hi);forest(t,hi);
 shadowDirty=true;
}
function refreshTiles(instant=false){
 let factor=Math.max(36,cam.dist*.07);
 const key=[Math.floor(cam.x/factor),Math.floor(cam.z/factor),Math.floor(cam.yaw*12),Math.floor(cam.pitch*15),Math.round(cam.dist/30)].join(':');
 if(key!==lastGrid||instant){
  lastGrid=key;const r=Math.max(840,Math.min(cam.dist*1.8,3970));
  work=[];const keep=new Set();
  between(cam.x-r,cam.z-r,cam.x+r,cam.z+r,t=>{
   let dx=t.x+256-cam.x,dz=t.z+256-cam.z,d=Math.hypot(dx,dz);
   if(d>r+290)return;
   let y=surface(t.x+256,t.z+256);
   _box.set(_minV.set(t.x-35,y-255,t.z-35),_maxV.set(t.x+547,y+268,t.z+547));
   let inView=frustum.intersectsBox(_box);
   if(!inView&&d>600)return;
   let lod=(d<=Math.min(1140,Math.max(460,cam.dist*.70+256))&&cam.dist<1950)?2:1;
   keep.add(t);
   if(t.lod!==lod)work.push({t,lod,d:d+(t.lod?260:0)})
  },true);
  work.sort((a,b)=>b.d-a.d);
  for(let t of active)if(!keep.has(t)&&(Math.hypot(t.x+256-cam.x,t.z+256-cam.z)>r+520||active.size>keep.size+10))discard(t);
 }
 let begin=performance.now();
 while(work.length){
  let {t,lod}=work.pop();loadTile(t,lod);
  if(!instant&&performance.now()-begin>7)break;
  if(instant&&work.length&&work[work.length-1].d>Math.max(730,cam.dist*.94))break;
 }
}
function project(x,y,z){
 _projV.set(x,y,z).project(camera);
 return {x:(_projV.x*.5+.5)*W(),y:(.5-_projV.y*.5)*H(),clip:_projV.z>1||_projV.z<-1};
}
function groundAt(px,pz,objects=true){
 _ndc.set(2*px/W()-1,1-2*pz/H());
 raycaster.setFromCamera(_ndc,camera);
 let meshes=[];
 const ray=raycaster.ray;
 for(let t of active){
  const y0=(t.minY!==undefined?t.minY:-30)-20,y1=(t.maxY!==undefined?t.maxY:600)+260;
  _box.set(_minV.set(t.x-90,y0,t.z-90),_maxV.set(t.x+tileSize+90,y1,t.z+tileSize+90));
  if(!ray.intersectsBox(_box))continue;
  if(t.ground)meshes.push(t.ground);
  if(objects&&t.blocks)meshes.push(t.blocks);
 }
 let is=raycaster.intersectObjects(meshes,false),hit=is[0];
 if(objects){
  let sp=null,spDist=Infinity;
  for(const src of [machangBridge,landmarkProps]){
   if(!src||typeof src.pick!=='function')continue;
   const cand=src.pick(ray);
   if(!cand||!Number.isFinite(cand.x)||!Number.isFinite(cand.y)||!Number.isFinite(cand.z))continue;
   const d=Number.isFinite(cand.dist)?cand.dist:(Number.isFinite(cand.distance)?cand.distance:Math.hypot(cand.x-ray.origin.x,cand.y-ray.origin.y,cand.z-ray.origin.z));
   if(d<spDist){spDist=d;sp=cand}
  }
  if(sp&&(!hit||spDist<hit.distance)){
   return {x:sp.x,y:sp.y,z:sp.z,b:null,special:sp};
  }
 }
 if(!hit)return null;
 let tile=hit.object.userData.tile,point=hit.point,b=null;
 if(tile)b=tile.bs.find(q=>q.first<=hit.faceIndex*3&&q.end>hit.faceIndex*3&&!q.dead);
 return {x:point.x,y:point.y,z:point.z,b};
}
let selectedB,selectedShape;
const selectedMat=new T.MeshBasicMaterial({color:0xffd431,side:T.DoubleSide,transparent:true,opacity:.57,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3});
function outlineTarget(b){
 if(selectedB===b)return;
 if(selectedShape){scene.remove(selectedShape);selectedShape.geometry.dispose();selectedShape=null}
 selectedB=b;$('#hoverName').textContent='';
 if(!b)return;
 let pos=[],p=b.poly;
 for(let i=0;i<p.length;i+=2)pos.push(p[i],b.y+b.h+.35,p[i+1]);
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setIndex(b.tri.flat());selectedShape=new T.Mesh(g,selectedMat);selectedShape.renderOrder=16;
 scene.add(selectedShape);
 if(tags&&b.name)$('#hoverName').textContent=b.name
}
function updateAim(){
 if(!hover||pointers.size||document.querySelector('dialog[open]')||$('#hud').hidden){aimRing.visible=false;outlineTarget(null);const lb=$('#hoverName');if(lb)lb.textContent='';return}
 if(clock-lastEstimate<.032&&!selectedB?.dead)return;
 lastEstimate=clock;
 let hit=groundAt(hover.x,hover.y,tool!=='restore');aimRing.visible=!!hit;
 let single=tool==='smash'&&power!==2;
 outlineTarget(single&&hit?.b?hit.b:null);
 const label=$('#hoverName');
 if(selectedB){
  label.style.left=Math.max(8,Math.min(W()-label.offsetWidth-10,hover.x+19))+'px';label.style.top=(hover.y-36)+'px';
  aimRing.visible=false;return
 }
 if(hit?.special){
  if(label){
   if(tags&&hit.special.name){
    label.textContent=hit.special.name;
    label.style.left=Math.max(8,Math.min(W()-label.offsetWidth-10,hover.x+19))+'px';
    label.style.top=(hover.y-36)+'px';
   }else label.textContent='';
  }
  const r=radii[tool];
  aimRing.scale.setScalar(r);aimRing.material.color.setHex(toolColors[Math.max(0,tools.indexOf(tool))]??0xffcf31);
  aimRing.position.set(hit.special.x,hit.special.y+1.5,hit.special.z);
  aimRing.visible=true;return
 }
 if(label&&label.textContent)label.textContent='';
 if(!hit)return;
 let {x,y,z,b}=hit;
 let r=radii[tool];if(b&&tool==='smash'){x=b.x;z=b.z;y=b.y+b.h}
 aimRing.scale.setScalar(r);aimRing.material.color.setHex(toolColors[Math.max(0,tools.indexOf(tool))]??0xffcf31);
 aimRing.position.set(x,y+1.5,z);
}
function tick(now){
 const dt=clamp((now-prev)/1000,.001,.1);prev=now;clock+=dt;
 advanceInput(dt);updateCamera(dt);refreshTiles();
 let gameTime=dt*(slow?.28:1);
 if(hitstop>0){hitstop=Math.max(0,hitstop-dt);gameTime=0}
 processActions(gameTime);
 if(typeof advanceTrees==='function')advanceTrees(gameTime);
 fx.update(gameTime);traffic.update(gameTime);
 if(fx&&fx.spawnBlossom&&Math.abs(cam.x-5480)<950&&Math.abs(cam.z-4750)<1150&&cam.dist<1400){
  blossomTimer+=gameTime;
  if(blossomTimer>=.12){blossomTimer=0;fx.spawnBlossom(cam.x,cam.z,cam.dist)}
 }
 if(machangBridge&&machangBridge.update)machangBridge.update(gameTime,clock);
 if(landmarkProps&&landmarkProps.update)landmarkProps.update(gameTime,clock);
 if(fx&&fx.updateAmbient)fx.updateAmbient(cam.dist,surface(cam.x,cam.z)<=2,night,trauma>.08||impulse>.08);
 updateFlashes(dt);updateRain(dt);
 if(skyUni)skyUni.uTime.value=clock;
 if(debrisDirty.size){
  const busy=typeof queue!=='undefined'&&queue.length>0;
  for(let t of [...debrisDirty]){
   if(!busy||clock-(t.wreckAt||-1)>=.12){updateWreckage(t);t.wreckAt=clock;debrisDirty.delete(t)}
  }
 }
 if(shadowDirty){renderer.shadowMap.needsUpdate=true;shadowDirty=false}
 waterTime.value=clock;updateAim();showLabels();adjustHUD();renderer.render(scene,camera);
 if(typeof idxDirty!=='undefined')idxDirty.clear();
 requestAnimationFrame(tick)
}

;
const pointers=new Map(),keys=new Set(),historyTurns=[],broken=new Set();
const SAVE_KEY='changwon_smash_v2';
let queue=[],specialQueue=[],combo=0,comboUntil=0,lastCast=-100,tipTimer,calloutTimer,saveTimer,actionHeld=false,slow=false,rotating=false,showSim=true,power=1;
let bgm=false,haptics=true,bgmStarted=false,lastRankLv=1,bridgeAllCelebrated=false,pendingSavedBits=null,pendingSavedRanges=null,bossToastAt=-100;
let realBrokenCount=0,totalDamage=0,realDamage=0,missionPillHidden=false;
const stats={
 maxCombo:0,totalDamageBest:0,totalBrokenEver:0,gnuBroken:0,quakeBroken:0,moodBroken:0,
 maxMeteorHit:0,blackholeCasts:0,timeAttackBest:0,
 kaijuCasts:0,ufoCasts:0,bridgeZonesMax:0,pylonsMax:0,ncParkBroken:0,squareBroken:0,
 toolCounts:{smash:0,meteor:0,vortex:0,quake:0,laser:0,singularity:0,kaiju:0,ufo:0},
 visitedStops:new Set(['경남대학교']),completedMissions:new Set(),namedSet:new Set()
};
const timeAttack={active:false,left:0,broken:0,damage:0,maxCombo:0,place:'',stopIdx:-1};
const RANKS=[
 {lv:1,title:'견습 철거반',minBroken:0,icon:'🔨'},
 {lv:2,title:'창원 악동',minBroken:100,icon:'💥'},
 {lv:3,title:'마산만 태풍',minBroken:1000,icon:'🌪️'},
 {lv:4,title:'성산구 지진파',minBroken:5000,icon:'⚡'},
 {lv:5,title:'5개 구 지배자',minBroken:20000,icon:'👑'},
 {lv:6,title:'창원 절대신',minBroken:50000,icon:'☄️'}
];
function currentBridgeBroken(){return typeof machangBridge!=='undefined'&&machangBridge?.brokenCount?machangBridge.brokenCount():0}
function currentPylonsBroken(){
 if(typeof machangBridge==='undefined'||!machangBridge?.zones)return 0;
 let n=0;for(const z of machangBridge.zones)if(z.isPylon&&z.dead)n++;return n;
}
function currentNcParkBroken(){
 if(typeof landmarkProps==='undefined'||!landmarkProps?.items)return 0;
 let n=0;for(const it of landmarkProps.items)if(it.dead&&it.name&&it.name.includes('NC 파크'))n++;return n;
}
function currentSquareBroken(){
 if(typeof landmarkProps==='undefined'||!landmarkProps?.items)return 0;
 return landmarkProps.items.some(it=>it.dead&&(it.isFountain||(it.name&&it.name.includes('창원광장'))))?1:0;
}
function getRankInfo(){
 const total=Math.max(broken.size,stats.totalBrokenEver);
 let idx=0;
 for(let i=RANKS.length-1;i>=0;i--)if(total>=RANKS[i].minBroken){idx=i;break}
 const rank=RANKS[idx],next=RANKS[idx+1]||null;
 const pct=next?clamp((total-rank.minBroken)/Math.max(1,next.minBroken-rank.minBroken)*100,0,100):100;
 return {rank,next,total,pct};
}
function launchFireworks(x=cam.x,z=cam.z){
 if(typeof fx==='undefined'||!fx?.fireworks)return;
 const y=surface(x,z)+55;
 fx.fireworks(x,y,z);
 setTimeout(()=>{if(typeof fx!=='undefined'&&fx?.fireworks)fx.fireworks(x+(Math.random()-.5)*110,y+20,z+(Math.random()-.5)*110)},260);
 setTimeout(()=>{if(typeof fx!=='undefined'&&fx?.fireworks)fx.fireworks(x+(Math.random()-.5)*110,y+12,z+(Math.random()-.5)*110)},540);
}
function vibrateImpact(kind,isPylon=false){
 if(!haptics||typeof navigator==='undefined'||!navigator.vibrate)return;
 try{
  if(isPylon)navigator.vibrate([45,30,85]);
  else if(kind==='singularity')navigator.vibrate([30,25,75]);
  else if(kind==='meteor'||kind==='quake')navigator.vibrate([55,25,40]);
  else if(kind==='kaiju')navigator.vibrate(45);
  else if(kind==='smash'&&power===2)navigator.vibrate(25);
 }catch{}
}
const MISSIONS=[
 {id:'gnu20',title:'경남대 20동 파괴',target:20,val:()=>stats.gnuBroken},
 {id:'named3',title:'유명 건물 3곳 완파',target:3,val:()=>stats.namedSet.size},
 {id:'combo30',title:'30 콤보 달성',target:30,val:()=>stats.maxCombo},
 {id:'meteor20',title:'운석 1발로 20동 동시 파괴',target:20,val:()=>stats.maxMeteorHit},
 {id:'quake40',title:'지진으로 40동 붕괴',target:40,val:()=>stats.quakeBroken},
 {id:'blackhole1',title:'블랙홀 발동',target:1,val:()=>stats.blackholeCasts},
 {id:'dmg1000',title:'피해액 1,000억원 돌파',target:1000,val:()=>Math.max(totalDamage,stats.totalDamageBest)},
 {id:'mood50',title:'야경/노을 모드에서 50동 파괴',target:50,val:()=>stats.moodBroken},
 {id:'tour3',title:'3개 이상 명소 투어',target:3,val:()=>stats.visitedStops.size},
 {id:'total300',title:'총 300동 초토화',target:300,val:()=>Math.max(broken.size,stats.totalBrokenEver)},
 {id:'bridge1',title:'마창대교 구간 붕괴',target:1,val:()=>Math.max(stats.bridgeZonesMax,currentBridgeBroken())},
 {id:'pylon2',title:'마창대교 양측 주탑 완파',target:2,val:()=>Math.max(stats.pylonsMax,currentPylonsBroken())},
 {id:'bridgeAll',title:'마창대교 10개 구간 완전 붕괴',target:10,val:()=>Math.max(stats.bridgeZonesMax,currentBridgeBroken())},
 {id:'ncPark',title:'창원 NC 파크 랜드마크 철거',target:3,val:()=>Math.max(stats.ncParkBroken,currentNcParkBroken())},
 {id:'square',title:'창원광장 분수대 폭파',target:1,val:()=>Math.max(stats.squareBroken,currentSquareBroken())},
 {id:'kaiju1',title:'거대 괴수 소환',target:1,val:()=>stats.kaijuCasts},
 {id:'ufo1',title:'UFO 침공선 출격',target:1,val:()=>stats.ufoCasts},
 {id:'combo100',title:'100 콤보 달성',target:100,val:()=>stats.maxCombo},
 {id:'combo250',title:'250 콤보 달성',target:250,val:()=>stats.maxCombo},
 {id:'broken1k',title:'누적 1,000동 파괴',target:1000,val:()=>Math.max(broken.size,stats.totalBrokenEver)},
 {id:'broken10k',title:'누적 10,000동 파괴',target:10000,val:()=>Math.max(broken.size,stats.totalBrokenEver)},
 {id:'broken50k',title:'누적 50,000동 파괴',target:50000,val:()=>Math.max(broken.size,stats.totalBrokenEver)},
 {id:'dmg10t',title:'피해액 10조원 돌파',target:100000,val:()=>Math.max(totalDamage,stats.totalDamageBest)},
 {id:'dmg100t',title:'피해액 100조원 돌파',target:1000000,val:()=>Math.max(totalDamage,stats.totalDamageBest)},
 {id:'ta30k',title:'타임어택 30,000점 돌파',target:30000,val:()=>stats.timeAttackBest}
];
function currentWeather(){return typeof weather!=='undefined'?weather:(night?'night':'day')}
function visibleBrokenCount(){return showSim?broken.size:realBrokenCount}
function visibleDamage(){return showSim?totalDamage:realDamage}
function formatDamage(v){
 v=Math.max(0,Math.round(v||0));
 if(v>=10000)return (v>=100000?Math.round(v/10000).toLocaleString('ko-KR'):(v/10000).toFixed(1))+'조원';
 return v.toLocaleString('ko-KR')+'억원';
}
function shakeHit(amount,hitstop=0,fov=0){
 if(typeof addTrauma==='function')addTrauma(amount,hitstop,fov);
 else impulse=Math.max(impulse,amount*2.2);
}
function trackBreak(b,opts){
 if(!broken.has(b)){
  broken.add(b);
  const val=b.val||5;
  totalDamage+=val;
  if(!b.sim){realBrokenCount++;realDamage+=val}
  if(typeof guBroken!=='undefined'&&b.guIdx>=0&&b.guIdx<5){
   guBroken[b.guIdx]++;if(!b.sim)guRealBroken[b.guIdx]++;
  }
 }
 if(!opts||!opts.fromSave){
  stats.totalBrokenEver++;
  if(totalDamage>stats.totalDamageBest)stats.totalDamageBest=totalDamage;
  if(b.x>-4500&&b.x<-3900&&b.z>1550&&b.z<2550)stats.gnuBroken++;
  if(b.name)stats.namedSet.add(b.name);
  if(opts&&opts.tool){
   if(opts.tool==='quake')stats.quakeBroken++;
   if(opts.tool in stats.toolCounts)stats.toolCounts[opts.tool]++;
  }
  const w=currentWeather();if(w==='night'||w==='sunset'||night)stats.moodBroken++;
  if(timeAttack.active){timeAttack.broken++;timeAttack.damage+=b.val||5}
 }
}
function trackRestore(b){
 if(!broken.has(b))return;
 broken.delete(b);
 const val=b.val||5;
 totalDamage=Math.max(0,totalDamage-val);
 if(!b.sim){realBrokenCount=Math.max(0,realBrokenCount-1);realDamage=Math.max(0,realDamage-val)}
 if(typeof guBroken!=='undefined'&&b.guIdx>=0&&b.guIdx<5){
  guBroken[b.guIdx]=Math.max(0,guBroken[b.guIdx]-1);
  if(!b.sim)guRealBroken[b.guIdx]=Math.max(0,guRealBroken[b.guIdx]-1);
 }
}
function updateUndoBtn(){
 const dis=!historyTurns.length;
 if($('#quickUndo'))$('#quickUndo').disabled=dis;
 if($('#undo'))$('#undo').disabled=dis;
}
function modifyPower(n,silent=false){
 power=clamp(n,0,2);let k=[.55,1,1.72][power];
 Object.assign(radii,{
  smash:[12,24,42][power],meteor:115*k,vortex:165*k,restore:90*k,
  quake:210*k,laser:58*k,singularity:185*k,kaiju:68*k,ufo:76*k
 });
 $$('#size .options button').forEach((el,i)=>{el.classList.toggle('on',power===i);el.setAttribute('aria-pressed',power===i)});
 $$('#dockSize button').forEach((el,i)=>{el.classList.toggle('on',power===i);el.setAttribute('aria-pressed',power===i)});
 if(!silent){
  if(!$('#settings').open)shout('도구 범위  ·  '+['작게','보통','크게'][power]);
  saveState();
 }
}
function displaySim(val,silent=false){
 showSim=val;
 for(let t of active)discard(t);
 for(let t of tiles.values()){
  if(!t.original)t.original=t.bs;
  t.bs=showSim?t.original:t.original.filter(b=>!b.sim);
 }
 lastGrid='';mapDirty=shadowDirty=true;refreshTiles(true);setCount();
 if(!silent)saveState();
}
function shout(msg,celebrate=false){
 const e=$('#toast');e.textContent=msg;e.classList.toggle('celebrate',!!celebrate);e.classList.add('show');
 clearTimeout(tipTimer);tipTimer=setTimeout(()=>e.classList.remove('show'),celebrate?2600:1750);
}
function showCallout(b){
 if(!b)return;
 const e=$('#callout');if(!e)return;
 if(typeof b==='string'){
  e.textContent=b;
 }else{
  if(!b.name)return;
  const dmg=formatDamage(b.val||10).replace(/원$/,'');
  e.textContent='💥 '+b.name+' 완파! (+'+dmg+')';
 }
 e.classList.add('show');clearTimeout(calloutTimer);
 calloutTimer=setTimeout(()=>e.classList.remove('show'),2400);
}
function floating(x,y,z,n){
 let p=project(x,y,z),el=document.createElement('div');el.className='float';el.style.left=p.x+'px';el.style.top=p.y+'px';
 el.textContent=(n>0?'+':'')+n;if(n<0)el.style.color='#71ffbc';$('#bursts').appendChild(el);setTimeout(()=>el.remove(),970);
}
function updateComboUI(){
 const wrap=$('#comboWrap'),cEl=$('#combo'),tEl=$('#comboTier'),bar=$('#comboBar');
 cEl.textContent=combo>1?combo+' 콤보!':'';
 if(tEl){
  let tier='',cls='';
  if(combo>=80){tier='전설의 파괴왕!';cls='tier3'}
  else if(combo>=40){tier='초토화!';cls='tier2'}
  else if(combo>=15){tier='연쇄 파괴!';cls='tier1'}
  tEl.textContent=tier;tEl.className=cls;
 }
 if(wrap)wrap.classList.toggle('active',combo>1);
 if(bar)bar.style.transform='scaleX('+(combo>1?clamp((comboUntil-clock)/2.6,0,1):0).toFixed(3)+')';
}
function setCount(){
 $('#num').textContent=visibleBrokenCount().toLocaleString('ko-KR');
 if($('#dmgNum'))$('#dmgNum').textContent=formatDamage(visibleDamage());
 updateComboUI();
}
function checkMissions(silent=false){
 let newly=false,fire=false;
 for(let m of MISSIONS){
  if(!stats.completedMissions.has(m.id)&&m.val()>=m.target){
   stats.completedMissions.add(m.id);newly=true;
   if(!silent){shout('🏆 미션 달성! '+m.title,true);fire=true}
  }
 }
 const rInfo=getRankInfo();
 if(rInfo.rank.lv>lastRankLv){
  lastRankLv=rInfo.rank.lv;
  if(!silent){shout('🎖️ 랭크 상승! Lv.'+rInfo.rank.lv+' '+rInfo.rank.title,true);fire=true}
 }
 if(fire)launchFireworks();
 if(typeof updateMissionUI==='function')updateMissionUI();
 if(newly&&!silent)saveState();
}
function toggleHud(hide){
 $('#hud').hidden=hide;$('#markers').hidden=hide;$('#bursts').hidden=hide;
 const btn=$('#showHud');if(btn)btn.hidden=!hide;
}
function timeAttackScore(){return Math.round(timeAttack.broken*100+timeAttack.maxCombo*50+timeAttack.damage)}
function updateTimeAttackUI(){
 if(!timeAttack.active)return;
 const hud=$('#taHud');if(!hud)return;
 $('#taTime').textContent=timeAttack.left.toFixed(1);
 $('#taBroken').textContent=timeAttack.broken.toLocaleString('ko-KR');
 $('#taScore').textContent=timeAttackScore().toLocaleString('ko-KR');
 $('#taBar').style.transform='scaleX('+clamp(timeAttack.left/60,0,1).toFixed(3)+')';
 hud.classList.toggle('urgent',timeAttack.left<=10);
}
function startTimeAttack(stopIdx=-1){
 if($('#modes').open)$('#modes').close();
 if($('#taResult').open)$('#taResult').close();
 if(stopIdx>=0&&stops[stopIdx])goTo(stops[stopIdx]);
 if(tool==='restore')selectTool(0);
 Object.assign(timeAttack,{active:true,left:60,broken:0,damage:0,maxCombo:0,place:zone(cam.x,cam.z).name,stopIdx});
 combo=0;setCount();
 $('#taHud').hidden=false;updateTimeAttackUI();
 shout('⏱ 60초 타임어택 시작! 마음껏 부수세요!',true);
}
function stopTimeAttack(aborted=false){
 if(!timeAttack.active)return;
 timeAttack.active=false;
 $('#taHud').hidden=true;$('#taHud').classList.remove('urgent');
 if(aborted){shout('타임어택을 중단했어요');return}
 const score=timeAttackScore(),isNew=score>stats.timeAttackBest&&score>0;
 if(isNew)stats.timeAttackBest=score;
 checkMissions();
 saveState(true);
 if(typeof showTimeAttackResult==='function')showTimeAttackResult(score,isNew);
}
function pushTurn(turn){
 if(!turn||turn.pushed)return;
 turn.pushed=true;
 historyTurns.push(turn);
 if(historyTurns.length>60)historyTurns.shift();
 updateUndoBtn();
}
function applySpecialHit(x,z,r,usedTool,turn=null){
 const hits=[];
 if(typeof machangBridge!=='undefined'&&machangBridge?.hit){
  const bh=machangBridge.hit(x,z,Math.max(r,36),usedTool);
  if(Array.isArray(bh)&&bh.length){
   for(const item of bh){
    hits.push(item);
    if(turn)turn.specialHits.push({kind:'bridge',id:item.id,x:item.x,z:item.z,val:item.val||350});
   }
  }
 }
 if(typeof landmarkProps!=='undefined'&&landmarkProps?.hit){
  const lh=landmarkProps.hit(x,z,Math.max(r,28),usedTool);
  if(Array.isArray(lh)&&lh.length){
   for(const item of lh){
    hits.push(item);
    if(turn)turn.specialHits.push({kind:'prop',id:item.id,x:item.x,z:item.z,val:item.val||120});
   }
  }
 }
 if(!hits.length)return 0;
 if(turn)pushTurn(turn);
 let best=null,hasPylon=false;
 for(const item of hits){
  const val=item.val||10;
  totalDamage+=val;realDamage+=val;
  combo++;comboUntil=clock+2.6;
  if(combo>stats.maxCombo)stats.maxCombo=combo;
  if(totalDamage>stats.totalDamageBest)stats.totalDamageBest=totalDamage;
  if(item.name)stats.namedSet.add(item.name);
  if(timeAttack.active){
   timeAttack.broken++;timeAttack.damage+=val;
   if(combo>timeAttack.maxCombo)timeAttack.maxCombo=combo;
  }
  if(item.isPylon)hasPylon=true;
  if(!best||val>(best.val||0))best=item;
  floating(item.x,(item.y??surface(item.x,item.z))+30,item.z,1);
 }
 const bCnt=currentBridgeBroken(),pCnt=currentPylonsBroken(),ncCnt=currentNcParkBroken(),sqCnt=currentSquareBroken();
 if(bCnt>stats.bridgeZonesMax)stats.bridgeZonesMax=bCnt;
 if(pCnt>stats.pylonsMax)stats.pylonsMax=pCnt;
 if(ncCnt>stats.ncParkBroken)stats.ncParkBroken=ncCnt;
 if(sqCnt>stats.squareBroken)stats.squareBroken=sqCnt;
 if(bCnt>=10&&!bridgeAllCelebrated){
  bridgeAllCelebrated=true;
  launchFireworks(x,z);
  shout('🌉 마창대교 10개 구간 완전 붕괴!',true);
 }
 if(best)showCallout('💥 '+best.name+' 붕괴! (+'+(best.val||10)+'억)');
 shakeHit(hasPylon?.95:.72,hasPylon?.055:.035,hasPylon?2.6:1.5);
 vibrateImpact(usedTool,hasPylon);
 shadowDirty=true;setCount();checkMissions();saveState();
 return hits.length;
}
function applySpecialRestore(x,z,rBridge,rLandmark,silent=false,turn=null){
 const items=[];
 if(typeof machangBridge!=='undefined'&&machangBridge?.restore){
  const br=machangBridge.restore(x,z,rBridge);
  if(Array.isArray(br)&&br.length){
   for(const item of br){
    items.push(item);
    if(turn)turn.specialHits.push({kind:'bridge',id:item.id,x:item.x,z:item.z,val:item.val||350});
   }
  }
 }
 if(typeof landmarkProps!=='undefined'&&landmarkProps?.restore){
  const lr=landmarkProps.restore(x,z,rLandmark);
  if(Array.isArray(lr)&&lr.length){
   for(const item of lr){
    items.push(item);
    if(turn)turn.specialHits.push({kind:'prop',id:item.id,x:item.x,z:item.z,val:item.val||120});
   }
  }
 }
 if(!items.length)return 0;
 if(turn)pushTurn(turn);
 if(currentBridgeBroken()<10)bridgeAllCelebrated=false;
 for(const item of items){
  const val=item.val||10;
  totalDamage=Math.max(0,totalDamage-val);
  realDamage=Math.max(0,realDamage-val);
  if(!silent)floating(item.x,(item.y??surface(item.x,item.z))+30,item.z,-1);
 }
 if(!silent){
  const last=items[items.length-1];
  shout(last.name+' 복구 완료!');
 }
 shadowDirty=true;setCount();saveState();
 return items.length;
}
function onBossDestroy(x,z,r,bossTool='kaiju'){
 const used=bossTool==='ufo'?'ufo':'kaiju';
 const rad=Math.max(20,r||radii[used]||70);
 const victims=[];
 nearby(x,z,rad+60,q=>{
  if(q.dead||q.pending)return;
  if(Math.hypot(q.x-x,q.z-z)<=rad)victims.push(q);
 });
 let changed=false,bestNamed=null,hitCount=0;
 for(let q of victims){
  styleBuilding(q);
  combo++;comboUntil=clock+2.6;
  if(combo>stats.maxCombo)stats.maxCombo=combo;
  if(timeAttack.active&&combo>timeAttack.maxCombo)timeAttack.maxCombo=combo;
  fx.breakBuilding(q,used,x,z,combo);
  trackBreak(q,{tool:used});
  toggle(q,true);
  changed=true;hitCount++;
  if(q.name&&(!bestNamed||(q.val||0)>(bestNamed.val||0)))bestNamed=q;
 }
 if(typeof destroyTreesInRadius==='function')destroyTreesInRadius(x,z,rad*.95,used);
 const spHit=applySpecialHit(x,z,rad,used);
 if(changed){
  const y=surface(x,z);
  if(hitCount>0)floating(x,y+36,z,hitCount);
  if(bestNamed)showCallout(bestNamed);
  shakeHit(used==='kaiju'?.52:.28,used==='kaiju'?.018:0,used==='kaiju'?1.1:.5);
  vibrateImpact(used);
  shadowDirty=true;mapDirty=true;setCount();
  checkMissions();saveState();
 }else if(spHit){
  vibrateImpact(used);
 }
 return hitCount+spHit;
}
function castAt(px,pz){
 if(document.querySelector('dialog[open]'))return;
 if(timeAttack.active&&tool==='restore'){shout('타임어택 중에는 복구를 쓸 수 없어요!');return}
 let hit=groundAt(px,pz,tool!=='restore');
 if(!hit)return;
 let {x,z,b}=hit,r=radii[tool],restore=tool==='restore';
 if(b&&tool==='smash'){x=b.x;z=b.z}
 let y=hit.special?Math.max(surface(x,z),hit.y||0):surface(x,z);
 if(tool==='kaiju'||tool==='ufo'){
  fx.cast(tool,x,y,z,r);lastCast=clock;
  if(tool==='kaiju')stats.kaijuCasts++;else stats.ufoCasts++;
  shakeHit(tool==='kaiju'?.5:.32,tool==='kaiju'?.02:0,tool==='kaiju'?1.1:.6);
  vibrateImpact(tool);
  if(clock-bossToastAt>3.5){
   bossToastAt=clock;
   shout(tool==='kaiju'?'🦖 거대 괴수 출현! 클릭한 방향으로 진격해요':'🛸 UFO 침공선 출격! 클릭한 곳으로 비행해요');
  }
  checkMissions();saveState();hideHint();
  return;
 }
 let victims=[];
 nearby(x,z,r+160,q=>{
  if((q.pending??q.dead)!==restore)return;
  let d=Math.hypot(q.x-x,q.z-z);
  if(q===b||d<=r||d<150&&pointIn(x,z,q.poly))victims.push({b:q,d:q===b?-1:d});
 });
 if(tool==='smash'&&power!==2){
  victims.sort((a,b)=>a.d-b.d);
  if(victims.length)victims.length=1;
 }
 let turn={tool,restore,changes:[],specialHits:[],pushed:false,x,z,y,count:0,total:victims.length,aoe:victims.length>4,popped:false,bestNamed:null};
 if(victims.length){
  pushTurn(turn);
  for(let {b:q,d} of victims){
   styleBuilding(q);
   let u=Math.max(0,d/Math.max(1,r)),delay=0;
   if(tool==='meteor')delay=.48+.24*u;
   else if(tool==='vortex')delay=.12+.7*u;
   else if(tool==='quake')delay=Math.max(.04,.08+1.15*u-Math.min(.18,(q.h||0)*.004));
   else if(tool==='laser')delay=.05+.14*u;
   else if(tool==='singularity')delay=.25+1.35*u;
   else if(restore)delay=.25*u;
   let prev=queue.findLast(a=>a.b===q);if(prev)delay=Math.max(delay,prev.time+.01);
   q.pending=!restore;queue.push({b:q,time:delay,turn});
  }
 }
 fx.cast(tool,x,y,z,r);lastCast=clock;
 if(restore){
  if(typeof restoreTreesInRadius==='function')restoreTreesInRadius(x,z,r);
 }else if(typeof destroyTreesInRadius==='function'){
  const treeScale=tool==='smash'?(power===2?1:.85):tool==='meteor'?1.12:tool==='quake'?.95:tool==='laser'?1.1:tool==='singularity'?1.2:.92;
  destroyTreesInRadius(x,z,r*treeScale,tool);
 }
 if(tool==='smash'){
  shakeHit(.32,0,0);
  if(power===2)vibrateImpact('smash');
 }else if(tool==='laser'){
  shakeHit(.22,0,0);
 }else if(tool==='singularity'){
  stats.blackholeCasts++;checkMissions();
 }else if(tool==='quake'||tool==='meteor'){
  if(!victims.length)vibrateImpact(tool);
 }
 let specialCount=0;
 if(!restore){
  if(tool==='meteor')specialQueue.push({time:.48,x,z,r,tool,turn});
  else if(tool==='singularity')specialQueue.push({time:2.05,x,z,r,tool,turn});
  else specialCount=applySpecialHit(x,z,r,tool,turn);
 }else{
  specialCount=applySpecialRestore(x,z,Math.max(r,45),Math.max(r,35),false,turn);
 }
 if(!victims.length&&!specialCount&&!restore&&tool==='smash'&&!actionHeld)shout('건물이나 지붕을 눌러 보세요');
 if(!victims.length&&!specialCount&&restore&&!actionHeld)shout('주변에 복구할 건물이 없어요');
 hideHint();
}
function finishTurnCheck(turn){
 if(turn.count>0&&turn.count>=turn.total){
  if(turn.aoe&&!turn.popped){
   turn.popped=true;
   floating(turn.x,turn.y+34,turn.z,(turn.restore?-1:1)*turn.count);
  }
  if(!turn.restore&&turn.bestNamed&&!turn.calledOut){
   turn.calledOut=true;showCallout(turn.bestNamed);
  }
  if(!turn.restore&&turn.tool==='meteor'&&turn.count>stats.maxMeteorHit){
   stats.maxMeteorHit=turn.count;
  }
 }
}
function processActions(dt){
 if(combo&&clock>comboUntil){combo=0;setCount()}
 if(specialQueue.length){
  const spPending=[];
  for(const ev of specialQueue){
   ev.time-=dt;
   if(ev.time>0){spPending.push(ev);continue}
   applySpecialHit(ev.x,ev.z,ev.r,ev.tool,ev.turn||null);
  }
  specialQueue=spPending;
 }
 if(!queue.length)return;
 let pending=[],changed=false;
 for(let event of queue){
  event.time-=dt;
  if(event.time>0){pending.push(event);continue}
  let {turn,b}=event,{tool,restore,x,z}=turn;
  if(b.pending===!restore)b.pending=null;
  if(b.dead===!restore){
   turn.total=Math.max(0,turn.total-1);
   finishTurnCheck(turn);
   continue;
  }
  if(!restore){
   combo++;comboUntil=clock+2.6;
   if(combo>stats.maxCombo)stats.maxCombo=combo;
   if(timeAttack.active&&combo>timeAttack.maxCombo)timeAttack.maxCombo=combo;
   fx.breakBuilding(b,tool,x,z,combo);
   trackBreak(b,{tool});
   if(b.name&&(!turn.bestNamed||(b.val||0)>(turn.bestNamed.val||0)))turn.bestNamed=b;
   if(!turn.count&&tool==='meteor'){shakeHit(.85,.045,2.2);vibrateImpact('meteor')}
   else if(!turn.count&&tool==='quake'){shakeHit(.75,.03,1.5);vibrateImpact('quake')}
   else if(!turn.count&&tool==='singularity'){shakeHit(.95,.055,2.8);vibrateImpact('singularity')}
   else if(tool==='vortex')shakeHit(.32,0,0);
   else if(!turn.count&&tool==='laser')shakeHit(.22,0,0);
  }else{
   fx.restoreBuilding(b);trackRestore(b);combo=0;
  }
  toggle(b,!restore);changed=true;turn.changes.push(b);turn.count++;
  if(!turn.aoe)floating(b.x,b.y+b.h,b.z,restore?-1:1);
  finishTurnCheck(turn);
 }
 queue=pending;
 if(changed){
  shadowDirty=true;setCount();mapDirty=true;
  checkMissions();saveState();
 }
}
function undo(){
 const turn=historyTurns.pop();if(!turn){shout('취소할 동작이 없어요');updateUndoBtn();return}
 let hadQueued=false;
 for(let e of queue){e.b.pending=null;if(e.turn===turn)hadQueued=true}
 queue=queue.filter(e=>e.turn!==turn);
 specialQueue=specialQueue.filter(e=>e.turn!==turn);
 for(let e of queue)e.b.pending=!e.turn.restore;
 if(hadQueued||turn.tool!=='smash')fx.clear();
 for(let b of turn.changes){
  toggle(b,turn.restore);
  if(turn.restore)trackBreak(b,{fromSave:true});else trackRestore(b);
 }
 if(turn.specialHits&&turn.specialHits.length){
  if(!turn.restore){
   for(const h of turn.specialHits){
    if(h.kind==='bridge'&&typeof machangBridge!=='undefined'&&machangBridge?.zones?.[h.id]?.dead){
     const z=machangBridge.zones[h.id];
     machangBridge.restore(z.x,z.z,1);
     totalDamage=Math.max(0,totalDamage-(h.val||350));
     realDamage=Math.max(0,realDamage-(h.val||350));
    }else if(h.kind==='prop'&&typeof landmarkProps!=='undefined'&&landmarkProps?.items?.[h.id]?.dead){
     const it=landmarkProps.items[h.id];
     landmarkProps.restore(it.x,it.z,1);
     totalDamage=Math.max(0,totalDamage-(h.val||120));
     realDamage=Math.max(0,realDamage-(h.val||120));
    }
   }
   if(currentBridgeBroken()<10)bridgeAllCelebrated=false;
  }else{
   const prevSfx=sfx;if(fx?.setSound)fx.setSound(false);
   for(const h of turn.specialHits){
    if(h.kind==='bridge'&&typeof machangBridge!=='undefined'&&machangBridge?.zones?.[h.id]&&!machangBridge.zones[h.id].dead){
     const z=machangBridge.zones[h.id];
     machangBridge.hit(z.x,z.z,1,'smash');
     totalDamage+=h.val||350;realDamage+=h.val||350;
    }else if(h.kind==='prop'&&typeof landmarkProps!=='undefined'&&landmarkProps?.items?.[h.id]&&!landmarkProps.items[h.id].dead){
     const it=landmarkProps.items[h.id];
     landmarkProps.hit(it.x,it.z,1,'smash');
     totalDamage+=h.val||120;realDamage+=h.val||120;
    }
   }
   if(fx?.clear)fx.clear();
   if(fx?.setSound)fx.setSound(prevSfx);
  }
 }
 shadowDirty=mapDirty=true;combo=0;setCount();updateUndoBtn();saveState();shout('마지막 동작을 취소했어요');
}
function resetCity(){
 for(let b of broken)toggle(b,false);
 for(let a of queue)a.b.pending=null;
 queue=[];specialQueue.length=0;broken.clear();historyTurns.length=0;combo=0;
 pendingSavedBits=null;pendingSavedRanges=null;bridgeAllCelebrated=false;
 realBrokenCount=0;totalDamage=0;realDamage=0;
 if(typeof guBroken!=='undefined'){guBroken.fill(0);guRealBroken.fill(0)}
 if(typeof machangBridge!=='undefined'&&machangBridge?.reset)machangBridge.reset();
 if(typeof landmarkProps!=='undefined'&&landmarkProps?.reset)landmarkProps.reset();
 fx.clear();shadowDirty=mapDirty=true;
 setCount();updateUndoBtn();saveState(true);shout('창원시를 복구했어요');
}
function resetArea(radius=600){
 let targets=[];
 for(let b of broken)if(Math.hypot(b.x-cam.x,b.z-cam.z)<=radius)targets.push(b);
 let removedQ=0;
 for(let i=queue.length-1;i>=0;i--){
  let e=queue[i];
  if(Math.hypot(e.b.x-cam.x,e.b.z-cam.z)<=radius){e.b.pending=null;queue.splice(i,1);removedQ++}
 }
 for(let i=specialQueue.length-1;i>=0;i--){
  if(Math.hypot(specialQueue[i].x-cam.x,specialQueue[i].z-cam.z)<=radius){specialQueue.splice(i,1);removedQ++}
 }
 if(typeof restoreTreesInRadius==='function')restoreTreesInRadius(cam.x,cam.z,radius);
 const specialRestored=applySpecialRestore(cam.x,cam.z,radius,radius,true);
 if(!targets.length&&!removedQ&&!specialRestored){shout('현재 구역에 복구할 건물이 없어요');return}
 for(let b of targets){toggle(b,false);trackRestore(b)}
 shadowDirty=mapDirty=true;combo=0;setCount();saveState(true);
 if(targets.length||!specialRestored)shout('현재 구역 건물 '+targets.length.toLocaleString('ko-KR')+'동을 복구했어요');
 else shout('현재 구역 랜드마크 '+specialRestored+'곳을 복구했어요');
}
function bytesToBase64(bytes){
 if(bytes.toBase64)return bytes.toBase64();
 let bin='',chunk=0x8000;
 for(let i=0;i<bytes.length;i+=chunk)bin+=String.fromCharCode.apply(null,bytes.subarray(i,i+chunk));
 return btoa(bin);
}
function base64ToBytes(str){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(str);
 const bin=atob(str),out=new Uint8Array(bin.length);
 for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
 return out;
}
function encodeBrokenBits(){
 if(!broken.size&&!pendingSavedBits&&!pendingSavedRanges)return '';
 const totalIds=Math.max(152428,buildings?buildings.length:152428,pendingSavedBits?pendingSavedBits.length*8:0);
 const bytes=new Uint8Array(Math.ceil(totalIds/8));
 if(pendingSavedBits){
  const curLen=buildings?buildings.length:0;
  for(let byteIdx=curLen>>3;byteIdx<pendingSavedBits.length&&byteIdx<bytes.length;byteIdx++){
   const mask=pendingSavedBits[byteIdx];
   if(!mask)continue;
   if((byteIdx<<3)>=curLen){bytes[byteIdx]=mask;continue}
   for(let bit=0;bit<8;bit++){
    const id=(byteIdx<<3)+bit;
    if(id>=curLen&&(mask&(1<<bit)))bytes[byteIdx]|=(1<<bit);
   }
  }
 }
 if(pendingSavedRanges){
  const curLen=buildings?buildings.length:0;
  for(let i=0;i+1<pendingSavedRanges.length;i+=2){
   const a=Math.max(curLen,pendingSavedRanges[i]|0),e=Math.min(totalIds-1,pendingSavedRanges[i+1]|0);
   for(let id=a;id<=e;id++)bytes[id>>3]|=(1<<(id&7));
  }
 }
 for(let b of broken){
  const id=b.id|0;
  if(id>=0&&(id>>3)<bytes.length)bytes[id>>3]|=(1<<(id&7));
 }
 return bytesToBase64(bytes);
}
const encodeBroken=encodeBrokenBits;
function applyBitsetRange(bytes,startId,endId){
 if(!bytes||!buildings)return 0;
 const lim=Math.min(endId,buildings.length);
 if(startId>=lim)return 0;
 let applied=0;
 const maxByte=Math.min(bytes.length-1,(lim-1)>>3);
 for(let byteIdx=startId>>3;byteIdx<=maxByte;byteIdx++){
  const mask=bytes[byteIdx];
  if(!mask)continue;
  for(let bit=0;bit<8;bit++){
   if(!(mask&(1<<bit)))continue;
   const id=(byteIdx<<3)+bit;
   if(id<startId||id>=lim)continue;
   const b=buildings[id];
   if(b&&!b.dead){toggle(b,true);trackBreak(b,{fromSave:true});applied++}
  }
 }
 return applied;
}
function encodeBridgeMask(){
 if(typeof machangBridge==='undefined'||!machangBridge?.zones)return 0;
 let m=0;
 for(let i=0;i<machangBridge.zones.length;i++)if(machangBridge.zones[i].dead)m|=(1<<i);
 return m;
}
function encodePropMask(){
 if(typeof landmarkProps==='undefined'||!landmarkProps?.items)return 0;
 let m=0;
 for(let i=0;i<landmarkProps.items.length;i++)if(landmarkProps.items[i].dead)m|=(1<<i);
 return m;
}
function flushSave(){
 try{
  const payload={
   ver:3,
   s:{
    sfx,bgm,haptics,weather:currentWeather(),night,tags,shake,showSim,power,
    toolIdx:Math.max(0,tools.indexOf(tool)),pillHidden:missionPillHidden
   },
   r:{
    maxCombo:stats.maxCombo,totalDamageBest:stats.totalDamageBest,totalBrokenEver:stats.totalBrokenEver,
    gnuBroken:stats.gnuBroken,quakeBroken:stats.quakeBroken,moodBroken:stats.moodBroken,
    maxMeteorHit:stats.maxMeteorHit,blackholeCasts:stats.blackholeCasts,timeAttackBest:stats.timeAttackBest,
    kaijuCasts:stats.kaijuCasts,ufoCasts:stats.ufoCasts,bridgeZonesMax:stats.bridgeZonesMax,
    pylonsMax:stats.pylonsMax,ncParkBroken:stats.ncParkBroken,squareBroken:stats.squareBroken,
    toolCounts:{...stats.toolCounts},
    visitedStops:[...stats.visitedStops],completedMissions:[...stats.completedMissions],named:[...stats.namedSet].slice(0,500)
   },
   bits:encodeBrokenBits(),
   bridgeMask:encodeBridgeMask(),
   propMask:encodePropMask()
  };
  localStorage.setItem(SAVE_KEY,JSON.stringify(payload));
 }catch{}
}
function saveState(immediate=false){
 clearTimeout(saveTimer);
 if(immediate){flushSave();return}
 saveTimer=setTimeout(flushSave,450);
}
function onInfillMerged(){
 const realN=(typeof PACK!=='undefined'&&PACK?.real)||0;
 if(pendingSavedBits){
  applyBitsetRange(pendingSavedBits,realN,buildings.length);
  pendingSavedBits=null;
 }
 if(pendingSavedRanges){
  for(let i=0;i+1<pendingSavedRanges.length;i+=2){
   const a=Math.max(realN,pendingSavedRanges[i]|0),e=Math.min(buildings.length-1,pendingSavedRanges[i+1]|0);
   for(let id=a;id<=e;id++){
    const b=buildings[id];if(b&&!b.dead){toggle(b,true);trackBreak(b,{fromSave:true})}
   }
  }
  pendingSavedRanges=null;
 }
 if(!showSim)displaySim(false,true);
 if($('#info')&&typeof PACK!=='undefined')$('#info').textContent='창원시 5개 구를 배경으로 만든 미니어처 게임입니다. 공개 지도에서 가져온 건물 '+PACK.real.toLocaleString()+'개와 빈 구역에 배치한 가상 건물 '+Math.max(0,buildings.length-PACK.real).toLocaleString()+'개를 사용합니다. 높이와 외관, 나무, 도로 폭, 지형은 게임에 맞게 추정하거나 단순화했습니다.';
 lastRankLv=getRankInfo().rank.lv;
 setCount();checkMissions(true);
 if(typeof updateMapStats==='function'&&$('#map')?.open)updateMapStats();
 mapDirty=shadowDirty=true;
}
function loadSavedState(){
 try{
  const raw=localStorage.getItem(SAVE_KEY)||localStorage.getItem('changwon_smash_v3');if(!raw)return;
  const data=JSON.parse(raw);if(!data||typeof data!=='object')return;
  const s=data.s||{},r=data.r||{};
  if(typeof s.sfx==='boolean'){sfx=s.sfx;fx.setSound(sfx)}
  if(typeof s.bgm==='boolean'){bgm=s.bgm;if(fx?.setBgm)fx.setBgm(bgm)}
  if(typeof s.haptics==='boolean')haptics=s.haptics;
  if(typeof s.tags==='boolean')tags=s.tags;
  if(typeof s.shake==='boolean')shake=s.shake;
  if(typeof s.pillHidden==='boolean'){missionPillHidden=s.pillHidden;if($('#missionPill'))$('#missionPill').hidden=missionPillHidden}
  if(typeof s.weather==='string'&&typeof applyWeather==='function')applyWeather(s.weather,true);
  else if(typeof s.night==='boolean'){night=s.night;if(typeof setWeather==='function')setWeather(night?'night':'day');else lighting()}
  if(typeof s.power==='number')modifyPower(s.power,true);
  if(typeof s.toolIdx==='number')selectTool(clamp(s.toolIdx,0,tools.length-1),true);
  if(typeof s.showSim==='boolean'&&!s.showSim)displaySim(false,true);
  if(typeof r.maxCombo==='number')stats.maxCombo=r.maxCombo;
  if(typeof r.totalDamageBest==='number')stats.totalDamageBest=r.totalDamageBest;
  if(typeof r.totalBrokenEver==='number')stats.totalBrokenEver=r.totalBrokenEver;
  if(typeof r.gnuBroken==='number')stats.gnuBroken=r.gnuBroken;
  if(typeof r.quakeBroken==='number')stats.quakeBroken=r.quakeBroken;
  if(typeof r.moodBroken==='number')stats.moodBroken=r.moodBroken;
  if(typeof r.maxMeteorHit==='number')stats.maxMeteorHit=r.maxMeteorHit;
  if(typeof r.blackholeCasts==='number')stats.blackholeCasts=r.blackholeCasts;
  if(typeof r.timeAttackBest==='number')stats.timeAttackBest=r.timeAttackBest;
  if(typeof r.kaijuCasts==='number')stats.kaijuCasts=r.kaijuCasts;
  if(typeof r.ufoCasts==='number')stats.ufoCasts=r.ufoCasts;
  if(typeof r.bridgeZonesMax==='number')stats.bridgeZonesMax=r.bridgeZonesMax;
  if(typeof r.pylonsMax==='number')stats.pylonsMax=r.pylonsMax;
  if(typeof r.ncParkBroken==='number')stats.ncParkBroken=r.ncParkBroken;
  if(typeof r.squareBroken==='number')stats.squareBroken=r.squareBroken;
  if(r.toolCounts&&typeof r.toolCounts==='object'){
   for(const k of Object.keys(stats.toolCounts))if(typeof r.toolCounts[k]==='number')stats.toolCounts[k]=r.toolCounts[k];
  }
  if(Array.isArray(r.visitedStops))r.visitedStops.forEach(v=>stats.visitedStops.add(v));
  if(Array.isArray(r.completedMissions))r.completedMissions.forEach(v=>stats.completedMissions.add(v));
  if(Array.isArray(r.named))r.named.forEach(v=>stats.namedSet.add(v));
  if(typeof data.bits==='string'&&data.bits.length){
   const bytes=base64ToBytes(data.bits);
   applyBitsetRange(bytes,0,buildings.length);
   if(buildings.length<bytes.length*8)pendingSavedBits=bytes;
  }else if(Array.isArray(data.b)){
   let hasBeyond=false;
   for(let i=0;i+1<data.b.length;i+=2){
    const rawA=Math.max(0,data.b[i]|0),rawE=data.b[i+1]|0;
    if(rawE>=buildings.length)hasBeyond=true;
    const e=Math.min(buildings.length-1,rawE);
    for(let id=rawA;id<=e;id++){
     let b=buildings[id];if(b&&!b.dead){toggle(b,true);trackBreak(b,{fromSave:true})}
    }
   }
   if(hasBeyond)pendingSavedRanges=data.b.slice();
  }
  if(data.bridgeMask||data.propMask){
   const prevSfx=sfx;
   if(fx?.setSound)fx.setSound(false);
   if(data.bridgeMask&&typeof machangBridge!=='undefined'&&machangBridge?.zones){
    for(let i=0;i<machangBridge.zones.length;i++){
     if((data.bridgeMask&(1<<i))&&!machangBridge.zones[i].dead){
      const z=machangBridge.zones[i];
      machangBridge.hit(z.x,z.z,1,'smash');
      totalDamage+=z.val||350;realDamage+=z.val||350;
     }
    }
   }
   if(data.propMask&&typeof landmarkProps!=='undefined'&&landmarkProps?.items){
    for(let i=0;i<landmarkProps.items.length;i++){
     if((data.propMask&(1<<i))&&!landmarkProps.items[i].dead){
      const it=landmarkProps.items[i];
      landmarkProps.hit(it.x,it.z,1,'smash');
      totalDamage+=it.val||120;realDamage+=it.val||120;
     }
    }
   }
   if(fx?.clear)fx.clear();
   if(fx?.setSound)fx.setSound(prevSfx);
  }
  bridgeAllCelebrated=currentBridgeBroken()>=10;
  lastRankLv=getRankInfo().rank.lv;
  if(typeof syncOptions==='function')syncOptions();
  setCount();checkMissions(true);mapDirty=shadowDirty=true;
 }catch{}
}
function pan(dx,dy){
 let scale=2*Math.tan(19*pi/180)*cam.dist/H(),s=Math.sin(cam.yaw),c=Math.cos(cam.yaw);
 dy/=Math.sin(cam.pitch);
 nav.x-=(c*dx+s*dy)*scale;nav.z-=(-s*dx+c*dy)*scale;
}
function zoom(f,x,y){
 let old=nav.dist;nav.dist=clamp(old*f,98,2440);
 if(x!=null){let p=groundAt(x,y,false);if(p){let r=1-nav.dist/old;nav.x+=(p.x-cam.x)*r;nav.z+=(p.z-cam.z)*r}}
}
const toolHints=[
 '',
 '선택한 곳에 운석을 떨어뜨려요',
 '주변 건물을 소용돌이로 휩쓸어요',
 '누른 곳의 건물을 다시 세워요',
 '충격파로 넓은 구역에 대지진을 일으켜요',
 '클릭·드래그로 궤도 레이저를 그어보세요',
 '주변 건물을 빨아들여 블랙홀로 폭파해요',
 '거대 괴수를 소환해 창원 시내를 초토화해요 (클릭으로 이동 유도)',
 'UFO 침공선이 도시를 돌며 건물과 차량을 빨아올려요'
];
function selectTool(idx,silent=false){
 idx=clamp(idx,0,tools.length-1);
 tool=tools[idx];$$('.tool').forEach((e,i)=>{e.classList.toggle('selected',i===idx);e.setAttribute('aria-pressed',i===idx)});
 if(idx===0)showHint();else{
  $('#hint').textContent=toolHints[idx]||'';
  $('#hint').classList.remove('hide');
 }
 if(!silent)saveState();
}
function initInput(){
 if(typeof fx!=='undefined'&&fx&&!fx.onBossStep)fx.onBossStep=onBossDestroy;
 world.addEventListener('contextmenu',e=>e.preventDefault());
 world.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?16:1),-240,240)*.0017),e.clientX,e.clientY)},{passive:false});
 world.addEventListener('pointerdown',e=>{
  if(e.button>2)return;
  fx.unlock();
  if(bgm&&!bgmStarted&&fx?.setBgm){bgmStarted=true;fx.setBgm(true)}
  world.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,time:clock,btn:e.button,moved:false});
  if(pointers.size>1)for(let p of pointers.values())p.moved=true;
  if(e.shiftKey&&e.button===0){actionHeld=true;castAt(e.clientX,e.clientY)}
 });
 world.addEventListener('pointermove',e=>{
  let p=pointers.get(e.pointerId);if(e.pointerType==='mouse')hover={x:e.clientX,y:e.clientY};if(!p)return;
  let x=e.clientX,y=e.clientY,dx=x-p.x,dy=y-p.y;
  if(pointers.size>2){p.x=x;p.y=y;return}
  if(pointers.size===2){
   let q=[...pointers.values()].find(v=>v!==p);
   let mx0=(p.x+q.x)*.5,my0=(p.y+q.y)*.5,mx1=(x+q.x)*.5,my1=(y+q.y)*.5;
   let len=Math.hypot(p.x-q.x,p.y-q.y),after=Math.hypot(x-q.x,y-q.y);
   if(len>20&&after>20){
    zoom(len/after,mx1,my1);
    let a=Math.atan2(y-q.y,x-q.x)-Math.atan2(p.y-q.y,p.x-q.x);
    nav.yaw+=Math.atan2(Math.sin(a),Math.cos(a));
    nav.pitch=clamp(nav.pitch+(my1-my0)*.0045,.43,1.49);
   }
  }else if(actionHeld||e.shiftKey&&p.btn===0){
   p.moved=true;
   let cd=tool==='smash'?.085:tool==='laser'?.11:(tool==='kaiju'||tool==='ufo')?.65:.25;
   if(clock-lastCast>cd)castAt(x,y);
  }else if(p.moved||Math.hypot(x-p.ox,y-p.oy)>5){
   p.moved=true;world.classList.add('grabbing');
   if(p.btn===0)pan(dx,dy);
   else{nav.yaw-=dx*.006;nav.pitch=clamp(nav.pitch+dy*.005,.43,1.49)}
  }
  p.x=x;p.y=y;
 });
 function up(e){
  let p=pointers.get(e.pointerId);
  if(p&&!actionHeld&&p.btn===0&&!p.moved&&e.type==='pointerup')castAt(e.clientX,e.clientY);
  pointers.delete(e.pointerId);if(!pointers.size){world.classList.remove('grabbing');actionHeld=false}
 }
 for(let type of ['pointerup','pointercancel','lostpointercapture'])world.addEventListener(type,up);
 world.addEventListener('pointerleave',()=>hover=null);
 addEventListener('blur',()=>{keys.clear();pointers.clear();actionHeld=false;hover=null;world.classList.remove('grabbing')});
 addEventListener('pagehide',()=>flushSave());
 addEventListener('keyup',e=>keys.delete(e.code));
 addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return;
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();undo();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return;keys.add(e.code);
  if(e.repeat)return;
  if(/^Digit[1-9]$/.test(e.code))selectTool(+e.code.slice(-1)-1);
  else if(e.code==='KeyH')toggleHud(!$('#hud').hidden);
  else if(e.code==='KeyV'){$('#followBtn')?.click()}
  else if(e.code==='Equal'||e.code==='NumpadAdd')zoom(.76);
  else if(e.code==='Minus'||e.code==='NumpadSubtract')zoom(1.31);
  else if(e.code==='Space'){e.preventDefault();$('#slow').click();shout(slow?'슬로 모션 켜짐':'기본 속도')}
  else if(e.code==='KeyC'){$('#rotate').click();shout(rotating?'자동 회전 켜짐':'자동 회전 꺼짐')}
  else if(e.code==='BracketLeft'||e.code==='BracketRight')modifyPower(power+(e.code==='BracketLeft'?-1:1));
  else if(e.code==='KeyP'){if(typeof openSnapshot==='function')openSnapshot()}
  else if(e.code==='KeyT'){if(typeof openModes==='function')openModes()}
  else{
   let id=({KeyN:'compass',KeyM:'where',KeyF:'full',KeyS:'sound',KeyR:'reset',Slash:'help'})[e.code];if(id)$('#'+id).click();
  }
 });
}
function advanceInput(dt){
 if(combo>1){
  const bar=$('#comboBar');
  if(bar)bar.style.transform='scaleX('+clamp((comboUntil-clock)/2.6,0,1).toFixed(3)+')';
 }
 if(document.querySelector('dialog[open]')){keys.clear();return}
 if(timeAttack.active){
  timeAttack.left=Math.max(0,timeAttack.left-dt);
  updateTimeAttackUI();
  if(timeAttack.left<=0)stopTimeAttack(false);
 }
 const k=code=>Number(keys.has(code));
 if(rotating&&!pointers.size)nav.yaw+=dt*.165;
 pan((k('ArrowLeft')-k('ArrowRight'))*dt*H()*.66,(k('ArrowUp')-k('ArrowDown'))*dt*H()*.66);
 nav.yaw+=(k('KeyE')-k('KeyQ'))*dt*1.7;
 if(pointers.size===1){
  let p=pointers.values().next().value;
  let cd=tool==='smash'?.17:tool==='laser'?.13:.65;
  if(p.btn===0&&!p.moved&&clock-p.time>.41&&clock-lastCast>cd){
   actionHeld=true;castAt(p.x,p.y);
  }
 }
}

;
const paths={
 bridge:'<path d="M2 16h20M6 19V4m12 15V4M2 13l4-7q6 13 12 0l4 7" stroke="#2272b0"/>',
 pin:'<path fill="#ff6354" d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3" fill="white" stroke-width="1.7"/>',
 down:'<path d="m5 9 7 7 7-7"/>',reset:'<path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6"/>',
 undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 1 1 0 12h-3"/>',
 next:'<path d="m5 5 7 7-7 7m8-14 7 7-7 7"/>',
 sun:'<circle cx="12" cy="12" r="4.5" fill="#ffcf31"/><path d="M12 2.5v2.2M12 19.3v2.2M4.8 4.8l1.6 1.6m11.2 11.2 1.6 1.6M2.5 12h2.2m14.6 0h2.2M4.8 19.2l1.6-1.6m11.2-11.2 1.6-1.6"/>',
 sunset:'<path d="M3 17h18M6 20h12"/><path fill="#ff8f42" d="M6.5 17a5.5 5.5 0 0 1 11 0Z"/><path d="M12 5v3M6 9l2 2m10-2-2 2"/>',
 moon:'<path fill="#ffd966" d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z"/>',
 rain:'<path fill="#b7e2f8" d="M7 15h10a4 4 0 0 0 .5-7.9A5.5 5.5 0 0 0 6.8 8.2 3.6 3.6 0 0 0 7 15Z"/><path stroke="#2c84d6" d="M8 18l-1 3m5-3-1 3m5-3-1 3"/>',
 camera:'<path fill="#dce8f5" d="M4 8h3l1.5-2.5h7L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="14" r="3.6" fill="#ffda42"/>',
 trophy:'<path fill="#ffcf31" d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3m10-5h3v2a3 3 0 0 1-3 3m-5 3v4m-4 0h8"/>',
 volume:'<path d="M3 9h4l5-5v16l-5-5H3z" fill="currentColor"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',
 mute:'<path d="M3 9h4l5-5v16l-5-5H3z" fill="currentColor"/><path d="m16 9 6 6m-6 0 6-6"/>',
 help:'<path stroke-width="3" d="M7 8a5 5 0 1 1 8 4l-3 2v1m0 4.5v.3"/>',x:'<path d="m5 5 14 14M5 19 19 5"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
 full:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',expand:'<path d="m3 21 7-7m-6 1v6h6m4-11 7-7h-6m6 0v6"/>',
 search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
 crack:'<g stroke-width="1.8"><path d="M3 20V7l7-3 2 6-3 3 4 1-1 6ZM15 20l1-8-3-1 4-4 4 2v11Z" fill="#ff9263"/><path d="M2 21h20M6 10v1m0 4v1M17 3l1-2m2 4 2-1"/></g>',
 mouse:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M5 11h14M12 2v9"/><path fill="currentColor" d="M6 10V8q1-5 6-5v7Z"/>',
 drag:'<path d="M2 12h20M12 2v20M5 9l-3 3 3 3m14-6 3 3-3 3M9 5l3-3 3 3M9 19l3 3 3-3"/>',
 uni:'<path fill="#6494fc" d="M5 11v7q7 5 14 0v-7Z"/><path fill="#8bb5ff" d="m1 9 11-6 11 6-11 5Z"/><path d="M22 10v7"/>',
 shop:'<path d="M4 10v11h16V10" fill="#ffdaa7"/><path fill="#ff7852" d="M2 10 5 4h14l3 6q-3 5-7 1-3 4-6 0-4 4-7-1Z"/><path d="M9 21v-5h6v5"/>',
 tree:'<path d="M12 14v8"/><path fill="#73d77b" d="M12 2a6 6 0 0 1 6 6c7 5 0 13-6 8-6 5-13-3-6-8q1-6 6-6Z"/>',
 train:'<rect x="4" y="3" width="16" height="15" rx="4" fill="#8cd7e8"/><path d="M4 11h16M8 15h.5m7 0h.5M9 18l-3 4m9-4 3 4"/>',
 ball:'<circle cx="12" cy="12" r="10" fill="#fff"/><path stroke="#dc5d46" d="M6 6q5 6 0 12M18 6q-5 6 0 12"/>',
 follow:'<rect x="3" y="6" width="13" height="12" rx="3" fill="#ffda42"/><path fill="#ff7c3a" d="m16 10 5-3v10l-5-3Z"/><circle cx="9.5" cy="12" r="2.2" fill="#182337" stroke="none"/>'
};
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24">'+(paths[name]||paths.pin)+'</svg>'}
const weatherModes=['day','sunset','night','rain'];
const weatherLabels={day:'낮',sunset:'노을',night:'야경',rain:'비'};
const weatherIcons={day:'sun',sunset:'sunset',night:'moon',rain:'rain'};
const optionSyncers=[];
let lastStopIdx=0,shareDataURL='',shareCanvas=null,modesTab='missions';
const TOOL_LABELS=[
 ['smash','✊ 부수기'],['meteor','☄️ 운석'],['vortex','🌪️ 소용돌이'],['quake','🌋 지진'],
 ['laser','⚡ 레이저'],['singularity','🕳️ 블랙홀'],['kaiju','🦖 괴수'],['ufo','🛸 UFO']
];
function syncFollowBtn(){
 const btn=$('#followBtn');if(!btn)return;
 const on=typeof followMode!=='undefined'&&!!followMode;
 btn.classList.toggle('on',on);btn.setAttribute('aria-pressed',on);
}
function hideHint(){$('#hint').classList.add('hide')}
function showHint(){
 $('#hint').innerHTML=matchMedia('(pointer:coarse)').matches?'건물을 탭해 부수고 드래그해서 이동하세요':
 '<span>'+icon('mouse')+'클릭 부수기</span><span>'+icon('drag')+'드래그 이동</span><span>'+icon('search')+'휠 확대·축소</span>';$('#hint').classList.remove('hide')
}
function updateWeatherBtn(){
 const btn=$('#weatherBtn');if(!btn)return;
 const w=currentWeather();
 btn.innerHTML=icon(weatherIcons[w]||'sun');
 const label='날씨·시간 변경 ('+(weatherLabels[w]||'낮')+')';
 btn.title=label;btn.setAttribute('aria-label',label);
}
function applyWeather(mode,silent=false){
 if(!weatherModes.includes(mode))mode='day';
 if(typeof setWeather==='function')setWeather(mode);
 else{if(typeof weather!=='undefined')weather=mode;night=mode==='night';lighting()}
 syncOptions();
 if(!silent){shout('날씨  ·  '+weatherLabels[mode]);saveState()}
}
function toggleOption(id,getVal,setVal){
 let btn=$('#'+id),txt=btn.textContent;
 function sync(){let v=!!getVal();btn.textContent=txt+' '+(v?'켬':'끔');btn.classList.toggle('on',v);btn.setAttribute('aria-pressed',v)}
 btn.onclick=()=>{setVal(!getVal());sync();saveState()};
 optionSyncers.push(sync);sync();
}
function syncOptions(){
 for(let fn of optionSyncers)fn();
 if($('#sound')){$('#sound').innerHTML=icon(sfx?'volume':'mute');$('#sound').setAttribute('aria-pressed',sfx)}
 updateWeatherBtn();updateUndoBtn();syncFollowBtn();
}
function updateMissionUI(){
 const done=stats.completedMissions.size;
 if($('#modeBadge'))$('#modeBadge').textContent=done+'/'+MISSIONS.length;
 const pill=$('#missionPill'),txt=$('#missionText');
 if(pill&&txt){
  const next=MISSIONS.find(m=>!stats.completedMissions.has(m.id));
  if(next){
   pill.classList.remove('done');
   txt.textContent='🎯 '+next.title+' · '+Math.min(next.val(),next.target).toLocaleString('ko-KR')+'/'+next.target.toLocaleString('ko-KR');
  }else{
   pill.classList.add('done');
   txt.textContent='🏆 창원 정복 미션 올클리어! ('+MISSIONS.length+'/'+MISSIONS.length+')';
  }
 }
 if($('#modes')?.open)renderModes();
}
function renderRankCard(){
 if(typeof getRankInfo!=='function')return;
 const {rank,next,total,pct}=getRankInfo();
 if($('#rankBadge'))$('#rankBadge').textContent=rank.icon+' Lv.'+rank.lv;
 if($('#rankTitle'))$('#rankTitle').textContent=rank.title;
 if($('#rankNext'))$('#rankNext').textContent=next?'다음 랭크('+next.title+')까지 '+Math.max(0,next.minBroken-total).toLocaleString('ko-KR')+'동':'최고 랭크 달성! 누적 '+total.toLocaleString('ko-KR')+'동';
 if($('#rankBar'))$('#rankBar').style.width=pct.toFixed(1)+'%';
}
function setModesTab(tab){
 modesTab=tab==='report'?'report':'missions';
 const isRep=modesTab==='report';
 if($('#tabMissions')){$('#tabMissions').classList.toggle('on',!isRep);$('#tabMissions').setAttribute('aria-selected',!isRep)}
 if($('#tabReport')){$('#tabReport').classList.toggle('on',isRep);$('#tabReport').setAttribute('aria-selected',isRep)}
 if($('#panelMissions'))$('#panelMissions').hidden=isRep;
 if($('#panelReport'))$('#panelReport').hidden=!isRep;
 if(isRep)renderReport();
}
function renderReport(){
 renderRankCard();
 const guBox=$('#reportGu');
 if(guBox){
  guBox.replaceChildren();
  districts.forEach(([name],i)=>{
   const {tot,brk,pct}=districtProgress(i);
   const row=document.createElement('div');row.className='rep-bar-row';
   row.innerHTML='<div class="rep-bar-head"><span>'+name+'</span><span>'+brk.toLocaleString('ko-KR')+' / '+tot.toLocaleString('ko-KR')+'동 ('+(pct>=10?pct.toFixed(1):pct.toFixed(2))+'%)</span></div><div class="rep-bar-track"><i style="width:'+clamp(pct,0,100).toFixed(2)+'%"></i></div>';
   guBox.append(row);
  });
 }
 const spBox=$('#reportSpecial');
 if(spBox){
  const bTot=typeof machangBridge!=='undefined'&&machangBridge?.zones?machangBridge.zones.length:10;
  const bCur=typeof currentBridgeBroken==='function'?currentBridgeBroken():0;
  const lTot=typeof landmarkProps!=='undefined'&&landmarkProps?.items?landmarkProps.items.length:10;
  const lCur=typeof landmarkProps!=='undefined'&&landmarkProps?.brokenCount?landmarkProps.brokenCount():0;
  spBox.innerHTML='<div class="rep-sp-card'+(bCur>=bTot?' done':'')+'"><span>마창대교 구간</span><b>'+bCur+' / '+bTot+' 구간</b></div><div class="rep-sp-card'+(lCur>=lTot?' done':'')+'"><span>창원 3D 랜드마크</span><b>'+lCur+' / '+lTot+' 곳</b></div>';
 }
 const gBox=$('#reportGrid');
 if(gBox){
  const rows=[
   ['최고 콤보',Math.max(combo,stats.maxCombo).toLocaleString('ko-KR')+' 콤보'],
   ['누적 파괴 건물',Math.max(broken.size,stats.totalBrokenEver).toLocaleString('ko-KR')+'동'],
   ['누적 최고 피해액',formatDamage(Math.max(totalDamage,stats.totalDamageBest))],
   ['타임어택 최고점',stats.timeAttackBest.toLocaleString('ko-KR')+'점'],
   ['방문 명소',stats.visitedStops.size+' / '+stops.length],
   ['완료 미션',stats.completedMissions.size+' / '+MISSIONS.length]
  ];
  gBox.innerHTML=rows.map(([k,v])=>'<div><span>'+k+'</span><b>'+v+'</b></div>').join('');
 }
 const tBox=$('#reportTools');
 if(tBox){
  const tc=stats.toolCounts||{};
  tBox.innerHTML=TOOL_LABELS.map(([k,label])=>'<div class="rep-tool"><span>'+label+'</span><b>'+(tc[k]||0).toLocaleString('ko-KR')+'</b></div>').join('');
 }
}
function renderModes(){
 renderRankCard();
 $('#taBestLabel').textContent='최고 기록 '+stats.timeAttackBest.toLocaleString('ko-KR')+'점';
 $('#missionCount').textContent=stats.completedMissions.size+' / '+MISSIONS.length+' 완료';
 const box=$('#missionList');box.replaceChildren();
 for(let m of MISSIONS){
  const done=stats.completedMissions.has(m.id),cur=done?m.target:Math.min(m.val(),m.target);
  const pct=clamp(cur/m.target*100,0,100);
  const el=document.createElement('div');el.className='m-item'+(done?' done':'');
  el.innerHTML='<div class="m-top"><span>'+(done?'✅ ':'🎯 ')+m.title+'</span><span>'+(done?'완료!':cur.toLocaleString('ko-KR')+' / '+m.target.toLocaleString('ko-KR'))+'</span></div><div class="m-bar"><i style="width:'+pct.toFixed(1)+'%"></i></div>';
  box.append(el);
 }
 if(modesTab==='report')renderReport();
}
function openModes(tab){if(tab)setModesTab(tab);renderModes();$('#modes').showModal()}
function showTimeAttackResult(score,isNew){
 $('#taNewBadge').hidden=!isNew;
 $('#taFinalScore').textContent=score.toLocaleString('ko-KR');
 $('#taFinalPlace').textContent='📍 '+timeAttack.place;
 $('#taFinalBroken').textContent=timeAttack.broken.toLocaleString('ko-KR')+'동';
 $('#taFinalCombo').textContent=timeAttack.maxCombo.toLocaleString('ko-KR')+'콤보';
 $('#taFinalDmg').textContent=formatDamage(timeAttack.damage);
 $('#taFinalBest').textContent=stats.timeAttackBest.toLocaleString('ko-KR')+'점';
 $('#taResult').showModal();
}
function roundRectPath(g,x,y,w,h,r){
 g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();
}
function openSnapshot(){
 let rawUrl='';
 try{
  if(typeof captureCanvasDataURL==='function')rawUrl=captureCanvasDataURL();
  else{renderer.render(scene,camera);rawUrl=world.toDataURL('image/png')}
 }catch{}
 if(!rawUrl){shout('화면을 캡처하지 못했어요');return}
 const img=new Image();
 img.onload=()=>{
  const Wc=1200,Hc=720,c=canvas(Wc,Hc),g=c.getContext('2d');
  g.fillStyle='#fffef7';g.fillRect(0,0,Wc,Hc);
  g.lineWidth=10;g.strokeStyle='#182337';g.strokeRect(5,5,Wc-10,Hc-10);
  const fx0=26,fy0=26,fw=Wc-52,fh=564;
  g.save();roundRectPath(g,fx0,fy0,fw,fh,22);g.clip();
  const sRatio=img.width/img.height,dRatio=fw/fh;
  let sx=0,sy=0,sw=img.width,sh=img.height;
  if(sRatio>dRatio){sw=img.height*dRatio;sx=(img.width-sw)/2}
  else{sh=img.width/dRatio;sy=(img.height-sh)/2}
  g.drawImage(img,sx,sy,sw,sh,fx0,fy0,fw,fh);
  g.restore();
  g.save();roundRectPath(g,fx0,fy0,fw,fh,22);g.lineWidth=6;g.strokeStyle='#182337';g.stroke();g.restore();
  g.save();
  g.font='900 44px Black,Pretendard,"Malgun Gothic",sans-serif';
  g.lineJoin='round';g.lineWidth=12;g.strokeStyle='#182337';
  g.strokeText('창원 부수기',52,88);
  g.fillStyle='#ffffff';g.fillText('창원 ',52,88);
  const cw=g.measureText('창원 ').width;
  g.fillStyle='#ffda42';g.fillText('부수기',52+cw-4,88);
  g.restore();
  if(typeof getRankInfo==='function'){
   const {rank}=getRankInfo();
   const rText=rank.icon+' Lv.'+rank.lv+' '+rank.title;
   g.save();
   g.font='900 20px Pretendard,"Malgun Gothic",sans-serif';
   const rw=g.measureText(rText).width+30;
   roundRectPath(g,50,104,rw,38,19);
   g.fillStyle='#182337';g.fill();g.lineWidth=3;g.strokeStyle='#ffda42';g.stroke();
   g.fillStyle='#ffda42';g.textBaseline='middle';g.fillText(rText,65,123);
   g.restore();
  }
  const place=zone(cam.x,cam.z).name,wLabel=weatherLabels[currentWeather()]||'낮';
  const badgeText='📍 '+place+'  ·  '+wLabel;
  g.save();
  g.font='800 22px Pretendard,"Malgun Gothic",sans-serif';
  const bw=g.measureText(badgeText).width+36;
  roundRectPath(g,Wc-26-bw-18,46,bw,46,23);
  g.fillStyle='#fffef7';g.fill();g.lineWidth=4;g.strokeStyle='#182337';g.stroke();
  g.fillStyle='#182337';g.textBaseline='middle';g.fillText(badgeText,Wc-26-bw,69);
  g.restore();
  const items=[
   ['파괴한 건물',visibleBrokenCount().toLocaleString('ko-KR')+'동','#ff5238'],
   ['추정 피해액',formatDamage(visibleDamage()),'#e06818'],
   ['최대 콤보',Math.max(combo,stats.maxCombo).toLocaleString('ko-KR')+' 콤보','#182337']
  ];
  let bx=30;
  for(let [k,v,col] of items){
   g.save();
   roundRectPath(g,bx,612,256,80,16);
   g.fillStyle='#fff8db';g.fill();g.lineWidth=4;g.strokeStyle='#182337';g.stroke();
   g.fillStyle='#506078';g.font='700 17px Pretendard,"Malgun Gothic",sans-serif';g.fillText(k,bx+16,640);
   g.fillStyle=col;g.font='900 28px Pretendard,"Malgun Gothic",sans-serif';g.fillText(v,bx+16,676);
   g.restore();bx+=270;
  }
  const now=new Date(),pad=n=>String(n).padStart(2,'0');
  const stamp=now.getFullYear()+'.'+pad(now.getMonth()+1)+'.'+pad(now.getDate())+' '+pad(now.getHours())+':'+pad(now.getMinutes());
  g.save();g.textAlign='right';
  g.fillStyle='#182337';g.font='900 22px Pretendard,"Malgun Gothic",sans-serif';g.fillText('미니어처 도시 놀이터',Wc-34,648);
  g.fillStyle='#55657d';g.font='700 18px Pretendard,"Malgun Gothic",sans-serif';g.fillText(stamp,Wc-34,678);
  g.restore();
  shareCanvas=c;shareDataURL=c.toDataURL('image/png');
  $('#shareImg').src=shareDataURL;
  $('#nativeShare').hidden=!(navigator.share);
  $('#share').showModal();
 };
 img.src=rawUrl;
}
function initHUD(){
 $$('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
 $$('button[title]').forEach(e=>e.setAttribute('aria-label',e.title));
 $$('button.close').forEach(e=>e.onclick=()=>e.closest('dialog').close());
 $$('dialog').forEach(e=>e.addEventListener('click',ev=>{if(ev.target===e){let r=e.getBoundingClientRect();if(ev.clientX<r.left||ev.clientY<r.top||ev.clientX>r.right||ev.clientY>r.bottom)e.close()}}));
 $$('.tool').forEach((e,i)=>{e.onclick=()=>{fx.unlock();selectTool(i)}});
 $('#quickUndo').onclick=()=>undo();
 $('#weatherBtn').onclick=()=>{let i=weatherModes.indexOf(currentWeather());applyWeather(weatherModes[(i+1)%weatherModes.length])};
 $('#snapBtn').onclick=()=>openSnapshot();
 $('#modeBtn').onclick=$('#missionOpen').onclick=()=>openModes();
 $('#missionHide').onclick=()=>{missionPillHidden=true;$('#missionPill').hidden=true;saveState()};
 $('#showHud').onclick=()=>toggleHud(false);
 $('#nextStop').onclick=()=>{
  let best=lastStopIdx,bestD=Infinity;
  stops.forEach((s,i)=>{let d=Math.hypot(cam.x-s.x,cam.z-s.z);if(d<bestD){bestD=d;best=i}});
  lastStopIdx=(best+1)%stops.length;goTo(stops[lastStopIdx]);
 };
 $('#sound').onclick=()=>{sfx=!sfx;fx.setSound(sfx);if(sfx)fx.unlock();syncOptions();saveState();shout(sfx?'효과음 켜짐':'효과음 꺼짐')};
 $('#reset').onclick=()=>$('#restart').showModal();
 $('#really').onclick=()=>{resetCity();$('#restart').close()};
 $('#resetArea').onclick=()=>{resetArea(600);$('#restart').close()};
 $('#help').onclick=()=>{updateUndoBtn();syncOptions();$('#settings').showModal()};
 $('#undo').onclick=()=>{$('#settings').close();undo()};
 toggleOption('night',()=>night,v=>applyWeather(v?'night':'day',true));
 toggleOption('shake',()=>shake,v=>{shake=v});
 toggleOption('tags',()=>tags,v=>{tags=v});
 toggleOption('sim',()=>showSim,v=>displaySim(v));
 toggleOption('slow',()=>slow,v=>{slow=v});
 toggleOption('rotate',()=>rotating,v=>{rotating=v});
 if($('#bgm'))toggleOption('bgm',()=>bgm,v=>{bgm=v;if(v){if(fx?.unlock)fx.unlock();bgmStarted=true}if(fx?.setBgm)fx.setBgm(bgm)});
 if($('#haptic'))toggleOption('haptic',()=>haptics,v=>{haptics=v;if(v&&typeof navigator!=='undefined'&&navigator.vibrate)try{navigator.vibrate(25)}catch{}});
 if($('#tabMissions'))$('#tabMissions').onclick=()=>setModesTab('missions');
 if($('#tabReport'))$('#tabReport').onclick=()=>setModesTab('report');
 if($('#followBtn'))$('#followBtn').onclick=()=>{
  if(typeof setFollowMode==='function'){
   const next=!(typeof followMode!=='undefined'&&followMode);
   setFollowMode(next);syncFollowBtn();
   shout(next?'🎥 따라가기 카메라 켜짐 (괴수·UFO·KTX 추적)':'따라가기 카메라 꺼짐');
  }else shout('추적할 대상이 없어요');
 };
 $$('#size .options button').forEach((el,i)=>el.onclick=()=>modifyPower(i));
 $$('#dockSize button').forEach((el,i)=>el.onclick=()=>modifyPower(i));
 const sel=$('#taLoc');
 if(sel){
  sel.innerHTML='<option value="-1">현재 위치</option>'+stops.map((s,i)=>'<option value="'+i+'">'+s.name+' ('+s.gu+')</option>').join('');
 }
 $('#startTA').onclick=()=>startTimeAttack(Number($('#taLoc').value));
 $('#taStop').onclick=()=>stopTimeAttack(true);
 $('#taRetry').onclick=()=>startTimeAttack(timeAttack.stopIdx);
 $('#taSnap').onclick=()=>{$('#taResult').close();openSnapshot()};
 $('#dlSnap').onclick=()=>{
  if(!shareDataURL)return;
  const a=document.createElement('a'),d=new Date(),pad=n=>String(n).padStart(2,'0');
  a.href=shareDataURL;a.download='changwon-smash-'+d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'-'+pad(d.getHours())+pad(d.getMinutes())+'.png';
  a.click();shout('인증샷을 저장했어요!');
 };
 $('#copySnap').onclick=async()=>{
  if(!shareCanvas)return;
  try{
   if(!navigator.clipboard||typeof ClipboardItem==='undefined')throw 0;
   const blob=await new Promise(res=>shareCanvas.toBlob(res,'image/png'));
   await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
   shout('클립보드에 이미지를 복사했어요!');
  }catch{shout('이 브라우저에서는 이미지 복사를 지원하지 않아요. PNG 다운로드를 이용해 주세요.')}
 };
 $('#nativeShare').onclick=async()=>{
  if(!navigator.share||!shareCanvas)return;
  try{
   const text='창원 부수기에서 건물 '+visibleBrokenCount().toLocaleString('ko-KR')+'동(피해액 '+formatDamage(visibleDamage())+')을 부쉈어요!';
   const blob=await new Promise(res=>shareCanvas.toBlob(res,'image/png'));
   const file=new File([blob],'changwon-smash.png',{type:'image/png'});
   if(navigator.canShare&&navigator.canShare({files:[file]}))await navigator.share({title:'창원 부수기',text,files:[file]});
   else await navigator.share({title:'창원 부수기',text});
  }catch{}
 };
 $('#credits').textContent=PACK.credits;
 $('#info').textContent='창원시 5개 구를 배경으로 만든 미니어처 게임입니다. 공개 지도에서 가져온 건물 '+PACK.real.toLocaleString()+'개와 빈 구역에 배치한 가상 건물 '+(buildings.length-PACK.real).toLocaleString()+'개를 사용합니다. 높이와 외관, 나무, 도로 폭, 지형은 게임에 맞게 추정하거나 단순화했습니다.';
 $('#plus').onclick=()=>zoom(.74);$('#minus').onclick=()=>zoom(1.35);
 $('#compass').onclick=()=>{nav.yaw=tau*Math.round(nav.yaw/tau);nav.pitch=.95};
 $('#full').onclick=async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}catch{shout('이 브라우저에서는 전체 화면을 지원하지 않아요')}};
 $('#where').onclick=$('#mapbtn').onclick=openMap;
 $('#filter').oninput=searchList;$('#filter').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('#results button')?.click()}};
 $('#overview').onclick=e=>{
  let r=$('#overview').getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top;
  let best=null,bestD=14;
  for(let pt of stops){
   let sx=r.width*.5+(pt.x-mapX)/mapScale,sy=r.height*.5+(pt.z-mapZ)/mapScale;
   let d=Math.hypot(cx-sx,cy-sy);
   if(d<bestD){bestD=d;best=pt}
  }
  if(best){goTo(best);return}
  let x=mapX+(cx-r.width*.5)*mapScale,z=mapZ+(cy-r.height*.5)*mapScale;
  goTo({x,z,dist:1070,yaw:cam.yaw});
 };
 selectTool(0,true);syncOptions();setCount();updateMissionUI();
}
let mapDirty=true,lastMini=-2,lastX=Infinity,lastZ=Infinity,lastYaw=-1;
function adjustHUD(){
 $('#compass svg').style.transform='rotate('+cam.yaw+'rad)';
 syncFollowBtn();
 if(clock-lastMini<.12)return;
 if(mapDirty||Math.hypot(lastX-cam.x,lastZ-cam.z)>1||Math.abs(cam.yaw-lastYaw)>.02){
  lastMini=clock;lastX=cam.x;lastZ=cam.z;lastYaw=cam.yaw;
  const zInfo=zone(cam.x,cam.z);
  $('#place').textContent=zInfo.name;
  if(stops.some(s=>s.name===zInfo.name)&&!stats.visitedStops.has(zInfo.name)){
   stats.visitedStops.add(zInfo.name);checkMissions();
  }
  drawMini();mapDirty=false;
 }
}
function drawMini(){
 const g=$('#mini').getContext('2d'),x=cam.x,z=cam.z,r=clamp(cam.dist*1.46,530,2590);
 g.save();g.setTransform(1,0,0,1,0,0);g.fillStyle='#b6d987';g.fillRect(0,0,400,300);
 g.translate(200,150);g.scale(200/r,200/r);g.translate(-x,-z);
 const step=r/26;
 for(let i=-26;i<=26;i++)for(let j=-20;j<=20;j++){
  const u=x+i*step,v=z+j*step;g.fillStyle=biome[land(u,v)]||'#b6d987';g.fillRect(u,v,step+step*.2,step+step*.2)
 }
 let rs=new Set(),as=new Set();between(x-r,z-r,x+r,z+r,t=>{t.rs.forEach(e=>rs.add(e));t.as.forEach(e=>as.add(e))});
 for(let [k,n,p] of as){if(areaFill[k]){trace(g,p,true);g.fillStyle=areaFill[k];g.fill()}}
 g.lineCap='round';g.lineJoin='round';
 for(let [k,p] of rs)if((roadW[k]||6)>=6)line(g,p,r*(roadW[k]>=9?.015:.006),waterWay(k)?'#56bee0':'#fffcef');
 for(let b of broken)if((showSim||!b.sim)&&Math.abs(b.x-x)<r&&Math.abs(b.z-z)<r){g.fillStyle='#e95032';g.fillRect(b.x,b.z,r*.025,r*.025)}
 g.restore();g.save();g.translate(200,150);g.rotate(-cam.yaw);
 g.fillStyle='#ff5548';g.lineWidth=8;g.strokeStyle='#fff';g.lineJoin='round';
 trace(g,[0,-31,-19,19,0,10,19,19],true);g.stroke();g.fill();g.restore();
}
let labels=[];
function initLabels(){
 let list=[stops[0],stops[1],...stops.slice(3),stops[2]];
 const seen=new Set(list.map(a=>a.name));
 for(let name of ['중앙도서관','본관','디자인관','한마미래관','제1공학관','산학협력관','경남대학교박물관']){
  let b=buildings.find(a=>a.name===name&&Math.abs(a.x+4200)<300&&Math.abs(a.z-2100)<650);
  if(b){list.push({name,b,x:b.x,z:b.z,icon:'uni'});seen.add(name)}
 }
 const hubs=[
  {x:8500,z:-4820,r:750,icon:'uni',max:4},
  {x:7479,z:-2930,r:850,icon:'shop',max:5},
  {x:-2088,z:-4015,r:700,icon:'train',max:4},
  {x:10037,z:7414,r:750,icon:'uni',max:4}
 ];
 for(let hub of hubs){
  let cands=[];
  nearby(hub.x,hub.z,hub.r,b=>{
   if(b.name&&!seen.has(b.name)&&Math.hypot(b.x-hub.x,b.z-hub.z)<=hub.r)cands.push(b);
  });
  cands.sort((a,b)=>((b.val||0)*2+(b.h||0))-((a.val||0)*2+(a.h||0)));
  let picked=[];
  for(let b of cands){
   if(seen.has(b.name))continue;
   if(picked.some(p=>Math.hypot(p.x-b.x,p.z-b.z)<95))continue;
   picked.push(b);seen.add(b.name);
   list.push({name:b.name,b,x:b.x,z:b.z,icon:hub.icon});
   if(picked.length>=hub.max)break;
  }
 }
 for(let place of list){
  let node=document.createElement('div');node.className='tag';node.innerHTML=icon(place.icon);node.append(place.name);$('#markers').append(node);node.style.display='none';
  node.addEventListener('pointerdown',e=>e.stopPropagation());
  node.onclick=e=>{
   e.stopPropagation();
   goTo({name:place.name,x:place.x,z:place.z,dist:place.b?320:(place.dist||440),yaw:place.yaw??cam.yaw,pitch:place.pitch??cam.pitch});
  };
  let x=place.x,z=place.z,y=surface(x,z);
  if(place===stops[0]){x=-4158;z=2126;y=surface(x,z)+29}
  labels.push({node,place,x,z,y});
 }
}
function showLabels(){
 const placed=[],w=W(),h=H();
 const mx=Math.min(66,w*.08),topM=Math.min(120,h*.17),botM=Math.min(104,h*.14);
 const brandW=Math.min(285,w*.34),brandH=Math.min(220,h*.29),dockW=Math.min(390,w*.46),dockH=Math.min(185,h*.26);
 for(let {place,node,x,z,y} of labels){
  let b=place.b,dist=Math.hypot(cam.x-x,cam.z-z),pin=place===stops[0];
  if(!tags||dist>cam.dist*1.2||b&&(cam.dist>495||b.dead)||pin&&cam.dist<=495||place===stops[2]&&cam.dist>720){
   node.style.display='none';continue
  }
  let p=project(x,b?styleBuilding(b).y+b.h:y+3,z);
  if(p.clip||p.x<mx||p.x>w-mx||p.y<topM||p.y>h-botM||p.x<brandW&&p.y<brandH||Math.abs(p.x-w/2)<dockW&&p.y>h-dockH||placed.some(a=>Math.abs(p.x-a.x)<118&&Math.abs(p.y-a.y)<48)){node.style.display='none';continue}
  placed.push(p);node.style.display='flex';node.style.transform='translate('+Math.round(p.x)+'px,'+Math.round(p.y-18)+'px) translate(-50%,-100%)';
 }
}
let mapX=-340,mapZ=-1460,mapScale=1;
function districtProgress(i){
 const tot=typeof guTotals!=='undefined'?(showSim?guTotals[i]:guRealTotals[i]):0;
 const brk=typeof guBroken!=='undefined'?(showSim?guBroken[i]:guRealBroken[i]):0;
 return {tot:tot||0,brk:brk||0,pct:tot?brk/tot*100:0};
}
function updateMapStats(){
 const totalAll=showSim?buildings.length:PACK.real,brkAll=visibleBrokenCount();
 const pctAll=totalAll?brkAll/totalAll*100:0;
 if($('#cityPct'))$('#cityPct').textContent='창원시 정복률 '+(pctAll>=10?pctAll.toFixed(1):pctAll.toFixed(2))+'%';
 if($('#cityCounts'))$('#cityCounts').textContent=brkAll.toLocaleString('ko-KR')+' / '+totalAll.toLocaleString('ko-KR')+'동';
 if($('#cityBar'))$('#cityBar').style.width=clamp(pctAll,0,100).toFixed(2)+'%';
 const chips=$('#guChips');
 if(chips){
  chips.replaceChildren();
  districts.forEach(([name,x,z],i)=>{
   const {pct}=districtProgress(i);
   const btn=document.createElement('button');btn.className='gu-chip';
   btn.innerHTML=name.replace(/구$/,'')+' <b>'+(pct>=10?pct.toFixed(0):pct.toFixed(1))+'%</b>';
   btn.onclick=()=>goTo({name,x,z,dist:1150,yaw:cam.yaw});
   chips.append(btn);
  });
 }
}
function drawAtlas(){
 const c=$('#atlas'),w=c.clientWidth,h=c.clientHeight;c.width=w*2;c.height=h*2;
 const g=c.getContext('2d');mapScale=Math.max(47500/w,43000/h);
 if(!mainAtlas){
  const m=meta;mainAtlas=canvas(m.width,m.height);let bg=mainAtlas.getContext('2d'),im=bg.createImageData(m.width,m.height),data=im.data;
  for(let k=0;k<heights.length;k++){
   let d=clamp(((heights[k-1]||0)+(heights[k-m.width]||0)-2*heights[k])*.012+.96,.68,1.14);
   let val=parseInt((biome[cover[k]]||'#9acf75').slice(1),16);
   data[k*4]=(val>>16)*d;data[k*4+1]=(val>>8&255)*d;data[k*4+2]=(val&255)*d;data[k*4+3]=255;
  }
  bg.putImageData(im,0,0);
  bg.setTransform(m.sx,0,0,m.sz,-m.x0*m.sx,-m.z0*m.sz);
  for(let [k,p] of roads)if(roadW[k]>=10&&!waterWay(k))line(bg,p,45,'#fff6d0');
  for(let [n,polys] of Object.entries(PACK.district))if(n!=='창원시')for(let p of polys)line(bg,p,65,'#334c5c83',[100,145]);
  for(let p of PACK.district['창원시']){
   bg.beginPath();bg.rect(-35000,-35000,80000,80000);bg.moveTo(p[0],p[1]);for(let j=2;j<p.length;j+=2)bg.lineTo(p[j],p[j+1]);bg.closePath();
   bg.fillStyle='#1a334943';bg.fill('evenodd');line(bg,p,90,'#ffffefcc')
  }
 }
 g.setTransform(2/mapScale,0,0,2/mapScale,w-2*mapX/mapScale,h-2*mapZ/mapScale);
 g.drawImage(mainAtlas,meta.x0,meta.z0,meta.width/meta.sx,meta.height/meta.sz);
 if(broken.size){
  const sz=mapScale*2.5;
  if(broken.size<4500){
   g.fillStyle='rgba(255,140,42,.38)';
   for(let b of broken)if(showSim||!b.sim)g.fillRect(b.x-sz,b.z-sz,sz*2,sz*2);
  }
  g.fillStyle='#ff4329';
  for(let b of broken)if(showSim||!b.sim)g.fillRect(b.x-sz*.5,b.z-sz*.5,sz,sz);
 }
 for(let pt of stops){
  g.beginPath();g.arc(pt.x,pt.z,mapScale*4.5,0,tau);g.fillStyle='#ffce36';g.fill();g.strokeStyle='#283546';g.lineWidth=mapScale*1.6;g.stroke()
 }
 g.beginPath();g.arc(cam.x,cam.z,mapScale*7,0,tau);g.fillStyle='#ff5144';g.fill();g.lineWidth=mapScale*2.6;g.strokeStyle='white';g.stroke();
 $('#dots').replaceChildren();
 districts.forEach(([name,x,z],i)=>{
  const {brk,pct}=districtProgress(i);
  let e=document.createElement('span');
  e.textContent=brk>0?name+' '+(pct>=10?pct.toFixed(0):pct.toFixed(1))+'%':name;
  e.style.left=w/2+(x-mapX)/mapScale+'px';e.style.top=h/2+(z-mapZ)/mapScale+'px';
  $('#dots').append(e);
 });
 updateMapStats();
}
function openMap(){
 $('#filter').value='';$('#map').showModal();drawAtlas();searchList();
}
function goTo(p){
 $('#map').close();
 if(typeof setFollowMode==='function'&&typeof followMode!=='undefined'&&followMode){setFollowMode(false);syncFollowBtn()}
 Object.assign(nav,{x:p.x,z:p.z,dist:p.dist||440,yaw:p.yaw??.65,pitch:p.pitch??.79});
 Object.assign(cam,nav);hover=null;fx.clear();impulse=0;lastGrid='';updateCamera(0);refreshTiles(true);mapDirty=true;
 if(p.name){
  const idx=stops.findIndex(s=>s.name===p.name);
  if(idx>=0){lastStopIdx=idx;stats.visitedStops.add(p.name);checkMissions()}
  shout(p.name+' 이동 완료');
 }
}
function searchList(){
 const q=$('#filter').value.trim().toLowerCase().replace(/\s/g,'');
 let clean=s=>s.toLowerCase().replace(/\s/g,'');
 let list=q?stops.filter(s=>clean(s.name+s.gu).includes(q)):stops.slice();
 if(q){
  for(let b of buildings){
   if(b.name&&clean(b.name).includes(q))list.push({...b,gu:zone(b.x,b.z).gu,icon:'pin'});
   if(list.length>=65)break
  }
  for(let a of areas)if(a[1]&&clean(a[1]).includes(q)&&list.length<80)list.push({name:a[1],gu:zone(a.bb.x,a.bb.z).gu,icon:'pin',x:a.bb.x,z:a.bb.z,dist:690})
 }
 let container=$('#results');container.replaceChildren();
 if(!list.length){let p=document.createElement('p');p.textContent='일치하는 이름이 없어요. 지도에서 위치를 직접 눌러보세요.';container.append(p)}
 for(let pt of list){
  let item=document.createElement('button');item.innerHTML=icon(pt.icon);item.append(pt.name);
  let desc=document.createElement('span');desc.textContent=pt.gu;item.append(desc);item.onclick=()=>goTo(pt);container.append(item)
 }
 container.scrollTop=0;
}

;main();
