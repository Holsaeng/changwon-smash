const wallColors = [
  0xffe2b8, 0xfff6e6, 0xd7e3e6, 0xfff1d9, 0xffc19b, 0xffebe0, 0xfffcde, 0xeddfc9, 0xebaf95, 0xffd9b9,
];
const roofColors = [
  0x47b696, 0xb6c9d4, 0xc45e4b, 0x319f9e, 0x94afc3, 0xdddace, 0x5297c2, 0xea895d, 0xc4d7cc, 0x69c5ad,
];
const uniColors = [0xe09b77, 0xf2af82, 0xd97d5c, 0xe5b893, 0xf0c199];
const tileColors = [0x5078ab, 0xc55846, 0xd96848, 0x426480, 0x398b94, 0x499ac9];
const windowNight = { value: 0 };
let facadeMat;
function shopSigns() {
  const labels = [
    '카페',
    '분식',
    '약국',
    '편의점',
    '베이커리',
    '커피',
    '식당',
    '서점',
    '문구',
    '치킨',
    '꽃집',
    '노래방',
    '국수',
    '디저트',
    '사진관',
    '경남대학교',
  ];
  if (typeof campusProfiles !== 'undefined') labels.push(...campusProfiles.keys());
  // Forty rows fit in the original mobile texture budget.
  const signs = canvas(512, 1920),
    g = signs.getContext('2d');
  g.scale(1, 48 / 128);
  for (let i = 0; i < labels.length; i++) {
    g.fillStyle = [
      '#176c60',
      '#e35133',
      '#13925c',
      '#2956bf',
      '#875544',
      '#714137',
      '#df7540',
      '#274554',
      '#146bbb',
      '#e85226',
      '#ce5079',
      '#503ea6',
      '#b95830',
      '#d55c7d',
      '#485474',
      '#385682',
    ][i] || '#1d4769';
    g.fillRect(0, i * 128, 512, 128);
    g.fillStyle = '#fff9e7';
    g.font = '900 85px Pretendard, Malgun Gothic, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(i < 16 ? labels[i].split('').join(' ') : labels[i], 256, i * 128 + 66, 465);
  }
  // The centre flag occupies the first unused 128-unit sign row (mode 47).
  g.save();
  g.translate(256, 37 * 128 + 64);
  g.scale(512 / 192, 1);
  g.fillStyle = '#ffffff';
  g.fillRect(-96, -64, 192, 128);
  for (const [dx, dy, broken] of [[-1, -1, 0], [1, 1, 7], [1, -1, 5], [-1, 1, 2]]) {
    g.save();
    g.rotate(Math.atan2(dy * 2, dx * 3));
    g.fillStyle = '#17202e';
    for (let i = 0; i < 3; i++) {
      const x = 48 + i * 8;
      if (broken & (1 << i)) {
        g.fillRect(x, -16, 5, 14.5);
        g.fillRect(x, 1.5, 5, 14.5);
      } else g.fillRect(x, -16, 5, 32);
    }
    g.restore();
  }
  g.rotate(Math.atan2(2, 3));
  g.fillStyle = '#c42740';
  g.beginPath();
  g.arc(0, 0, 32, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#16457e';
  g.beginPath();
  g.arc(0, 0, 32, 0, Math.PI);
  g.arc(-16, 0, 16, Math.PI, 0, true);
  g.arc(16, 0, 16, Math.PI, 0);
  g.fill();
  g.restore();
  const tx = new T.CanvasTexture(signs);
  tx.colorSpace = T.SRGBColorSpace;
  tx.anisotropy = 4;
  return tx;
}
// Modes 1..4 are windows. 6..9 share the same geometry buffer for concrete,
// pitched roofs, solar collectors and ventilation units. Signs start at 10.
const facadeShader = `
 #include <color_fragment>
 float mode=floor(fUV.z+.5);
 vec2 u=fract(fUV.xy);
 float pixel=max(fwidth(fUV.x),fwidth(fUV.y));
 float lod=1.-smoothstep(.28,.94,pixel);
 float aa=min(.14,pixel*.53+.005);
 float winLight=0.;
 float streetGlass=0.;
 vec3 winColor=vec3(1.,.64,.22);
 if(mode>=1. && mode<=4.){
  // High bits select the original pane pattern. Low bits are stable across all
  // walls and LODs of a building, so the same block keeps its light temperature.
  float seed=floor(.5+1024.*(fUV.z-mode));
  float cool=mod(seed,8.)/7.;
  vec2 tile=mod(floor(fUV.xy)+floor(seed*.125),vec2(40.));
  float a=fract(sin(dot(tile,vec2(40.321,18.545)))*513.7);
  float b=fract(sin(dot(tile,vec2(17.131,63.719)))*291.3);
  vec2 width=mode==1.?vec2(.31,.295):(mode==2.?vec2(.42,.30):(mode==3.?vec2(.462,.436):vec2(.374,.35)));
  vec2 border=abs(u-vec2(.5,.503))-width;
  float frame=max(border.x,border.y);
  float mask=1.-smoothstep(-aa,aa,frame);
  streetGlass=mix(.30,mask,lod);
  float nearDetail=1.-smoothstep(.08,.33,pixel);
  vec3 pane=mix(vec3(.034,.096,.17),vec3(.24,.51,.69),a*.5+u.y*.5);
  if(mode==3.){
   // Iridescent strips of sky on taller glass buildings.
   float band=abs(fract((fUV.y-fUV.x*.42)*.19)-.42);
   pane+=vec3(.065,.12,.145)*(1.-smoothstep(.05,.26,band));
  }else{
   if(mode==4.)pane*=.78;
   pane+=.25*(1.-smoothstep(.015,.025+aa,abs(u.x-.5)))*nearDetail;
   pane=mix(pane,vec3(.64,.64,.52),step(.78,b)*smoothstep(.65-aa,.65+aa,u.y)*nearDetail*.76);
  }
  // Both vectors are in view space. Reuse pane seeds for slight glass
  // variation, fading the sky reflection at night and below pixel scale.
  if(nearDetail>0.){
   float grazing=1.-clamp(dot(vNormal,normalize(vViewPosition)),0.,1.);
   float streak=abs(u.x-.36*u.y-.42+(b-.5)*.13);
   float sheen=1.-smoothstep(.012,.085+aa,streak);
   pane+=vec3(.15,.22,.26)*nearDetail*(1.-.85*windowNight)
     *(grazing*grazing+.28*sheen+.06*(a-.5));
  }
  // Recess shadow above the glass, bright sill and a darker first storey.
  pane*=1.-.43*smoothstep(.64,.87,u.y)*nearDetail;
  float shade=mix(.52,1.,smoothstep(0.,1.8,fUV.y));
  vec3 wall=diffuseColor.rgb*shade;
  float rim=1.-smoothstep(.016,.041+aa,abs(frame-.025));
  wall*=1.+rim*nearDetail*(u.y-.57);
  if(mode==2.)wall=mix(wall,vec3(.94,.96,.99),1.-smoothstep(.012,.081,abs(u.y-.12)));
  diffuseColor.rgb=mix(wall,pane,mix(width.x*width.y*4.,mask,lod));
  float office=mode==3.?.18:0.;
  winColor=b<(.54-office)?vec3(1.,.62,.18):(b<(.84-office*.5)?vec3(1.,.92,.72):vec3(.48,.83,1.));
  vec3 lamps=mix(vec3(1.,.52,.16),vec3(.48,.77,1.),cool);
  winColor=mix(lamps,winColor,.66*lod);
  // Average undersampled panes before they can flicker at distant zoom.
  winLight=mix(.17,(a>.49?(.56+.54*a):0.)*mask,lod)*windowNight;
 }else if(mode>=10.){
  diffuseColor.rgb=texture2D(signs,vec2(fUV.x,1.-(mode-10.+1.-fUV.y)/40.)).rgb;
  winColor=diffuseColor.rgb*1.12;
  winLight=windowNight*.64;
 }else if(mode>=6.){
  vec2 edge=min(u,1.-u);
  float seam=1.-smoothstep(.0,.04+aa,min(edge.x,edge.y));
  streetGlass=.12+seam*.45;
  if(mode==6.)diffuseColor.rgb*=1.-.15*seam*lod;
  if(mode==7.){
   float ridge=1.-smoothstep(.02,.08+aa,edge.x);
   diffuseColor.rgb*=1.+(.32*ridge-.31*seam)*lod;
  }
  if(mode==8.){
   vec3 cells=mix(vec3(.012,.06,.13),vec3(.056,.21,.39),u.y);
   diffuseColor.rgb=mix(cells,vec3(.59,.76,.81),seam*.85*lod);
  }
  if(mode==9.){
   float d=length(u-.5);
   float grille=1.-smoothstep(.335-aa,.345+aa,d);
   diffuseColor.rgb*=1.-grille*lod*(.75+.15*cos(56.*d));
  }
 }
`;
// Facade modes occupy 0..49 in exact 1/1024 steps. Tag two contiguous
// building ranges during a scan without an additional city-wide attribute.
const repairStride = 64;
const repairFronts = { value: [0, 0] }, repairTags = [null, null];
function updateRepairFronts(fx) {
  const eye = fx.camera.position;
  let first, second, near = Infinity, next = Infinity;
  for (const scan of fx.scans.live) {
    const b = scan.building;
    scan.simple ||= fx.reducedMotion || fx.slowFrames >= 10;
    if (scan.simple || !b?.t?.blocks || b.dead || scan.t >= 0.6) continue;
    const d = (b.x - eye.x) ** 2 + (b.z - eye.z) ** 2;
    if (d < near) {
      second = first; next = near;
      first = scan; near = d;
    } else if (d < next) {
      second = scan; next = d;
    }
  }
  for (let i = 0; i < 2; i++) {
    const scan = i ? second : first;
    const b = scan?.building;
    const attr = b?.t.blocks.geometry.attributes.facade;
    const old = repairTags[i], offset = repairStride * (i + 1);
    if (old && (old.attr !== attr || old.first !== b?.first)) {
      for (let j = old.first; j < old.end; j++) old.attr.array[3 * j + 2] -= offset;
      markChanged(old.attr, old.first * 3, old.end * 3);
      repairTags[i] = null;
    }
    if (!attr) continue;
    if (!repairTags[i]) {
      for (let j = b.first; j < b.end; j++) attr.array[3 * j + 2] += offset;
      markChanged(attr, 3 * b.first, 3 * b.end);
      repairTags[i] = { attr, first: b.first, end: b.end };
    }
    repairFronts.value[i] = b.y - 1 + (b.h + 4) * scan.t / 0.6;
  }
}
function makeFacade() {
  const signs = shopSigns();
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.FrontSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.windowNight = windowNight;
    s.uniforms.repairFronts = repairFronts;
    s.uniforms.signs = { value: signs };
    s.vertexShader =
      'attribute vec3 facade; varying vec3 fUV; varying float repairGap; uniform vec2 repairFronts; uniform float uSunset; uniform vec3 uDiskDirection;\n' +
      s.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        fUV=facade;
        repairGap=-10.;
        if(facade.z>=${repairStride}.){
          fUV.z=mod(facade.z,${repairStride}.);
          repairGap=position.y-(facade.z>=${2 * repairStride}.?repairFronts.y:repairFronts.x);
        }
        vColor.rgb*=mix(.94,1.12,max(0.,normal.y));
        float facing=max(0.,dot(normal,uDiskDirection));
        vColor.rgb+=vColor.rgb*vec3(.34,.065,-.14)*uSunset*facing;
      `);
    s.fragmentShader =
      'varying vec3 fUV;varying float repairGap;uniform float windowNight;uniform sampler2D signs;\n' +
      s.fragmentShader
        .replace('#include <color_fragment>', facadeShader)
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float repaired=1.-smoothstep(-.6,.6,repairGap);
           diffuseColor.rgb*=mix(.43,1.,repaired);
           totalEmissiveRadiance+=winColor*winLight*repaired;
           totalEmissiveRadiance+=vec3(.25,.85,.73)*(1.-smoothstep(.0,.65,abs(repairGap)))*(1.-windowNight);
           if(uStreetFront.z>0.){
             vec2 worldXZ=cameraPosition.xz-(vViewPosition*mat3(viewMatrix)).xz;
             totalEmissiveRadiance+=uStreetLight.rgb*streetGlass*streetReflection(worldXZ);
           }`,
        );
  };
  return mat;
}
function styleBuilding(b) {
  if (b.prepared) return b;
  let p = b.poly,
    box = footprint(p),
    rand = rng((b.x * 143723 + b.z * 19201) | 0),
    pick = (a) => a[Math.floor(rand() * a.length)];
  let a = 0,
    pts = [],
    gy = 0,
    ymin = 1e5,
    ymax = -1e5;
  for (let i = 0; i < p.length; i += 2) {
    let j = (i + 2) % p.length;
    a += p[i] * p[j + 1] - p[i + 1] * p[j];
  }
  if (a < 0) {
    for (let i = 0, j = p.length - 2; i < j; i += 2, j -= 2) {
      let tx = p[i],
        tz = p[i + 1];
      p[i] = p[j];
      p[i + 1] = p[j + 1];
      p[j] = tx;
      p[j + 1] = tz;
    }
    a = -a;
  }
  for (let i = 0; i < p.length; i += 2) {
    pts.push(new T.Vector2(p[i], p[i + 1]));
    let alt = surface(p[i], p[i + 1]);
    gy += alt;
    ymin = Math.min(alt, ymin);
    ymax = Math.max(alt, ymax);
  }
  a /= 2;
  let y = gy / pts.length,
    uni = b.type === 'university' || b.type === 'dormitory' || b.type === 'school',
    apt = b.type === 'apartments',
    industrial = ['industrial', 'warehouse', 'factory', 'farm'].includes(b.type);
  let store = ['commercial', 'retail', 'hotel', 'office'].includes(b.type);
  let campus = uni && b.x > -4420 && b.x < -3950 && b.z > 1620 && b.z < 2460;
  let floors = uni
    ? 4 + Math.floor(rand() * 3)
    : apt
      ? 12 + Math.floor(rand() * 11)
      : industrial
        ? 2 + Math.floor(rand() * 2)
        : store
          ? 3 + Math.floor(rand() * 5)
          : a < 95
            ? 1 + Math.round(rand() * 2)
            : a < 270
              ? 2 + Math.floor(rand() * 3)
              : a < 600
                ? 3 + Math.floor(rand() * 4)
                : a > 3600
                  ? 3
                  : 4 + Math.floor(rand() * 4);
  let height = b.h || floors * (industrial ? 5 : uni ? 4 : 3.75);
  if (b.type === 'stadium') height = b.name === '창원 NC 파크' ? 17 : 12;
  const profile = campus && typeof campusProfile === 'function' && campusProfile(b);
  let color = uni
    ? pick(uniColors)
    : apt
      ? pick([0xfffbef, 0xfaf4e8, 0xe7ecf0])
      : industrial
        ? 0xe9edea
        : pick(wallColors);
  let roof = uni
    ? pick([0xa5c0c3, 0xc2c7c9, 0xc7c6bc, 0xaeb7ba])
    : apt
      ? 0xbfced3
      : industrial
        ? pick([0x67a2c9, 0xa3c1cc, 0x659acc, 0xb5c8ce])
        : pick(roofColors);
  let mode = uni ? 4 : apt ? 2 : store && rand() < 0.55 ? 3 : 1;
  const hip =
    b.type === 'house' && p.length === 8 && a > box.w * box.d * 0.96 && height <= 14 && rand() < 0.67;
  if (hip) roof = pick(tileColors);
  if (b.type === 'stadium') {
    color = 0xe5e8e2;
    roof = b.name === '창원 NC 파크' ? 0xb2c8dd : 0xb9cbd2;
    mode = 3;
  }
  if (profile) {
    ({ height, color, roof, mode } = profile);
  }
  Object.assign(b, {
    prepared: true,
    w: box.w,
    d: box.d,
    angle: box.angle,
    radius: 0.5 * Math.hypot(box.w, box.d),
    y: Math.max(0, y),
    h: clamp(height, 3.6, 230),
    color,
    roof,
    hip,
    // Share the generated appearance with temporary collapse and persistent rubble.
    finish: hip ? 'tile' : industrial ? 'metal' : store && mode === 3 ? 'glass' :
      apt || uni || store || height >= 18 ? 'concrete' : 'plain',
    low: ymin - 2,
    high: ymax,
    tri: T.ShapeUtils.triangulateShape(pts, []),
    floors: profile ? profile.floors : Math.max(1, Math.round(height / (uni ? 4 : industrial ? 6 : 3.45))),
    mode,
    industrial,
    uni,
    apt,
    store,
    campus,
  });
  return b;
}
// Radius of a safe disk around an interior point. Checking only the fragment's
// corners would let beams span a courtyard or a notch in a concave footprint.
function rubbleClearance(x, z, poly) {
  if (!pointIn(x, z, poly)) return 0;
  let min2 = Infinity;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const dx = poly[i] - poly[j], dz = poly[i + 1] - poly[j + 1];
    const px = x - poly[j], pz = z - poly[j + 1];
    const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz || 1)));
    min2 = Math.min(min2, (px - t * dx) ** 2 + (pz - t * dz) ** 2);
  }
  return Math.sqrt(min2);
}

class Batch {
  constructor() {
    this.pos = [];
    this.cl = [];
    this.uv = [];
    this.color = new T.Color();
  }
  tri(x, y, z, a, b, c, q, r, s, col, mode = 0, u = 0, v = 0, i = 0, j = 0, m = 0, n = 0) {
    this.pos.push(x, y, z, a, b, c, q, r, s);
    let color = this.color.setHex(col);
    for (let k = 0; k < 3; k++) this.cl.push(color.r, color.g, color.b);
    this.uv.push(u, v, mode, i, j, mode, m, n, mode);
  }
  face(x, z, a, c, y, b, col, mode = 0, w = 1, h = 1, f = 0) {
    this.tri(x, y, z, x, b, z, a, y, c, col, mode, w, f, w, h, 0, f);
    this.tri(a, y, c, x, b, z, a, b, c, col, mode, 0, f, w, h, 0, h);
  }
  box(x, y, z, w, h, d, angle, col, roof = col, mode = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      a = c * w * 0.5,
      b = -s * w * 0.5,
      e = s * d * 0.5,
      f = c * d * 0.5;
    let coordinates = [
      x - a - e,
      z - b - f,
      x + a - e,
      z + b - f,
      x + a + e,
      z + b + f,
      x - a + e,
      z - b + f,
    ];
    for (let i = 0; i < 8; i += 2) {
      let j = (i + 2) % 8;
      this.face(coordinates[i], coordinates[i + 1], coordinates[j], coordinates[j + 1], y, y + h, col);
    }
    let u = Math.max(1, Math.round(w / (mode === 8 ? 1.25 : d))),
      v = mode === 8 ? Math.max(1, Math.round(d / 2)) : 1;
    this.tri(
      coordinates[0],
      y + h,
      coordinates[1],
      coordinates[4],
      y + h,
      coordinates[5],
      coordinates[2],
      y + h,
      coordinates[3],
      roof,
      mode,
      0,
      0,
      u,
      v,
      u,
      0,
    );
    this.tri(
      coordinates[0],
      y + h,
      coordinates[1],
      coordinates[6],
      y + h,
      coordinates[7],
      coordinates[4],
      y + h,
      coordinates[5],
      roof,
      mode,
      0,
      0,
      0,
      v,
      u,
      v,
    );
  }
  top(p, tris, y, col, mode = 0) {
    for (let [a, b, c] of tris) {
      a *= 2;
      b *= 2;
      c *= 2;
      if ((p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a]) < 0) {
        let t = b;
        b = c;
        c = t;
      }
      this.tri(
        p[a],
        y,
        p[a + 1],
        p[c],
        y,
        p[c + 1],
        p[b],
        y,
        p[b + 1],
        col,
        mode,
        p[a] / 5,
        p[a + 1] / 5,
        p[c] / 5,
        p[c + 1] / 5,
        p[b] / 5,
        p[b + 1] / 5,
      );
    }
  }
  hipRoof(b, y) {
    // Use the actual corners so eaves meet the walls even on skewed lots.
    const p = b.poly,
      peak = b.y + b.h,
      roof = b.roof;
    const i = (p[2] - p[0]) ** 2 + (p[3] - p[1]) ** 2 >= (p[4] - p[2]) ** 2 + (p[5] - p[3]) ** 2 ? 0 : 2;
    const ax = p[i],
      az = p[i + 1],
      bx = p[i + 2],
      bz = p[i + 3],
      cx = p[i + 4],
      cz = p[i + 5],
      dx = p[(i + 6) % 8],
      dz = p[((i + 6) % 8) + 1];
    const lx = (ax + dx) * 0.41 + (bx + cx) * 0.09,
      lz = (az + dz) * 0.41 + (bz + cz) * 0.09;
    const rx = (ax + dx) * 0.09 + (bx + cx) * 0.41,
      rz = (az + dz) * 0.09 + (bz + cz) * 0.41;
    const u = Math.round(b.w / 1.1),
      v = Math.round(b.d * 0.45);
    this.tri(ax, y, az, lx, peak, lz, bx, y, bz, roof, 7, 0, 0, 0.18 * u, v, u, 0);
    this.tri(bx, y, bz, lx, peak, lz, rx, peak, rz, roof, 7, u, 0, 0.18 * u, v, 0.82 * u, v);
    this.tri(cx, y, cz, rx, peak, rz, dx, y, dz, roof, 7, 0, 0, 0.18 * u, v, u, 0);
    this.tri(dx, y, dz, rx, peak, rz, lx, peak, lz, roof, 7, u, 0, 0.18 * u, v, 0.82 * u, v);
    this.tri(ax, y, az, dx, y, dz, lx, peak, lz, roof, 7, 0, 0, 2 * v, 0, v, v);
    this.tri(bx, y, bz, rx, peak, rz, cx, y, cz, roof, 7, 0, 0, v, v, 2 * v, 0);
  }
  build(b, hi) {
    const profile = b.campus && typeof campusProfile === 'function' && campusProfile(b);
    const dorm = profile && profile.kind === 'dorm';
    const residence = dorm && b.name === '제1한마생활관';
    let p = b.poly,
      y = b.y + b.h,
      rand = rng(b.id * 39603 + 1678);
    let long = Math.max(b.d, b.w),
      short = Math.min(b.d, b.w),
      trim = b.apt ? 0x87a8be : b.uni ? 0xffecd1 : 0xfbf5e9;
    if (b.hip) y -= Math.min(3.3, short * 0.29, b.h * 0.24);
    for (let i = 0; i < p.length; i += 2) {
      let j = (i + 2) % p.length,
        x = p[i],
        z = p[i + 1],
        u = p[j],
        v = p[j + 1],
        w = Math.hypot(u - x, v - z);
      const wing = residence ? dormWing((x + u) / 2, (z + v) / 2) : 0;
      const wall = residence ? [0xe2c7b0, 0xc3a292, 0xead3ba][wing] : b.color;
      let count = Math.max(1, Math.round(w / (dorm ? 3.15 : b.apt ? 4.4 : b.uni ? 3.5 : 3.8)));
      let t = b.low,
        base = b.y + 0.55;
      let faceMode =
        w < 1.9 || (b.industrial && w < 8) || (b.apt && w < 8)
          ? 0 : b.mode + ((b.id + i) % 40) / 128 + ((b.id * 5) & 7) / 1024;
      if (hi && b.w > 5) {
        this.face(x, z, u, v, t, base, b.uni ? 0x9f8c81 : 0x98a2a7);
        if (profile && profile.kind === 'library' && w > 6) {
          const split = base + (y - .48 - base) * .4;
          this.face(x, z, u, v, base, split, 0xbda58d, faceMode, count + 1, 4);
          this.face(x, z, u, v, split, y - .48, wall, faceMode, count, 6);
        } else this.face(x, z, u, v, base, y - 0.48, wall, faceMode, count, b.floors);
        if (profile && w > 10) {
          const ox = (v - z) / w, oz = (x - u) / w;
          const band = (level, height, depth, tint) =>
            this.box((x + u) / 2 + ox * depth * .36, level, (z + v) / 2 + oz * depth * .36,
              w, height, depth, -Math.atan2(v - z, u - x), tint);
          band(y - .53, .56, .48, trim);
          if (dorm) {
            band(base + (y - .48 - base) / b.floors, .3, .46, 0xb39982);
            if (w > 18) {
              const cx = (x + u) / 2, cz = (z + v) / 2;
              this.box(cx + ox * .22, base, cz + oz * .22, 2.8, y - base + 1.2,
                .76, -Math.atan2(v - z, u - x), 0xb3977e);
              this.face(cx + ox * .63 + oz, cz + oz * .63 - ox,
                cx + ox * .63 - oz, cz + oz * .63 + ox, base, y, 0x466379, 3, 2, b.floors);
            }
          } else if (profile.kind === 'library') {
            band(base + (y - .48 - base) * .4, .42, .86, 0xf0e1c9);
          } else if (profile.kind === 'hall') {
            band(base + (y - .48 - base) / b.floors, .32, .65, 0xe7ddcf);
          }
        }
        this.face(x, z, u, v, y - 0.48, y, trim);
        if (b.store && w > 7 && b.h > 7 && (b.id + (i >> 1)) % 2 === 0) {
          let ax = (u - x) / w,
            az = (v - z) / w,
            tx = (x + u) / 2,
            tz = (v + z) / 2;
          if (pointIn(tx + az * 0.3, tz - ax * 0.3, p)) {
            ax = -ax;
            az = -az;
          }
          let l = Math.min(w * 0.42, 5.5);
          tx += az * 0.45;
          tz -= ax * 0.45;
          this.face(
            tx - ax * l,
            tz - az * l,
            tx + ax * l,
            tz + az * l,
            base + 2.6,
            base + 4.65,
            0xffffff,
            10 + ((b.id + i) % 15),
          );
          this.box(tx, base + 2.3, tz, l * 2 + 0.1, 0.3, 1.5, -Math.atan2(az, ax), 0xece3c7);
          if (b.x > -4110 && b.x < -3580 && b.z > 1800 && b.z < 2480 &&
              typeof campusShopfront === 'function')
            campusShopfront(this, b, tx, tz, ax, az, l, base);
        }
      } else this.face(x, z, u, v, t, y, wall, faceMode, count, b.floors, -(base - t) / 3.5);
    }
    if (b.hip) {
      this.hipRoof(b, y);
      return;
    }
    this.top(p, b.tri, y, b.roof, hi ? 6 : 0);
    if (!hi || short < 5) return;
    if (profile && profile.kind !== 'hall') campusEntrance(this, b, profile);
    const c = Math.cos(b.angle),
      s = Math.sin(b.angle);
    const roofBox = (u, v, w, d, h, col, top, mode = 0) => {
      let x = b.x + c * u + s * v,
        z = b.z - s * u + c * v;
      for (let f of [-0.5, 0.5])
        for (let l of [-0.5, 0.5]) {
          if (!pointIn(x + c * w * f + s * d * l, z - s * w * f + c * d * l, p)) return;
        }
      this.box(x, y, z, w, h, d, b.angle, col, top, mode);
    };
    if (long > 11 && b.type !== 'stadium' && !(b.campus && b.name === '본관')) {
      const k = b.apt || b.uni ? 1.4 : 0.85;
      const solar = b.d > 10 && rand() < (b.uni ? 0.61 : b.industrial ? 0.72 : b.store ? 0.32 : 0);
      let times = Math.min(8, Math.max(1, Math.floor(long / 20)));
      for (let i = 0; i < times; i++) {
        let offx = b.w * ((i + 0.5) / times - 0.5),
          offz = b.d * (solar ? -0.21 : (rand() - 0.5) * 0.34);
        let w = (2.1 + rand() * 2.6) * k,
          d = (2 + rand() * 2) * k;
        roofBox(offx, offz, w, d, (1.2 + rand() * 1.65) * k, 0xe9e3d7, b.uni ? 0x748fa4 : 0xfcf5dd);
        if (solar) {
          roofBox(
            offx,
            b.d * 0.2,
            Math.min((b.w / times) * 0.72, 14),
            Math.min(b.d * 0.32, 6),
            0.74,
            0x506175,
            0x254463,
            8,
          );
        } else if (b.d > 9 && b.w > 15) {
          roofBox(offx, offz + (offz > 0 ? -1 : 1) * (d * 0.5 + 1.5), 3.8, 1.9, 1.18, 0x607384, 0xc6d2d5, 9);
        }
      }
    }
    if (b.campus && b.name === '본관') {
      const a = -1.709,
        at = (r, f) => [-4142.25 + f * 0.9905 - r * 0.1378, 2128.65 + f * 0.1378 + r * 0.9905];
      const block = (r, f, level, w, h, d, shade, top = shade) => {
        let [x, z] = at(r, f);
        this.box(x, b.y + level, z, w, h, d, a, shade, top);
      };
      block(0, -12, 21, 25, 2.4, 8, 0xd6d0bd, 0xb3b9b2);
      const foot = surface(...at(0, 13)), rise = b.y + 3.65 - foot;
      hallSteps = { b, foot, rise };
      const steps = Math.max(10, Math.min(28, Math.ceil(rise / 0.28)));
      for (let i = 0; i < steps; i++) {
        const depth = 7.3 / steps;
        block(0, 13 - (i + 0.5) * depth, foot - b.y - 3, 27,
          3 + rise * (i + 1) / steps, depth + 0.02, i % 2 ? 0xbdb4a5 : 0xd3cbbc, 0xeae4d9);
      }
      block(0, 2.7, -4, 30.8, 7.65, 5.95, 0xe6dac4);
      // Recessed glazed lobby behind the portico.
      block(0, 0.52, 3.65, 15, 4.6, 0.55, 0x26445e);
      for (let i = -4; i <= 4; i++) {
        block(i * 1.85, 0.84, 3.65, 0.12, 4.6, 0.14, 0xdedacc);
      }
      block(0, 0.84, 6.95, 15, 0.16, 0.14, 0xdedacc);
      block(0, 1.33, 8.2, 15.6, 0.34, 2.2, 0xbab5a9);
      block(0, 2.7, 16, 31, 2, 6.5, 0xeee1cb);
      block(0, 2.7, 18, 31.7, 0.6, 6.8, 0xf5eee2);
      for (let i = -2.5; i < 3; i++) {
        const o = i * 5.02;
        block(o, 4.45, 3.5, 2.3, 0.8, 2.3, 0xdbcebd);
        const [cx, cz] = at(o, 4.45);
        campusColumn(this, cx, cz, b.y + 4.3, b.y + 15.45);
        block(o, 4.45, 15.45, 2.1, 0.55, 2.1, 0xffefdd);
      }
      for (const side of [-1, 1]) {
        block(side * 13.9, 5.1, 3.65, 1.6, 1.1, 1.48, 0xada493);
        block(side * 13.9, 5.1, 4.75, 1.45, .65, 1.32, 0x51814f);
        block(side * 9.8, 6.16, 16.35, 6.8, .15, .16, 0xc4b39e);
      }
      let [x1, z1] = at(-6, 6.05),
        [x2, z2] = at(6, 6.05);
      this.face(x1, z1, x2, z2, b.y + 16, b.y + 18, 0xffffff, 25);
      for (let i = -1; i <= 1; i++) {
        block(i * 6, -2, 21, 0.21, 6.4, 0.21, 0x576d7b);
        block(i * 6 + 1.3, -2, 25.5, 2.6, 1.67, 0.1, i ? 0x3067a5 : 0xfff8f0);
        if (i === 0) {
          const [fx, fz] = at(0, -1.92), [ex, ez] = at(2.6, -1.92);
          this.face(fx, fz, ex, ez, b.y + 25.5, b.y + 27.17, 0xffffff, 47);
        }
      }
    }
  }
  wreck(b, hi) {
    const rand = rng(b.id * 23);
    const glass = b.finish === 'glass', metal = b.finish === 'metal', tile = b.finish === 'tile';
    const slab = b.finish === 'concrete';
    this.top(b.poly, b.tri, b.y + 0.15, glass || metal ? 0x5a6064 : 0x796e69, 6);
    const angle = b.angle || 0, cos = Math.cos(angle), sin = Math.sin(angle);
    // Both LODs emit the same five major pieces before adding near-only chips.
    const n = hi ? Math.min(14, 6 + Math.round(b.w * b.d / 34)) : 5;
    for (let i = 0; i < n; i++) {
      const main = i < 5;
      const u = i ? (i === 1 ? -1 : i === 2 ? 1 : rand() * 2 - 1) * b.w * (i < 3 ? .24 : .46) : 0;
      const v = i ? (rand() - .5) * b.d * (i < 3 ? .44 : .92) : 0;
      const x = b.x + u * cos + v * sin, z = b.z - u * sin + v * cos;
      const clearance = rubbleClearance(x, z, b.poly);
      if (clearance < .43) continue;
      const span = Math.min(clearance * 1.55, main ? 4 + rand() * 7 : .65 + rand() * 1.7);
      const frame = glass && i < 2;
      const depth = span * (main ? frame ? .47 : metal ? .62 : tile ? .35 : .55 : .68);
      const yaw = angle + (rand() - .5) * (main ? 1.45 : tau);
      const h = main ? Math.min(span * .25, slab ? .85 : metal || tile ? .28 : .48) : .32;
      const base = Math.max(b.y + .17, surface(x, z));
      const first = this.pos.length,
        c = Math.cos(yaw), s = Math.sin(yaw);
      if (frame) {
        // Two rails with one surviving mullion; use the same opaque tile batch.
        const bar = span * .06;
        for (const side of [-1, 1]) {
          const offset = side * (depth - bar) * .5;
          this.box(x + s * offset, base, z + c * offset, span, bar, bar, yaw, 0x253643, 0x7195a7);
        }
        this.box(x, base, z, bar, bar, depth - 2 * bar, yaw, 0x253643, 0x7195a7);
      } else if (metal && main) {
        for (const side of [-1, 1]) {
          const offset = side * span * .25;
          this.box(x + c * offset, base, z - s * offset, span * .5, h, depth, yaw, 0x54656c, b.roof, 7);
        }
      } else {
        const tint = glass ? 0x749eaf : metal || tile ? b.roof : i % 2 ? b.color : 0xa89d95;
        this.box(x, base, z, span, h, depth, yaw, metal ? 0x54656c : 0x655d59, tint,
          tile || metal ? 7 : slab ? 6 : 0);
      }
      // Shear from the resting edge; keep every corner above the foundation.
      const slope = (rand() < .5 ? -1 : 1) * (frame ? .48 : metal ? .32 : .12 + rand() * .21);
      for (let k = first; k < this.pos.length; k += 3) {
        const along = (this.pos[k] - x) * c - (this.pos[k + 2] - z) * s;
        this.pos[k + 1] += (metal && main ? Math.abs(along) : span * .5 + Math.sign(slope) * along) * Math.abs(slope);
      }
    }
  }
  mesh() {
    let geo = new T.BufferGeometry();
    for (let [k, a] of [
      ['position', this.pos],
      ['color', this.cl],
      ['facade', this.uv],
    ])
      geo.setAttribute(k, new T.Float32BufferAttribute(a, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    let n = this.pos.length / 3,
      idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    geo.setIndex(new T.BufferAttribute(idx, 1));
    let mesh = new T.Mesh(geo, facadeMat);
    return mesh;
  }
}
function makeBlocks(t, hi) {
  if (!facadeMat) facadeMat = makeFacade();
  if (!t.bs.length) return;
  let batch = new Batch();
  for (let b of t.bs) {
    styleBuilding(b);
    b.first = batch.pos.length / 3;
    batch.build(b, hi);
    b.end = batch.pos.length / 3;
  }
  let m = batch.mesh();
  m.castShadow = hi;
  m.receiveShadow = hi;
  m.userData.tile = t;
  t.group.add(m);
  t.blocks = m;
  for (let b of t.bs) if (b.dead) m.geometry.index.array.fill(0, b.first, b.end);
  if (t.bs.some((b) => b.dead)) debrisDirty.add(t);
}
// A culled tile can go several frames without uploading. Extend its outstanding
// change range instead of losing earlier hits when another building falls.
function markChanged(attr, start, end) {
  if (end <= start) return;
  const range = attr.updateRanges[0];
  if (range) {
    end = Math.max(end, range.start + range.count);
    range.start = Math.min(range.start, start);
    range.count = end - range.start;
  } else attr.addUpdateRange(start, end - start);
  attr.needsUpdate = true;
}

// One non-indexed triangle batch per visible tile. The old indices were an
// identity sequence. A building's triangles stay untouched across later hits.
function wreckGeometry(length, previous, keep) {
  const geo = new T.BufferGeometry();
  const size = Math.max(1080, length, Math.ceil((previous?.attributes.position.count || 0) * 1.5) * 3);
  for (const key of ['position', 'normal', 'color', 'facade']) {
    const values = new Float32Array(size);
    if (keep) values.set(previous.attributes[key].array.subarray(0, keep));
    geo.setAttribute(key, new T.BufferAttribute(values, 3).setUsage(T.DynamicDrawUsage));
  }
  geo.boundingSphere = previous?.boundingSphere.clone() ?? new T.Sphere();
  previous?.dispose();
  return geo;
}

function updateWreckage(t) {
  if (!t.blocks || !t.bs.some((b) => b.dead)) {
    if (t.wreck) {
      t.wreck.geometry.dispose();
      t.group.remove(t.wreck);
      t.wreck = null;
    }
    return;
  }
  let geo = t.wreck?.geometry;
  const spans = t.wreck?.userData.spans ?? new Map();
  let keep = 0,
    dirty = Infinity;
  // Map order is triangle order. Compact only after repairs or undo.
  for (const [b, span] of spans) {
    if (!b.dead) {
      spans.delete(b);
      continue;
    }
    if (keep !== span.start) {
      for (const attr of Object.values(geo.attributes))
        attr.array.copyWithin(keep, span.start, span.start + span.size);
      span.start = keep;
      dirty = Math.min(dirty, keep);
    }
    keep += span.size;
  }
  const batch = new Batch();
  for (const b of t.bs) {
    if (!b.dead || spans.has(b)) continue;
    const offset = batch.pos.length;
    batch.wreck(b, t.lod === 2);
    spans.set(b, { start: keep + offset, size: batch.pos.length - offset });
  }
  const length = keep + batch.pos.length;
  if (!geo || length > geo.attributes.position.array.length) {
    geo = wreckGeometry(length, geo, keep);
    if (t.wreck) t.wreck.geometry = geo;
    else {
      t.wreck = new T.Mesh(geo, facadeMat);
      t.wreck.userData.spans = spans;
      t.wreck.castShadow = t.wreck.receiveShadow = t.lod === 2;
      t.group.add(t.wreck);
    }
  }
  if (batch.pos.length) {
    const { position, normal, color, facade } = geo.attributes;
    position.array.set(batch.pos, keep);
    color.array.set(batch.cl, keep);
    facade.array.set(batch.uv, keep);
    // Flat shading: compute normals only for new triangles, after rounding
    // positions to Float32, just as BufferGeometry.computeVertexNormals does.
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3(),
      n = new T.Vector3();
    for (let i = keep; i < length; i += 9) {
      a.fromArray(position.array, i);
      b.fromArray(position.array, i + 3);
      c.fromArray(position.array, i + 6);
      geo.boundingSphere.expandByPoint(a).expandByPoint(b).expandByPoint(c);
      T.Triangle.getNormal(a, b, c, n);
      for (let j = i; j < i + 9; j += 3) n.toArray(normal.array, j);
    }
    dirty = Math.min(dirty, keep);
  }
  geo.setDrawRange(0, length / 3);
  for (const attr of Object.values(geo.attributes)) markChanged(attr, dirty, length);
}
const debrisDirty = new Set(),
  idxDirty = new Set();
function toggle(b, dead) {
  b.dead = dead;
  if (!b.t.blocks || (b.sim && !showSim)) return;
  let t = b.t,
    idx = t.blocks.geometry.index;
  if (dead) idx.array.fill(0, b.first, b.end);
  else for (let i = b.first; i < b.end; i++) idx.array[i] = i;
  if (!idxDirty.has(t)) {
    t.idxMin = b.first;
    t.idxMax = b.end;
    idxDirty.add(t);
  } else {
    if (b.first < t.idxMin) t.idxMin = b.first;
    if (b.end > t.idxMax) t.idxMax = b.end;
  }
  markChanged(idx, t.idxMin, t.idxMax);
  debrisDirty.add(t);
  shadowDirty = true;
}
