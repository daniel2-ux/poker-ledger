// Tournament screens: setup options, the blind clock with the player list, and the prize split.
import { useEffect, useState } from 'react';
import { calc, money, newId, parseAmt, trimNum } from './lib.js';
import {
  ANTE_FROM, REBUY_LEVELS, SEGS, SPEEDS, STACK, START_CHIPS, anteOf, byPlace, entries, jump, leftMs, nextLevel, pause, pool, prizes,
  ranking, rebuyOpen, resume, segMs, tick
} from './tour.js';
import { Confirm, Cta, NameForm, Notice, Num, Rise, beep, clock, useNow, useWakeLock } from './ui.jsx';
import { L } from './i18n.js';

const ALERT_MS = 20000; // the notice closes by itself so the clock is visible again
const prizeText = (total, n) =>
  L().prizeLine(byPlace(total, n).map((a, i) => [i + 1, a]).filter(x => x[1] > 0).map(([i, a]) => [i, money(a)]));
const blindText = s => `${trimNum(s.sb)}/${trimNum(s.bb)}`;

function Options({ min, ante, onMin, onAnte }) {
  const t = L();
  return (
    <>
      <div className="muted">{t.tourLen}</div>
      <div className="chips">
        {SPEEDS.map(s => (
          <button key={s.min} type="button" className={'chip' + (min === s.min ? ' on' : '')} aria-pressed={min === s.min} onClick={() => onMin(s.min)}>
            {t.speed(s.hours, s.min)}
          </button>
        ))}
      </div>
      <div className="muted">{t.ante}</div>
      <div className="chips">
        {[false, true].map(v => (
          <button key={String(v)} type="button" className={'chip' + (ante === v ? ' on' : '')} aria-pressed={ante === v} onClick={() => onAnte(v)}>
            {v ? t.anteOn(ANTE_FROM) : t.anteOff}
          </button>
        ))}
      </div>
    </>
  );
}

function Schedule({ min, ante, seg = -1 }) {
  const t = L();
  let at = 0;
  return (
    <details>
      <summary>{t.schedule}</summary>
      <div className="tscroll">
        <table className="levels">
          <thead><tr><th>{t.thLevel}</th><th>{t.thBlinds}</th>{ante ? <th>{t.ante}</th> : null}<th>{t.thStart}</th></tr></thead>
          <tbody>
            {SEGS.map((s, i) => {
              const start = at;
              at += segMs(i, min);
              return (
                <tr key={i} className={i === seg ? 'now' : i < seg ? 'past' : ''}>
                  <td>{s.level ? t.level(s.level) : `${t.rest} ${t.restMin(s.rest)}`}</td>
                  <td className="num">{s.level ? blindText(s) : t.colorUpShort(s.chip)}</td>
                  {ante ? <td className="num">{anteOf(s, true) || '—'}</td> : null}
                  <td className="num">{Math.floor(start / 3600000)}:{String((start / 60000) % 60).padStart(2, '0')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function TourSetup({ S, setS, picked, pal, dark }) {
  const t = L();
  const { tourMin, tourAnte, tourBuy } = S.settings;
  const [draft, setDraft] = useState(String(tourBuy));
  const amount = parseAmt(draft);
  const ready = picked.length >= 2 && amount >= 0;
  const set = (key, v) => setS(s => ({ ...s, settings: { ...s.settings, [key]: v } }));
  const start = () => {
    if (!ready) return;
    const now = Date.now();
    setS(s => ({
      ...s,
      settings: { ...s.settings, tourBuy: amount },
      tour: {
        id: newId(), startedAt: now, phase: 'play', levelMin: tourMin, ante: tourAnte, buyIn: amount,
        seg: 0, endAt: now + segMs(0, tourMin), left: null, paused: false, alertAt: null,
        players: picked.map(name => ({ name, buys: [amount], out: null }))
      }
    }));
  };
  return (
    <>
      <label className="buyin">
        <span>{t.tourBuy}</span>
        <input type="number" inputMode="decimal" min="0" step="any" value={draft} onChange={e => setDraft(e.target.value)} />
      </label>
      {ready && amount > 0 ? <div className="muted num">{t.prizePlan} · {prizeText(amount * picked.length, picked.length)}</div> : null}
      <Options min={tourMin} ante={tourAnte} onMin={v => set('tourMin', v)} onAnte={v => set('tourAnte', v)} />
      <div className="muted">
        {t.tourStack(trimNum(STACK), START_CHIPS)}
        <br />
        {t.tourRebuy(REBUY_LEVELS)}
        {picked.length > 10 ? <><br />{t.twoTables}</> : null}
      </div>
      <Schedule min={tourMin} ante={tourAnte} />
      <Cta pal={pal} dark={dark} disabled={!ready} onClick={start}>
        {picked.length < 2 ? t.min2 : t.start(picked.length)}
      </Cta>
    </>
  );
}

// Runs over every screen: moves the clock on and announces each new level or break.
export function TourAlert({ S, setS }) {
  const t = L();
  const tour = S.tour;
  const on = !!(tour && tour.phase === 'play' && !tour.paused);
  const now = useNow(on);
  useWakeLock(on);
  const due = on && tick(tour, now) !== tour && tour.seg < SEGS.length - 1;
  useEffect(() => {
    if (due) setS(s => (s.tour ? { ...s, tour: tick(s.tour, Date.now()) } : s));
  }, [due, now]);
  const alertAt = on ? tour.alertAt : null;
  useEffect(() => {
    if (alertAt && Date.now() - alertAt < ALERT_MS) beep();
  }, [alertAt]);
  const s = tour ? SEGS[tour.seg] : null;
  const ante = s ? anteOf(s, tour.ante) : 0;
  return (
    <Notice
      show={!!alertAt && now - alertAt < ALERT_MS}
      title={s ? (s.level ? t.alertUp(blindText(s)) : t.alertRest(s.rest)) : ''}
      body={s ? (s.level ? <>{ante ? <>{t.anteLine(trimNum(ante))}<br /></> : null}{t.alertUpBody}</> : t.colorUp(s.chip)) : ''}
      ok={t.bombOk}
      onOk={() => setS(x => (x.tour ? { ...x, tour: { ...x.tour, alertAt: null } } : x))}
    />
  );
}

export function TourPlay({ S, setS, pal, dark }) {
  const t = L();
  const sym = S.settings.currency;
  const tour = S.tour;
  useNow(!tour.paused); // redraw every second
  const up = fn => setS(s => ({ ...s, tour: fn(s.tour) }));
  const upPlayer = (name, fn) => up(x => ({ ...x, players: x.players.map(p => (p.name === name ? fn(p) : p)) }));
  const seg = SEGS[tour.seg];
  const next = nextLevel(tour.seg);
  const left = leftMs(tour, Date.now());
  const ante = anteOf(seg, tour.ante);
  const ranked = ranking(tour.players);
  const alive = ranked.filter(p => !p.out);
  const open = rebuyOpen(tour);
  const avg = (entries(tour) * STACK) / alive.length;
  const bb = seg.level ? seg.bb : next.bb;
  const join = name => {
    if (tour.players.some(p => p.name === name)) return false;
    setS(s => ({
      ...s,
      roster: s.roster.includes(name) ? s.roster : [...s.roster, name],
      tour: { ...s.tour, players: [...s.tour.players, { name, buys: [s.tour.buyIn], out: null }] }
    }));
    return true;
  };
  const late = S.roster.filter(n => !tour.players.some(p => p.name === n));
  const finish = () => up(x => ({ ...pause(x, Date.now()), phase: 'finish', alertAt: null }));
  return (
    <>
      <Rise className="panel clock">
        <div className="lead">{seg.level ? t.level(seg.level) : t.rest}{tour.paused ? ` · ${t.paused}` : ''}</div>
        {seg.level ? <div className="blinds">{blindText(seg)}</div> : <div className="lead">{t.colorUp(seg.chip)}</div>}
        {ante ? <div className="lead">{t.anteLine(trimNum(ante))}</div> : null}
        {left === null ? null : (
          <div className={'time' + (tour.paused ? ' stopped' : left <= 60000 ? ' soon' : '')} role="timer">
            {clock(left)}
          </div>
        )}
        <div className="muted">{next ? t.next(blindText(next)) : t.lastLevel}</div>
        <div className="row">
          <Confirm className="btn ghost" label={t.prevLevel} disabled={tour.seg === 0} onConfirm={() => up(x => jump(x, -1, Date.now()))} />
          <button type="button" className="btn primary" onClick={() => up(x => (x.paused ? resume(x, Date.now()) : pause(x, Date.now())))}>
            {tour.paused ? t.resume : t.pause}
          </button>
          <Confirm className="btn ghost" label={t.nextLevelBtn} disabled={tour.seg === SEGS.length - 1} onConfirm={() => up(x => jump(x, 1, Date.now()))} />
        </div>
      </Rise>
      <section className="totals">
        <div className="total"><b>{alive.length} / {tour.players.length}</b><span>{t.stillIn}</span></div>
        <div className="total"><b><Num value={pool(tour)} prefix={sym} /></b><span>{t.prizePool}</span></div>
        <div className="total"><b>{trimNum(Math.round(avg))}</b><span>{t.avgStack(Math.round(avg / bb))}</span></div>
      </section>
      <div className="muted">
        {open ? t.rebuyLeft(REBUY_LEVELS) : t.rebuyClosed}
        {tour.players.length > 10 && alive.length === 9 ? ` · ${t.mergeTables}` : ''}
      </div>
      {pool(tour) > 0 ? <div className="muted num">{t.prizePlan} · {prizeText(pool(tour), tour.players.length)}</div> : null}
      {alive.length === 1 ? (
        <Cta pal={pal} dark={dark} onClick={finish}>{t.winner(alive[0].name)}</Cta>
      ) : null}
      <section className="players">
        {ranked.map(p => (
          <div key={p.name} className={'player' + (p.out ? ' left' : '')}>
            <div>
              <div className="name">{p.name}</div>
              {p.buys.length > 1 ? <div className="muted">{t.entryN(p.buys.length)}</div> : null}
            </div>
            <div className="muted">{p.out ? t.placeOut(p.place) : ''}</div>
            <div className="btns">
              {p.out ? (
                <>
                  <button type="button" className="btn ghost minus" aria-label={t.unbustAria(p.name)} onClick={() => upPlayer(p.name, x => ({ ...x, out: null }))}>
                    {t.unbust}
                  </button>
                  {open ? (
                    <Confirm
                      className="btn primary minus"
                      label={t.rebuy}
                      armedLabel={`+${money(tour.buyIn)}`}
                      aria-label={t.rebuyAria(p.name)}
                      onConfirm={() => upPlayer(p.name, x => ({ ...x, out: null, buys: [...x.buys, tour.buyIn] }))}
                    />
                  ) : null}
                </>
              ) : (
                <Confirm
                  className="btn ghost minus"
                  label={t.bust}
                  aria-label={t.bustAria(p.name)}
                  disabled={alive.length === 1}
                  onConfirm={() => upPlayer(p.name, x => ({ ...x, out: Date.now() }))}
                />
              )}
            </div>
          </div>
        ))}
      </section>
      {open ? (
        <div className="panel">
          <h2>{t.lateJoin}</h2>
          {late.length ? (
            <div className="chips">
              {late.map(n => <button key={n} type="button" className="chip" onClick={() => join(n)}>+ {n}</button>)}
            </div>
          ) : null}
          <NameForm button={t.joinBtn} onAdd={join} />
        </div>
      ) : null}
      <div className="panel">
        <Schedule min={tour.levelMin} ante={tour.ante} seg={tour.seg} />
        <Options min={tour.levelMin} ante={tour.ante} onMin={v => up(x => ({ ...x, levelMin: v }))} onAnte={v => up(x => ({ ...x, ante: v }))} />
        <div className="muted">{t.tourAfter}</div>
      </div>
      <div className="row">
        {alive.length > 1 ? <Confirm className="btn ghost" label={t.endTour} onConfirm={finish} /> : null}
        <Confirm label={t.voidGame} onConfirm={() => setS(s => ({ ...s, tour: null }))} />
      </div>
    </>
  );
}

export function TourFinish({ S, setS, onSave, pal, dark }) {
  const t = L();
  const tour = S.tour;
  const ranked = ranking(tour.players);
  const [drafts, setDrafts] = useState(() => prizes(tour).map(String));
  const players = ranked.map((p, i) => ({ name: p.name, buys: p.buys, final: parseAmt(drafts[i]), place: p.place }));
  const ok = players.every(p => p.final >= 0);
  const c = calc({ players });
  const save = () =>
    ok && onSave({ id: tour.id, kind: 'tour', startedAt: tour.startedAt, endedAt: Date.now(), diff: c.diff, players });
  return (
    <>
      <h2>{t.finishTitle}</h2>
      <div className="muted">{t.prizePool} {money(c.totalBuy)} · {t.finishHint}</div>
      <section className="settle">
        {players.map((p, i) => (
          <Rise key={p.name} i={i} className="srow">
            <div>
              <div className="name">{p.name}</div>
              <div className="muted num">{p.place ? t.placeOut(p.place) : t.stillIn} · {t.buyLine(money(c.rows[i].buy))}</div>
            </div>
            <div>
              <input
                type="number" inputMode="decimal" min="0" step="any" aria-label={t.prizeAria(p.name)}
                value={drafts[i]}
                onChange={e => setDrafts(d => d.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </div>
            <div className="cell">
              <div className="lab">{t.net}</div>
              <div className={'val ' + (c.rows[i].net > 0 ? 'win' : c.rows[i].net < 0 ? 'loss' : '')}>
                {c.rows[i].filled ? (c.rows[i].net < 0 ? '−' : c.rows[i].net > 0 ? '+' : '') + money(Math.abs(c.rows[i].net)) : '—'}
              </div>
            </div>
          </Rise>
        ))}
      </section>
      <div className={'banner ' + (!ok ? 'wait' : c.diff === 0 ? 'ok' : 'bad')} role="status">
        {!ok ? t.prizeEmpty : c.diff === 0 ? t.prizeOk(money(c.totalFinal)) : t.prizeBad(c.diff, money(Math.abs(c.diff)), money(c.totalBuy))}
      </div>
      <div className="row">
        <div className="grow">
          <Cta pal={pal} dark={dark} disabled={!ok} onClick={save}>{ok && c.diff !== 0 ? t.saveAnyway : t.saveRec}</Cta>
        </div>
        <button type="button" className="btn ghost" onClick={() => setS(s => ({ ...s, tour: { ...s.tour, phase: 'play' } }))}>{t.backTour}</button>
      </div>
    </>
  );
}
