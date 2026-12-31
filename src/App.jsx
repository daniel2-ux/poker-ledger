import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import GooeyNav from './reactbits/GooeyNav.jsx';
import ClickSpark from './reactbits/ClickSpark.jsx';
import CountUp from './reactbits/CountUp.jsx';
import ShinyText from './reactbits/ShinyText.jsx';
import StarBorder from './reactbits/StarBorder.jsx';
import ElectricBorder from './reactbits/ElectricBorder.jsx';
import Starfield from './Starfield.jsx';
import {
  buyTotal, byNet, calc, cleanGames, cls, fmtDate, loadLocal, money, newId, norm, parseAmt, round2, saveLocal, smoney, sortGames,
  summaryText, trimNum
} from './lib.js';
import { L, getLang, setLang, setCurrency } from './i18n.js';

const TABS = ['game', 'history', 'config'];

// The React Bits components take literal colors, so mirror the CSS tokens here.
const PALETTE = {
  dark: { accent: '#4dbd88', accentFg: '#07130c', gold: '#e8bb52', fg: '#e7efe9', win: '#62d49c', shine: '#ffffff' }
};

function useTab() {
  const read = () => {
    const h = (window.location.hash || '').slice(1);
    return TABS.includes(h) ? h : 'game';
  };
  const [tab, setTab] = useState(read);
  useEffect(() => {
    const on = () => setTab(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return tab;
}

function useCopy() {
  const [toast, setToast] = useState('');
  const [text, setText] = useState('');
  const copy = useCallback(async value => {
    setText(value);
    try {
      await navigator.clipboard.writeText(value);
      setToast(L().copied);
    } catch (e) {
      setToast(L().copyFail);
    }
  }, []);
  return { toast, text, copy };
}

/* ---------- small pieces ---------- */

// A number that counts from its previous value to the new one.
function Num({ value, prefix = '' }) {
  const v = round2(value);
  const prev = useRef(v);
  const from = prev.current;
  useEffect(() => {
    prev.current = v;
  }, [v]);
  return <CountUp key={v} from={from} to={v} duration={0.5} separator="," prefix={prefix} trigger="load" />;
}

function Rise({ i = 0, className, children, ...rest }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: Math.min(i, 12) * 0.045, duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

// Two taps to confirm: the viewer never sees a browser confirm() dialog on a home-screen app.
function Confirm({ label, armedLabel = L().confirmAgain, onConfirm, className = 'btn danger', ...rest }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      className={armed ? 'btn armed' : className}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
      {...rest}
    >
      {armed ? armedLabel : label}
    </button>
  );
}

function Cta({ pal, dark, children, ...rest }) {
  return (
    <StarBorder
      as="button"
      type="button"
      className="cta"
      theme={dark ? 'dark' : 'light'}
      color={pal.gold}
      backgroundColor={pal.accent}
      textColor={pal.accentFg}
      borderColor="transparent"
      thickness={2}
      radius={14}
      {...rest}
    >
      {children}
    </StarBorder>
  );
}

// The current time, refreshed every second while `on`.
function useNow(on) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [on]);
  return now;
}

function NameForm({ placeholder = L().newPlayer, button, onAdd }) {
  const [name, setName] = useState('');
  return (
    <form
      className="row"
      onSubmit={e => {
        e.preventDefault();
        const n = name.trim();
        if (!n) return;
        if (onAdd(n) !== false) setName('');
      }}
    >
      <input
        className="grow"
        type="text"
        maxLength={12}
        placeholder={placeholder}
        autoComplete="off"
        value={name}
        onChange={e => setName(e.target.value)}
      />
      <button type="submit" className="btn">{button}</button>
    </form>
  );
}

function CopyBox({ toast, text }) {
  return (
    <>
      <div className="toast" role="status">{toast}</div>
      {text ? <textarea readOnly aria-label={L().summaryAria} value={text} onFocus={e => e.target.select()} /> : null}
    </>
  );
}

/* ---------- screens ---------- */

function Setup({ S, setS, pal, dark }) {
  const t = L();
  const one = S.settings.buyIn;
  const [sel, setSel] = useState({});
  const [amt, setAmt] = useState({}); // name -> typed opening buy-in; untouched means the usual amount
  const picked = S.roster.filter(n => sel[n]);
  const buys = picked.map(n => (amt[n] === undefined ? one : parseAmt(amt[n])));
  const ready = picked.length >= 2 && buys.every(b => b >= 0);
  const start = () => {
    if (!ready) return;
    setS(s => ({
      ...s,
      current: {
        id: newId(),
        startedAt: Date.now(),
        phase: 'play',
        players: picked.map((name, i) => ({ name, buys: buys[i] > 0 ? [buys[i]] : [], final: null }))
      }
    }));
  };
  return (
    <Rise className="panel">
      <h2>{t.newGame}</h2>
      <div className="muted">{t.setupHint}</div>
      {S.roster.length ? (
        <>
          <div className="muted">{t.pickHint}</div>
          <div className="chips">
            {S.roster.map(name => (
              <motion.button
                key={name}
                type="button"
                whileTap={{ scale: 0.92 }}
                className={'chip' + (sel[name] ? ' on' : '')}
                aria-pressed={!!sel[name]}
                onClick={() => setSel(x => ({ ...x, [name]: !x[name] }))}
              >
                {name}
              </motion.button>
            ))}
          </div>
        </>
      ) : (
        <div className="empty">{t.noPlayers}</div>
      )}
      <NameForm
        button={t.add}
        onAdd={n => {
          setS(s => (s.roster.includes(n) ? s : { ...s, roster: [...s.roster, n] }));
          setSel(x => ({ ...x, [n]: true }));
        }}
      />
      {picked.length ? (
        <>
          <div className="muted">{t.openBuy}</div>
          <div className="buyins">
            {picked.map(name => (
              <label key={name} className="buyin">
                <span>{name}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  aria-label={t.buyAria(name)}
                  value={amt[name] === undefined ? String(one) : amt[name]}
                  onChange={e => setAmt(x => ({ ...x, [name]: e.target.value }))}
                />
              </label>
            ))}
          </div>
        </>
      ) : null}
      <Cta pal={pal} dark={dark} disabled={!ready} onClick={start}>
        {picked.length < 2 ? t.min2 : t.start(picked.length)}
      </Cta>
    </Rise>
  );
}

const clock = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function Play({ S, setS, pal, dark }) {
  const t = L();
  const sym = S.settings.currency;
  const cur = S.current;
  const c = calc(cur);
  const one = S.settings.buyIn;
  const now = useNow(!!cur.bombAt);
  const upPlayers = fn => setS(s => ({ ...s, current: { ...s.current, players: fn(s.current.players) } }));
  const addBuy = (name, v) =>
    upPlayers(ps => ps.map(p => (p.name === name ? { ...p, buys: [...p.buys, v] } : p)));
  const undoBuy = name =>
    upPlayers(ps => ps.map(p => (p.name === name ? { ...p, buys: p.buys.slice(0, -1) } : p)));
  // A top-up of any size: { name, draft }
  const [buy, setBuy] = useState(null);
  const buyValue = buy ? parseAmt(buy.draft) : NaN;
  const buyOk = buyValue > 0;
  const topUp = () => {
    if (!buyOk) return;
    addBuy(buy.name, buyValue);
    setBuy(null);
  };
  const [joinAmt, setJoinAmt] = useState(null); // untouched means the usual amount
  const joinValue = joinAmt === null ? one : parseAmt(joinAmt);
  const join = name => {
    if (!(joinValue >= 0)) return false;
    if (cur.players.some(p => p.name === name)) return false;
    setS(s => ({
      ...s,
      roster: s.roster.includes(name) ? s.roster : [...s.roster, name],
      current: { ...s.current, players: [...s.current.players, { name, buys: joinValue > 0 ? [joinValue] : [], final: null }] }
    }));
    return true;
  };
  // Someone leaving early: record what they take now so it is already filled in at settlement.
  const [cash, setCash] = useState(null); // { name, draft }
  const cashValue = cash ? parseAmt(cash.draft) : NaN;
  const cashOk = cashValue >= 0;
  const cashOut = () => {
    if (!cashOk) return;
    upPlayers(ps => ps.map(p => (p.name === cash.name ? { ...p, final: cashValue, left: true } : p)));
    setCash(null);
  };
  const comeBack = name =>
    upPlayers(ps => ps.map(p => (p.name === name ? { ...p, final: null, left: false } : p)));
  const late = S.roster.filter(n => !cur.players.some(p => p.name === n));
  return (
    <>
      <section className="totals">
        <Rise i={0} className="total"><b><Num value={c.totalBuy} prefix={sym} /></b><span>{t.bankIn}</span></Rise>
        <Rise i={1} className="total"><b><Num value={c.count} /></b><span>{t.totBuys}</span></Rise>
        {cur.bombAt ? (
          <Rise i={2} className="total"><b>{clock(Math.min(cur.bombAt - now, cur.bombEvery * 60000))}</b><span>{t.bombTile}</span></Rise>
        ) : null}
      </section>
      {cur.bombAt && now >= cur.bombAt ? (
        <div className="bombbar" role="status">
          <span>{t.bombBody}</span>
          <button
            type="button"
            className="btn primary"
            onClick={() => setS(s => ({ ...s, current: { ...s.current, bombSeen: false, bombAt: Date.now() + s.current.bombEvery * 60000 } }))}
          >
            {t.bombDone}
          </button>
        </div>
      ) : null}
      <div className="muted">{fmtDate(cur.startedAt)}{t.started}</div>
      <section className="players">
        <AnimatePresence initial={true}>
          {cur.players.map((p, i) => {
            const bought = c.rows[i].buy;
            return (
            <motion.div
              key={p.name}
              layout
              className={'player' + (p.left ? ' left' : '')}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ delay: Math.min(i, 10) * 0.04, duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <div>
                <div className="name">{p.name}</div>
                {p.left ? (
                  <div className="muted num">
                    {t.leftLine[0]}{money(p.final)}{t.leftLine[1]}<span className={cls(p.final - bought)}>{smoney(p.final - bought)}</span>
                  </div>
                ) : bought === 0 ? (
                  <div className="muted">{t.dealerPlay}</div>
                ) : p.buys.length > 1 ? (
                  <div className="muted num">{p.buys.map(trimNum).join(' + ')}</div>
                ) : null}
              </div>
              <div className="hands">
                <motion.span
                  key={bought}
                  className="hands-n"
                  initial={{ scale: 1.4, color: pal.gold }}
                  animate={{ scale: 1, color: pal.fg }}
                  transition={{ type: 'spring', stiffness: 520, damping: 16 }}
                >
                  {money(bought)}
                </motion.span>
              </div>
              {cash && cash.name === p.name ? (
                <form className="btns cash" onSubmit={e => { e.preventDefault(); cashOut(); }}>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    autoFocus
                    placeholder={t.cashPh}
                    aria-label={t.cashAria(p.name)}
                    value={cash.draft}
                    onChange={e => setCash({ name: p.name, draft: e.target.value })}
                  />
                  <button type="submit" className="btn primary minus" disabled={!cashOk}>{t.ok}</button>
                  <button type="button" className="btn ghost minus" onClick={() => setCash(null)}>{t.cancel}</button>
                </form>
              ) : buy && buy.name === p.name ? (
                <form className="btns cash" onSubmit={e => { e.preventDefault(); topUp(); }}>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    autoFocus
                    placeholder={t.topUpPh}
                    aria-label={t.topUpAria(p.name)}
                    value={buy.draft}
                    onChange={e => setBuy({ name: p.name, draft: e.target.value })}
                  />
                  <button type="submit" className="btn primary minus" disabled={!buyOk}>{t.ok}</button>
                  <button type="button" className="btn ghost minus" onClick={() => setBuy(null)}>{t.cancel}</button>
                </form>
              ) : p.left ? (
                <div className="btns">
                  <button type="button" className="btn ghost minus" onClick={() => setCash({ name: p.name, draft: String(p.final) })}>{t.editCash}</button>
                  <button type="button" className="btn ghost minus" onClick={() => comeBack(p.name)}>{t.backIn}</button>
                </div>
              ) : (
              <div className="btns">
                <button type="button" className="btn ghost minus" aria-label={t.leaveAria(p.name)} onClick={() => { setBuy(null); setCash({ name: p.name, draft: '' }); }}>
                  {t.leave}
                </button>
                {p.buys.length === 0 ? (
                  <Confirm
                    key="remove"
                    label={t.remove}
                    armedLabel={t.removeConfirm}
                    className="btn ghost minus"
                    aria-label={t.removeAria(p.name)}
                    onConfirm={() => upPlayers(ps => ps.filter(x => x.name !== p.name))}
                  />
                ) : (
                  <Confirm
                    key="undo"
                    label={t.undo}
                    armedLabel={t.undoConfirm(money(p.buys[p.buys.length - 1]))}
                    className="btn ghost minus"
                    aria-label={t.undoAria(p.name)}
                    onConfirm={() => undoBuy(p.name)}
                  />
                )}
                <button type="button" className="btn ghost minus" aria-label={t.topUpAria(p.name)} onClick={() => { setCash(null); setBuy({ name: p.name, draft: '' }); }}>
                  {t.topUp}
                </button>
                <motion.button type="button" whileTap={{ scale: 0.9 }} className="btn primary" aria-label={t.plusAria(p.name, money(one))} onClick={() => addBuy(p.name, one)}>
                  +{trimNum(one)}
                </motion.button>
              </div>
              )}
            </motion.div>
            );
          })}
        </AnimatePresence>
      </section>
      <Rise i={cur.players.length} className="panel">
        <h2>{t.lateJoin}</h2>
        <label className="buyin">
          <span>{t.joinBuy}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            value={joinAmt === null ? String(one) : joinAmt}
            onChange={e => setJoinAmt(e.target.value)}
          />
        </label>
        {late.length ? (
          <div className="chips">
            {late.map(n => (
              <motion.button key={n} type="button" whileTap={{ scale: 0.92 }} className="chip" onClick={() => join(n)}>
                + {n}
              </motion.button>
            ))}
          </div>
        ) : null}
        <NameForm button={t.joinBtn} onAdd={join} />
      </Rise>
      <div className="row">
        <div className="grow">
          <Cta pal={pal} dark={dark} onClick={() => setS(s => ({ ...s, current: { ...s.current, phase: 'settle' } }))}>
            {t.endSettle}
          </Cta>
        </div>
        <Confirm label={t.voidGame} onConfirm={() => setS(s => ({ ...s, current: null }))} />
      </div>
    </>
  );
}

function Settle({ S, setS, onSave, pal, dark }) {
  const t = L();
  const cur = S.current;
  const c = calc(cur);
  const { toast, text, copy } = useCopy();
  const setFinal = (name, raw) => {
    const n = parseAmt(raw);
    const final = n >= 0 ? n : null;
    setS(s => ({
      ...s,
      current: { ...s.current, players: s.current.players.map(p => (p.name === name ? { ...p, final, left: final === null ? false : p.left } : p)) }
    }));
  };
  // Once every amount is in, the biggest winner's row gets the electric border.
  const top = c.allFilled ? Math.max(...c.rows.map(r => r.net)) : 0;
  let banner;
  if (!c.allFilled) {
    banner = (
      <div className="banner wait" role="status">
        {t.waitBanner(money(c.totalFinal), money(c.totalBuy))}
      </div>
    );
  } else if (c.diff === 0) {
    banner = (
      <motion.div className="banner ok" role="status" initial={{ scale: 0.96 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}>
        <ShinyText text={t.okBanner(money(c.totalFinal))} color={pal.win} shineColor={pal.shine} speed={2.5} />
      </motion.div>
    );
  } else {
    banner = (
      <motion.div className="banner bad" role="status" initial={{ x: -8 }} animate={{ x: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 8 }}>
        {t.badBanner(c.diff, money(Math.abs(c.diff)), money(c.totalFinal), money(c.totalBuy), true)}
      </motion.div>
    );
  }
  return (
    <>
      <h2>{t.settleTitle}</h2>
      <section className="settle">
        {c.rows.map((r, i) => (
          <Rise key={r.name} i={i} className="srow">
            <div>
              <div className="name">{r.name}</div>
              <div className="muted num">{r.buy === 0 ? t.dealerSettle : t.buyLine(money(r.buy))}{cur.players[i].left ? t.leftTag : ''}</div>
            </div>
            <div>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder={t.finalAmt}
                aria-label={t.finalAria(r.name)}
                defaultValue={r.filled ? r.final : ''}
                onChange={e => setFinal(r.name, e.target.value)}
              />
            </div>
            <div className="cell">
              <div className="lab">{t.net}</div>
              <div className={'val ' + (r.filled ? cls(r.net) : '')}>{r.filled ? smoney(r.net) : '—'}</div>
            </div>
            {top > 0 && r.net === top ? (
              <ElectricBorder className="zap" color={pal.gold} borderRadius={14} thickness={1.4} glow={0.7} interactive={false} />
            ) : null}
          </Rise>
        ))}
      </section>
      {banner}
      <div className="row">
        <div className="grow">
          <Cta pal={pal} dark={dark} disabled={!c.allFilled} onClick={() => c.allFilled && onSave(cur, c)}>
            {c.allFilled && c.diff !== 0 ? t.saveAnyway : t.saveRec}
          </Cta>
        </div>
        <button type="button" className="btn ghost" onClick={() => copy(summaryText(cur))}>{t.copySummary}</button>
        <button type="button" className="btn ghost" onClick={() => setS(s => ({ ...s, current: { ...s.current, phase: 'play' } }))}>
          {t.keepPlaying}
        </button>
      </div>
      <CopyBox toast={toast} text={text} />
    </>
  );
}

function GameTable({ g }) {
  const t = L();
  const c = calc(g);
  return (
    <>
      <div className="tscroll">
        <table>
          <thead>
            <tr><th>{t.thPlayer}</th><th>{t.thBuy}</th><th>{t.finalAmt}</th><th>{t.net}</th></tr>
          </thead>
          <tbody>
            {byNet(c.rows).map(r => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td className="num">{money(r.buy)}</td>
                <td className="num">{money(r.final ?? 0)}</td>
                <td className={'num ' + cls(r.net)}>{smoney(r.net ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="muted">
        {t.tableFoot(money(c.totalBuy), money(c.totalFinal))}
        {c.diff !== 0 ? <span className="loss">{t.diffShort(c.diff, money(Math.abs(c.diff)))}</span> : null}
      </div>
    </>
  );
}

// Fix a wrong number in a saved game: total buy-in and final amount per player.
function GameEditor({ g, onSave, onCancel }) {
  const t = L();
  const [rows, setRows] = useState(() => g.players.map(p => ({ name: p.name, buy: String(buyTotal(p)), final: String(p.final ?? 0) })));
  const set = (i, key, v) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  // An unchanged buy-in keeps its list of purchases; a changed one becomes a single amount.
  const parsed = rows.map((r, i) => {
    const buy = parseAmt(r.buy);
    return {
      name: r.name,
      buy,
      buys: buy === buyTotal(g.players[i]) ? g.players[i].buys : buy > 0 ? [buy] : [],
      final: parseAmt(r.final)
    };
  });
  const ok = parsed.every(p => p.buy >= 0 && p.final >= 0);
  const players = parsed.map(({ name, buys, final }) => ({ name, buys, final }));
  const c = ok ? calc({ ...g, players }) : null;
  return (
    <>
      <div className="tscroll">
        <table className="edit">
          <thead>
            <tr><th>{t.thPlayer}</th><th>{t.thBuy}</th><th>{t.finalAmt}</th><th>{t.net}</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const row = c ? c.rows[i] : null;
              return (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td><input type="number" inputMode="decimal" min="0" step="any" aria-label={t.buyAria(r.name)} value={r.buy} onChange={e => set(i, 'buy', e.target.value)} /></td>
                  <td><input type="number" inputMode="decimal" min="0" step="any" aria-label={t.finalAria(r.name)} value={r.final} onChange={e => set(i, 'final', e.target.value)} /></td>
                  <td className={'num ' + (row ? cls(row.net) : '')}>{row ? smoney(row.net) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!ok ? (
        <div className="banner wait" role="status">{t.editInvalid}</div>
      ) : c.diff === 0 ? (
        <div className="banner ok" role="status">{t.editOk(money(c.totalFinal))}</div>
      ) : (
        <div className="banner bad" role="status">
          {t.badBanner(c.diff, money(Math.abs(c.diff)), money(c.totalFinal), money(c.totalBuy), false)}
        </div>
      )}
      <div className="row">
        <button type="button" className="btn primary" disabled={!ok} onClick={() => ok && onSave({ ...g, diff: c.diff, players })}>
          {t.saveEdit}
        </button>
        <button type="button" className="btn ghost" onClick={onCancel}>{t.cancel}</button>
      </div>
    </>
  );
}

// The bomb pot notice: shown over every screen once the timer runs out. Dismissing it leaves a
// bar on the game screen, so top-ups still work while the hand is played.
function beep() {
  try {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    const A = window.AudioContext || window.webkitAudioContext;
    const ctx = new A();
    [0, 0.25, 0.5].forEach(at => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.value = 0.15;
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.15);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch (e) {
    /* no sound available */
  }
}

function BombAlert({ S, setS }) {
  const t = L();
  const cur = S.current;
  const on = !!(cur && cur.phase === 'play' && cur.bombAt);
  const now = useNow(on);
  const due = on && now >= cur.bombAt;
  useEffect(() => {
    if (due && !cur.bombSeen) beep();
  }, [due]);
  const seen = () => setS(s => (s.current ? { ...s, current: { ...s.current, bombSeen: true } } : s));
  // Keep the screen on while the timer runs, otherwise a sleeping tablet would miss the notice.
  useEffect(() => {
    if (!on || !navigator.wakeLock) return undefined;
    let lock = null;
    let ended = false;
    const take = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const l = await navigator.wakeLock.request('screen');
        if (ended) l.release();
        else lock = l;
      } catch (e) {
        /* refused, e.g. low battery */
      }
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      ended = true;
      document.removeEventListener('visibilitychange', take);
      if (lock) lock.release();
    };
  }, [on]);
  return (
    <AnimatePresence>
      {due && !cur.bombSeen ? (
        <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            className="bomb"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="bomb-title"
            aria-describedby="bomb-body"
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 14 }}
          >
            <h2 id="bomb-title">{t.bombTitle}</h2>
            <p id="bomb-body">{t.bombBody}</p>
            <button type="button" className="btn primary" autoFocus onClick={seen}>{t.bombOk}</button>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function History({ G, setG, open, setOpen }) {
  const t = L();
  const { toast, text, copy } = useCopy();
  const [editing, setEditing] = useState(null);
  const board = useMemo(() => {
    const tot = {};
    G.forEach(g =>
      calc(g).rows.forEach(r => {
        const t = tot[r.name] || (tot[r.name] = { name: r.name, money: 0, games: 0 });
        t.money += r.net || 0;
        t.games++;
      })
    );
    return Object.values(tot).sort((a, b) => b.money - a.money);
  }, [G]);
  if (!G.length) {
    return (
      <Rise className="panel">
        <div className="empty">{t.noGames}</div>
      </Rise>
    );
  }
  return (
    <>
      <Rise className="panel">
        <h2>{t.board}</h2>
        <div className="tscroll">
          <table>
            <thead><tr><th>{t.thPlayer}</th><th>{t.thGames}</th><th>{t.thTotalNet}</th></tr></thead>
            <tbody>
              {board.map(t => (
                <tr key={t.name}>
                  <td>{t.name}</td>
                  <td className="num">{t.games}</td>
                  <td className={'num ' + cls(t.money)}>{smoney(t.money)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Rise>
      <h2>{t.eachGame}</h2>
      <AnimatePresence initial={true}>
        {G.map((g, i) => {
          const c = calc(g);
          const isOpen = open === g.id;
          return (
            <motion.div
              key={g.id}
              layout
              className="game"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ delay: Math.min(i + 1, 10) * 0.045, duration: 0.35 }}
            >
              <button type="button" className="head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : g.id)}>
                <span className="when num">{fmtDate(g.endedAt)}{t.gameHead(g.players.length, money(c.totalBuy))}</span>
                <span className="nets">
                  {byNet(c.rows).map(r => (
                    <span key={r.name}>{r.name} <b className={'num ' + cls(r.net)}>{smoney(r.net ?? 0)}</b></span>
                  ))}
                </span>
              </button>
              <AnimatePresence initial={false}>
                {isOpen ? (
                  <motion.div
                    className="fold"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
                  >
                    <div className="body">
                      {editing === g.id ? (
                        <GameEditor
                          g={g}
                          onCancel={() => setEditing(null)}
                          onSave={ng => {
                            setG(gs => gs.map(x => (x.id === ng.id ? ng : x)));
                            setEditing(null);
                          }}
                        />
                      ) : (
                      <>
                      <GameTable g={g} />
                      <div className="row">
                        <button type="button" className="btn ghost" onClick={() => setEditing(g.id)}>{t.editData}</button>
                        <button type="button" className="btn ghost" onClick={() => copy(summaryText(g))}>{t.copySummary}</button>
                        <Confirm
                          label={t.delGame}
                          onConfirm={() => {
                            setOpen(null);
                            setG(gs => gs.filter(x => x.id !== g.id));
                          }}
                        />
                      </div>
                      <CopyBox toast={toast} text={text} />
                      </>
                      )}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </>
  );
}

// `optional` fields may be left empty, which commits 0 (meaning "not set").
function SettingNumber({ id, label, value, onCommit, decimal, optional }) {
  const show = v => (optional && !v ? '' : String(v));
  const [draft, setDraft] = useState(show(value));
  useEffect(() => setDraft(show(value)), [value]);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        inputMode={decimal ? 'decimal' : 'numeric'}
        min="0"
        step="any"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={() => {
          const n = Number(draft);
          if (optional && draft.trim() === '') onCommit(0);
          else if (isFinite(n) && n > 0) onCommit(n);
          else {
            setDraft(show(value));
            onCommit(null);
          }
        }}
      />
    </div>
  );
}

function Config({ S, setS, G, setG }) {
  const t = L();
  const [toast, setToast] = useState('');
  const [box, setBox] = useState('');
  const setSetting = key => n => {
    if (n === null) return setToast(t.needPositive);
    if (n === S.settings[key]) return undefined;
    setS(s => ({ ...s, settings: { ...s.settings, [key]: n } }));
    return setToast(t.saved);
  };
  const exportAll = async () => {
    const text = JSON.stringify({ app: 'poker-ledger', version: 1, exportedAt: Date.now(), state: S, games: G });
    setBox(text);
    try {
      await navigator.clipboard.writeText(text);
      setToast(t.exported(G.length));
    } catch (e) {
      setToast(t.longPress);
    }
  };
  const importAll = () => {
    try {
      const d = JSON.parse(box);
      if (!d || !d.state || !Array.isArray(d.games)) throw new Error('shape');
      const games = cleanGames(d.games);
      setS(norm(d.state));
      setG(games);
      setBox('');
      setToast(t.restored(games.length));
    } catch (e) {
      setToast(t.badBackup);
    }
  };
  return (
    <>
      <Rise i={0} className="panel">
        <h2>{t.buySection}</h2>
        <div className="row">
          <SettingNumber id="set-buyin" label={t.buyInPer} value={S.settings.buyIn} onCommit={setSetting('buyIn')} decimal />
        </div>
        <div className="muted">{t.buyInHint}</div>
        <h2>{t.bombSection}</h2>
        <div className="row">
          <SettingNumber id="set-bomb" label={t.bombEvery} value={S.settings.bombMin} onCommit={setSetting('bombMin')} decimal optional />
        </div>
        <div className="muted">{t.bombHint}</div>
        <h2>{t.currency}</h2>
        <div className="chips">
          {['¥', '$', '€', '£'].map(c => (
            <button
              key={c}
              type="button"
              className={'chip num' + (S.settings.currency === c ? ' on' : '')}
              aria-pressed={S.settings.currency === c}
              onClick={() => setS(s => ({ ...s, settings: { ...s.settings, currency: c } }))}
            >
              {c}
            </button>
          ))}
          <input
            className="cur-other"
            type="text"
            maxLength={4}
            placeholder={t.currencyOther}
            aria-label={t.currencyOther}
            value={['¥', '$', '€', '£'].includes(S.settings.currency) ? '' : S.settings.currency}
            onChange={e => setS(s => ({ ...s, settings: { ...s.settings, currency: e.target.value.trim() || '¥' } }))}
          />
        </div>
        <div className="muted">{t.currencyHint}</div>
      </Rise>
      <Rise i={1} className="panel">
        <h2>{t.roster}</h2>
        {S.roster.length ? (
          <>
            <div className="muted">{t.rosterHint}</div>
            <div className="chips">
              {S.roster.map(name => (
                <Confirm
                  key={name}
                  className="chip"
                  label={<>{name}<span className="x" aria-hidden="true">×</span></>}
                  armedLabel={t.delName(name)}
                  onConfirm={() => setS(s => ({ ...s, roster: s.roster.filter(x => x !== name) }))}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="muted">{t.rosterEmpty}</div>
        )}
        <NameForm button={t.add} onAdd={n => setS(s => (s.roster.includes(n) ? s : { ...s, roster: [...s.roster, n] }))} />
      </Rise>
      <Rise i={2} className="panel">
        <h2>{t.backup}</h2>
        <div className="muted">{t.backupHint}</div>
        <div className="row"><button type="button" className="btn" onClick={exportAll}>{t.exportAll}</button></div>
        <textarea
          aria-label={t.backupAria}
          placeholder={t.backupPh}
          value={box}
          onChange={e => setBox(e.target.value)}
        />
        <div className="row"><Confirm label={t.overwrite} onConfirm={importAll} /></div>
        <div className="toast" role="status">{toast}</div>
      </Rise>
    </>
  );
}

/* ---------- app ---------- */

export default function App() {
  const initial = useMemo(loadLocal, []);
  const [S, setS] = useState(initial.state);
  const [G, setG] = useState(initial.games);
  const [open, setOpen] = useState(null);
  const tab = useTab();
  const [lang, setLangState] = useState(getLang);
  setCurrency(S.settings.currency); // before any string is built this render
  const t = L();
  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title = t.title;
  }, [lang, t]);
  const toggleLang = () => {
    const next = lang === 'en' ? 'zh' : 'en';
    setLang(next);
    setLangState(next);
  };
  const dark = true; // single dark look, see app.css
  const pal = PALETTE.dark;

  useEffect(() => saveLocal(S, G), [S, G]);

  // Bomb pot timer: (re)start it when a game begins or the interval in Settings changes.
  const bombMin = S.settings.bombMin;
  const bombEvery = S.current ? S.current.bombEvery || 0 : null;
  useEffect(() => {
    if (bombEvery === null || bombEvery === bombMin) return;
    setS(s => (s.current ? { ...s, current: { ...s.current, bombEvery: bombMin, bombSeen: false, bombAt: bombMin ? Date.now() + bombMin * 60000 : null } } : s));
  }, [bombEvery, bombMin]);

  const onSave = (cur, c) => {
    const g = {
      id: cur.id,
      startedAt: cur.startedAt,
      endedAt: Date.now(),
      diff: c.diff,
      players: cur.players.map(p => ({ name: p.name, buys: p.buys, final: p.final }))
    };
    setG(gs => sortGames([g, ...gs.filter(x => x.id !== g.id)]));
    setS(s => ({ ...s, current: null }));
    setOpen(g.id);
    window.location.hash = '#history';
  };

  let screen;
  let screenKey = tab;
  if (tab === 'history') screen = <History G={G} setG={setG} open={open} setOpen={setOpen} />;
  else if (tab === 'config') screen = <Config S={S} setS={setS} G={G} setG={setG} />;
  else if (!S.current) {
    screenKey = 'setup';
    screen = <Setup S={S} setS={setS} pal={pal} dark={dark} />;
  } else if (S.current.phase === 'settle') {
    screenKey = 'settle';
    screen = <Settle S={S} setS={setS} onSave={onSave} pal={pal} dark={dark} />;
  } else {
    screenKey = 'play';
    screen = <Play S={S} setS={setS} pal={pal} dark={dark} />;
  }

  return (
    <MotionConfig reducedMotion="user">
      <Starfield />
      <BombAlert S={S} setS={setS} />
      <ClickSpark sparkColor={pal.gold} sparkCount={10} sparkSize={13} sparkRadius={34} sparkWidth={3} glow={0.5} style={{ minHeight: '100%' }}>
        <div className="wrap">
          <header>
            <div>
              <h1><ShinyText key={lang} text={t.title} color={pal.fg} shineColor={pal.shine} speed={3} delay={2} /></h1>
              <div className="sync">{t.local}</div>
            </div>
            <div className="head-right">
            <button type="button" className="btn ghost lang" aria-label={t.switchAria} onClick={toggleLang}>{t.switchTo}</button>
            <GooeyNav
              key={lang}
              items={t.nav.map(label => ({ label }))}
              activeIndex={TABS.indexOf(tab)}
              onChange={i => { window.location.hash = '#' + TABS[i]; }}
              theme={dark ? 'dark' : 'light'}
              color={pal.accent}
              activeTextColor={pal.accentFg}
              size="lg"
            />
            </div>
          </header>
          <main key={screenKey + lang}>{screen}</main>
        </div>
      </ClickSpark>
    </MotionConfig>
  );
}
