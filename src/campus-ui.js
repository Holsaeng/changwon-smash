function initCampusUI() {
  const dialog = $('#campus'), list = $('#campusList'), real = $('#campusReal');
  const sites = buildings.filter((b) => b.name && campusProfile(b));
  sites.sort((a, b) => campusProfile(a).sign - campusProfile(b).sign);
  sites.forEach((b, i) => list.add(new Option(b.name, i)));
  const views = $('#campusViews');
  campusViews.forEach(([name], i) => views.add(new Option(name, i)));
  views.onchange = () => {
    const index = Number(views.value);
    views.selectedIndex = 0;
    dialog.close();
    visitCampusView(index);
  };
  const selected = () => sites[list.selectedIndex];
  list.onchange = () => {
    const b = selected(), profile = campusProfile(b);
    const floors = campusRecords.get(b.name) || '추정 ' + profile.floors + '층';
    $('#campusDetail').textContent = floors + ' · 높이 약 ' + profile.height + 'm (추정)' +
      (b.dead ? ' · 파괴됨' : '');
  };
  $('#campusOpen').onclick = () => {
    if (inTour() || timeAttack.active) return;
    real.checked = !showSim;
    list.onchange();
    dialog.showModal();
  };
  real.onchange = () => {
    displaySim(!real.checked);
    syncOptions();
  };
  $('#campusGo').onclick = () => {
    const { x, z, name } = selected();
    dialog.close();
    const profile = campusProfile(selected());
    const dist = profile.kind === 'dorm' ? 225 : profile.kind === 'library' ? 185 : 132;
    goTo({ name, x, z, dist, pitch: 0.63, yaw: 1.2 });
  };
  for (const mode of ['walk', 'fly']) {
    $(mode === 'walk' ? '#campusWalk' : '#campusFly').onclick = () => {
      dialog.close();
      setCampusCamera(mode);
    };
  }
  $('#campusSwitch').onclick = () => setCampusCamera(campusCameraMode() === 'walk' ? 'fly' : 'walk');
  $('#campusEnd').onclick = () => setCampusCamera('orbit');
  document.addEventListener('campus-camera', ({ detail }) => {
    const flying = detail === 'fly', orbit = detail === 'orbit';
    document.body.classList.toggle('exploring', !orbit);
    $('#campusTrip').hidden = orbit;
    $('#campusSwitch').textContent = flying ? '본관 앞 걷기' : '날아오르기';
    $('#campusHint').textContent = matchMedia('(pointer: coarse)').matches
      ? '드래그로 시선 이동 · 길게 눌러 전진' + (flying ? ' · 두 손가락으로 고도 조절' : '')
      : '드래그로 시선 이동 · WASD 이동' + (flying ? ' · Q/E 고도 조절' : '') + ' · Esc 종료';
  });
}
