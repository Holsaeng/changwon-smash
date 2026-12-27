const FUSION_WINDOW = 3;
const FUSIONS = {
  firestorm: { name: '화염 폭풍', tools: ['vortex', 'meteor'] },
  collapse: { name: '광선 붕괴', tools: ['singularity', 'laser'] },
  collision: { name: '거대 충돌', tools: ['kaiju', 'ufo'] },
  fracture: { name: '연쇄 균열', tools: ['quake', 'meteor'] },
};

// A tool can be in several recipes. Index both orders once, outside the input loop.
const fusionPairs = new Map();
for (const [id, recipe] of Object.entries(FUSIONS)) {
  const [a, b] = recipe.tools;
  if (!fusionPairs.has(a)) fusionPairs.set(a, new Map());
  if (!fusionPairs.has(b)) fusionPairs.set(b, new Map());
  fusionPairs.get(a).set(b, id);
  fusionPairs.get(b).set(a, id);
}

const fusionInput = {
  pending: null,
  clear() {
    this.pending = null;
  },
  // Only deliberate casts enter here. The caller supplies unpaused foreground
  // seconds. A visual delay never consumes the player's three-second window.
  cast(tool, x, z, r, now) {
    const first = this.pending;
    this.clear();
    const pairs = fusionPairs.get(tool);
    if (!pairs) return null;
    const id = first && pairs.get(first.tool);
    if (
      id &&
      now >= first.at &&
      // Millisecond timestamps expressed in seconds can miss an exact deadline by one ULP.
      now - first.at <= FUSION_WINDOW + 1e-9 &&
      Math.hypot(x - first.x, z - first.z) <= first.r
    ) {
      let delay;
      if (tool === 'meteor') delay = 0.48;
      else if (first.tool === 'meteor') delay = Math.max(0, first.at + 0.48 - now);
      else delay = id === 'collision' ? 0.32 : 0.24;
      return { id, name: FUSIONS[id].name, x, z, r: Math.max(first.r, r) * 1.2, delay };
    }
    this.pending = { tool, x, z, r, at: now };
    return null;
  },
};

// A delayed wave is independent of the currently selected tool. An intact
// building with pending === false can already have a hit AND a repair queued.
function fusionTargets(x, z, r) {
  return findAreaTargets(x, z, r, null, (b) => !b.dead && b.pending == null);
}
