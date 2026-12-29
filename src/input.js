// Pointer, touch, keyboard and tool selection.
const pointers = new Map(), keys = new Set();
let actionHeld = false, rotating = false, bgmStarted = false;

function pan(dx, dy) {
  let scale = (2 * Math.tan((19 * pi) / 180) * cam.dist) / H(),
    s = Math.sin(cam.yaw),
    c = Math.cos(cam.yaw);
  dy /= Math.sin(cam.pitch);
  nav.x -= (c * dx + s * dy) * scale;
  nav.z -= (-s * dx + c * dy) * scale;
}
function zoom(f, x, y) {
  let old = nav.dist;
  if (campusLens) return campusLift(Math.log(f) * 36);
  nav.dist = clamp(old * f, campusZoomLimit(nav.x, nav.z), 2440);
  if (x != null) {
    let p = groundAt(x, y, false);
    if (p) {
      let r = 1 - nav.dist / old;
      nav.x += (p.x - cam.x) * r;
      nav.z += (p.z - cam.z) * r;
    }
  }
}
const toolHints = [
  '',
  '선택한 곳에 운석을 떨어뜨려요',
  '주변 건물을 소용돌이로 휩쓸어요',
  '누른 곳의 건물을 다시 세워요',
  '충격파로 넓은 구역에 대지진을 일으켜요',
  '클릭·드래그로 궤도 레이저를 그어보세요',
  '주변 건물을 빨아들여 블랙홀로 폭파해요',
  '괴수를 소환하고 눌러서 이동시켜요',
  'UFO가 건물과 차량을 빨아올려요',
  '가까운 지붕으로 번개가 차례로 이어져요',
];
function selectTool(idx, silent = false) {
  idx = clamp(idx, 0, tools.length - 1);
  if (!silent && inTour() && tools[idx] === 'restore') return;
  if (!silent && timeAttack.active && (timeAttack.daily || tools[idx] === 'restore')) return;
  tool = tools[idx];
  $$('.tool').forEach((e, i) => {
    e.classList.toggle('selected', i === idx);
    e.setAttribute('aria-pressed', i === idx);
  });
  expandToolTray(false);
  if (idx === 0) showHint();
  else {
    $('#hint').textContent = toolHints[idx] || '';
    $('#hint').classList.remove('hide');
  }
  if (!silent) saveState();
}
function initInput() {
  world.addEventListener('contextmenu', (e) => e.preventDefault());
  world.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -240, 240) * 0.0017), e.clientX, e.clientY);
    },
    { passive: false },
  );
  world.addEventListener('pointerdown', (e) => {
    if (e.button > 2) return;
    if ($('#dock').classList.contains('expanded')) {
      expandToolTray(false);
      return;
    }
    fx.unlock();
    if (bgm && !bgmStarted && fx?.setBgm) {
      bgmStarted = true;
      fx.setBgm(true);
    }
    world.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      ox: e.clientX,
      oy: e.clientY,
      time: clock,
      btn: e.button,
      moved: false,
    });
    if (pointers.size > 1) {
      actionHeld = false;
      for (let p of pointers.values()) p.moved = true;
    }
    if (!campusLens && e.shiftKey && e.button === 0) {
      actionHeld = true;
      castAt(e.clientX, e.clientY);
    }
  });
  world.addEventListener('pointermove', (e) => {
    let p = pointers.get(e.pointerId);
    if (!campusLens && e.pointerType === 'mouse') hover = { x: e.clientX, y: e.clientY };
    if (!p) return;
    let x = e.clientX,
      y = e.clientY,
      dx = x - p.x,
      dy = y - p.y;
    if (campusLens) {
      if (Math.hypot(x - p.ox, y - p.oy) > 5) p.moved = true;
      campusDrag(dx, dy);
      p.x = x;
      p.y = y;
      return;
    }
    if (pointers.size > 2) {
      p.x = x;
      p.y = y;
      return;
    }
    if (pointers.size === 2) {
      const q = [...pointers.values()].find((v) => v !== p);
      const my0 = (p.y + q.y) * 0.5,
        mx1 = (x + q.x) * 0.5,
        my1 = (y + q.y) * 0.5;
      const len = Math.hypot(p.x - q.x, p.y - q.y),
        after = Math.hypot(x - q.x, y - q.y);
      if (len > 20 && after > 20) {
        zoom(len / after, mx1, my1);
        const a = Math.atan2(y - q.y, x - q.x) - Math.atan2(p.y - q.y, p.x - q.x);
        nav.yaw += Math.atan2(Math.sin(a), Math.cos(a));
        nav.pitch = clamp(nav.pitch + (my1 - my0) * 0.0045, 0.22, 1.49);
      }
    } else if (actionHeld || (e.shiftKey && p.btn === 0)) {
      p.moved = true;
      let cd =
        tool === 'smash' ? 0.085 : tool === 'laser' ? 0.11 : tool === 'kaiju' || tool === 'ufo' ? 0.65 : 0.25;
      if (clock - lastCast > cd) castAt(x, y, true);
    } else if (p.moved || Math.hypot(x - p.ox, y - p.oy) > 5) {
      p.moved = true;
      world.classList.add('grabbing');
      if (p.btn === 0) pan(dx, dy);
      else {
        nav.yaw -= dx * 0.006;
        nav.pitch = clamp(nav.pitch + dy * 0.005, 0.22, 1.49);
      }
    }
    p.x = x;
    p.y = y;
  });
  function up(e) {
    let p = pointers.get(e.pointerId);
    if (!campusLens && p && !actionHeld && p.btn === 0 && !p.moved && e.type === 'pointerup') castAt(e.clientX, e.clientY);
    pointers.delete(e.pointerId);
    if (!pointers.size) {
      world.classList.remove('grabbing');
      actionHeld = false;
    }
  }
  for (let type of ['pointerup', 'pointercancel', 'lostpointercapture']) world.addEventListener(type, up);
  world.addEventListener('pointerleave', () => (hover = null));
  addEventListener('blur', () => {
    keys.clear();
    pointers.clear();
    actionHeld = false;
    hover = null;
    world.classList.remove('grabbing');
  });
  addEventListener('pagehide', () => flushSave());
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (campusLens) {
      if (e.code === 'Escape') setCampusCamera('orbit');
      else if (!e.ctrlKey && !e.metaKey && !e.altKey) keys.add(e.code);
      return;
    }
    if (inTour() && ['KeyH', 'KeyV', 'KeyC', 'KeyP', 'KeyT', 'KeyM', 'KeyR', 'Space'].includes(e.code)) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      undo();
      return;
    }
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      (e.code === 'Space' && e.target.closest?.('button:focus-visible'))
    )
      return;
    keys.add(e.code);
    if (e.repeat) return;
    if (/^(Digit|Numpad)[0-9]$/.test(e.code)) selectTool((Number(e.code.slice(-1)) + 9) % 10);
    else if (e.code === 'KeyH' && !timeAttack.active) toggleHud(!$('#hud').hidden);
    else if (e.code === 'KeyV') {
      $('#followBtn')?.click();
    } else if (e.code === 'Equal' || e.code === 'NumpadAdd') zoom(0.76);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoom(1.31);
    else if (e.code === 'Space') {
      e.preventDefault();
      $('#slow').click();
      shout(slow ? '슬로 모션 켜짐' : '기본 속도');
    } else if (e.code === 'KeyC') {
      $('#rotate').click();
      shout(rotating ? '자동 회전 켜짐' : '자동 회전 꺼짐');
    } else if (e.code === 'BracketLeft' || e.code === 'BracketRight')
      modifyPower(power + (e.code === 'BracketLeft' ? -1 : 1));
    else if (e.code === 'KeyP') {
      if (typeof openSnapshot === 'function') openSnapshot();
    } else if (e.code === 'KeyT') {
      if (typeof openModes === 'function') openModes();
    } else {
      let id = { KeyN: 'compass', KeyM: 'where', KeyF: 'full', KeyS: 'sound', KeyR: 'reset', Slash: 'help' }[
        e.code
      ];
      if (id) $('#' + id).click();
    }
  });
}
function advanceInput(dt) {
  if (combo > 1) {
    const bar = $('#comboBar');
    if (bar) bar.style.transform = 'scaleX(' + clamp((comboUntil - clock) / 2.6, 0, 1).toFixed(3) + ')';
  }
  if (document.querySelector('dialog[open]')) {
    keys.clear();
    return;
  }
  if (campusLens) {
    if (inTour() || timeAttack.active) setCampusCamera('orbit');
    else return campusMove(dt);
  }
  if (timeAttack.active && !advanceChallenge()) return;
  const k = (code) => Number(keys.has(code));
  if (rotating && !pointers.size) nav.yaw += dt * 0.165;
  pan(
    (k('ArrowLeft') - k('ArrowRight')) * dt * H() * 0.66,
    (k('ArrowUp') - k('ArrowDown')) * dt * H() * 0.66,
  );
  nav.yaw += (k('KeyE') - k('KeyQ')) * dt * 1.7;
  if (pointers.size === 1) {
    let p = pointers.values().next().value;
    let cd = tool === 'smash' ? 0.17 : tool === 'laser' ? 0.13 : 0.65;
    if (p.btn === 0 && !p.moved && clock - p.time > 0.41 && clock - lastCast > cd) {
      const repeated = actionHeld;
      actionHeld = true;
      castAt(p.x, p.y, repeated);
    }
  }
}
