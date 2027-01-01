const RANDOM_TRIES = 200;
const SCAN_STEP = 8;
const LAYOUTS = 60;

export function pickRandom(items, max, rng = Math.random) {
  const pool = [...items];
  const count = Math.min(max, pool.length);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function findSpot({ w, h }, placed, width, height, rng, gap) {
  const maxX = width - w;
  const maxY = height - h;
  if (maxX < 0 || maxY < 0) return null;
  const isFree = (x, y) => placed.every((other) => (
    x + w + gap <= other.x || other.x + other.w + gap <= x
    || y + h + gap <= other.y || other.y + other.h + gap <= y
  ));
  for (let i = 0; i < RANDOM_TRIES; i++) {
    const x = Math.floor(rng() * (maxX + 1));
    const y = Math.floor(rng() * (maxY + 1));
    if (x <= maxX && y <= maxY && isFree(x, y)) return { x, y };
  }
  for (let y = 0; y <= maxY; y += SCAN_STEP) {
    for (let x = 0; x <= maxX; x += SCAN_STEP) {
      if (isFree(x, y)) return { x, y };
    }
  }
  return null;
}

// Boxes marked `first` get their place before the others, then big ones before small ones.
// Several layouts are tried, because random places can waste room. The fullest one wins.
export function layoutCloud(boxes, width, height, rng = Math.random, gap = 8) {
  const order = [...boxes].sort((a, b) => (
    Number(Boolean(b.first)) - Number(Boolean(a.first)) || b.w * b.h - a.w * a.h
  ));
  let best = [];
  for (let i = 0; i < LAYOUTS && best.length < boxes.length; i++) {
    const placed = [];
    for (const box of order) {
      const spot = findSpot(box, placed, width, height, rng, gap);
      if (spot) placed.push({ ...box, ...spot });
    }
    if (placed.length > best.length) best = placed;
  }
  return best.map(({ id, x, y }) => ({ id, x, y }));
}
