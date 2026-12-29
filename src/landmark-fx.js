// The bridge, floodlights, scoreboard and fountain share a single detail
// budget. Gameplay state is committed immediately by the owning structure.
const landmarkAnimations = new Map();

function endLandmarkFx(key) {
  landmarkAnimations.delete(key);
}

function cancelLandmarkFx(key) {
  const entry = landmarkAnimations.get(key);
  if (!entry) return;
  endLandmarkFx(key);
  entry.tx.cancel();
}

function clearLandmarkFx() {
  for (const key of landmarkAnimations.keys()) cancelLandmarkFx(key);
}

function beginLandmarkFx(key, x, z, tx) {
  cancelLandmarkFx(key);
  const mobile = fx.mobileLoad > 0;
  const limit = mobile ? 2 : 5;
  const eye = camera.position;
  const distance = (eye.x - x) ** 2 + (eye.z - z) ** 2 + eye.y ** 2;
  if (distance > (mobile ? 1700 : 2300) ** 2) return false;
  if (landmarkAnimations.size >= limit) {
    let farthest, far = distance;
    for (const [id, item] of landmarkAnimations) {
      const d = (eye.x - item.x) ** 2 + (eye.z - item.z) ** 2 + eye.y ** 2;
      if (d > far) {
        farthest = id;
        far = d;
      }
    }
    if (!farthest) return false;
    cancelLandmarkFx(farthest);
  }
  landmarkAnimations.set(key, { x, z, tx });
  return true;
}
