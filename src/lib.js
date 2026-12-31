// Pure logic: formatting, the settlement maths, and local storage.
// Everything is counted in money: a buy-in is an amount, and so is a final stack.

import { L, getCurrency } from './i18n.js';

export const LS_KEY = 'poker-ledger-v1';

export const DEFAULT_STATE = { settings: { buyIn: 200, currency: '¥', bombMin: 0, tourBuy: 200, tourMin: 15, tourAnte: false }, roster: [], current: null, tour: null };

export const clone = o => JSON.parse(JSON.stringify(o));
export const round2 = n => Math.round(n * 100) / 100;
export const newId = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const pad = n => (n < 10 ? '0' : '') + n;
export function fmtDate(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const trimNum = n => round2(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + trimNum(Math.abs(n));
export const money = n => getCurrency() + trimNum(n);
export const smoney = n => (n > 0 ? '+' : n < 0 ? '−' : '') + getCurrency() + trimNum(Math.abs(n));
export const cls = n => (n > 0 ? 'win' : n < 0 ? 'loss' : '');

// A typed amount, or NaN when the field is empty or not a number.
export function parseAmt(draft) {
  const v = String(draft).trim();
  if (v === '') return NaN;
  const n = Number(v);
  return isFinite(n) ? round2(n) : NaN;
}

export const buyTotal = p => round2(p.buys.reduce((a, b) => a + (+b || 0), 0));

// Older games counted chips, with a chips-to-money rate per game and (before that) a whole
// number of hands per player. Convert them once so there is a single kind of game.
export function toMoney(g) {
  const hp = +g.handPoints;
  const rate = hp > 0 ? +g.handMoney / hp : 1;
  const { handPoints, handMoney, bb, ...rest } = g;
  rest.players = g.players.map(p => {
    const { hands, ...q } = p;
    const buys = Array.isArray(p.buys) ? p.buys : Array(Math.max(0, Math.round(+hands || 0))).fill(hp || 0);
    const filled = typeof p.final === 'number' && isFinite(p.final);
    return { ...q, buys: buys.map(b => round2((+b || 0) * rate)), final: filled ? round2(p.final * rate) : null };
  });
  if (hp > 0 && 'diff' in rest) rest.diff = calc(rest).diff;
  return rest;
}

export function norm(d) {
  d = d || {};
  const st = d.settings || {};
  return {
    settings: {
      // the usual buy-in: what a new player starts with and what the quick rebuy button adds
      buyIn: +st.buyIn > 0 ? +st.buyIn : +st.handMoney > 0 ? +st.handMoney : 200,
      currency: typeof st.currency === 'string' && st.currency.trim() ? st.currency.trim().slice(0, 4) : '¥',
      bombMin: +st.bombMin > 0 ? +st.bombMin : 0, // minutes between bomb pots; 0 = no reminder
      tourBuy: +st.tourBuy >= 0 ? +st.tourBuy : 200, // tournament buy-in, also the price of a rebuy
      tourMin: [10, 15, 20].includes(st.tourMin) ? st.tourMin : 15, // minutes per tournament level
      tourAnte: !!st.tourAnte
    },
    roster: Array.isArray(d.roster) ? d.roster.map(String) : [],
    current: d.current && Array.isArray(d.current.players) ? toMoney(clone(d.current)) : null,
    tour: d.tour && Array.isArray(d.tour.players) && d.tour.seg >= 0 ? clone(d.tour) : null
  };
}

export const validGame = g => g && typeof g.id === 'string' && Array.isArray(g.players);
export const sortGames = games => games.slice().sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0));
export const cleanGames = games => sortGames(games.filter(validGame).map(toMoney));

// net = final − bought in. The banker collected every buy-in, so pays each player their final amount.
export function calc(game) {
  const rows = game.players.map(p => {
    const filled = typeof p.final === 'number' && isFinite(p.final);
    const buy = buyTotal(p);
    const back = round2(p.buys.reduce((a, b) => a + (b < 0 ? -b : 0), 0)); // chips returned during play
    return { name: p.name, place: p.place, buy, back, final: filled ? p.final : null, filled, net: filled ? round2(p.final - buy) : null };
  });
  let totalBuy = 0;
  let totalFinal = 0;
  let allFilled = rows.length > 0;
  rows.forEach(r => {
    totalBuy += r.buy;
    if (r.filled) totalFinal += r.final;
    else allFilled = false;
  });
  totalBuy = round2(totalBuy);
  totalFinal = round2(totalFinal);
  return { rows, totalBuy, totalFinal, allFilled, diff: round2(totalFinal - totalBuy) };
}

export const byNet = rows => rows.slice().sort((a, b) => (b.net || 0) - (a.net || 0));

// Tournaments list by finishing place, cash games by result.
export const ordered = (g, rows) =>
  g.kind === 'tour' ? rows.slice().sort((a, b) => (a.place || 1) - (b.place || 1) || b.net - a.net) : byNet(rows);

// The buy-in of a row; when chips were returned, the sum behind it: ¥750 − returned ¥300 = ¥450.
export const buyText = r =>
  r.back > 0 ? L().buyBack(money(round2(r.buy + r.back)), money(r.back), money(r.buy)) : money(r.buy);

export function summaryText(game) {
  const c = calc(game);
  const t = L();
  const lines = [(game.kind === 'tour' ? t.sumTourTitle : t.sumTitle) + fmtDate(game.endedAt || game.startedAt), ''];
  ordered(game, c.rows).forEach(r => {
    const name = r.place ? t.placeName(r.place, r.name) : r.name;
    lines.push(r.filled ? t.sumRow(name, buyText(r), money(r.final), smoney(r.net)) : t.sumRowOpen(r.name, buyText(r)));
  });
  lines.push('', t.sumTotal(money(c.totalBuy), money(c.totalFinal)));
  if (c.allFilled && c.diff !== 0) lines.push(t.sumDiff(c.diff, money(Math.abs(c.diff))));
  return lines.join('\n');
}

export function loadLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      return { state: norm(d.state), games: Array.isArray(d.games) ? cleanGames(d.games) : [] };
    }
  } catch (e) {
    /* storage unavailable or corrupt: start empty */
  }
  return { state: clone(DEFAULT_STATE), games: [] };
}

export function saveLocal(state, games) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ state, games }));
  } catch (e) {
    /* storage unavailable */
  }
}
