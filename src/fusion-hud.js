// The ground marker and the buttons use the same fixed radius and clock as castAt.
let fusionRing, lastFusionCue, lastFusionTool;
const fusionLabels = Object.fromEntries(TOOL_LABELS.map(([k, label]) => [k, label.split(' ').at(-1)]));

function fusionIcon(kind) {
  const art = $('.tool[data-tool="' + kind + '"] .art').cloneNode(true);
  art.setAttribute('aria-hidden', 'true');
  return art;
}

function showFusionPartners(pending) {
  const cue = $('#fusionCue');
  const partners = pending ? fusionPairs.get(pending.tool) : null;
  cue.hidden = !partners;
  for (const el of $$('.tool')) el.classList.toggle('partner', !!partners?.has(el.dataset.tool));
  const slots = cue.querySelector('div');
  slots.replaceChildren();
  if (!partners) return;
  for (const [kind, id] of partners) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = FUSIONS[id].name + ' · ' + fusionLabels[kind] + ' 선택';
    button.setAttribute('aria-pressed', String(tool === kind));
    button.append(fusionIcon(kind), fusionLabels[kind]);
    button.onclick = () => selectTool(tools.indexOf(kind));
    slots.append(button);
  }
}

function updateFusionIndicator() {
  const candidate = fusionInput.pending;
  const left = candidate ? candidate.at + FUSION_WINDOW - fusionNow() : -1;
  if (candidate && left < -1e-9) cancelFusion();
  const pending = left >= 0 && !timeAttack.settling ? candidate : null;
  if (lastFusionCue !== pending || (pending && lastFusionTool !== tool)) {
    showFusionPartners(pending);
    lastFusionCue = pending;
    lastFusionTool = tool;
  }
  const marker = pending || fusionWaves.at(-1);
  if (!marker || $('#hud').hidden || document.querySelector('dialog[open]')) {
    if (fusionRing) fusionRing.visible = false;
    return;
  }
  if (!fusionRing) {
    fusionRing = makeAimRing(true);
    fusionRing.renderOrder = 21;
    scene.add(fusionRing);
  }
  const { x, z, r } = marker;
  fusionRing.visible = true;
  fusionRing.position.set(x, surface(x, z) + 2, z);
  fusionRing.scale.setScalar(r);
  const uniforms = fusionRing.material.uniforms;
  uniforms.uRemaining.value = pending ? clamp(left / FUSION_WINDOW, 0, 1) : 1;
  uniforms.uTint.value.setHex(
    !pending ? 0xffb12e : fusionPairs.get(pending.tool).has(tool) ? 0x64ffba : 0x70ecff,
  );
  if (pending) {
    const label = $('#fusionCue b');
    const seconds = (Math.ceil(left * 10) / 10).toFixed(1);
    if (label.textContent !== seconds) label.textContent = seconds;
  }
}

document.addEventListener('visibilitychange', () => pauseFusionClock(document.hidden));

function renderFusionBook() {
  const book = $('#fusionBook');
  const recipes = Object.entries(FUSIONS);
  book.innerHTML =
    '<div class="fusion-heading"><strong>조합 도감</strong><span></span></div>' +
    '<p>첫 공격의 원 안에 3초 이내로 두 번째 도구를 쓰세요. 순서는 자유예요.</p><div class="recipes"></div>';
  book.querySelector('span').textContent =
    (fusionRecords.badge ? '★ 배지 획득  ·  ' : '') +
    fusionRecords.found.length +
    ' / ' +
    recipes.length +
    ' 발견';
  for (const [id, recipe] of recipes) {
    const card = document.createElement('button');
    const [a, b] = recipe.tools;
    card.type = 'button';
    card.className = 'recipe ' + id;
    card.classList.toggle('found', fusionRecords.found.includes(id));
    card.innerHTML = '<span class="pair"></span><strong></strong><small></small>';
    card.querySelector('.pair').append(fusionIcon(a), '+', fusionIcon(b));
    card.querySelector('strong').textContent = recipe.name;
    card.querySelector('small').textContent = fusionLabels[a] + ' + ' + fusionLabels[b];
    card.title = fusionLabels[a] + ' 선택하고 돌아가기';
    card.disabled = timeAttack.active && !!timeAttack.daily;
    card.onclick = () => {
      $('#modes').close();
      selectTool(tools.indexOf(a));
      shout(fusionLabels[a] + ' 사용 후 원 안에 ' + fusionLabels[b] + ' 도구를 써 보세요');
    };
    book.querySelector('.recipes').append(card);
  }
}
