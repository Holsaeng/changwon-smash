// Two field outlines simplified from the OpenStreetMap pitches in city.json.
// Work in ground metres so adjacent map tiles share identical field markings.
window.paintBallparks = (() => {
  const turn = Math.PI * 2;
  const fields = [
    {
      x: -1600,
      z: -2492,
      home: [-1637.5, -2530.2],
      heading: 45,
      scale: 0.97,
      turf: ['#67b858', '#76c45d'],
      dirt: '#d9885f',
      edge: [
        -1650.5, -2544, -1652.1, -2538.5, -1652.1, -2516.1, -1650.9, -2501.9, -1644.1, -2482, -1638.8,
        -2472.7, -1638.4, -2444.3, -1633.9, -2443.4, -1578.3, -2443.4, -1570.4, -2446.3, -1550.2, -2469.6,
        -1548.5, -2474.6, -1548.8, -2531, -1550.1, -2533.3, -1552.5, -2534.7, -1580.7, -2535.2, -1585.1,
        -2538.3, -1610.1, -2545.7, -1643.2, -2546.7, -1648.3, -2545.6,
      ],
    },
    {
      x: -1721,
      z: -2301,
      home: [-1736.1, -2351.7],
      heading: 77.5,
      scale: 1,
      turf: ['#68b363', '#78bf66'],
      dirt: '#ce784f',
      edge: [
        -1777.1, -2264.8, -1764.7, -2252.8, -1749, -2243.9, -1738, -2240.5, -1729, -2239.6, -1719.6, -2239.3,
        -1708.7, -2240.9, -1690.6, -2248.2, -1682.1, -2253.9, -1674.7, -2260.6, -1668.7, -2268.2, -1664.8,
        -2275.9, -1661.2, -2285.6, -1658.3, -2296.2, -1658.6, -2298.4, -1659.8, -2300.8, -1676.6, -2313.9,
        -1710.5, -2344.5, -1715.8, -2352.3, -1727.5, -2363.1, -1731.8, -2364.8, -1736.3, -2364.8, -1740.4,
        -2363.5, -1746.5, -2355.7, -1751, -2344.8, -1753.4, -2332.6, -1762.7, -2314.3, -1762.2, -2309.5,
        -1763.3, -2306.6, -1782.4, -2272.8,
      ],
    },
  ];
  function path(g, points) {
    g.beginPath();
    g.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.closePath();
  }
  function disk(g, x, y, r, c) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, r, 0, turn);
    g.fill();
  }
  function stroke(g, width, color) {
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  function field(g, f) {
    g.save();
    g.lineJoin = 'round';
    path(g, f.edge);
    stroke(g, 6.4, '#245f59');
    stroke(g, 3.4, '#ecd38b');
    g.clip();
    g.translate(...f.home);
    g.rotate(((f.heading - 90) * Math.PI) / 180);
    g.scale(f.scale, f.scale);
    for (let j = -10; j < 10; j++) {
      g.fillStyle = f.turf[j & 1];
      g.fillRect(j * 8, -24, 8.08, 160);
    }
    for (let j = 0; j < 8; j++) {
      g.fillStyle = '#ffffc515';
      g.fillRect(-85, 16 * j, 170, 8);
    }
    // The current path is still the field edge in absolute canvas coordinates.
    stroke(g, 8.6, '#c17b56');
    stroke(g, 1.4, '#ffcf76');
    // Local y points from home plate through the mound to centre field.
    const b = 19.4,
      chalk = '#fffbe1';
    path(g, [-1, 0, -21, 18, -22, 25, -16, 34, -6, 42, 0, 43, 6, 42, 16, 34, 22, 25, 21, 18, 1, 0]);
    g.fillStyle = f.dirt;
    g.fill();
    stroke(g, 2.8, f.dirt);
    path(g, [0, 3.3, -16.1, b, 0, 35.5, 16.1, b]);
    g.fillStyle = f.turf[0];
    g.fill();
    disk(g, 0, 18.44, 3.5, f.dirt);
    disk(g, 0, 0, 5.7, f.dirt);
    for (const side of [-1, 1]) {
      disk(g, side * 13.5, -1.8, 2.05, f.dirt);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(side * 82, 82);
      stroke(g, 0.73, chalk);
      g.lineWidth = 0.37;
      g.strokeRect(side * 0.5, -1.4, side * 1.4, 2.9);
      g.beginPath();
      g.arc(side * 13.5, -1.8, 1.66, 0, turn);
      stroke(g, 0.4, chalk);
      g.beginPath();
      g.moveTo(side * 23.6, 16.8);
      g.lineTo(side * 28.6, 21.8);
      stroke(g, 0.55, chalk);
    }
    g.fillStyle = chalk;
    for (const [x, y] of [
      [b, b],
      [-b, b],
      [0, 2 * b],
    ]) {
      path(g, [x - 1.25, y, x, y - 1.25, x + 1.25, y, x, y + 1.25]);
      g.fill();
    }
    g.fillRect(-0.95, 18.05, 1.9, 0.75);
    path(g, [-0.85, 0.8, 0.85, 0.8, 0.85, -0.1, 0, -0.85, -0.85, -0.1]);
    g.fill();
    g.restore();
  }
  function plaza(g) {
    g.save();
    g.translate(7479.5, -2923.6);
    // The ring road remains outside the lawn. A subtle sunburst follows the
    // directions of the surrounding streets, with no paths across the grass.
    disk(g, 0, 0, 105.1, '#c7bdaa');
    disk(g, 0, 0, 103.8, '#f1e6cb');
    disk(g, 0, 0, 100.1, '#66af56');
    disk(g, 0, 0, 98.5, '#8acc63');
    g.rotate(-0.17);
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 98.5, -turn / 32, turn / 32);
      g.closePath();
      g.fillStyle = '#82c65c';
      g.fill();
      g.rotate(turn / 8);
    }
    for (const r of [29, 47, 65, 83]) {
      g.beginPath();
      g.arc(0, 0, r, 0, turn);
      stroke(g, 8.7, '#d9f78f24');
    }
    disk(g, 0, 0, 19.4, '#71b858');
    disk(g, 0, 0, 17.6, '#a0d873');
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.moveTo(0, -1.5);
      g.quadraticCurveTo(-5, -7.2, 0, -15.6);
      g.quadraticCurveTo(5, -7.2, 0, -1.5);
      g.fillStyle = '#6ab55a';
      g.fill();
      g.rotate(turn / 8);
    }
    disk(g, 0, 0, 3.8, '#e4e68c');
    g.restore();
  }
  return function paintBallparks(g, t) {
    const size = typeof tileSize === 'number' ? tileSize : 512;
    const nearby = (x, z, r) => t.x < x + r && t.x + size > x - r && t.z < z + r && t.z + size > z - r;
    if (nearby(7479.5, -2923.6, 106)) plaza(g);
    for (const f of fields) if (nearby(f.x, f.z, 72)) field(g, f);
  };
})();

// Iconic destructible 3D Changwon landmark set-pieces in 3 instanced draw calls:
// Changwon NC Park (4 floodlight towers + giant scoreboard), Masan Baseball Stadium
// (4 classic floodlight towers), and Changwon Square Central Fountain & Monument.
window.createLandmarkProps = function createLandmarkProps(scene) {
  const T = THREE,
    V = T.Vector3,
    up = new V(0, 1, 0);
  const groundY = (x, z) => (typeof surface === 'function' ? surface(x, z) : 0);
  const group = new T.Group();
  group.name = '창원 랜드마크 구조물';

  const solids = [],
    rounds = [],
    glows = [];
  const items = [];
  const _mRot = new T.Matrix4();

  function addItem(name, x, z, radius, val, pickY, pickR, isFountain = false) {
    const id = items.length;
    const y = groundY(x, z);
    items.push({ id, name, x, y, z, radius, val, dead: false, isFountain, pickY, pickR });
    return items[id];
  }

  function makeBasis(cx, cy, cz, targetX, targetZ) {
    let fx = targetX - cx,
      fz = targetZ - cz;
    const len = Math.hypot(fx, fz) || 1;
    fx /= len;
    fz /= len;
    const forward = new V(fx, 0, fz);
    const right = new V(fz, 0, -fx);
    const toWorld = (lx, ly, lz) =>
      new V(cx + right.x * lx + forward.x * lz, cy + ly, cz + right.z * lx + forward.z * lz);
    return { forward, right, toWorld };
  }

  function pushBox(batch, itemId, basis, lx, ly, lz, sx, sy, sz, color, tiltX = 0, role = '', phase = 0) {
    const mat = new T.Matrix4().makeBasis(basis.right, up, basis.forward);
    if (tiltX) {
      _mRot.makeRotationX(tiltX);
      mat.multiply(_mRot);
    }
    mat.scale(new V(sx, sy, sz));
    mat.setPosition(basis.toWorld(lx, ly, lz));
    batch.push({ mat, color, itemId, role, phase });
    return batch.length - 1;
  }

  function pushSpan(batch, itemId, a, b, w, d, color, role = '', phase = 0) {
    const forward = b.clone().sub(a),
      len = forward.length();
    if (len < 0.01) return -1;
    forward.divideScalar(len);
    const axis = Math.abs(forward.y) > 0.98 ? new V(1, 0, 0) : up;
    const right = new V().crossVectors(axis, forward).normalize();
    const vertical = new V().crossVectors(forward, right);
    const mat = new T.Matrix4().makeBasis(right, vertical, forward);
    mat.scale(new V(w, d, len)).setPosition(a.clone().lerp(b, 0.5));
    batch.push({ mat, color, itemId, role, phase });
    return batch.length - 1;
  }

  function pushCyl(itemId, x, y, z, r, h, color) {
    const mat = new T.Matrix4().makeScale(r, h, r).setPosition(x, y, z);
    rounds.push({ mat, color, itemId });
  }

  // Build either a modern NC Park or classic Masan Stadium floodlight tower.
  function addFloodlightTower(name, x, z, targetX, targetZ, modern, val) {
    const item = addItem(name, x, z, 16, val, modern ? 26 : 22, 26, false);
    const B = makeBasis(x, item.y, z, targetX, targetZ);
    const H = modern ? 44 : 38;
    item.height = H;
    item.basis = B;
    const baseW = modern ? 2.4 : 2.1,
      topW = modern ? 1.05 : 1.0;
    const steel = modern ? 0x3b4e66 : 0x5d6e7b;
    const accent = modern ? 0x223247 : 0x455461;
    const concrete = 0xbec5cc;

    // Cylindrical concrete foundation pedestal
    pushCyl(item.id, x, item.y + 0.8, z, modern ? 3.3 : 2.9, 5.4, concrete);

    // 4 tapered steel lattice corner legs
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (const [sx, sz] of corners) {
      const p0 = B.toWorld(sx * baseW, 3.2, sz * baseW);
      const p1 = B.toWorld(sx * topW, H - 1.5, sz * topW);
      pushSpan(solids, item.id, p0, p1, 0.46, 0.46, steel);
    }
    // Horizontal framing & diagonal cross-braces up the mast
    const levels = modern ? 5 : 4;
    for (let lv = 0; lv < levels; lv++) {
      const t0 = lv / levels,
        t1 = (lv + 1) / levels;
      const y0 = 4.5 + (H - 7.5) * t0,
        y1 = 4.5 + (H - 7.5) * t1;
      const w0 = baseW + (topW - baseW) * t0,
        w1 = baseW + (topW - baseW) * t1;
      pushBox(solids, item.id, B, 0, y0, 0, w0 * 2.15, 0.36, w0 * 2.15, accent);
      // Front/back X-brace
      pushSpan(solids, item.id, B.toWorld(-w0, y0, w0), B.toWorld(w1, y1, w1), 0.26, 0.26, steel);
      pushSpan(solids, item.id, B.toWorld(w0, y0, -w0), B.toWorld(-w1, y1, -w1), 0.26, 0.26, steel);
      // Left/right X-brace
      pushSpan(solids, item.id, B.toWorld(w0, y0, w0), B.toWorld(w1, y1, -w1), 0.26, 0.26, steel);
      pushSpan(solids, item.id, B.toWorld(-w0, y0, -w0), B.toWorld(-w1, y1, w1), 0.26, 0.26, steel);
    }
    // Upper maintenance catwalk & head bracket
    pushBox(solids, item.id, B, 0, H - 2.6, 0.35, modern ? 9.5 : 8.2, 0.55, 3.2, accent);
    pushBox(solids, item.id, B, 0, H - 0.8, -0.6, modern ? 5.6 : 4.8, 3.0, 1.4, steel);

    // Angled wide stadium floodlight head housing & glowing lamp array
    const tilt = 0.34,
      cosT = Math.cos(tilt),
      sinT = Math.sin(tilt);
    const headW = modern ? 15.2 : 11.4,
      headH = modern ? 7.4 : 8.8;
    const headY = H + 2.4,
      headZ = 1.25;
    pushBox(
      solids,
      item.id,
      B,
      0,
      headY + 0.55 * sinT,
      headZ - 0.55 * cosT,
      headW,
      headH,
      1.15,
      accent,
      tilt,
    );
    // Top visor hood
    pushBox(
      solids,
      item.id,
      B,
      0,
      headY + headH * 0.5 * cosT - 0.35 * sinT,
      headZ + headH * 0.5 * sinT + 0.35 * cosT,
      headW + 0.4,
      0.42,
      1.65,
      steel,
      tilt,
    );

    const cols = modern ? 4 : 3,
      rows = modern ? 2 : 3;
    const cellW = (headW - 1.8) / cols,
      cellH = (headH - 1.4) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lx = (c - (cols - 1) * 0.5) * cellW;
        const dy = (r - (rows - 1) * 0.5) * cellH;
        const ly = headY + dy * cosT - 0.18 * sinT;
        const lz = headZ + dy * sinT + 0.18 * cosT;
        pushBox(
          glows,
          item.id,
          B,
          lx,
          ly,
          lz,
          cellW * 0.82,
          cellH * 0.76,
          0.38,
          0xd4dce4,
          tilt,
          'flood',
          (item.id * 7 + r * 3 + c) * 0.41,
        );
      }
    }
    // Red aviation obstruction beacon at top
    pushBox(
      glows,
      item.id,
      B,
      0,
      headY + headH * 0.58 + 0.9,
      headZ - 0.3,
      0.95,
      0.95,
      0.95,
      0xff4d45,
      0,
      'beacon',
      item.id * 1.1,
    );
  }

  // Giant 3D Stadium Scoreboard beyond NC Park center/right field.
  function addScoreboard(name, x, z, targetX, targetZ, val) {
    const item = addItem(name, x, z, 24, val, 20, 26, false);
    const B = makeBasis(x, item.y, z, targetX, targetZ);
    item.board = true;
    item.basis = B;
    const frameDark = 0x1b2738,
      navy = 0x163d6f,
      steel = 0x354961,
      gold = 0xd9a847;

    // Twin cylindrical bases & heavy support pylons
    for (const sx of [-11.5, 11.5]) {
      const p = B.toWorld(sx, 1.0, 0);
      pushCyl(item.id, p.x, p.y, p.z, 2.5, 5.5, 0xbec5cc);
      pushBox(solids, item.id, B, sx, 16.5, 0, 2.3, 29, 2.6, steel);
    }
    // Lower structural cross-bracing between pylons
    pushBox(solids, item.id, B, 0, 7.5, 0, 21, 1.2, 1.4, steel);
    pushBox(solids, item.id, B, 0, 12.6, 0, 22, 1.3, 1.6, steel);
    pushSpan(solids, item.id, B.toWorld(-10.5, 3.5, 0), B.toWorld(10.5, 12.5, 0), 0.75, 0.75, steel);
    pushSpan(solids, item.id, B.toWorld(10.5, 3.5, 0), B.toWorld(-10.5, 12.5, 0), 0.75, 0.75, steel);

    // Giant dark LED scoreboard cabinet & NC Dinos gold/navy fascia trim
    // Two flush halves separate on impact. Keep the original instanced batch.
    for (const side of [-1, 1]) {
      const start = solids.length;
      pushBox(solids, item.id, B, side * 9.05, 23.0, 0.2, 18.1, 16.6, 3.0, frameDark);
      pushBox(solids, item.id, B, side * 9.25, 31.7, 0.45, 18.5, 1.05, 3.5, gold);
      pushBox(solids, item.id, B, side * 9.25, 14.3, 0.45, 18.5, 1.0, 3.5, gold);
      pushBox(solids, item.id, B, side * 5.5, 33.6, 0.25, 11, 2.6, 2.5, navy);
      for (let i = start; i < solids.length; i++) solids[i].side = side;
    }
    pushBox(glows, item.id, B, 0, 33.6, 1.62, 15.5, 1.05, 0.24, 0xffd252, 0, 'boardAccent', 0.3);

    // Main backlit cyan-navy LED screen canvas
    pushBox(glows, item.id, B, 0, 23.0, 1.76, 33.4, 14.0, 0.22, 0x165c8f, 0, 'boardBg', 0);

    // Stylized glowing scoreboard graphics (team rows, center video feed, inning board)
    pushBox(glows, item.id, B, 0, 23.6, 1.94, 12.2, 9.2, 0.18, 0x45ebff, 0, 'boardMain', 1.0);
    pushBox(glows, item.id, B, 0, 17.5, 1.94, 12.2, 1.35, 0.18, 0xffd252, 0, 'boardAccent', 2.2);
    for (let r = 0; r < 3; r++) {
      const ly = 26.8 - r * 3.3;
      pushBox(
        glows,
        item.id,
        B,
        -11.4,
        ly,
        1.94,
        8.2,
        1.85,
        0.18,
        r === 0 ? 0xffd456 : 0x55e6ff,
        0,
        'boardCell',
        r * 1.3,
      );
      pushBox(
        glows,
        item.id,
        B,
        11.4,
        ly,
        1.94,
        8.2,
        1.85,
        0.18,
        r === 1 ? 0xfff5d6 : 0x48dcff,
        0,
        'boardCell',
        r * 1.7 + 2.4,
      );
    }
    pushBox(glows, item.id, B, -11.4, 17.5, 1.94, 8.2, 1.25, 0.18, 0x9cf7ff, 0, 'boardCell', 4.1);
    pushBox(glows, item.id, B, 11.4, 17.5, 1.94, 8.2, 1.25, 0.18, 0xffbe42, 0, 'boardAccent', 5.2);
  }

  // Iconic Changwon Square Central Fountain & Monument (7479.5, -2923.6).
  const fountainJets = [];
  function addFountainMonument(name, x, z, val) {
    const item = addItem(name, x, z, 26, val, 12, 26, true);
    const y = item.y;
    const B = makeBasis(x, y, z, x, z + 10);
    const granite = 0xd6d0c4,
      marble = 0xf2ede3,
      ivory = 0xfaf6ee,
      gold = 0xe4b855;

    // Tier 1: Outer stepped circular granite plinth & marble fountain basin
    pushCyl(item.id, x, y - 0.55, z, 20.5, 2.9, granite);
    pushCyl(item.id, x, y + 1.65, z, 18.8, 1.75, marble);
    // Aqua water pool disk
    pushCyl(item.id, x, y + 1.87, z, 17.4, 1.45, 0x35c9e0);

    // 16-segment glowing aqua water perimeter ring & marble coping pillars
    const segs = 16,
      ringR = 16.2;
    const chord = 2 * ringR * Math.sin(Math.PI / segs) + 0.55;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const sx = x + Math.cos(a) * ringR,
        sz = z + Math.sin(a) * ringR;
      const subB = makeBasis(sx, y, sz, x, z);
      pushBox(glows, item.id, subB, 0, 2.66, 0, chord, 0.26, 1.9, 0x4ee8ff, 0, 'water', i * 0.39);
      if (i % 2 === 0) {
        const px = x + Math.cos(a) * 18.5,
          pz = z + Math.sin(a) * 18.5;
        const pB = makeBasis(px, y, pz, x, z);
        pushBox(solids, item.id, pB, 0, 2.55, 0, 2.2, 0.72, 1.5, ivory);
      }
    }

    // Tier 2: Inner marble pedestal & sculpted upper fountain bowl
    pushCyl(item.id, x, y + 3.05, z, 8.2, 2.6, 0xeae3d6);
    pushCyl(item.id, x, y + 5.3, z, 5.2, 2.0, marble);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rx = x + Math.cos(a) * 4.4,
        rz = z + Math.sin(a) * 4.4;
      const rB = makeBasis(rx, y, rz, x, z);
      pushBox(glows, item.id, rB, 0, 6.38, 0, 3.6, 0.24, 1.15, 0x70f4ff, 0, 'water', i * 0.78 + 1.5);
    }

    // Animated shimmering fountain water jets (8 outer + 8 inner)
    for (let ring = 0; ring < 2; ring++) {
      const rad = ring === 0 ? 11.8 : 6.2;
      const baseY = ring === 0 ? y + 2.35 : y + 4.35;
      const baseH = ring === 0 ? 4.8 : 6.4;
      const tilt = ring === 0 ? 0.24 : 0.14;
      for (let i = 0; i < 8; i++) {
        const a = ((i + ring * 0.5) / 8) * Math.PI * 2;
        const jx = x + Math.cos(a) * rad,
          jz = z + Math.sin(a) * rad;
        const jB = makeBasis(jx, baseY, jz, x, z);
        const phase = i * 0.78 + ring * 2.1;
        const idx = pushBox(
          glows,
          item.id,
          jB,
          0,
          baseH * 0.5 * Math.cos(tilt),
          baseH * 0.5 * Math.sin(tilt),
          ring === 0 ? 0.72 : 0.62,
          baseH,
          ring === 0 ? 0.72 : 0.62,
          ring === 0 ? 0x7df4ff : 0xc2fcff,
          tilt,
          'jet',
          phase,
        );
        fountainJets.push({
          idx,
          itemId: item.id,
          right: jB.right,
          forward: jB.forward,
          x: jx,
          baseY,
          z: jz,
          baseH,
          tilt,
          w: ring === 0 ? 0.72 : 0.62,
          phase,
        });
      }
    }

    // Sculpted central Changwon monument spire (fluted core + 4 sweeping obelisk fins + gold rings)
    pushCyl(item.id, x, y + 15.2, z, 1.55, 18.8, ivory);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const ca = Math.cos(a),
        sa = Math.sin(a);
      const p0 = new V(x + ca * 3.5, y + 6.0, z + sa * 3.5);
      const p1 = new V(x + ca * 0.65, y + 27.6, z + sa * 0.65);
      pushSpan(solids, item.id, p0, p1, 1.25, 2.05, ivory);
      // Glowing vertical light ribs rising along the spire
      const g0 = new V(x + ca * 3.75, y + 7.2, z + sa * 3.75);
      const g1 = new V(x + ca * 0.95, y + 26.2, z + sa * 0.95);
      pushSpan(glows, item.id, g0, g1, 0.34, 0.34, 0x6ef2ff, 'monumentGlow', i * 1.57);
    }
    pushCyl(item.id, x, y + 11.2, z, 3.25, 0.68, gold);
    pushCyl(item.id, x, y + 17.0, z, 2.48, 0.64, gold);
    pushCyl(item.id, x, y + 22.6, z, 1.75, 0.6, gold);
    // Radiant crystal finial crown
    pushBox(glows, item.id, B, 0, 29.0, 0, 1.75, 3.3, 1.75, 0xffe280, 0, 'monumentGlow', 0);
  }

  // 1. Changwon NC Park (-1600, -2492): 4 Floodlight Towers + 1 Giant Scoreboard
  const ncX = -1600,
    ncZ = -2492;
  addFloodlightTower('NC 파크 조명탑', -1660, -2536, ncX, ncZ, true, 140);
  addFloodlightTower('NC 파크 조명탑', -1556, -2546, ncX, ncZ, true, 140);
  addFloodlightTower('NC 파크 조명탑', -1650, -2438, ncX, ncZ, true, 140);
  addFloodlightTower('NC 파크 조명탑', -1536, -2498, ncX, ncZ, true, 140);
  addScoreboard('NC 파크 전광판', -1548, -2448, -1637.5, -2530.2, 220);

  // 2. Masan Baseball Stadium (-1721, -2301): 4 Classic Floodlight Towers
  const msX = -1721,
    msZ = -2301;
  addFloodlightTower('마산야구장 조명탑', -1774, -2348, msX, msZ, false, 120);
  addFloodlightTower('마산야구장 조명탑', -1668, -2346, msX, msZ, false, 120);
  addFloodlightTower('마산야구장 조명탑', -1784, -2252, msX, msZ, false, 120);
  addFloodlightTower('마산야구장 조명탑', -1660, -2248, msX, msZ, false, 120);

  // 3. Changwon Square Rotary Plaza (7479.5, -2923.6): Central Fountain & Monument
  addFountainMonument('창원광장 분수대', 7479.5, -2923.6, 240);

  // Per-item index lists for instant destruction & restoration
  const iSolids = Array.from({ length: items.length }, () => []);
  const iRounds = Array.from({ length: items.length }, () => []);
  const iGlows = Array.from({ length: items.length }, () => []);
  for (let i = 0; i < solids.length; i++) iSolids[solids[i].itemId].push(i);
  for (let i = 0; i < rounds.length; i++) iRounds[rounds[i].itemId].push(i);
  for (let i = 0; i < glows.length; i++) iGlows[glows[i].itemId].push(i);

  function buildMesh(list, geom, material, name, shadow = false, dynamic = false) {
    const mesh = new T.InstancedMesh(geom, material, list.length);
    const col = new T.Color();
    for (let i = 0; i < list.length; i++) {
      mesh.setMatrixAt(i, list[i].mat);
      mesh.setColorAt(i, col.setHex(list[i].color));
    }
    if (dynamic) {
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    }
    mesh.castShadow = mesh.receiveShadow = shadow;
    mesh.name = name;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  }

  const cubeGeo = new T.BoxGeometry(1, 1, 1);
  const cylGeo = new T.CylinderGeometry(1, 1, 1, 20);
  const solidsMesh = buildMesh(
    solids,
    cubeGeo,
    new T.MeshLambertMaterial(),
    '랜드마크 · 철골/프레임',
    true,
    false,
  );
  const roundsMesh = buildMesh(
    rounds,
    cylGeo,
    new T.MeshLambertMaterial(),
    '랜드마크 · 기단/분수대',
    true,
    false,
  );
  const glowsMesh = buildMesh(
    glows,
    cubeGeo,
    new T.MeshBasicMaterial(),
    '랜드마크 · 조명/전광판/분수',
    false,
    true,
  );
  scene.add(group);

  const ZERO_MAT = new T.Matrix4().makeScale(0, 0, 0);
  const _sphere = new T.Sphere();
  const _hitV = new V();
  const _tmpCol = new T.Color();
  const _tmpMat = new T.Matrix4();
  const _tmpScale = new V();
  const _cFloodDay = new T.Color(0xcfd8e2);
  const _cFloodSunset = new T.Color(0xffe5ae);
  const _cFloodNight = new T.Color(0xfffbe8);
  const _cBoardBgDay = new T.Color(0x165682);
  const _cBoardBgLit = new T.Color(0x177ec4);
  const _cCyan = new T.Color(0x42eeff);
  const _cAqua = new T.Color(0x78ffe4);
  const _cGold = new T.Color(0xffd04e);
  const _cWhite = new T.Color(0xfffcf2);
  const _cBeaconOn = new T.Color(0xff4a42);
  const _cBeaconOff = new T.Color(0x7a2b2b);
  let animClock = 0;

  function syncItem(id, dead = items[id].dead) {
    const sL = iSolids[id];
    for (let k = 0; k < sL.length; k++) solidsMesh.setMatrixAt(sL[k], dead ? ZERO_MAT : solids[sL[k]].mat);
    const rL = iRounds[id];
    for (let k = 0; k < rL.length; k++) roundsMesh.setMatrixAt(rL[k], dead ? ZERO_MAT : rounds[rL[k]].mat);
    const gL = iGlows[id];
    for (let k = 0; k < gL.length; k++) glowsMesh.setMatrixAt(gL[k], dead ? ZERO_MAT : glows[gL[k]].mat);
  }
  function commitMatrices() {
    solidsMesh.instanceMatrix.needsUpdate = true;
    roundsMesh.instanceMatrix.needsUpdate = true;
    glowsMesh.instanceMatrix.needsUpdate = true;
    if (typeof shadowDirty !== 'undefined') shadowDirty = true;
  }

  // Pick/score/save use item.dead immediately. Only the presentation matrices
  // can outlive a hit; every frame starts from the immutable construction pose.
  const transitions = new Map();
  const hinge = new T.Matrix4(), leftPanel = new T.Matrix4(), rightPanel = new T.Matrix4();
  const pivot = new V(), translated = new V();
  const unit = (v) => Math.max(0, Math.min(1, v));
  function pivotAround(out, axis, angle, x, y, z, drop = 0) {
    pivot.set(x, y, z);
    out.makeRotationAxis(axis, angle);
    translated.copy(pivot).applyMatrix4(out);
    out.setPosition(x - translated.x, y - translated.y - drop, z - translated.z);
  }
  function drawStadium(tx) {
    const { item, restoring, reduced, tool, t } = tx;
    const { id, x, y, z, board, basis } = item;
    const u = t / tx.duration;
    const split = unit((u - 0.2) / 0.8);
    const fall = split * split;
    const pinch = !reduced && tool === 'collapse' && u < 0.2;
    if (!restoring && !reduced) {
      pivotAround(hinge, tx.axis, (board ? 0.9 : 1.49) * fall, x, y + 2, z);
      if (board) {
        pivotAround(leftPanel, basis.forward, 0.86 * fall, x, y + 23, z, 30 * fall);
        pivotAround(rightPanel, basis.forward, -0.59 * fall, x, y + 23, z, 27 * fall);
      }
      for (const i of iSolids[id]) {
        const part = solids[i];
        const pose = part.side ? (part.side < 0 ? leftPanel : rightPanel) : hinge;
        _tmpMat.multiplyMatrices(pose, part.mat);
        solidsMesh.setMatrixAt(i, _tmpMat);
      }
    }
    for (const i of iGlows[id]) {
      const g = glows[i];
      const height = g.mat.elements[13] - y;
      let level;
      if (board) {
        const edge = g.role === 'boardAccent';
        level = restoring ? unit((u - (edge ? 0 : g.role === 'boardBg' ? 0.22 : 0.45)) * 4)
          : unit(1 - u * (reduced ? 1 : 13));
        // The backlight contracts to a narrow scan line before the cabinet splits.
        if (!restoring && !reduced && g.role === 'boardBg') {
          _tmpMat.copy(g.mat).scale(_tmpScale.set(pinch ? 1 - u * 4.8 : 1, Math.max(0.045, 1 - u * 10), 1));
          glowsMesh.setMatrixAt(i, _tmpMat);
          level = unit((0.21 - u) * 10);
        }
      } else {
        const row = unit((height - item.height + 1) / 8);
        level = restoring ? unit((u - 0.43 - row * 0.35) * 6)
          : unit(1 - (u - row * (reduced ? 0.45 : 0.14)) * (reduced ? 2 : 12));
        if (pinch && g.role === 'flood') {
          const e = g.mat.elements;
          const k = 1 - u * 4.8;
          _tmpMat.copy(g.mat).setPosition(x + (e[12] - x) * k, e[13], z + (e[14] - z) * k);
          glowsMesh.setMatrixAt(i, _tmpMat);
        }
        // Reuse the beacon as a travelling highlight along the lattice.
        if (g.role === 'beacon' && !reduced && (restoring || tool === 'bolt' || tool === 'fracture')) {
          const along = unit(u / (restoring ? 0.61 : 0.17));
          if (along < 1) {
            const h = (restoring || tool === 'fracture') ? along : 1 - along;
            _tmpMat.makeScale(4.2, 1.5, 4.2).setPosition(x, y + 2 + h * (height - 2), z);
            glowsMesh.setMatrixAt(i, _tmpMat);
            glowsMesh.setColorAt(i, tool === 'fracture' ? _cGold : _cCyan);
            continue;
          }
          glowsMesh.setMatrixAt(i, g.mat);
          if (!restoring) level = 0;
        }
      }
      if (!restoring && level <= 0) glowsMesh.setMatrixAt(i, ZERO_MAT);
      else {
        const tint = tool === 'collapse' || tool === 'bolt' ? _cCyan :
          tool === 'meteor' || g.role === 'boardAccent' ? _cGold : _cWhite;
        if (restoring) glowsMesh.getColorAt(i, _tmpCol);
        else _tmpCol.copy(tint);
        glowsMesh.setColorAt(i, _tmpCol.multiplyScalar(level));
      }
    }
  }
  function stopTransition(it) {
    const tx = transitions.get(it);
    if (!tx) return;
    tx.cancel();
    endLandmarkFx(it);
  }
  function transition(item, x, z, tool, restoring) {
    if (typeof beginLandmarkFx !== 'function') return;
    const reduced = !!fx?.reducedMotion;
    const duration = reduced ? 0.4 : item.isFountain ? 1.25 : restoring ? 0.75 : 1.07;
    const tx = { item, x, z, tool, t: 0, duration, reduced, restoring,
      cancel() {
        transitions.delete(item);
        syncItem(item.id);
        commitMatrices();
      },
    };
    if (!beginLandmarkFx(item, item.x, item.z, tx)) return;
    if (item.isFountain) {
      Object.assign(tx, { solids, rounds, glows, iSolids, iRounds, iGlows, fountainJets,
        glowIds: iGlows[item.id], roundIds: iRounds[item.id], solidsMesh, roundsMesh, glowsMesh, ZERO_MAT });
    } else {
      tx.axis = new V(item.z - z, 0, x - item.x);
      if (tx.axis.lengthSq() < 0.01) tx.axis.copy(item.basis.right);
      else tx.axis.normalize();
    }
    transitions.set(item, tx);
    if (!restoring) syncItem(item.id, false);
  }
  function hit(x, z, r, tool, animate = true) {
    const destroyed = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.dead) continue;
      if (Math.hypot(it.x - x, it.z - z) <= r + it.radius) {
        stopTransition(it);
        it.dead = true;
        syncItem(i);
        if (animate) {
          transition(it, x, z, tool, false);
          fx?.audio?.play(it.isFountain ? 'splash' : 'steel', it.x, it.y + 8, it.z);
        }
        destroyed.push(it);
      }
    }
    if (destroyed.length) commitMatrices();
    return destroyed;
  }

  function restore(x, z, r, animate = true) {
    const restored = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.dead) continue;
      if (Math.hypot(it.x - x, it.z - z) <= r + it.radius) {
        stopTransition(it);
        it.dead = false;
        syncItem(i);
        if (animate) transition(it, x, z, 'restore', true);
        restored.push(it);
      }
    }
    if (restored.length) commitMatrices();
    return restored;
  }

  function reset() {
    for (const it of transitions.keys()) stopTransition(it);
    for (let i = 0; i < items.length; i++) items[i].dead = false;
    for (let i = 0; i < solids.length; i++) solidsMesh.setMatrixAt(i, solids[i].mat);
    for (let i = 0; i < rounds.length; i++) roundsMesh.setMatrixAt(i, rounds[i].mat);
    for (let i = 0; i < glows.length; i++) glowsMesh.setMatrixAt(i, glows[i].mat);
    commitMatrices();
  }

  function brokenCount() {
    let n = 0;
    for (let i = 0; i < items.length; i++) if (items[i].dead) n++;
    return n;
  }

  function pick(ray) {
    if (!ray) return null;
    let best = null,
      bestDist = Infinity;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.dead) continue;
      _sphere.center.set(it.x, it.y + it.pickY, it.z);
      _sphere.radius = it.pickR;
      if (ray.intersectSphere(_sphere, _hitV)) {
        const dist = ray.origin.distanceTo(_hitV);
        if (dist < bestDist) {
          bestDist = dist;
          best = { x: _hitV.x, y: _hitV.y, z: _hitV.z, dist, name: it.name, item: it };
        }
      }
    }
    return best;
  }

  function update(dt, clock) {
    if (!group.visible) return;
    animClock = typeof clock === 'number' ? clock : animClock + (dt || 0);
    const w =
      typeof weather !== 'undefined' ? weather : typeof night !== 'undefined' && night ? 'night' : 'day';
    const isNight = (typeof night !== 'undefined' && night) || w === 'night';
    const isSunset = w === 'sunset';
    const isRain = w === 'rain';
    const isLit = isNight || isSunset || isRain;

    for (let i = 0; i < glows.length; i++) {
      const g = glows[i];
      if (items[g.itemId].dead) continue;
      const role = g.role;
      if (role === 'flood') {
        if (isNight) {
          const sh = 0.94 + 0.06 * Math.sin(animClock * 4.2 + g.phase);
          _tmpCol.copy(_cFloodNight).multiplyScalar(sh);
        } else if (isSunset || isRain) {
          const sh = 0.92 + 0.08 * Math.sin(animClock * 3.1 + g.phase);
          _tmpCol.copy(_cFloodSunset).multiplyScalar(sh);
        } else {
          _tmpCol.copy(_cFloodDay);
        }
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'beacon') {
        const blink = Math.sin(animClock * 3.4 + g.phase) > 0;
        glowsMesh.setColorAt(i, blink || isLit ? _cBeaconOn : _cBeaconOff);
      } else if (role === 'boardBg') {
        const p = 0.5 + 0.5 * Math.sin(animClock * 1.6);
        _tmpCol.copy(isLit ? _cBoardBgLit : _cBoardBgDay).multiplyScalar(0.92 + 0.12 * p);
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'boardMain') {
        const p = 0.5 + 0.5 * Math.sin(animClock * 2.4 + g.phase);
        _tmpCol.copy(_cCyan).lerp(_cWhite, p * (isLit ? 0.45 : 0.22));
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'boardAccent') {
        const p = 0.5 + 0.5 * Math.sin(animClock * 3.0 + g.phase);
        _tmpCol.copy(_cGold).lerp(_cWhite, p * (isLit ? 0.42 : 0.18));
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'boardCell') {
        const p = 0.5 + 0.5 * Math.sin(animClock * 2.8 + g.phase);
        _tmpCol.copy(_cCyan).lerp(_cGold, p * 0.55);
        if (!isLit) _tmpCol.multiplyScalar(0.86);
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'water') {
        const p = 0.5 + 0.5 * Math.sin(animClock * 2.9 + g.phase);
        _tmpCol.copy(_cCyan).lerp(_cAqua, p);
        _tmpCol.multiplyScalar(isNight ? 1.0 : isSunset ? 0.96 : 0.88);
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'jet') {
        const p = 0.5 + 0.5 * Math.sin(animClock * 4.2 + g.phase);
        _tmpCol.copy(_cAqua).lerp(_cWhite, 0.35 + 0.55 * p);
        glowsMesh.setColorAt(i, _tmpCol);
      } else if (role === 'monumentGlow') {
        const p = 0.5 + 0.5 * Math.sin(animClock * 2.3 + g.phase);
        if (isNight || isSunset) {
          _tmpCol.copy(_cCyan).lerp(_cGold, p);
        } else {
          _tmpCol
            .copy(_cAqua)
            .lerp(_cWhite, 0.45 + 0.25 * p)
            .multiplyScalar(0.85);
        }
        glowsMesh.setColorAt(i, _tmpCol);
      }
    }
    glowsMesh.instanceColor.needsUpdate = true;

    // Animate Changwon Square fountain spray plumes smoothly when intact
    let jetMoved = false;
    for (let k = 0; k < fountainJets.length; k++) {
      const j = fountainJets[k];
      if (items[j.itemId].dead) continue;
      const h = j.baseH * (0.68 + 0.36 * Math.sin(animClock * 3.8 + j.phase));
      _tmpMat.makeBasis(j.right, up, j.forward);
      _mRot.makeRotationX(j.tilt);
      _tmpMat.multiply(_mRot);
      _tmpScale.set(j.w, h, j.w);
      _tmpMat.scale(_tmpScale);
      const liftY = j.baseY + h * 0.5 * Math.cos(j.tilt);
      const shiftFwd = h * 0.5 * Math.sin(j.tilt);
      _tmpMat.setPosition(j.x + j.forward.x * shiftFwd, liftY, j.z + j.forward.z * shiftFwd);
      glowsMesh.setMatrixAt(j.idx, _tmpMat);
      jetMoved = true;
    }
    if (jetMoved) glowsMesh.instanceMatrix.needsUpdate = true;
    for (const [it, tx] of transitions) {
      tx.t += dt || 0;
      if (tx.t >= tx.duration) {
        stopTransition(it);
        continue;
      }
      if (it.isFountain) {
        tx.elapsed = tx.t;
        tx.animClock = animClock;
        animateFountain(tx);
        roundsMesh.instanceMatrix.needsUpdate = true;
      } else drawStadium(tx);
      solidsMesh.instanceMatrix.needsUpdate = true;
      glowsMesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    group,
    items,
    hit,
    restore,
    reset,
    brokenCount,
    pick,
    update,
  };
};
