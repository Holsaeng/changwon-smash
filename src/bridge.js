// OSM alignment, including both approaches. Dimensions inspired by the Machang
// Bridge (https://www.cerik.re.kr/board/debate/1450). Stylized for map scale.
window.createMachangBridge = function createMachangBridge(scene) {
  const T = THREE,
    V = T.Vector3,
    up = new V(0, 1, 0);
  const groundY = (x, z) => (typeof surface === 'function' ? surface(x, z) : 0);
  const path = new T.CatmullRomCurve3(
    [
      [-1707.7, 4456],
      [-1532, 4471],
      [-1420, 4477.5],
      [-1356, 4475.2],
      [-1299, 4469.4],
      [-1246, 4460],
      [-1185, 4446],
      [-1100, 4419],
      [-1024, 4390],
      [-950, 4354],
      [-858, 4303],
      [-744, 4234],
      [-575, 4129],
      [-380, 4007.5],
      [-202, 3897],
      [-95, 3831],
      [-19, 3791],
      [72, 3751],
      [168, 3727],
      [252, 3718],
      [326, 3717],
    ].map(([x, z]) => new V(x, 0, z)),
  );
  path.arcLengthDivisions = 600;
  const length = path.getLength(),
    center = path.getLengths(600)[360];
  const group = new T.Group();
  group.name = '마창대교';
  const west = groundY(-1707.7, 4456) + 0.6,
    east = groundY(326, 3717) + 0.6;
  function roadLevel(d) {
    const dc = Math.max(0, Math.min(length, d));
    const spanLen = dc < center ? center : length - center;
    const t = (dc - center) / spanLen;
    return 69 - (69 - (dc < center ? west : east)) * t * t;
  }
  function roadSlope(d) {
    const dc = Math.max(0, Math.min(length, d));
    const spanLen = dc < center ? center : length - center;
    const t = (dc - center) / spanLen;
    const drop = 69 - (dc < center ? west : east);
    return (-2 * drop * t) / spanLen;
  }
  function at(d, offset = 0, y = roadLevel(d)) {
    const u = Math.max(0, Math.min(1, d / length));
    const v = path.getPointAt(u),
      f = path.getTangentAt(u);
    return v.set(v.x - f.z * offset, y, v.z + f.x * offset);
  }

  // Partition [0, length] into 10 logical structural zones, with zones 3 and 6
  // centered strictly on the West and East H-pylons (center +- 200).
  const dW = center - 200,
    dE = center + 200,
    halfP = 45;
  const wEnd = dW - halfP,
    eStart = dE + halfP,
    eLen = length - eStart;
  const zoneSpecs = [
    ['마창대교 서측 진입교', 0, wEnd * 0.36, false, 350],
    ['마창대교 서측 접속교', wEnd * 0.36, wEnd * 0.72, false, 350],
    ['마창대교 서측 사장교', wEnd * 0.72, wEnd, false, 350],
    ['마창대교 서측 주탑', dW - halfP, dW + halfP, true, 500],
    ['마창대교 중앙 주경간 서측', dW + halfP, center, false, 350],
    ['마창대교 중앙 주경간 동측', center, dE - halfP, false, 350],
    ['마창대교 동측 주탑', dE - halfP, dE + halfP, true, 500],
    ['마창대교 동측 사장교', eStart, eStart + eLen * 0.3, false, 350],
    ['마창대교 동측 접속교', eStart + eLen * 0.3, eStart + eLen * 0.65, false, 350],
    ['마창대교 동측 진입교', eStart + eLen * 0.65, length, false, 350],
  ];
  const zones = [];
  const zoneSamples = [];
  for (let id = 0; id < zoneSpecs.length; id++) {
    const [name, d0, d1, isPylon, val] = zoneSpecs[id];
    const mid = (d0 + d1) * 0.5;
    const p = at(mid);
    const radius = isPylon ? 54 : Math.max(48, (d1 - d0) * 0.5);
    zones.push({ id, name, x: p.x, y: p.y, z: p.z, d0, d1, radius, isPylon, val, dead: false, fallId: 0 });
    const pts = [];
    for (let s = 0; s <= 4; s++) {
      const q = at(d0 + (d1 - d0) * (s / 4));
      pts.push(q.x, q.z);
    }
    zoneSamples.push(pts);
  }
  function zoneIndexAt(d) {
    const dc = Math.max(0, Math.min(length, d));
    for (let i = 0; i < zones.length; i++) {
      if (dc <= zones[i].d1 || i === zones.length - 1) return i;
    }
    return zones.length - 1;
  }

  // Keep the miniature in three draw calls. Posts, signs, facades and stays
  // share one unit cube. Each member records its owning zone, matrix and tint.
  const solids = [],
    lights = [],
    stays = [],
    cube = new T.BoxGeometry(1, 1, 1);
  const basis = (d) => path.getTangentAt(Math.max(0, Math.min(1, d / length)));
  let curZone = 0,
    curPylon = -1,
    curU = 0;
  function span(a, b, width, depth, color, batch = solids, axis = up, extra = 0) {
    const forward = b.clone().sub(a),
      len = forward.length();
    if (len < 0.01) return;
    forward.divideScalar(len);
    const right = new V().crossVectors(axis, forward).normalize();
    const vertical = new V().crossVectors(forward, right);
    const mat = new T.Matrix4().makeBasis(right, vertical, forward);
    mat.scale(new V(width, depth, len + extra)).setPosition(a.lerp(b, 0.5));
    batch.push({ mat, color, zoneId: curZone, pylonZoneId: curPylon, u: curU });
  }
  function column(d, r, lo, hi, width, depth, color, batch = solids) {
    span(at(d, r, lo), at(d, r, hi), width, depth, color, batch, basis(d));
  }
  function cross(d, r1, r2, y, w, h, c, batch = solids) {
    span(at(d, r1, y), at(d, r2, y), w, h, c, batch);
  }
  const chalk = 0xf8f3e7,
    steel = 0x526e87,
    blue = 0x2b6681,
    stone = 0xc6d1da;
  const lanes = 0x596476,
    white = 0xfff7e0,
    amber = 0xffba43,
    beacon = 0xff5149;
  const cuts = [];
  const segments = Math.ceil(length / 26);
  for (let i = 0; i < segments; i++) {
    const a = (length * i) / segments,
      b = (length * (i + 1)) / segments;
    curZone = zoneIndexAt((a + b) * 0.5);
    curPylon = -1;
    // Cross sections belong to the standing bank. Use the actual segment
    // boundary, not the approximate gameplay hit radius.
    if (curZone !== zoneIndexAt(a - 0.5 * length / segments)) cuts.push({ d: a, right: curZone });
    const run = (r, y, w, h, c, batch = solids, over = 0.54) =>
      span(at(a, r, roadLevel(a) + y), at(b, r, roadLevel(b) + y), w, h, c, batch, up, over);
    run(0, -3.7, 19, 3.5, blue);
    run(0, -1.75, 25, 2.3, stone);
    run(0, -0.36, 23.4, 0.72, lanes);
    run(0, 0.48, 0.88, 0.98, 0xd4d9d8);
    for (const side of [-1, 1]) {
      run(11.8 * side, 0.43, 1.2, 1.45, chalk);
      run(12.45 * side, -1.83, 0.47, 0.78, 0xffbe58, lights);
      run(10.25 * side, 0.07, 0.33, 0.1, white);
      run(0.95 * side, 0.07, 0.34, 0.1, amber);
      const mid = (a + b) / 2;
      span(
        at(a, side * 5.5, roadLevel(a) + 0.09),
        at(mid, side * 5.5, roadLevel(mid) + 0.09),
        0.32,
        0.1,
        white,
      );
    }
  }
  // Regular concrete piers, with flared capitals, along the curved approaches.
  for (const direction of [-1, 1]) {
    const end = direction < 0 ? 0 : length,
      base = center + direction * 376;
    const count = Math.ceil(Math.abs(end - base) / 119);
    for (let i = 0; i < count; i++) {
      const d = base + ((end - base) * i) / count,
        h = roadLevel(d),
        p = at(d);
      const y = Math.max(-3, groundY(p.x, p.z) - 5);
      if (h - y < 9) continue;
      curZone = zoneIndexAt(d);
      curPylon = -1;
      column(d, 0, y, h - 6, 10, 6.7, stone);
      column(d, 0, y, y + 5, 16, 11, steel);
      for (let r of [-1, 1]) span(at(d, r * 3, h - 15), at(d, r * 8.7, h - 7), 6.7, 3.5, stone);
      cross(d, -11, 11, h - 7.1, 8, 3.6, chalk);
    }
  }
  // A pair of H pylons framing four semi-fans each.
  for (const dir of [-1, 1]) {
    const d = center + dir * 200,
      h = roadLevel(d);
    const pZone = dir < 0 ? 3 : 6;
    curZone = pZone;
    curPylon = -1;
    column(d, 0, -4, 3.6, 50, 28, steel);
    column(d, 0, 3.6, 6.6, 46, 25, stone);
    for (const side of [-1, 1]) {
      const r = side * 15.8;
      curZone = pZone;
      curPylon = -1;
      column(d, r, 6, 13, 10.6, 13, steel);
      column(d, r, 12, h - 3, 7.7, 10.5, stone);
      column(d, r, h - 4, 164, 5.7, 8.2, chalk);
      column(d, side * 18.68, h + 2, 160, 0.32, 3.9, 0x87daff, lights);
      column(d, r, 160, 163, 6.2, 8.8, blue);
      column(d, r, 163, 165, 6.2, 8.8, chalk);
      for (let j = solids.length - 5; j < solids.length; j++) solids[j].part = side < 0 ? 1 : 2;
      column(d, r, 165, 167, 1.85, 1.85, beacon, lights);
      for (const fan of [-1, 1]) {
        for (let k = 0; k < 15; k++) {
          const end = d + fan * (29 + k * (fan === dir ? 10 : 11.75));
          const dZone = zoneIndexAt(end);
          const from = at(d, r, 104 + k * 3.8),
            to = at(end, side * 11.7, roadLevel(end) + 0.66);
          curZone = dZone;
          curPylon = pZone;
          curU = Math.max(0, Math.min(1, ((d + end) * 0.5) / length));
          span(from, to, 1, 1, 0xfffcf5, stays);
          curZone = dZone;
          curPylon = -1;
          column(end, side * 11.7, roadLevel(end) - 0.15, roadLevel(end) + 1.84, 1.75, 2.25, steel);
        }
      }
    }
    curZone = pZone;
    curPylon = -1;
    cross(d, -15.8, 15.8, h - 8, 11, 7.2, chalk);
    const firstBeam = solids.length;
    cross(d, -15.8, 15.8, 99, 7.5, 6.1, chalk);
    cross(d, -13.2, 13.2, 96.1, 7.65, 0.8, 0x77ceff, lights);
    for (let side of [-1, 1]) {
      span(at(d, 15 * side, 85), at(d, 8.7 * side, 98), 5.8, 2.3, chalk);
      span(at(d, 15 * side, h - 25), at(d, 8 * side, h - 8), 7.2, 3.8, stone);
    }
    for (let j = firstBeam; j < solids.length; j++) solids[j].part = 3;
  }
  // Slim twin-arm lights and the navigation lights at the waterline.
  for (let d = 30; d < length; d += 53) {
    const h = roadLevel(d);
    curZone = zoneIndexAt(d);
    curPylon = -1;
    column(d, 0, h, h + 8.1, 0.38, 0.38, steel);
    cross(d, -3, 3, h + 8, 0.46, 0.45, steel);
    for (const r of [-3, 3]) column(d, r, h + 7.4, h + 8.25, 1.9, 0.98, 0xffe296, lights);
  }
  for (const d of [center - 200, center + 200]) {
    curZone = zoneIndexAt(d);
    curPylon = -1;
    for (let side of [-1, 1]) column(d, side * 21, 6.5, 8, 2.7, 2.7, side > 0 ? beacon : 0x56ffac, lights);
  }

  // Index instance slots per zone for fast O(zone-size) destruction & restoration.
  const zSolids = Array.from({ length: zones.length }, () => []);
  const zLights = Array.from({ length: zones.length }, () => []);
  const zStays = Array.from({ length: zones.length }, () => []);
  for (let i = 0; i < solids.length; i++) zSolids[solids[i].zoneId].push(i);
  for (let i = 0; i < lights.length; i++) zLights[lights[i].zoneId].push(i);
  for (let i = 0; i < stays.length; i++) {
    const s = stays[i];
    zStays[s.zoneId].push(i);
    if (s.pylonZoneId >= 0 && s.pylonZoneId !== s.zoneId) zStays[s.pylonZoneId].push(i);
  }

  // Extra slots are normally hidden. Keep the bridge in three draw calls.
  const ZERO_MAT = new T.Matrix4().makeScale(0, 0, 0);
  for (const cut of cuts) {
    cut.slot = solids.length;
    cross(cut.d, -12.5, 12.5, roadLevel(cut.d) - 2.8, 1.4, 5.1, 0x303745);
    for (const offset of [-9, -4.5, 0, 4.5, 9])
      column(cut.d, offset, roadLevel(cut.d) - 4.9, roadLevel(cut.d) - 0.6, 1.2, 2.2, 0x967260);
  }
  const spraySlot = lights.length;
  const sprayCount = 12;
  for (let i = 0; i < sprayCount * zones.length; i++)
    lights.push({ mat: ZERO_MAT, color: i % 3 ? 0xf6ffff : 0x8dedff });
  const cableCount = stays.length;
  for (let i = 0; i < cableCount; i++)
    stays.push({ mat: ZERO_MAT, color: 0xfffcf5 });

  function draw(items, material, name, shadow = false) {
    const mesh = new T.InstancedMesh(cube, material, items.length);
    const color = new T.Color();
    for (let i = 0; i < items.length; i++) {
      mesh.setMatrixAt(i, items[i].mat);
      mesh.setColorAt(i, color.setHex(items[i].color));
    }
    mesh.castShadow = mesh.receiveShadow = shadow;
    mesh.name = name;
    // Do not expand the bridge bounds to the origin for hidden spray/cord slots.
    mesh.count = items === stays ? cableCount : items === lights ? spraySlot : items.length;
    mesh.computeBoundingSphere();
    mesh.count = items.length;
    group.add(mesh);
    return mesh;
  }
  const solidsMesh = draw(solids, new T.MeshLambertMaterial(), '마창대교 · 상판과 주탑', true);
  const lightsMesh = draw(lights, new T.MeshBasicMaterial(), '마창대교 · 조명');
  const cablesMesh = draw(stays, new T.MeshBasicMaterial(), '마창대교 · 케이블');
  lightsMesh.material.color.setRGB(0.68, 0.66, 0.62);
  scene.add(group);

  const _sphere = new T.Sphere();
  const _hitV = new V();
  const _tmpCol = new T.Color();
  const _cCyan = new T.Color(0x45ecff);
  const _cViolet = new T.Color(0xa673ff);
  const _cGold = new T.Color(0xffc957);
  const _cDayCable = new T.Color(0xfffcf5);
  let waveActive = false,
    animClock = 0,
    lastLightMode = '';

  function syncZone(id) {
    const dead = zones[id].dead;
    const sList = zSolids[id];
    for (let k = 0; k < sList.length; k++) {
      const idx = sList[k];
      solidsMesh.setMatrixAt(idx, dead ? ZERO_MAT : solids[idx].mat);
    }
    const lList = zLights[id];
    for (let k = 0; k < lList.length; k++) {
      const idx = lList[k];
      lightsMesh.setMatrixAt(idx, dead ? ZERO_MAT : lights[idx].mat);
      lightsMesh.setColorAt(idx, _tmpCol.setHex(lights[idx].color));
    }
    const cList = zStays[id];
    for (let k = 0; k < cList.length; k++) {
      const idx = cList[k],
        st = stays[idx];
      const intact = !zones[st.zoneId].dead && (st.pylonZoneId < 0 || !zones[st.pylonZoneId].dead);
      cablesMesh.setMatrixAt(idx, intact ? st.mat : ZERO_MAT);
      cablesMesh.setMatrixAt(idx + cableCount, ZERO_MAT);
      cablesMesh.setColorAt(idx, _cDayCable);
    }
    for (let i = 0; i < sprayCount; i++)
      lightsMesh.setMatrixAt(spraySlot + id * sprayCount + i, ZERO_MAT);
  }
  function commitMatrices() {
    for (const cut of cuts) {
      const open = zones[cut.right - 1].dead !== zones[cut.right].dead;
      for (let j = cut.slot; j < cut.slot + 6; j++) solidsMesh.setMatrixAt(j, open ? solids[j].mat : ZERO_MAT);
    }
    lightsMesh.instanceColor.needsUpdate = cablesMesh.instanceColor.needsUpdate = true;
    solidsMesh.instanceMatrix.needsUpdate = true;
    lightsMesh.instanceMatrix.needsUpdate = true;
    cablesMesh.instanceMatrix.needsUpdate = true;
    if (typeof shadowDirty !== 'undefined') shadowDirty = true;
  }
  commitMatrices();
  function distToZoneDeck(id, x, z) {
    const pts = zoneSamples[id];
    let best2 = Infinity;
    for (let i = 2; i < pts.length; i += 2) {
      const ax = pts[i - 2],
        az = pts[i - 1],
        dx = pts[i] - ax,
        dz = pts[i + 1] - az;
      const len2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
      const ex = x - (ax + dx * t),
        ez = z - (az + dz * t);
      const d2 = ex * ex + ez * ez;
      if (d2 < best2) best2 = d2;
    }
    return Math.sqrt(best2);
  }

  const transitions = new Map();
  const transforms = Array.from({ length: 4 }, () => new T.Matrix4());
  const tmp = new T.Matrix4(), pivot = new V(), along = new V(), axis = new V();
  const p0 = new V(), p1 = new V(), bend = new V(), v = new V();
  const unit = new V(0, 0, 1), rotation = new T.Quaternion(), size = new V();
  const sat = (x) => Math.min(1, Math.max(0, x));

  function drawCord(index, a, b) {
    const len = v.subVectors(b, a).length();
    if (len < 0.01) return cablesMesh.setMatrixAt(index, ZERO_MAT);
    rotation.setFromUnitVectors(unit, v.divideScalar(len));
    tmp.compose(v.lerpVectors(a, b, 0.5), rotation, size.set(1, 1, len));
    cablesMesh.setMatrixAt(index, tmp);
  }

  function animate(zone, tool, x, z) {
    if (typeof beginLandmarkFx !== 'function') return;
    const dir = basis((zone.d0 + zone.d1) / 2);
    const tx = {
      age: 0, zone, tool, dir,
      side: (x - zone.x) * dir.x + (z - zone.z) * dir.z < 0 ? -1 : 1,
      cancel() {
        if (!transitions.delete(zone)) return;
        syncZone(zone.id);
        commitMatrices();
      },
    };
    if (!beginLandmarkFx(zone, zone.x, zone.z, tx)) return;
    transitions.set(zone, tx);
    drawTransition(tx);
  }
  function stop(zone) {
    const tx = transitions.get(zone);
    if (!tx) return;
    tx.cancel();
    endLandmarkFx(zone);
  }

  function drawTransition(tx) {
    const { zone: q, age: t, dir, side, tool } = tx;
    const reduced = typeof fx !== 'undefined' && fx?.reducedMotion;
    const fall = q.dead && !reduced;
    const half = (q.d1 - q.d0) / 2;
    // Keep scoring, traffic and picking tied to q.dead. The moving members
    // are a visual copy in their existing instance slots only.
    if (fall && t < 0.94) {
      axis.set(-dir.z, 0, dir.x);
      const tilt = side * Math.min(0.48, 40 / half) * (tool === 'meteor' ? 1.2 : 1);
      for (let k = 0; k < (q.isPylon ? 4 : 1); k++) {
        const u = sat((t - 0.09 - k * 0.023) / 0.69);
        const pitch = k === 0 ? tilt : k === 3 ? -0.8 : k === 1 ? 0.34 : -0.48;
        const turn = transforms[k].makeRotationAxis(k === 1 || k === 2 ? dir : axis, pitch * u);
        pivot.set(q.x, q.y, q.z);
        v.copy(pivot).applyMatrix4(turn);
        pivot.sub(v);
        pivot.y -= (k === 0 ? q.y + 54 : 182) * u * u;
        turn.setPosition(pivot);
      }
      for (const i of zSolids[q.id]) {
        const s = solids[i];
        solidsMesh.setMatrixAt(i, tmp.multiplyMatrices(transforms[s.part || 0], s.mat));
      }
      solidsMesh.instanceMatrix.needsUpdate = true;
    } else if (q.dead) {
      for (const i of zSolids[q.id]) solidsMesh.setMatrixAt(i, ZERO_MAT);
      solidsMesh.instanceMatrix.needsUpdate = true;
    }

    // Let the deck end of each stay sag while the tower anchor remains fixed.
    for (const i of zStays[q.id]) {
      const st = stays[i];
      const other = st.zoneId === q.id ? st.pylonZoneId : st.zoneId;
      if (other !== q.id && zones[other].dead) continue;
      if (fall && t < 0.55) {
        const u = t / 0.55;
        along.setFromMatrixColumn(st.mat, 2);
        p0.setFromMatrixPosition(st.mat).addScaledVector(along, -0.5);
        p1.copy(p0).add(along).applyMatrix4(transforms[0]);
        if (q.isPylon) p0.y -= u * u * 95;
        bend.lerpVectors(p0, p1, 0.5);
        bend.y -= 27 * u * u;
        p1.lerp(bend, u * u);
        bend.lerp(p0, u ** 4);
        drawCord(i, p0, bend);
        drawCord(i + cableCount, bend, p1);
      } else if (q.dead) {
        cablesMesh.setMatrixAt(i, ZERO_MAT);
        cablesMesh.setMatrixAt(i + cableCount, ZERO_MAT);
      }
      const phase = (i % 15) / 15;
      const pulse = !q.dead ? t / 0.6 - phase : tool === 'collapse' ? t / 0.19 + phase - 1 : t / 0.19 - phase;
      if (!reduced && pulse >= 0 && pulse < 0.28)
        cablesMesh.setColorAt(i, tool === 'bolt' || tool === 'collapse' ? _cCyan : _cGold);
      else if (!waveActive) cablesMesh.setColorAt(i, _cDayCable);
    }
    cablesMesh.instanceColor.needsUpdate = cablesMesh.instanceMatrix.needsUpdate = true;
    for (const i of zLights[q.id]) {
      const s = lights[i], m = s.mat.elements;
      const d = ((m[12] - q.x) * dir.x + (m[14] - q.z) * dir.z) * side;
      const phase = sat(0.5 - d / (2 * half));
      const on = q.dead ? fall && t < 0.12 * phase : reduced || t > 0.46 * phase;
      lightsMesh.setMatrixAt(i, on ? s.mat : ZERO_MAT);
      if (on && !reduced) lightsMesh.setColorAt(i, _tmpCol.setHex(s.color).lerp(_cCyan,
        tool === 'bolt' ? 1 : q.dead ? 0 : sat(1 - (t - phase * 0.46) * 5)));
    }
    lightsMesh.instanceColor.needsUpdate = true;
    if (fall && (tool === 'fracture' || tool === 'quake') && t <= 0.49) {
      // Dust at the joints precedes the fall. Recycle these slots for spray.
      for (let i = 0; i < sprayCount; i++) {
        const slot = spraySlot + q.id * sprayCount + i;
        const u = (t - (i % 3) * 0.04) / 0.3;
        if ((tx.tier >= 1 && i % 4 >= 2) || u <= 0 || u >= 1) {
          lightsMesh.setMatrixAt(slot, ZERO_MAT);
          continue;
        }
        const joint = (i % 2 ? 1 : -1) * half * 0.96;
        const spread = Math.floor(i / 2) * 4 - 10;
        const r = 3 * Math.sin(Math.PI * u);
        tmp.makeScale(r, r * 2, r).setPosition(q.x + dir.x * joint - dir.z * spread,
          q.y + 14 * u, q.z + dir.z * joint + dir.x * spread);
        lightsMesh.setMatrixAt(slot, tmp);
      }
    }
    if (fall && t > 0.49) {
      if (!tx.splashed) {
        tx.splashed = true;
        fx?.audio?.play('splash', q.x, 0, q.z);
      }
      // The water line follows the low end of the falling slab first.
      for (let i = 0; i < sprayCount; i++) {
        const f = (i >> 1) / (sprayCount / 2 - 1);
        const u = (t - 0.49 - f * 0.23) / 0.58;
        const slot = spraySlot + q.id * sprayCount + i;
        if ((tx.tier >= 2 && i % 4 >= 2) || u <= 0 || u >= 1) {
          lightsMesh.setMatrixAt(slot, ZERO_MAT);
          continue;
        }
        const distance = half * side * (0.83 - 1.66 * f);
        const offset = (i % 2 ? 1 : -1) * (9 + 35 * u);
        const x = q.x + dir.x * distance - dir.z * offset;
        const z = q.z + dir.z * distance + dir.x * offset;
        if (groundY(x, z) > 0.3) {
          lightsMesh.setMatrixAt(slot, ZERO_MAT);
          continue;
        }
        const h = Math.sin(Math.PI * u) * (1 - u) * (q.isPylon ? 44 : 28);
        tmp.makeRotationAxis(dir, offset > 0 ? 0.55 : -0.55);
        tmp.scale(size.set(3 + 8 * u, h, 4 + 7 * u)).setPosition(x, 0.42 * h, z);
        lightsMesh.setMatrixAt(slot, tmp);
      }
    }
    lightsMesh.instanceMatrix.needsUpdate = true;
  }

  function hit(x, z, r, tool, animated = true) {
    const destroyed = [];
    for (let i = 0; i < zones.length; i++) {
      const zObj = zones[i];
      if (zObj.dead) continue;
      const distCenter = Math.hypot(zObj.x - x, zObj.z - z);
      if (distCenter <= r + zObj.radius * 0.7 || distToZoneDeck(i, x, z) <= r + 15) {
        stop(zObj);
        zObj.dead = true;
        zObj.fallId++;
        syncZone(i);
        if (animated) {
          animate(zObj, tool, x, z);
          if (typeof fx !== 'undefined') fx?.audio?.play('steel', zObj.x, zObj.y, zObj.z);
        }
        destroyed.push({
          id: zObj.id,
          name: zObj.name,
          x: zObj.x,
          y: zObj.y,
          z: zObj.z,
          val: zObj.val,
          isPylon: zObj.isPylon,
        });
      }
    }
    if (destroyed.length) commitMatrices();
    return destroyed;
  }

  function restore(x, z, r, animated = true) {
    const restored = [];
    for (let i = 0; i < zones.length; i++) {
      const zObj = zones[i];
      if (!zObj.dead) continue;
      const distCenter = Math.hypot(zObj.x - x, zObj.z - z);
      if (distCenter <= r + zObj.radius * 0.8 || distToZoneDeck(i, x, z) <= r + 18) {
        stop(zObj);
        zObj.dead = false;
        restored.push(zObj);
      }
    }
    if (restored.length) {
      for (let k = 0; k < restored.length; k++) syncZone(restored[k].id);
      if (animated) for (const q of restored) animate(q, 'repair', x, z);
      commitMatrices();
      return restored.map((zObj) => ({
        id: zObj.id,
        name: zObj.name,
        x: zObj.x,
        y: zObj.y,
        z: zObj.z,
        val: zObj.val,
        isPylon: zObj.isPylon,
      }));
    }
    return restored;
  }

  function reset() {
    for (const q of transitions.keys()) stop(q);
    for (let i = 0; i < zones.length; i++) zones[i].dead = false;
    for (let i = 0; i < solids.length; i++) solidsMesh.setMatrixAt(i, solids[i].mat);
    for (let i = 0; i < lights.length; i++) lightsMesh.setMatrixAt(i, lights[i].mat);
    for (let i = 0; i < stays.length; i++) cablesMesh.setMatrixAt(i, stays[i].mat);
    commitMatrices();
  }

  function brokenCount() {
    let n = 0;
    for (let i = 0; i < zones.length; i++) if (zones[i].dead) n++;
    return n;
  }

  function isIntactAt(d) {
    return !zones[zoneIndexAt(d)].dead;
  }

  function sampleDeck(d, laneOffset = 0) {
    const dc = Math.max(0, Math.min(length, d));
    const u = dc / length;
    const p = path.getPointAt(u),
      f = path.getTangentAt(u);
    const fl = Math.hypot(f.x, f.z) || 1;
    const fx = f.x / fl,
      fz = f.z / fl;
    const slope = roadSlope(dc);
    return {
      x: p.x - fz * laneOffset,
      y: roadLevel(dc) + 0.06,
      z: p.z + fx * laneOffset,
      fx,
      fz,
      gx: fx * slope,
      gz: fz * slope,
      intact: !zones[zoneIndexAt(dc)].dead,
    };
  }

  function pick(ray) {
    if (!ray) return null;
    let best = null,
      bestDist = Infinity;
    for (let i = 0; i < zones.length; i++) {
      const zObj = zones[i];
      if (zObj.dead) continue;
      _sphere.center.set(zObj.x, zObj.y + (zObj.isPylon ? 45 : 2), zObj.z);
      _sphere.radius = zObj.isPylon ? 68 : zObj.radius * 0.65;
      if (ray.intersectSphere(_sphere, _hitV)) {
        const dist = ray.origin.distanceTo(_hitV);
        if (dist < bestDist) {
          bestDist = dist;
          best = { x: _hitV.x, y: _hitV.y, z: _hitV.z, dist, name: zObj.name, zone: zObj };
        }
      }
    }
    return best;
  }

  function update(dt, clock) {
    animClock = typeof clock === 'number' ? clock : animClock + (dt || 0);
    const w =
      typeof weather !== 'undefined' ? weather : typeof night !== 'undefined' && night ? 'night' : 'day';
    const isNight = (typeof night !== 'undefined' && night) || w === 'night';
    const isSunset = w === 'sunset';
    const isRain = w === 'rain';
    const mode = isNight ? 'night' : isSunset ? 'sunset' : isRain ? 'rain' : 'day';

    if (mode !== lastLightMode) {
      lastLightMode = mode;
      if (mode === 'night') lightsMesh.material.color.setRGB(1, 1, 1);
      else if (mode === 'sunset') lightsMesh.material.color.setRGB(1, 0.95, 0.86);
      else if (mode === 'rain') lightsMesh.material.color.setRGB(0.94, 0.97, 1);
      else lightsMesh.material.color.setRGB(0.68, 0.66, 0.62);
    }

    const darkWave = (isNight || isSunset) && cablesMesh.visible && group.visible;
    if (darkWave) {
      const mixAmt = isNight ? 1 : 0.68;
      for (let i = 0; i < cableCount; i++) {
        const st = stays[i];
        const ph = (((st.u * 4.2 - animClock * 0.62) % 1) + 1) % 1;
        if (ph < 1 / 3) _tmpCol.copy(_cCyan).lerp(_cViolet, ph * 3);
        else if (ph < 2 / 3) _tmpCol.copy(_cViolet).lerp(_cGold, (ph - 1 / 3) * 3);
        else _tmpCol.copy(_cGold).lerp(_cCyan, (ph - 2 / 3) * 3);
        const crest = 0.88 + 0.12 * Math.sin(st.u * 24 - animClock * 3.1);
        _tmpCol.multiplyScalar(crest);
        if (mixAmt < 1) _tmpCol.lerp(_cDayCable, 1 - mixAmt);
        cablesMesh.setColorAt(i, _tmpCol);
      }
      cablesMesh.instanceColor.needsUpdate = true;
      waveActive = true;
    } else if (waveActive) {
      for (let i = 0; i < stays.length; i++) cablesMesh.setColorAt(i, _cDayCable);
      cablesMesh.instanceColor.needsUpdate = true;
      waveActive = false;
    }
    for (const tx of transitions.values()) {
      tx.age += dt;
      if (tx.age >= (tx.zone.dead ? 1.3 : 0.76)) stop(tx.zone);
      else drawTransition(tx);
    }
  }

  return {
    group,
    zones,
    length,
    hit,
    restore,
    reset,
    brokenCount,
    isIntactAt,
    sampleDeck,
    pick,
    update,
  };
};
