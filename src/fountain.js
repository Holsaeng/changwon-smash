// Reuse the existing plaza instances. Never rebuild the live fountain, hit
// geometry, or spray particles while its visual transition is running.
const animateFountain = (() => {
  const transform = new THREE.Matrix4(), mat = new THREE.Matrix4();
  const scale = new THREE.Vector3(), tint = new THREE.Color();
  const smooth = (u) => {
    u = Math.max(0, Math.min(1, u));
    return u * u * (3 - 2 * u);
  };

  return function animateFountain(tx) {
    const { item, t, restoring, reduced, tool, animClock, fountainJets, glows, glowIds,
      glowsMesh, rounds, roundIds, roundsMesh, solids, iSolids, solidsMesh, ZERO_MAT } = tx;
    const dx = item.x - tx.x, dz = item.z - tx.z;
    const distance = Math.hypot(dx, dz);
    const ax = distance > 0.01 ? dx / distance : 1, az = distance > 0.01 ? dz / distance : 0;
    const pinch = !restoring && tool === 'collapse';
    const bolt = !restoring && tool === 'bolt';
    const baseY = item.y + 2.65;
    const sink = restoring || reduced ? 0 : smooth((t - 0.69) / 0.56);
    const brightness = restoring ? smooth(t / (reduced ? 0.38 : 0.9)) : 1 - smooth(t / (reduced ? 0.38 : 0.74));

    // Tip the spire as one rigid piece around its foot. Keep the basin until
    // the last concentric wave has reached its lip.
    if (!restoring && !reduced) {
      const fall = smooth((t - (bolt ? 0.16 : 0.03)) / 0.62);
      const angle = (tool === 'meteor' ? 1.52 : 1.2) * fall;
      scale.set(az, 0, -ax);
      transform.makeRotationAxis(scale, angle);
      const foot = item.y + 6;
      transform.setPosition(item.x + ax * fall * 3, foot - fall * 7, item.z + az * fall * 3);
      transform.scale(scale.setScalar(1 - smooth((t - 0.49) / 0.29)));
      transform.multiply(mat.makeTranslation(-item.x, -foot, -item.z));
      for (const id of iSolids[item.id]) {
        const src = solids[id].mat;
        if (src.elements[13] > foot) mat.multiplyMatrices(transform, src);
        else {
          // The coping stones stay seated on the sinking basin.
          mat.copy(src);
          mat.elements[13] -= 7 * sink;
        }
        solidsMesh.setMatrixAt(id, mat);
      }
      for (const id of roundIds) {
        const src = rounds[id].mat;
        if (src.elements[13] > foot) mat.multiplyMatrices(transform, src);
        else {
          mat.copy(src);
          const offset = tool === 'fracture' ? 1.6 * Math.sin(t * 19) * fall * (1 - sink) : 0;
          mat.elements[13] += offset - 7 * sink;
        }
        roundsMesh.setMatrixAt(id, mat);
      }
    }

    // Existing 16 + 8 illuminated rim segments become two expanding crests.
    // The normal light update resumes as soon as the repair animation ends.
    for (const id of glowIds) {
      const g = glows[id];
      if (g.role === 'jet') continue;
      if (reduced || restoring || g.role === 'monumentGlow') {
        const light = bolt && !reduced ? 1.4 * (1 - smooth(Math.abs(t - g.phase * 0.026) / 0.09)) : 0;
        if (!restoring) {
          if (reduced) mat.copy(g.mat);
          else mat.multiplyMatrices(transform, g.mat);
          glowsMesh.setMatrixAt(id, brightness > 0 ? mat : ZERO_MAT);
        }
        tint.setHex(g.color).multiplyScalar(0.17 + 0.83 * brightness + light);
        glowsMesh.setColorAt(id, tint);
        continue;
      }
      const e = g.mat.elements;
      const outer = e[13] < item.y + 4;
      const progress = (t - (outer ? 0.04 : 0.28)) / 0.88;
      if (progress <= 0 || progress >= 1) {
        glowsMesh.setMatrixAt(id, ZERO_MAT);
        continue;
      }
      const u = pinch ? 1 - progress : progress;
      const radius = 4 + 14 * u;
      const width = Math.sin(progress * Math.PI);
      const ratio = radius / (outer ? 16.2 : 4.4);
      mat.copy(g.mat).scale(scale.set(ratio, width * 2, width * 0.6));
      mat.setPosition(item.x + (e[12] - item.x) * ratio, baseY + width * 0.45 - sink * 7,
        item.z + (e[14] - item.z) * ratio);
      glowsMesh.setMatrixAt(id, mat);
      glowsMesh.setColorAt(id, tint.setHex(outer ? 0xceffff : 0x6eeaff));
    }

    for (const jet of fountainJets) {
      if (jet.itemId !== item.id) continue;
      const inner = jet.baseH > 5;
      if (!inner && !restoring && tx.tier >= 2) {
        glowsMesh.setMatrixAt(jet.idx, ZERO_MAT);
        continue;
      }
      const delay = (inner ? 0 : restoring ? 0.3 : 0.13) + 0.045 * (1 + Math.sin(jet.phase));
      const age = Math.max(0, t - delay);
      const fall = reduced || restoring ? 0 : Math.min(1, (age / (inner ? 0.58 : 0.38)) ** 2);
      const strength = reduced ? (restoring ? 1 : 0) : restoring ? smooth(age / 0.53) : 1 - fall;
      if (!strength) {
        glowsMesh.setMatrixAt(jet.idx, ZERO_MAT);
        continue;
      }
      const h = jet.baseH * strength * (0.68 + 0.36 * Math.sin(animClock * 3.8 + jet.phase));
      const shift = h * 0.5 * Math.sin(jet.tilt) + (pinch ? 4 : -2) * fall;
      const drift = (tool === 'meteor' ? 6 : 2) * fall;
      mat.copy(glows[jet.idx].mat).scale(scale.set(1 + fall, h / jet.baseH, 1 + fall));
      mat.setPosition(jet.x + jet.forward.x * shift + ax * drift,
        jet.baseY + (baseY - jet.baseY) * fall + h * 0.5 * Math.cos(jet.tilt),
        jet.z + jet.forward.z * shift + az * drift);
      glowsMesh.setMatrixAt(jet.idx, mat);
      glowsMesh.setColorAt(jet.idx, tint.setHex(inner ? 0xd0ffff : 0x64e8ff).multiplyScalar(reduced ? brightness : 1));
    }
  };
})();
