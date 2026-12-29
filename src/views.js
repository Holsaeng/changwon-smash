// Share camera coordinates only. Save data and game progress never enter the URL.
const viewKey = 'changwon_smash_views';
const viewLimit = 12;
let savedViews = [];
function encodeView(view, sky) {
  return [
    Math.round(view.x),
    Math.round(view.z),
    Math.round(view.dist),
    Number((view.yaw % tau).toFixed(4)),
    Number(view.pitch.toFixed(4)),
    sky,
  ].join(',');
}
function decodeView(value) {
  if (typeof value !== 'string' || value.length > 72) return null;
  const fields = value.split(',');
  if (
    fields.length !== 6 ||
    !weatherModes.includes(fields[5]) ||
    !fields.slice(0, 5).every((v) => /^-?\d+(\.\d+)?$/.test(v))
  )
    return null;
  const [x, z, dist, yaw, pitch] = fields.map(Number);
  if (
    x < -22700 ||
    x > 22100 ||
    z < -21400 ||
    z > 18300 ||
    dist < (typeof campusZoomLimit === 'function' ? campusZoomLimit(x, z) : 98) ||
    dist > 2440 ||
    Math.abs(yaw) > 6.284 ||
    pitch < 0.22 ||
    pitch > 1.49
  )
    return null;
  return { x, z, dist, yaw, pitch, sky: fields[5] };
}
function visitView(point) {
  rotating = false;
  applyWeather(point.sky, true);
  goTo({ ...point, name: zone(point.x, point.z).name });
}
function loadLinkedView() {
  const point = decodeView(location.hash.slice(6));
  if (!location.hash.startsWith('#view=') || !point || timeAttack.active) return false;
  visitView(point);
  return true;
}
function feedback(message) {
  const panel = $('#viewFeedback');
  panel.hidden = false;
  panel.textContent = message;
  $('#viewUrl').hidden = true;
}
function persistViews(next, message) {
  try {
    localStorage.setItem(viewKey, JSON.stringify(next));
    savedViews = next;
    feedback(message);
    searchList();
  } catch {
    feedback('이 브라우저에 저장할 수 없어요. 링크 복사를 이용하세요.');
  }
}
function renderSavedViews(container, query) {
  let count = 0;
  const heading = (title) => {
    const row = document.createElement('h3');
    row.textContent = title;
    container.append(row);
  };
  for (const encoded of savedViews) {
    const view = decodeView(encoded);
    const { name, gu } = zone(view.x, view.z);
    const sky = weatherLabels[view.sky];
    if (query && !(name + gu + sky).toLowerCase().replace(/\s/g, '').includes(query)) continue;
    if (!count++) heading('저장한 시점');
    const row = document.createElement('div'),
      open = document.createElement('button'),
      remove = document.createElement('button');
    row.className = 'viewRow';
    open.innerHTML = icon(weatherIcons[view.sky]);
    open.append(name);
    const detail = document.createElement('span');
    detail.textContent = sky + ' · ' + view.dist + 'm';
    open.append(detail);
    open.onclick = () => visitView(view);
    remove.innerHTML = icon('x');
    remove.setAttribute('aria-label', name + ' 시점 삭제');
    remove.onclick = () =>
      persistViews(
        savedViews.filter((s) => s !== encoded),
        '시점을 삭제했어요',
      );
    row.append(open, remove);
    container.append(row);
  }
  if (!query)
    heading(
      '명소 탐방  ·  ' + stops.filter((s) => stats.visitedStops.has(s.name)).length + ' / ' + stops.length,
    );
  return count > 0;
}
function syncViewControls() {
  for (const button of $$('[data-quality],[data-weather]')) {
    const on = button.dataset.quality === getRenderQuality() || button.dataset.weather === currentWeather();
    button.classList.toggle('on', on);
    button.setAttribute('aria-pressed', on);
  }
}
function initViews() {
  try {
    const list = JSON.parse(localStorage.getItem(viewKey));
    if (Array.isArray(list)) savedViews = [...new Set(list.filter(decodeView))].slice(0, viewLimit);
  } catch {}
  $('#saveView').onclick = () => {
    const encoded = encodeView(cam, currentWeather());
    if (savedViews.includes(encoded)) return feedback('이미 저장한 시점이에요');
    if (savedViews.length >= viewLimit)
      return feedback('시점은 12개까지 저장할 수 있어요. 기존 시점을 하나 삭제해 주세요.');
    $('#filter').value = '';
    persistViews([encoded, ...savedViews], '현재 위치와 각도, 날씨를 저장했어요');
  };
  $('#shareView').onclick = async () => {
    const url = location.origin + location.pathname + '#view=' + encodeView(cam, currentWeather());
    try {
      await navigator.clipboard.writeText(url);
      feedback('시점 링크를 복사했어요. 플레이 기록은 공유되지 않아요.');
    } catch {
      feedback('아래 시점 링크를 직접 복사하세요');
      const field = $('#viewUrl');
      field.hidden = false;
      field.value = url;
      field.select();
    }
  };
  $('#perspective').onclick = () => {
    if (typeof campusLens !== 'undefined' && campusLens) setCampusCamera('orbit');
    setFollowMode(false);
    if (nav.pitch > 0.99) {
      nav.pitch = 0.64;
      shout('미니어처 시점');
    } else if (nav.pitch < 0.4) {
      nav.pitch = 1.47;
      shout('수직 시점');
    } else {
      nav.pitch = 0.24;
      shout('파노라마 시점');
    }
  };
  for (const btn of $$('[data-quality]'))
    btn.onclick = () => {
      setRenderQuality(btn.dataset.quality);
      syncViewControls();
    };
  for (const btn of $$('[data-weather]'))
    btn.onclick = () => {
      applyWeather(btn.dataset.weather, true);
      saveState();
    };
  addEventListener('hashchange', loadLinkedView);
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyB' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !$('dialog[open]'))
      $('#perspective').click();
  });
  new ResizeObserver(() => {
    if ($('#map').open) drawAtlas();
  }).observe($('#overview'));
}
