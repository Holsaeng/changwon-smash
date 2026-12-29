// Keep helpers in the same private scope as CityFX and its shared Three.js resources.
export function bundleEffects(read) {
  const main = read('effects.js');
  const marker = '// @tool-effects';
  if (!main.includes(marker)) throw new Error('Missing tool effects insertion point');
  const modules = [
    'effect-batches', 'audio',
    'impacts', 'energy', 'lightning',
    'giants', 'boss-fx',
    'fusion-fx', 'collapse', 'debris',
  ];
  return main.replace(marker, () => modules.map((name) => read(name + '.js')).join('\n;\n'));
}
