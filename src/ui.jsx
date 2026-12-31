// Small shared pieces used by the cash game and the tournament screens.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import CountUp from './reactbits/CountUp.jsx';
import StarBorder from './reactbits/StarBorder.jsx';
import { round2 } from './lib.js';
import { L } from './i18n.js';

export function useCopy() {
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

// A number that counts from its previous value to the new one.
export function Num({ value, prefix = '' }) {
  const v = round2(value);
  const prev = useRef(v);
  const from = prev.current;
  useEffect(() => {
    prev.current = v;
  }, [v]);
  return <CountUp key={v} from={from} to={v} duration={0.5} separator="," prefix={prefix} trigger="load" />;
}

export function Rise({ i = 0, className, children, ...rest }) {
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
export function Confirm({ label, armedLabel = L().confirmAgain, onConfirm, className = 'btn danger', ...rest }) {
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

export function Cta({ pal, dark, children, ...rest }) {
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
export function useNow(on) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [on]);
  return now;
}

export function NameForm({ placeholder = L().newPlayer, button, onAdd }) {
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

export function CopyBox({ toast, text }) {
  return (
    <>
      <div className="toast" role="status">{toast}</div>
      {text ? <textarea readOnly aria-label={L().summaryAria} value={text} onFocus={e => e.target.select()} /> : null}
    </>
  );
}

export const clock = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Browsers (iPad above all) only allow sound after a tap, so one audio context is opened on
// the first tap and kept for the notices.
let audio = null;
function openAudio() {
  try {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!audio) audio = new A();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch (e) {
    /* no sound available */
  }
}
window.addEventListener('click', openAudio, true);

export function beep() {
  try {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    openAudio();
    [0, 0.25, 0.5].forEach(at => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = 880;
      g.gain.value = 0.15;
      o.connect(g).connect(audio.destination);
      o.start(audio.currentTime + at);
      o.stop(audio.currentTime + at + 0.15);
    });
  } catch (e) {
    /* no sound available */
  }
}

// Keep the screen on while a timer runs, otherwise a sleeping tablet would miss the notice.
export function useWakeLock(on) {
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
}

export function Notice({ show, title, body, ok, onOk }) {
  return (
    <AnimatePresence>
      {show ? (
        <motion.div className="veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            className="bomb"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="notice-title"
            aria-describedby="notice-body"
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 14 }}
          >
            <h2 id="notice-title">{title}</h2>
            <p id="notice-body">{body}</p>
            <button type="button" className="btn primary" autoFocus onClick={onOk}>{ok}</button>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
