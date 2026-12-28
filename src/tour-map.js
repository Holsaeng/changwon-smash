// Reuse a few projected pins. No new WebGL passes or particle emitters.
const tourPins = [];
let pinStage = null, pinHits = -1;
function updateTourPins() {
  const { stage, hits } = tour;
  if (stage !== pinStage || hits !== pinHits) {
    for (const pin of tourPins) pin.el.remove();
    tourPins.length = 0;
    pinStage = stage;
    pinHits = hits;
    if (!stage) return;
    const add = (point, i) => {
      const el = document.createElement('span');
      const guard = i < 0, hit = !guard && (hits & (1 << i));
      el.className = 'tourPin';
      el.style.background = guard ? '#ff6861' : hit ? '#63fbc0' : '#ffdb53';
      el.textContent = guard ? '×' : hit ? '✓' : String(i + 1);
      el.setAttribute('aria-label', guard ? '보호 구역' : '표적 ' + (i + 1));
      $('#hud').prepend(el);
      const x = tour.x + point.x, z = tour.z + point.z;
      tourPins.push({ el, x, z, y: surface(x, z), last: '' });
    };
    stage.targets.forEach(add);
    if (stage.guard) add(stage.guard, -1);
  }
  for (const pin of tourPins) {
    const p = project(pin.x, pin.y, pin.z);
    const pos = p.clip ? 'translate(-80px,-80px)' : 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px)';
    if (pin.last !== pos) pin.el.style.transform = pin.last = pos;
  }
}
