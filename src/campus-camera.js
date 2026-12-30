// Keep the exploration lens separate from orbit values used by saved views and tile LOD.
let campusLens = null;

// Fixed landscape comparison views. Coordinates are in metres on the game map.
// [label, eye X, eye Z, height above ground, subject X, subject Z, subject height]
const campusViews = [
  ['본관 정면', -4097.68, 2134.85, 2.4, -4142, 2129, 10],
  ['본관 측면', -4097, 2184, 33, -4157, 2128, 10],
  ['중앙도서관', -4301, 2142, 38, -4327, 2078, 17],
  ['한마생활관 전경', -4238, 1860, 93, -4310, 1778, 13],
  ['한마상', -4082, 2141, 4, -4085, 2129, 4.5],
  ['월영지 서안', -4054, 2169, 9, -4021, 2158, 0],
  ['월영지 동안', -4001, 2146, 16, -4026, 2159, 0],
  ['정문', -3936, 2131, 7, -3960, 2122, 3],
  ['도서관 동쪽 입면', -4247, 2097, 41, -4327, 2079, 17],
  ['생활관 중정', -4314, 1795, 16, -4342, 1764, 10],
  ['본관에서 내려다본 광장', -4139, 2129, 10, -4085, 2129, 2],
  // Oblique photographs use an absolute camera elevation and fitted lens.
  // See docs/campus-10.md for reference dimensions and residuals.
  ['본관 북동쪽 전경', -4044, 2058, { y: 54.14, yaw: 2.3198, tilt: .074, fov: 67.88 }],
  ['공과대에서 본 캠퍼스', -4027, 2252, { y: 87.91, yaw: .8421, tilt: -.24586, fov: 51.3 }],
  ['본관 중앙 현관', -4090, 2136.16, { y: 34.33, yaw: 1.42822, tilt: .11598, fov: 29.04 }],
];

function visitCampusView(index) {
  if (!campusViews[index]) return;
  const [, x, z, height, tx, tz, offset] = campusViews[index];
  setCampusCamera('fly');
  if (campusLens?.mode !== 'fly') return;
  const shot = typeof height === 'object' ? height : null;
  Object.assign(nav, { x, z, yaw: shot?.yaw ?? Math.atan2(x - tx, z - tz) });
  Object.assign(cam, nav);
  const ground = surface(x, z);
  campusLens.height = shot ? shot.y - ground : height;
  campusLens.fov = shot?.fov ?? 68;
  campusLens.tilt = shot?.tilt ?? Math.atan2(surface(tx, tz) + offset - ground - height, Math.hypot(x - tx, z - tz));
  updateCamera(0);
  refreshTiles(true);
}

function campusCameraMode() {
  return campusLens?.mode ?? 'orbit';
}

function campusZoomLimit(x, z) {
  return Math.abs(x + 4095) <= 500 && Math.abs(z - 2164) <= 500 ? 38 : 98;
}

function setCampusCamera(mode) {
  if (mode === campusCameraMode() || !['orbit', 'walk', 'fly'].includes(mode)) return;
  if (mode !== 'orbit' && (inTour() || timeAttack.active)) return;
  keys.clear();
  pointers.clear();
  hover = null;
  actionHeld = false;
  world.classList.remove('grabbing');
  if (mode === 'orbit') {
    Object.assign(nav, campusLens.returnView);
    campusLens = null;
  } else {
    if (followMode) setFollowMode(false);
    rotating = false;
    const returnView = campusLens?.returnView ?? { ...nav };
    if (!campusLens || mode === 'walk') {
      // Look straight down the centre line of the main steps from the plaza.
      Object.assign(nav, { x: -4097.68, z: 2134.85, dist: 155, yaw: 1.4325, pitch: 0.64 });
    }
    campusLens = { mode, returnView, tilt: mode === 'walk' ? 0.3 : -0.99, height: mode === 'walk' ? 1.8 : 96 };
  }
  Object.assign(cam, nav);
  document.dispatchEvent(new CustomEvent('campus-camera', { detail: mode }));
}

function campusLift(dy) {
  if (campusLens.mode === 'fly') campusLens.height = clamp(campusLens.height + dy, 2, 360);
}

function campusDrag(dx, dy) {
  if (pointers.size > 1) return campusLift(-dy * 0.16);
  nav.yaw -= dx * 0.005;
  campusLens.tilt = clamp(campusLens.tilt - dy * 0.004, -1.49, 1.49);
}

function campusBlocked(x, z) {
  if (campusObstacle(x, z) || hallObstacle(x, z)) return true;
  let blocked = false;
  nearby(x, z, 120, (b) => {
    if (!blocked && !b.dead && pointIn(x, z, b.poly)) blocked = true;
  });
  return blocked;
}

function campusMove(dt) {
  const first = pointers.size === 1 && pointers.values().next().value;
  const hold = first && clock - first.time >= 0.2 && (!first.moved || first.walking);
  if (hold) first.walking = true;
  const forward = Number(!!hold || keys.has('KeyW') || keys.has('ArrowUp')) -
    Number(keys.has('KeyS') || keys.has('ArrowDown'));
  const side = Number(keys.has('KeyD') || keys.has('ArrowRight')) -
    Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  campusLift((Number(keys.has('KeyE')) - Number(keys.has('KeyQ'))) * dt * 45);
  if (!forward && !side) return;
  const walk = campusLens.mode === 'walk';
  const speed = dt * (walk ? 6 : 52) / Math.hypot(forward, side);
  const c = Math.cos(nav.yaw), s = Math.sin(nav.yaw);
  const x = clamp(nav.x + (side * c - forward * s) * speed, -4595, -3595);
  const z = clamp(nav.z - (side * s + forward * c) * speed, 1664, 2664);
  if (walk) {
    // Keep long frames from skipping the narrow railings. Slide along a free axis.
    const steps = Math.max(1, Math.ceil(dt * 6 / walkerRadius));
    const dx = (x - nav.x) / steps, dz = (z - nav.z) / steps;
    for (let i = 0; i < steps; i++) {
      const nx = nav.x + dx, nz = nav.z + dz;
      if (!campusBlocked(nx, nz)) {
        nav.x = nx;
        nav.z = nz;
      } else if (Math.abs(dx) > 1e-8 && !campusBlocked(nx, nav.z)) nav.x = nx;
      else if (Math.abs(dz) > 1e-8 && !campusBlocked(nav.x, nz)) nav.z = nz;
      else break;
    }
    return;
  }
  nav.x = x;
  nav.z = z;
}

function campusPose(y) {
  if (campusLens.mode === 'walk') y = campusDeckHeight(cam.x, cam.z, hallWalkHeight(cam.x, cam.z, y));
  const { tilt, height } = campusLens;
  const reach = Math.cos(tilt);
  camera.position.set(cam.x, y + height, cam.z);
  camera.lookAt(cam.x - reach * Math.sin(cam.yaw), y + height + Math.sin(tilt), cam.z - reach * Math.cos(cam.yaw));
}
