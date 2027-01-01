import test from 'node:test';
import assert from 'node:assert/strict';
import { pickRandom, layoutCloud } from '../js/cloud.js';

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fifty = Array.from({ length: 50 }, (_, i) => i);

test('pickRandom returns distinct items and leaves the source intact', () => {
  for (let seed = 0; seed < 200; seed++) {
    const source = [...fifty];
    const picked = pickRandom(source, 12, seeded(seed));
    assert.equal(new Set(picked).size, 12);
    assert.ok(picked.every((item) => fifty.includes(item)));
    assert.deepEqual(source, fifty);
  }
});

test('pickRandom returns everything when there are few items', () => {
  assert.deepEqual(pickRandom([1, 2, 3], 12, seeded(1)).sort(), [1, 2, 3]);
});

test('pickRandom changes from one draw to the next', () => {
  assert.notDeepEqual(pickRandom(fifty, 12, seeded(1)), pickRandom(fifty, 12, seeded(2)));
});

test('placed boxes stay inside the area and never overlap', () => {
  for (let seed = 0; seed < 200; seed++) {
    const rng = seeded(seed);
    const boxes = Array.from({ length: 12 }, (_, id) => (
      { id, w: 60 + rng() * 180, h: 40 + rng() * 80 }
    ));
    const placed = layoutCloud(boxes, 340, 560, rng)
      .map((spot) => ({ ...boxes[spot.id], ...spot }));
    assert.ok(placed.length > 0);
    placed.forEach((a, i) => {
      assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 340 && a.y + a.h <= 560);
      for (const b of placed.slice(i + 1)) {
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        assert.ok(apart, `seed ${seed}: ${a.id} overlaps ${b.id}`);
      }
    });
  }
});

test('a box larger than the area is left out', () => {
  const placed = layoutCloud([{ id: 'big', w: 400, h: 50 }, { id: 'ok', w: 50, h: 50 }], 340, 560, seeded(1));
  assert.deepEqual(placed.map(({ id }) => id), ['ok']);
});

test('a single box that fits exactly is placed', () => {
  assert.deepEqual(layoutCloud([{ id: 'a', w: 340, h: 560 }], 340, 560, seeded(1)), [{ id: 'a', x: 0, y: 0 }]);
});

test('a box marked first is placed even when bigger boxes compete for the space', () => {
  const boxes = [{ id: 'big', w: 340, h: 560 }, { id: 'new', w: 50, h: 50, first: true }];
  assert.deepEqual(layoutCloud(boxes, 340, 560, seeded(1)).map(({ id }) => id), ['new']);
});

test('a few cards that fit together are all placed', () => {
  const cards = Array.from({ length: 4 }, (_, id) => ({ id, w: 150, h: 85 }));
  for (let seed = 1; seed <= 200; seed++) {
    assert.equal(layoutCloud(cards, 328, 330, seeded(seed), 0).length, 4, `seed ${seed}`);
  }
});
