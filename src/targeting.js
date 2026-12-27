// Keep the same footprint test for the cursor, direct hits and fusion waves.
function findAreaTargets(x, z, r, b, eligible) {
  const victims = [];
  nearby(x, z, r + 160, (q) => {
    if (!eligible(q)) return;
    const d = Math.hypot(q.x - x, q.z - z);
    if (q === b || d <= r || (d < 150 && pointIn(x, z, q.poly))) victims.push({ b: q, d: q === b ? -1 : d });
  });
  return victims;
}

// Both the cursor estimate and castAt use this exact selection, including
// pending changes from effects that have not finished animating yet.
function findCastTargets(x, z, r, b, restore) {
  const victims = findAreaTargets(x, z, r, b, (q) => (q.pending ?? q.dead) === restore);
  if (tool === 'bolt') return chainTargets(victims, power);
  if (tool === 'smash' && power !== 2 && victims.length > 1) {
    victims.sort((a, b) => a.d - b.d);
    victims.length = 1;
  }
  return victims;
}

// From the pointed roof, jump to the nearest unvisited roof within reach.
function chainTargets(pool, size) {
  const limit = [6, 14, 26][size],
    reach = [62, 88, 118][size];
  const chain = [];
  while (pool.length && chain.length < limit) {
    const prev = chain.at(-1)?.b;
    let best = -1,
      distance = prev ? reach ** 2 : Infinity;
    for (let i = 0; i < pool.length; i++) {
      const { b, d } = pool[i];
      const cost = prev ? (b.x - prev.x) ** 2 + (b.z - prev.z) ** 2 : d;
      if (cost < distance) {
        best = i;
        distance = cost;
      }
    }
    if (best < 0) break;
    chain.push(pool[best]);
    pool[best] = pool[pool.length - 1];
    pool.pop();
  }
  return chain;
}
