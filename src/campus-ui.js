function initCampusUI() {
  const dialog = $('#campus'), list = $('#campusList'), real = $('#campusReal');
  const sites = buildings.filter((b) => b.name && campusProfile(b));
  sites.sort((a, b) => campusProfile(a).sign - campusProfile(b).sign);
  sites.forEach((b, i) => list.add(new Option(b.name, i)));
  const selected = () => sites[list.selectedIndex];
  list.onchange = () => {
    const b = selected(), profile = campusProfile(b);
    $('#campusDetail').textContent = '지도 윤곽 · 추정 ' + profile.floors + '층 / ' +
      profile.height + 'm' + (b.dead ? ' · 파괴됨' : '');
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
    goTo({ name, x, z, dist: 132, pitch: 0.63, yaw: 1.2 });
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
