// The same fixed point lights illuminate the front faces of the city, bridge
// and debris. Only the sea needs a second term for the moving specular lobe.
// Never add/remove lights during a hit: that would recompile every material.
function createImpactLights(T, scene, mobile) {
  const slots = [], origins = [], colors = [];
  for (let i = 0; i < (mobile ? 1 : 2); i++) {
    const light = new T.PointLight(0xffffff, 0, 320, 1);
    scene.add(light);
    const origin = new T.Vector4(0, 0, 0, 0), color = new T.Color(0);
    slots.push({ light, origin, color, age: 0, duration: 0, peak: 0, tool: '', reduced: false });
    origins.push(origin);
    colors.push(color);
  }

  function retire(s) {
    s.duration = s.light.intensity = s.origin.w = 0;
  }

  function clear() {
    for (const s of slots) retire(s);
  }

  function strength(s) {
    if (!s.duration) return 0;
    // Hold through the first contact frame, then cool down into the debris.
    const fade = Math.min(1, (1 - s.age / s.duration) / 0.88);
    return s.peak * fade * fade;
  }

  function pulse(x, y, z, col, intensity, distance, duration, reduced, tool) {
    if (!(intensity > 0 && distance > 0 && duration > 0) ||
        !Number.isFinite(x + y + z + intensity + distance + duration)) return;
    let target = slots[0];
    for (const s of slots) {
      if (s.duration && reduced) return; // no repeated flashes during a chain
      if (s.duration && s.tool === 'fusion' && tool !== 'fusion' && s.age < 0.23) return;
      if (strength(s) < strength(target)) target = s;
    }
    const chain = tool === 'bolt' || tool === 'bolt_end';
    if (tool === 'fusion') {
      clear();
    } else {
      // Overlapping hits light one patch of the city. Keep the stronger pulse
      // unless lightning is advancing to the next struck point.
      for (const s of slots) {
        if (!s.duration) continue;
        const p = s.light.position;
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < (0.24 * distance) ** 2) target = s;
      }
      if (!chain && strength(target) > intensity) return;
    }
    target.tool = tool;
    target.age = 0;
    target.reduced = reduced;
    target.duration = Math.max(duration, tool === 'meteor' ? 0.37 : 0.22);
    target.peak = intensity;
    target.light.position.set(x, y, z);
    target.light.color.setHex(col);
    target.light.distance = distance;
    target.origin.set(x, y, z, 0);
  }

  function update(dt, slowFrames, reduced) {
    for (const s of slots) {
      if (!s.duration) continue;
      s.age += dt;
      if ((reduced && !s.reduced) || s.age >= s.duration) {
        retire(s);
        continue;
      }
      const power = strength(s);
      // Three's inverse-distance Lambert term can wash out the whole facade
      // near the source. Reserve the brightest values for the impact itself.
      const stressed = mobile && slowFrames >= 10;
      s.light.intensity = power * (stressed ? 0.025 : 0.095);
      s.origin.w = stressed || s.reduced ? 0 : 1 / (s.light.distance ** 2);
      if (s.origin.w) s.color.copy(s.light.color).multiplyScalar(power / 3100);
    }
  }

  function attachSea(mat) {
    const original = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => key + '-impact-water-' + slots.length;
    mat.onBeforeCompile = function (shader, gl) {
      original.call(this, shader, gl);
      shader.uniforms.uHitOrigin = { value: origins };
      shader.uniforms.uHitColor = { value: colors };
      // Reuse filtered sea normals and wave noise. Never project a separate
      // transparent plane that could cover the shore or the falling deck.
      shader.fragmentShader = `
        uniform vec4 uHitOrigin[${slots.length}];
        uniform vec3 uHitColor[${slots.length}];
      ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        for (int i=0; i<${slots.length}; i++) {
          vec4 source=uHitOrigin[i];
          if (source.w>0.) {
            vec3 delta=source.xyz-seaPos;
            float d2=dot(delta,delta);
            float falloff=1.-d2*source.w;
            if (falloff>0.) {
              vec3 ray=delta*inversesqrt(max(d2,.001));
              float aligned=max(dot(reflect(-seaView,seaNorm),ray),0.);
              float spec=pow(aligned,14.)*(.55+.85*glintPeak*seaDetail*micro);
              totalEmissiveRadiance+=uHitColor[i]*falloff*falloff*spec;
            }
          }
        }
      `);
    };
  }

  return { pulse, update, clear, attachSea };
}
