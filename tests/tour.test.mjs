import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = ['fusion', 'tour'].map(name =>
  readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8')
).join('\n');
const { stages, tourHit, tourStars, fusionInput, FUSIONS } =
  runInNewContext(source + '\n;({ stages: TOUR_STAGES, tourHit, tourStars, fusionInput, FUSIONS })');

test('all districts have a three-star solution at medium power', () => {
  assert.equal(new Set(stages.map(s => s.district)).size, 5);
  const radii = { vortex: 165, meteor: 115, singularity: 185, laser: 58, kaiju: 68, ufo: 76, quake: 210 };
  for (const stage of stages) {
    let hits = 0, casts = 0;
    const moves = stage.min === 2 ? [{ ...stage.targets[0], x: 0 }] : stage.targets;
    for (const { id, x, z } of moves) {
      const [first, second] = FUSIONS[id].tools;
      assert.equal(fusionInput.cast(first, x, z, radii[first], casts++), null);
      const burst = fusionInput.cast(second, x, z, radii[second], casts++);
      hits = tourHit(stage, hits, burst);
    }
    assert.equal(hits, (1 << stage.targets.length) - 1, stage.place);
    assert.equal(tourStars(stage, casts), 3);
    assert.equal(tourStars(stage, casts + 1), 2);
    assert.equal(tourStars(stage, stage.par), 2);
    assert.equal(tourStars(stage, stage.par + 1), 1);
    assert.equal(tourStars(stage, 10000), 1);
  }
});

test('only a simultaneous hit clears the square, including exact boundary', () => {
  const stage = stages[1];
  const burst = { id: 'collapse', x: 0, z: 0, r: 130 };
  assert.equal(tourHit(stage, 0, { ...burst, x: 1 }), 0);
  assert.equal(tourHit(stage, 0, burst), 3);
});

test('a protected hit invalidates only that wave, even at the boundary', () => {
  const stage = stages[3];
  const burst = { id: 'fracture', x: 0, z: 0, r: 305 };
  const first = tourHit(stage, 0, { ...burst, x: -115, r: 140 });
  assert.equal(first, 1);
  assert.equal(tourHit(stage, first, burst), first);
  assert.equal(tourHit(stage, first, { ...burst, r: 304 }), 3);
});

test('campus targets accept distinct recipes in either order without double counting', () => {
  const stage = stages[4];
  const burst = { id: 'collapse', x: 0, z: 0, r: 500 };
  assert.equal(tourHit(stage, 0, burst), 2);
  assert.equal(tourHit(stage, 2, burst), 2);
  assert.equal(tourHit(stage, 2, { ...burst, id: 'collision' }), 2);
  assert.equal(tourHit(stage, 2, { ...burst, id: 'firestorm' }), 3);
});
