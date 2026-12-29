// Transient building silhouettes. Keep the original debris simulation and all
// gameplay randomness independent of the camera, the detail cap and motion settings.
function startCollapse(fx, b, x, z, wall, roof) {
  const eye = fx.camera.position;
  const dist2 = (eye.x - b.x) ** 2 + (eye.y - b.y - b.h / 2) ** 2 + (eye.z - b.z) ** 2;
  const mobile = fx.mobileLoad > 0;
  if (dist2 > (mobile ? 1150 : 1500) ** 2 || Math.min(b.w, b.d) < 3) return;
  const pool = fx.collapses;
  const limit = fx.limitDetails ? 3 : mobile ? 6 : pool.max;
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
  const tip = motion * smooth((t - 0.05) / 0.34) * settle;
  const lift = p.tall ? 0 : motion * Math.sin(Math.PI * sat(t / 0.38)) * Math.min(4, p.h * 0.29);
  const travel = motion * Math.min(16, p.h * 0.47) * smooth(t / 0.72);
  const flash = fx.reducedMotion ? 0 : 1 - smooth(t / 0.09);
  const width = p.w * (1 - fall * 0.55);
  const depth = p.d * (1 - fall * 0.55);
  const height = p.h * settle;
  const stride = p.tall ? 0.31 : 0.8;
  for (let tier = 0; tier < 2; tier++) {
    const offset = travel * (tier ? stride : -0.15);
    const tilt = tip * (tier ? stride : -0.19);
    const band = (tier ? 0.75 : 0.25) * height;
    collapseTint.copy(p.wall).multiplyScalar((tier ? 1 : 0.8) + flash * 0.6);
    fx.boxPart(p.x + p.dx * offset, p.y + band, p.z + p.dz * offset,
      p.angle, p.pitch * tilt, p.roll * tilt, 0, 0, 0,
      width, height * 0.5, depth, collapseTint, fx.panels);
    if (fx.isDark) floorLights(fx, 1 - smooth((t - 0.07 - tier * 0.13) / 0.12));
  }
  const tilt = tip * (p.tall ? 0.38 : 1.18);
  const slide = travel * (p.tall ? 0.42 : 1.25);
  fx.boxPart(p.x + p.dx * slide, p.y + height + lift, p.z + p.dz * slide,
    p.angle, p.pitch * tilt, p.roll * tilt, 0, 0, 0,
    width * 1.04, Math.min(1.8, height * 0.1), depth * 1.04, p.roof);
  return true;
}
