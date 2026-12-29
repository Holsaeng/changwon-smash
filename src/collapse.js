// Transient building silhouettes. Keep the original debris simulation and all
// gameplay randomness independent of the camera, the detail cap and motion settings.
function collapseLimit(fx) {
  return fx.mobileLoad > 0 ? (fx.limitDetails ? 3 : 6) : fx.collapses.max;
}

function collapseDistance(eye, b) {
  return (eye.x - b.x) ** 2 + (eye.y - b.y - b.h / 2) ** 2 + (eye.z - b.z) ** 2;
}

function trimCollapses(fx) {
  const pool = fx.collapses;
  const limit = collapseLimit(fx);
  if (pool.live.length <= limit) return;
  // The camera can move between the hit and the first slow frame. Retire
  // the farthest silhouettes permanently, without changing building state.
  for (const p of pool.live) p.dist2 = collapseDistance(fx.camera.position, p);
  while (pool.live.length > limit) {
    let far = pool.live[0];
    for (const p of pool.live) if (p.dist2 >= far.dist2) far = p;
    pool.sweep((p) => p !== far);
  }
}

function startCollapse(fx, b, x, z, wall, roof, tool) {
  const eye = fx.camera.position;
  const dist2 = collapseDistance(eye, b);
  const mobile = fx.mobileLoad > 0;
  if (dist2 > (mobile ? 1150 : 1500) ** 2 || Math.min(b.w, b.d) < 3) return;
  const pool = fx.collapses;
  const limit = collapseLimit(fx);
  trimCollapses(fx);
  let p;
  if (pool.live.length < limit) p = pool.alloc();
  else {
    // Fixed, small budget. Avoid sorting or allocating a list of all victims.
    for (const other of pool.live) if (!p || other.dist2 > p.dist2) p = other;
    if (dist2 >= p.dist2) return;
  }
  p.dist2 = dist2;
  p.x = b.x;
  p.z = b.z;
  p.y = b.y;
  p.w = Math.min(b.w * 0.9, 68);
  p.d = Math.min(b.d * 0.9, 68);
  p.h = b.h;
  p.t = 0;
  p.angle = b.angle || 0;
  p.wall = wall;
  p.roof = roof;
  p.tall = b.h >= 24;
  p.finish = b.finish;
  p.tool = tool;
  p.trim = 0;
  const away = Math.atan2(b.z - z, b.x - x);
  p.dx = Math.cos(away);
  p.dz = Math.sin(away);
  // World impact vector expressed in the building's local X/Z axes.
  p.pitch = Math.sin(away + p.angle);
  p.roll = -Math.cos(away + p.angle);
}

CityFX.prototype.clearCollapse = function (x, z, radius) {
  this.collapses.sweep((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > radius * radius);
};

const floorTransform = new T.Matrix4();
const windowTransform = new T.Matrix4();
const collapseTint = new T.Color();
const exposedCore = new T.Color(0x433e40);
const fractureMatrix = new T.Matrix4();

// Draw on the side facing the hit, expressed in normalized panel coordinates.
// Reuse the panel pose to keep the seams attached throughout the fall.
function facadeSplit(fx, p, t) {
  const electric = p.tool === 'bolt' || p.tool === 'laser';
  const glazing = p.finish === 'glass';
  const side = Math.abs(p.roll) > Math.abs(p.pitch);
  const face = (side ? p.roll : -p.pitch) < 0 ? -0.51 : 0.51;
  const lit = p.trim < 3 && t < 0.12 && (electric || glazing);
  const tint = lit ? (electric ? cyan : ice) : exposedCore;
  const count = p.trim >= 6 || p.tool === 'laser' || p.tool === 'quake' ? 1 : glazing ? 4 : 2;
  for (let i = 0; i < count; i++) {
    const angle = p.tool === 'laser' ? -0.28 : p.tool === 'bolt' ? Math.PI / 2 :
      p.tool === 'quake' ? 0.04 : i === 0 ? 0.65 : i === 1 ? 2.1 : i === 2 ? 3.38 : 5.23;
    const length = count === 1 ? 0.88 : i < 2 ? 0.42 : 0.29;
    const x = count === 1 ? 0 : Math.cos(angle) * length / 2;
    const y = count === 1 ? 0 : Math.sin(angle) * length / 2 - 0.05;
    fractureMatrix.makeRotationY(side ? -Math.PI / 2 : 0);
    windowTransform.makeRotationZ(angle).scale(scale.set(length, lit ? 0.032 : 0.019, 0.027));
    fractureMatrix.multiply(windowTransform).setPosition(side ? face : x, y, side ? x : face);
    matrix.multiplyMatrices(floorTransform, fractureMatrix);
    (lit ? fx.flares : fx.cubes).push(tint);
  }
}

// Reuse the panel's transform so the two illuminated window rows follow the
// tilting wall exactly. Extinguish the lower row first, then the upper row.
function floorLights(fx, brightness) {
  if (brightness <= 0) return;
  floorTransform.copy(matrix);
  collapseTint.copy(cream).multiplyScalar(brightness);
  for (let side = -1; side <= 1; side += 2) {
    for (let row = -1; row <= 1; row += 2) {
      windowTransform.makeScale(0.32, 0.19, 0.04).setPosition(row * 0.23, 0, side * 0.515);
      matrix.multiplyMatrices(floorTransform, windowTransform);
      fx.flares.push(collapseTint);
    }
  }
}

function drawCollapse(fx, p) {
  const t = p.t;
  if (t >= 0.8) return false;
  const fall = smooth((t - (p.tall ? 0.19 : 0.1)) / (p.tall ? 0.61 : 0.56));
  const settle = 1 - fall;
  if (settle <= 0) return false;
  const motion = fx.reducedMotion ? 0 : 1;
  if (fx.mobileLoad) p.trim = Math.max(p.trim, fx.slowFrames || 0, fx.limitDetails ? 6 : 0);
  const quake = p.tool === 'quake' || p.tool === 'fracture';
  const pull = p.tool === 'vortex' || p.tool === 'singularity';
  const slab = p.finish === 'concrete';
  const crush = motion && (slab || quake) ? smooth((t - 0.025) / 0.25) * 0.48 : 0;
  const tip = motion * smooth((t - 0.05) / 0.34) * settle;
  const lift = p.tall ? 0 : motion * Math.sin(Math.PI * sat(t / 0.38)) * Math.min(4, p.h * 0.29);
  const travel = motion * Math.min(16, p.h * 0.47) * smooth(t / 0.72) * (pull ? -1 : 1);
  const flash = fx.reducedMotion ? 0 : 1 - smooth(t / 0.09);
  const width = p.w * (1 - fall * 0.55);
  const depth = p.d * (1 - fall * 0.55);
  const lower = p.h * settle * 0.5 * (1 - crush);
  const height = lower + p.h * settle * 0.5;
  const stride = p.tall ? 0.31 : 0.8;
  for (let tier = 0; tier < 2; tier++) {
    const offset = travel * (tier ? stride : -0.15);
    const tilt = tip * (tier ? stride * (slab ? smooth((t - 0.1) / 0.2) : 1) : -0.19) * (pull ? -1 : 1);
    const size = tier ? height - lower : lower;
    const band = (tier ? lower : 0) + size * 0.5;
    collapseTint.copy(p.wall).multiplyScalar((tier ? 1 : 0.8) + flash * 0.6);
    fx.boxPart(p.x + p.dx * offset, p.y + band, p.z + p.dz * offset,
      p.angle, p.pitch * tilt, p.roll * tilt, 0, 0, 0,
      width, size, depth, collapseTint, fx.panels);
    if (motion && (slab || p.finish === 'glass')) {
      floorTransform.copy(matrix);
      if (tier && slab && t < 0.52) {
        windowTransform.makeScale(1.025, 0.055, 1.025).setPosition(0, -0.48, 0);
        matrix.multiplyMatrices(floorTransform, windowTransform);
        fx.cubes.push(exposedCore);
      }
      if (tier === +(p.finish === 'glass' && !quake) && t < 0.31) facadeSplit(fx, p, t);
      matrix.copy(floorTransform);
    }
    if (fx.isDark) floorLights(fx, 1 - smooth((t - 0.07 - tier * 0.13) / 0.12));
  }
  const tilt = tip * (p.tall ? 0.38 : 1.18);
  const slide = p.finish === 'tile' && !pull ? motion * Math.min(p.w * 0.32, 4) * smooth(t / 0.26)
    : travel * (pull ? 1.7 : p.tall ? 0.42 : 1.25);
  if (motion && p.finish === 'metal' && p.trim < 10) {
    // Two rigid half sheets meet at a shared fold running along the roof.
    const fold = 0.86 * Math.sin(Math.PI * sat(t / 0.55));
    const half = width * 0.26;
    const sign = p.roll < 0 ? -1 : 1;
    for (const side of [-1, 1]) {
      const roll = sign === side ? sign * fold : 0;
      fx.boxPart(p.x + p.dx * slide, p.y + height + lift, p.z + p.dz * slide,
        p.angle, 0, roll, side * half * Math.cos(roll), side * half * Math.sin(roll), 0,
        half * 2, Math.min(0.64, height * 0.1), depth * 1.04, p.roof);
    }
    return true;
  }
  fx.boxPart(p.x + p.dx * slide, p.y + height + lift, p.z + p.dz * slide,
    p.angle, p.pitch * tilt, p.roll * tilt, 0, 0, 0,
    width * 1.04, Math.min(1.8, height * 0.1), depth * 1.04, p.roof);
  return true;
}
