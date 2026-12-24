import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';

/* ---- Stitch class recipes, shared so every page reads the same ---- */
export const FIELD = 'px-gutter-sm py-gutter-xs rounded-sm bg-field border border-outline-variant font-mono text-mono-md text-on-surface tabular-nums focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50';
export const BTN = 'px-gutter-sm py-gutter-xs rounded-sm bg-field border border-outline-variant hover:border-accent font-label text-label-sm text-on-surface transition-colors duration-state-change disabled:opacity-40 disabled:pointer-events-none';
export const BTN_DANGER = 'px-gutter-sm py-gutter-xs rounded-sm bg-field border border-outline-variant hover:bg-error-container font-label text-label-sm text-error transition-colors duration-state-change disabled:opacity-40 disabled:pointer-events-none';
export const BTN_PRI = 'px-gutter-md py-gutter-xs rounded bg-btn-primary hover:bg-accent text-white font-label text-label-lg transition-colors duration-state-change disabled:opacity-40 disabled:pointer-events-none';
export const BTN_SEC = 'px-gutter-md py-gutter-xs rounded bg-field border border-outline-variant hover:border-accent font-label text-label-lg text-on-surface transition-colors duration-state-change';

export const Icon = ({ name, size = 16, className = '' }) => <span className={'material-symbols-outlined ' + className} style={{ fontSize: size }} aria-hidden="true">{name}</span>;

/* Text box that keeps everything uppercase without the caret jumping to the end. */
export function Txt({ value, onChange, ...p }) {
  return <input type="text" {...p} value={value ?? ''} onChange={(e) => {
    const el = e.target, v = el.value.toUpperCase();
    if (v !== el.value) { const a = el.selectionStart, b = el.selectionEnd; el.value = v; try { el.setSelectionRange(a, b); } catch (x) { /* not a text input */ } }
    onChange(v);
  }} />;
}

/* Number box bound to a number or '' (empty). */
export function Num({ value, onChange, ...p }) {
  return <input type="number" {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : +e.target.value)} />;
}

/* Keeps a draft while typing and commits on blur or Enter. onCommit returns false to reject and restore. */
export function CommitInput({ value, onCommit, onKeyDown, onFocus, ...p }) {
  const show = value === null || value === undefined ? '' : String(value);
  const [draft, setDraft] = useState(show);
  useEffect(() => setDraft(show), [show]);
  const commit = (el) => { if (el.value === show) return; if (onCommit(el.value) === false) setDraft(show); };
  return <input {...p} value={draft} onChange={(e) => setDraft(e.target.value)}
    onBlur={(e) => commit(e.target)}
    onFocus={(e) => { e.target.select(); onFocus && onFocus(e); }}
    onKeyDown={(e) => { if (e.key === 'Enter') commit(e.target); if (e.key === 'Escape') { setDraft(show); e.stopPropagation(); e.target.blur(); } onKeyDown && onKeyDown(e); }} />;
}

/* Stitch switch: 28x16 pill, accent when on. */
export function Switch({ checked, onChange, label, title, disabled }) {
  return <button type="button" role="switch" aria-checked={!!checked} aria-label={label} title={title} disabled={disabled} onClick={() => onChange(!checked)}
    className={'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-state-change disabled:opacity-40 ' + (checked ? 'bg-accent' : 'bg-surface-container-highest')}>
    <span className={'inline-block h-3 w-3 rounded-full bg-surface-container-lowest transition-transform duration-state-change ' + (checked ? 'translate-x-3.5' : 'translate-x-0.5')}></span>
  </button>;
}

/* Segmented control. 'fill' marks the choice in primary (method, type); 'chip' raises it as a chip (where). */
export function Seg({ value, onChange, options, label, variant = 'fill', round = false }) {
  const R = round ? 'rounded-full' : 'rounded-xs';
  return <div role="group" aria-label={label} className={'inline-flex flex-wrap shrink-0 p-0.5 border border-outline-variant ' + (round ? 'rounded-full bg-surface-container-high' : 'rounded-sm bg-surface-container')}>
    {options.map((o) => {
      const on = o.value === value;
      const cls = on ? (variant === 'fill' ? 'bg-btn-primary text-white' : 'bg-menu border border-outline-variant text-on-surface') : 'text-on-surface-variant hover:text-on-surface border border-transparent';
      return <button key={o.value} type="button" aria-pressed={on} disabled={o.disabled} onClick={() => onChange(o.value)}
        className={'px-gutter-sm py-0.5 font-label text-label-sm transition-colors duration-state-change disabled:opacity-40 ' + R + ' ' + cls}>{o.label}</button>;
    })}
  </div>;
}

/* Card with the accent dot header used on Floors, Chart and Settings. */
export function Card({ title, right, children, className = '', gap = 'gap-gutter-md' }) {
  return <article className={'bg-card border border-outline-variant rounded-md p-gutter-md xl:p-gutter-lg flex flex-col ' + gap + ' ' + className}>
    <header className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
      <div className="flex items-center gap-gutter-sm"><span className="w-2 h-2 rounded-full bg-accent"></span><h2 className="font-headline text-title-sm">{title}</h2></div>
      {right}
    </header>
    {children}
  </article>;
}

/* Two-click delete: first click arms for 3 s, second click inside that time confirms. */
export function useConfirm() {
  const [armed, setArmed] = useState(null), t = useRef();
  useEffect(() => () => clearTimeout(t.current), []);
  const ask = useCallback((key) => {
    clearTimeout(t.current);
    if (armed === key) { setArmed(null); return true; }
    setArmed(key); t.current = setTimeout(() => setArmed(null), 3000); return false;
  }, [armed]);
  return [armed, ask];
}

/* Scroll area with hand-built bars in their own grid tracks (see .swrap), so they never cover the content. */
export function ScrollBox({ className = '', boxRef, style, children }) {
  const box = useRef(), tv = useRef(), th = useRef();
  const [sb, setSb] = useState({ v: false, h: false, vS: 0, vP: 0, hS: 0, hP: 0 });
  const setRef = (el) => { box.current = el; if (boxRef) boxRef.current = el; };
  const measure = useCallback(() => {
    const el = box.current; if (!el || !el.clientHeight) return;
    const v = el.scrollHeight > el.clientHeight + 1, h = el.scrollWidth > el.clientWidth + 1;
    const vL = tv.current ? tv.current.clientHeight : 0, hL = th.current ? th.current.clientWidth : 0;
    const vr = el.scrollHeight - el.clientHeight, hr = el.scrollWidth - el.clientWidth;
    const vS = Math.min(vL, Math.max(32, vL * el.clientHeight / el.scrollHeight)), hS = Math.min(hL, Math.max(32, hL * el.clientWidth / el.scrollWidth));
    const n = { v, h, vS, hS, vP: vr > 0 ? el.scrollTop / vr * (vL - vS) : 0, hP: hr > 0 ? el.scrollLeft / hr * (hL - hS) : 0 };
    setSb((o) => (Object.keys(n).every((k) => Math.abs(o[k] - n[k]) < 0.5 || o[k] === n[k]) ? o : n));
  }, []);
  useEffect(() => {
    let raf = 0;
    /* measure on the next frame: showing a bar resizes the box, and measuring inside the observer would loop */
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; measure(); }); };
    const ro = new ResizeObserver(later), mo = new MutationObserver(later);
    const el = box.current; ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild);
    [tv.current, th.current].forEach((t) => t && ro.observe(t));
    mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    window.addEventListener('resize', later); later();
    return () => { ro.disconnect(); mo.disconnect(); window.removeEventListener('resize', later); cancelAnimationFrame(raf); };
  }, [measure]);

  function drag(axis, e) {
    e.preventDefault(); e.stopPropagation();
    const el = box.current, v = axis === 'v', p0 = v ? e.clientY : e.clientX, s0 = v ? el.scrollTop : el.scrollLeft;
    const room = Math.max(1, v ? tv.current.clientHeight - sb.vS : th.current.clientWidth - sb.hS);
    const range = v ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
    const mv = (ev) => { const d = ((v ? ev.clientY : ev.clientX) - p0) * range / room; if (v) el.scrollTop = s0 + d; else el.scrollLeft = s0 + d; };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  function page(axis, e) {
    if (e.target !== e.currentTarget) return;
    const el = box.current, v = axis === 'v', r = e.currentTarget.getBoundingClientRect(), at = v ? e.clientY - r.top : e.clientX - r.left;
    const dir = at < (v ? sb.vP : sb.hP) ? -1 : 1, step = (v ? el.clientHeight : el.clientWidth) * 0.9;
    if (v) el.scrollTop += dir * step; else el.scrollLeft += dir * step;
  }
  return <div className="swrap flex-1">
    <div className={'sbox ' + className} ref={setRef} style={style} onScroll={measure}>{children}</div>
    <div className="sbar v" hidden={!sb.v}>
      <div className="sbt" ref={tv} onPointerDown={(e) => page('v', e)}><div className="thumb" style={{ height: sb.vS, transform: `translateY(${sb.vP}px)` }} onPointerDown={(e) => drag('v', e)}></div></div>
    </div>
    <div className="sbar h" hidden={!sb.h}>
      <div className="sbt" ref={th} onPointerDown={(e) => page('h', e)}><div className="thumb" style={{ width: sb.hS, transform: `translateX(${sb.hP}px)` }} onPointerDown={(e) => drag('h', e)}></div></div>
    </div>
  </div>;
}

/* App-wide tooltip: takes over every title="" (so the browser's native one never shows) and draws it in the Stitch style. */
export function Tooltips() {
  const [tip, setTip] = useState(null);
  const box = useRef(), timer = useRef(), cur = useRef(null);
  useEffect(() => {
    const hide = () => { clearTimeout(timer.current); cur.current = null; setTip(null); };
    const over = (e) => {
      const el = e.target.closest && e.target.closest('[title],[data-tip]');
      if (el === cur.current) return;
      hide();
      if (!el) return;
      if (el.hasAttribute('title')) { el.setAttribute('data-tip', el.getAttribute('title')); el.removeAttribute('title'); }
      const text = el.getAttribute('data-tip'); if (!text) return;
      cur.current = el;
      timer.current = setTimeout(() => { if (cur.current === el && el.isConnected) setTip({ text, r: el.getBoundingClientRect() }); }, 450);
    };
    /* a title changed by React after we moved it is picked up on the next hover */
    document.addEventListener('mouseover', over);
    ['pointerdown', 'keydown', 'wheel'].forEach((t) => window.addEventListener(t, hide, true));
    window.addEventListener('blur', hide);
    return () => { document.removeEventListener('mouseover', over); ['pointerdown', 'keydown', 'wheel'].forEach((t) => window.removeEventListener(t, hide, true)); window.removeEventListener('blur', hide); clearTimeout(timer.current); };
  }, []);
  const [pos, setPos] = useState(null);
  useEffect(() => {
    if (!tip || !box.current) { setPos(null); return; }
    const w = box.current.offsetWidth, h = box.current.offsetHeight, r = tip.r;
    const below = r.bottom + 6 + h <= window.innerHeight - 4;
    setPos({ left: Math.max(4, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 4)), top: below ? r.bottom + 6 : Math.max(4, r.top - h - 6) });
  }, [tip]);
  if (!tip) return null;
  return <div ref={box} role="tooltip" style={pos || { left: -9999, top: 0 }}
    className="fixed z-[100] max-w-[280px] px-gutter-sm py-1 rounded-sm bg-[rgb(var(--c-tip))] text-[rgb(var(--c-on-tip))] border border-[rgb(var(--c-tip-edge))] font-body text-body-sm shadow-whisper pointer-events-none whitespace-pre-line">{tip.text}</div>;
}

/* Custom select. Opens with the chosen item centred in view; the chosen item is tinted rose with a check,
   the item under the mouse or keyboard gets a neutral highlight. options: [{ value, label }] */
export function Select({ value, onChange, options, id, className = '', mono = true, label }) {
  const [open, setOpen] = useState(false), [hi, setHi] = useState(0), [pos, setPos] = useState(null);
  const btn = useRef(), list = useRef();
  const cur = options.find((o) => o.value === value);
  const close = useCallback(() => setOpen(false), []);
  function show() {
    const r = btn.current.getBoundingClientRect(), below = window.innerHeight - r.bottom, want = Math.min(264, options.length * 28 + 8), up = below < want && r.top > below;
    const p = { left: r.left, minWidth: r.width, maxHeight: Math.max(120, Math.min(264, (up ? r.top : below) - 12)) };
    if (up) p.bottom = window.innerHeight - r.top + 4; else p.top = r.bottom + 4;
    setPos(p); setHi(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true);
  }
  /* centre the chosen item when the list opens */
  useLayoutEffect(() => {
    if (!open || !list.current) return;
    const el = list.current.querySelector('[aria-selected="true"]');
    if (el) list.current.scrollTop = el.offsetTop - list.current.clientHeight / 2 + el.offsetHeight / 2;
  }, [open]);
  useEffect(() => { if (open) list.current?.children[hi]?.scrollIntoView({ block: 'nearest' }); }, [hi, open]);
  useEffect(() => {
    if (!open) return;
    const out = (e) => { if (btn.current?.contains(e.target) || list.current?.contains(e.target)) return; close(); };
    const sc = (e) => { if (!list.current?.contains(e.target)) close(); };
    document.addEventListener('pointerdown', out, true); window.addEventListener('resize', close); window.addEventListener('scroll', sc, true);
    return () => { document.removeEventListener('pointerdown', out, true); window.removeEventListener('resize', close); window.removeEventListener('scroll', sc, true); };
  }, [open, close]);
  const pick = (o) => { onChange(o.value); close(); btn.current?.focus(); };
  function key(e) {
    const n = options.length; if (!n) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) return show(); setHi((hi + (e.key === 'ArrowDown' ? 1 : n - 1)) % n); }
    else if (e.key === 'Home' && open) { e.preventDefault(); setHi(0); }
    else if (e.key === 'End' && open) { e.preventDefault(); setHi(n - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (open) pick(options[hi]); else show(); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close();
    else if (open && e.key.length === 1) { const k = e.key.toUpperCase(), i = options.findIndex((o, j) => j > hi && String(o.label).toUpperCase().startsWith(k)); const f = i >= 0 ? i : options.findIndex((o) => String(o.label).toUpperCase().startsWith(k)); if (f >= 0) setHi(f); }
  }
  const T = mono ? 'font-mono text-mono-md' : 'font-body text-body-sm';
  return <>
    <button type="button" ref={btn} id={id} aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? close() : show())} onKeyDown={key}
      className={'inline-flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm bg-field border text-on-surface text-left transition-colors duration-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-accent '
        + (open ? 'border-accent ' : 'border-outline-variant hover:border-accent ') + T + ' ' + className}>
      <span className="truncate">{cur ? cur.label : ''}</span>
      <Icon name={open ? 'arrow_drop_up' : 'arrow_drop_down'} size={18} className="text-on-surface-variant -mr-1" />
    </button>
    {open && createPortal(<ul ref={list} role="listbox" aria-labelledby={id} style={pos}
      className={'menu-pop fixed z-[90] m-0 p-1 list-none overflow-y-auto bg-menu border border-outline-variant rounded shadow-whisper ' + T}>
      {options.map((o, i) => { const on = o.value === value; return <li key={o.value} role="option" aria-selected={on}
        onMouseEnter={() => setHi(i)} onPointerDown={(e) => { e.preventDefault(); pick(o); }}
        className={'flex items-center justify-between gap-gutter-md px-gutter-sm py-1 rounded-xs cursor-pointer whitespace-nowrap '
          + (on ? 'bg-selection-tint text-primary font-semibold ' + (i === hi ? 'ring-1 ring-inset ring-accent' : '') : i === hi ? 'bg-surface-container-high text-on-surface' : 'text-on-surface')}>
        <span>{o.label}</span>{on && <Icon name="check" size={14} />}
      </li>; })}
    </ul>, document.body)}
  </>;
}

/* Custom checkbox: 14px rounded box, accent fill with a white check (or a dash when partly selected). */
export function Check({ checked, indeterminate, onChange, label, disabled, className = '' }) {
  const on = !!checked, mixed = !on && !!indeterminate;
  return <button type="button" role="checkbox" aria-checked={mixed ? 'mixed' : on} aria-label={label} disabled={disabled}
    onClick={(e) => { e.stopPropagation(); onChange(!on); }}
    className={'inline-flex items-center justify-center w-3.5 h-3.5 shrink-0 rounded-xs border transition-colors duration-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:opacity-40 disabled:pointer-events-none '
      + (on || mixed ? 'bg-accent border-accent text-white' : 'bg-field border-outline hover:border-accent') + ' ' + className}>
    {on && <svg viewBox="0 0 12 12" className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.2l2.3 2.3 4.7-4.9" /></svg>}
    {mixed && <span className="block w-2 h-0.5 rounded-full bg-current"></span>}
  </button>;
}
