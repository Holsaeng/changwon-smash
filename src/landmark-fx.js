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

function landmarkTier() {
  if (!fx.mobileLoad) return 0;
  return fx.slowFrames >= 10 ? 3 : fx.slowFrames >= 6 ? 2 : fx.slowFrames >= 3 ? 1 : 0;
}

function updateLandmarkBudget() {
  if (!landmarkAnimations.size) return;
  const tier = landmarkTier();
  // Never reintroduce discarded particles halfway through a fall.
  for (const { tx } of landmarkAnimations.values()) tx.tier = Math.max(tx.tier, tier);
  if (tier === 3 && landmarkAnimations.size > 1) {
    const eye = camera.position;
    let nearest, best = Infinity;
    for (const [key, item] of landmarkAnimations) {
      const d = (eye.x - item.x) ** 2 + (eye.z - item.z) ** 2;
      if (d < best) { best = d; nearest = key; }
    }
    for (const key of landmarkAnimations.keys()) if (key !== nearest) cancelLandmarkFx(key);
  }
}

function beginLandmarkFx(key, x, z, tx) {
  cancelLandmarkFx(key);
  const mobile = fx.mobileLoad > 0;
  tx.tier = landmarkTier();
  const limit = mobile ? (tx.tier === 3 ? 1 : 2) : 5;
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
