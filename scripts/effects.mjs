// Keep helpers in the same private scope as CityFX and its shared Three.js resources.
export function bundleEffects(read) {
  const main = read('effects.js');
  const marker = '// @tool-effects';
  if (!main.includes(marker)) throw new Error('Missing tool effects insertion point');
  const modules = ['impacts.js', 'energy.js', 'giants.js', 'fusion-fx.js', 'collapse.js'];
  return main.replace(marker, () => modules.map((name) => read(name)).join('\n;\n'));
}
