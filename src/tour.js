// Tournament rules: the blind schedule, the clock, finishing places and prizes. No UI here.

import { round2 } from './lib.js';

export const STACK = 1000;
export const REBUY_LEVELS = 4; // busted players may buy back in (and new ones join) up to this level
export const ANTE_FROM = 7; // with the ante on, the big blind also posts one more big blind from here
export const SPEEDS = [{ min: 10, hours: 2 }, { min: 15, hours: 3 }, { min: 20, hours: 4 }];
export const START_CHIPS = [[5, 10], [25, 10], [100, 7]];

// Levels never need the 5 chip after the first break, nor the 25 chip after the second.
const blinds = [
  [5, 10], [10, 20], [15, 30], [20, 40], [30, 60], [40, 80], { rest: 10, chip: 5 },
  [50, 100], [75, 150], [100, 200], [150, 300], { rest: 5, chip: 25 },
  [200, 400], [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000]
];
let no = 0;
export const SEGS = blinds.map(b => (Array.isArray(b) ? { level: ++no, sb: b[0], bb: b[1] } : b));
const LAST = SEGS.length - 1;

export const segMs = (seg, levelMin) => (SEGS[seg].rest || levelMin) * 60000;
export const nextLevel = seg => SEGS.slice(seg + 1).find(s => s.level) || null;
export const anteOf = (s, on) => (on && s.level >= ANTE_FROM ? s.bb : 0);
export const rebuyOpen = tour => tour.seg < REBUY_LEVELS;

// Time left in the current segment. The last level has no end.
export const leftMs = (tour, now) =>
  tour.seg >= LAST ? null : tour.endAt ? Math.max(0, tour.endAt - now) : tour.left;

// Move past every segment that has run out, including any that passed while the app was closed.
export function tick(tour, now) {
  let { seg, endAt } = tour;
  if (!endAt || now < endAt) return tour;
  while (seg < LAST && now >= endAt) {
    seg++;
    if (seg < LAST) endAt += segMs(seg, tour.levelMin);
  }
  return { ...tour, seg, endAt, alertAt: now };
}

export const pause = (tour, now) => ({ ...tour, left: leftMs(tour, now), endAt: null, paused: true });
export const resume = (tour, now) => ({ ...tour, endAt: now + (tour.left ?? 0), left: null, paused: false });
export function jump(tour, d, now) {
  const seg = Math.min(LAST, Math.max(0, tour.seg + d));
  const ms = segMs(seg, tour.levelMin);
  return { ...tour, seg, alertAt: null, ...(tour.paused ? { left: ms } : { endAt: now + ms }) };
}

export const pool = tour => round2(tour.players.reduce((a, p) => a + p.buys.reduce((x, y) => x + y, 0), 0));
export const entries = tour => tour.players.reduce((a, p) => a + p.buys.length, 0);

// Players still in come first, then the busted ones, latest first. `place` is null while undecided.
export function ranking(players) {
  const alive = players.filter(p => !p.out);
  const out = players.filter(p => p.out).sort((a, b) => b.out - a.out);
  return [
    ...alive.map(p => ({ ...p, place: alive.length === 1 ? 1 : null })),
    ...out.map((p, i) => ({ ...p, place: alive.length + i + 1 }))
  ];
}

export const shares = n => (n >= 15 ? [40, 30, 20, 10] : n >= 6 ? [50, 30, 20] : n >= 4 ? [65, 35] : [100]);

// The prize for each place: whole amounts, with any remainder going to the winner.
export function byPlace(total, n) {
  const cut = shares(n);
  const res = Array.from({ length: n }, (_, i) => Math.floor((total * (cut[i] || 0)) / 100));
  if (n) res[0] = round2(res[0] + total - res.reduce((a, b) => a + b, 0));
  return res;
}

// Default prizes in ranking order, whole amounts, adding up to the pool.
// Players who stop while several are still in split their places' prizes evenly.
export function prizes(tour) {
  const total = pool(tour);
  const ranked = ranking(tour.players);
  const res = byPlace(total, ranked.length);
  const alive = ranked.filter(p => !p.out).length;
  const top = res.slice(0, alive).reduce((a, b) => a + b, 0);
  for (let i = 0; i < alive; i++) res[i] = Math.floor(top / alive);
  res[0] = round2(res[0] + total - res.reduce((a, b) => a + b, 0));
  return res;
}
