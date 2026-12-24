import { useEffect, useMemo, useState } from 'react';
import { useApp } from './App.jsx';
import { Txt, Icon, Select, Check, FIELD, BTN_PRI, BTN_SEC } from './ui.jsx';
import { analyze, parsePartial, evenUp, completeSize, frLimit, frCeil, fits, chartCap } from './lib/sizing.js';
import { stFor, heightsFor, keysBetween, normalizeProject, uid } from './lib/core.js';
import { importTsv } from './lib/io.js';

export default function Dialogs() {
  const { dlg, setDlg } = useApp();
  if (!dlg) return null;
  const Body = { override: Override, group: Group, import: Import, copy: CopyBox }[dlg];
  return <div className="fixed inset-0 z-[70] bg-black/40 flex items-center justify-center p-gutter-lg" onMouseDown={(e) => { if (e.target === e.currentTarget) setDlg(null); }}>
    <Body close={() => setDlg(null)} />
  </div>;
}

/* Stitch modal: header (title, subtitle, close), padded body, footer bar */
function Modal({ title, sub, close, wide, foot, footClass = 'justify-end', children }) {
  return <div role="dialog" aria-modal="true" aria-label={title}
    className={'w-full max-h-full flex flex-col bg-card border border-outline-variant rounded-md text-on-surface shadow-whisper ' + (wide ? 'max-w-lg' : 'max-w-md')}>
    <header className="flex items-start justify-between gap-gutter-md px-gutter-lg py-gutter-md border-b border-outline-variant shrink-0">
      <div><h2 className="font-headline text-headline-md text-on-surface">{title}</h2>{sub && <p className="font-body text-body-sm text-on-surface-variant mt-gutter-xs">{sub}</p>}</div>
      <button type="button" onClick={close} aria-label="Close dialog" className="p-1 rounded-sm text-on-surface-variant hover:bg-surface-container"><Icon name="close" size={18} /></button>
    </header>
    <div className="p-gutter-lg flex flex-col gap-gutter-md overflow-y-auto">{children}</div>
    <footer className={'flex items-center gap-gutter-sm px-gutter-lg py-gutter-md border-t border-outline-variant bg-sub rounded-b-md shrink-0 ' + footClass}>{foot}</footer>
  </div>;
}
const Lbl = ({ children, htmlFor, strong }) => <label htmlFor={htmlFor} className={'font-label text-label-sm ' + (strong ? 'text-on-surface' : 'text-on-surface-variant')}>{children}</label>;
const Stat = ({ label, children, cls = '' }) => <div className="p-gutter-sm rounded-sm bg-sub border border-outline-variant min-w-0">
  <span className="block font-label text-label-sm text-on-surface-variant">{label}</span><span className={'font-mono text-mono-md font-semibold tabular-nums ' + cls}>{children}</span></div>;

function Override({ close }) {
  const { state, update, model, ov, setOv } = useApp();
  const st = state.settings, floors = state.floors;
  const m = model.find((x) => x.s.id === ov.sid);
  useEffect(() => { document.getElementById('ovVal')?.focus(); }, []);
  const info = useMemo(() => {
    if (!m) return null;
    const ks = keysBetween(floors, ov.from, ov.to) || [];
    let cum = 0, auto = '';
    floors.forEach((f, i) => { const r = m.rows[i]; if (ks.includes(f.id) && r.served && r.cum >= cum) { cum = r.cum; auto = r.auto; } });
    const sst = stFor(m.s, st), target = frLimit(sst), out = { cum, auto, autoA: analyze(cum, auto), target, size: '', a: null, note: '', ok: true, fast: false };
    const p = parsePartial(ov.value);
    if (p) {
      let { w, h } = p; const notes = [];
      if (st.evenUp) {
        const w2 = w && evenUp(w), h2 = h && evenUp(h);
        if (w2 !== w) notes.push('Width ' + w + ' rounded up to ' + w2);
        if (h2 !== h) notes.push('Height ' + h + ' rounded up to ' + h2);
        w = w2; h = h2;
      }
      const r = completeSize(cum, w, h, { mode: st.mode, chart: st.chart, heights: heightsFor(m.s, st), fr: target, ceil: frCeil(sst) });
      if (r) {
        out.size = r.w + 'X' + r.h;
        if (r.filled) notes.push('The other side was filled from the ' + (r.src === 'chart' ? 'chart' : 'friction calculation'));
        out.a = analyze(cum, out.size);
        out.ok = st.mode === 'chart' ? fits(cum, r.w, r.h, st, 'chart') : (!out.a || out.a.fr <= frCeil(sst) + 1e-9);
        out.cap = st.mode === 'chart' ? chartCap(r.w, r.h, st.chart) : null;
        out.fast = !!out.a && out.a.vel > (+st.maxVel || 1500);
      } else notes.push('No size on that side reaches this airflow');
      out.note = notes.join('. ');
    }
    return out;
  }, [m, floors, ov, st]);
  if (!m) return <Modal title="Override size" close={close} foot={<button type="button" className={BTN_SEC} onClick={close}>Close</button>}><p className="font-body text-body-sm">This shaft is no longer on the sheet.</p></Modal>;

  const typed = ov.value.trim(), canApply = !typed || (info && info.size);
  function apply(clear) {
    if (!clear && !canApply) return;
    const val = clear || !typed ? '' : info.size, keys = keysBetween(floors, ov.from, ov.to) || [];
    update((d) => {
      const s = d.shafts.find((x) => x.id === ov.sid); if (!s) return;
      keys.forEach((k) => { if (s.cfm[k] === undefined) return; if (val) s.over[k] = val; else delete s.over[k]; });
    });
    close();
  }
  const opts = floors.map((f) => ({ value: f.id, label: f.label || '(unnamed)' }));
  const lim = +info.target;
  const msg = st.mode === 'chart'
    ? (info.cap === -Infinity ? 'The chart has no row for this size' : info.ok ? 'Within the chart: carries up to ' + info.cap + ' CFM' : 'Above the chart: carries only ' + info.cap + ' CFM. Use a larger duct')
    : info.a ? (info.ok ? 'Within friction limit and overshoot' : 'Friction above the limit plus overshoot. Use a larger duct') : 'Enter CFM on these floors to see friction';
  return <Modal wide title="Override size" sub={ov.name + ' carries up to ' + info.cum + ' CFM over the floors below'} close={close}
    foot={<><button type="button" className={BTN_SEC} onClick={close}>Cancel</button><button type="button" className={BTN_SEC} onClick={() => apply(true)}>Use auto</button>
      <button type="button" className={BTN_PRI} onClick={() => apply(false)} disabled={!canApply}>Apply</button></>}>
    <div className="grid grid-cols-2 gap-gutter-md">
      <div className="flex flex-col gap-gutter-xs"><Lbl htmlFor="ovFrom">From floor</Lbl>
        <Select id="ovFrom" className="w-full" value={ov.from} onChange={(v) => setOv({ ...ov, from: v })} options={opts} /></div>
      <div className="flex flex-col gap-gutter-xs"><Lbl htmlFor="ovTo">To floor</Lbl>
        <Select id="ovTo" className="w-full" value={ov.to} onChange={(v) => setOv({ ...ov, to: v })} options={opts} /></div>
    </div>
    <div className="flex flex-col gap-gutter-xs" title="Width x height in inches. Type one side like 10X or X8 and the other side is filled in.">
      <Lbl htmlFor="ovVal" strong>Custom duct size</Lbl>
      <Txt id="ovVal" value={ov.value} placeholder="10X, X8 or 14X8" autoComplete="off" onChange={(v) => setOv({ ...ov, value: v })}
        onKeyDown={(e) => { if (e.key === 'Enter') apply(false); }} onBlur={() => { if (info.size && typed) setOv({ ...ov, value: info.size }); }}
        className="px-gutter-sm py-gutter-xs rounded-sm bg-field border border-accent font-mono text-mono-lg text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-accent" />
    </div>
    {info.size && <div className="grid grid-cols-4 gap-gutter-sm">
      <Stat label="Custom size">{info.size}</Stat>
      <Stat label={st.mode === 'chart' ? 'Friction (info)' : 'Friction'} cls={info.ok ? '' : 'text-error'}>{info.a ? info.a.fr.toFixed(3) : '-'}{st.mode !== 'chart' && lim > 0 ? ' / ' + lim.toFixed(2) : ''}</Stat>
      <Stat label="Velocity" cls={info.fast ? 'text-error' : ''}>{info.a ? Math.round(info.a.vel).toLocaleString('en-US') : '-'} fpm</Stat>
      <Stat label="Eq. round">{info.a ? info.a.de.toFixed(1) : '-'} in</Stat>
    </div>}
    {(info.size || info.auto) && <div className="flex items-center justify-between gap-gutter-md font-body text-body-sm">
      {info.size ? <span className={'font-semibold ' + (info.ok ? 'text-primary' : 'text-error')}>{msg}{info.fast ? ' · velocity above ' + (+st.maxVel || 1500) + ' fpm' : ''}</span> : <span></span>}
      {info.auto && <span className="font-mono text-mono-sm text-on-surface-variant text-right">Auto size: {info.auto}{info.autoA ? ' at ' + info.autoA.fr.toFixed(3) + ' in.wg/100ft' : ''}</span>}
    </div>}
    {info.note && <p className="font-body text-body-sm text-on-surface-variant">{info.note}.</p>}
    {typed && !info.size && <p className="font-body text-body-sm text-error">Enter a size like 10X8, 10X or X8.</p>}
  </Modal>;
}

function Group({ close }) {
  const { state, update, activeG, toggleInGroup } = useApp();
  const setG = (fn) => update((d) => { const g = d.groups.find((x) => x.id === activeG.id); if (g) fn(g, d); });
  function done() { setG((g, d) => { g.name = g.name.trim() || 'SHEET ' + (d.groups.indexOf(g) + 1); }); close(); }
  function del() {
    if (state.groups.length < 2 || !window.confirm('Delete group ' + activeG.name + '? Its shafts stay in the project.')) return;
    update((d) => { d.groups = d.groups.filter((g) => g.id !== activeG.id); d.activeGroup = d.groups[0].id; }); close();
  }
  function dupG() { const g = { id: uid(), name: activeG.name + ' COPY', ids: activeG.ids.slice() }; update((d) => { d.groups.push(g); d.activeGroup = g.id; }); }
  const ALL = 'font-label text-label-sm text-primary hover:underline';
  return <Modal title="Edit sheet group" close={done} footClass="justify-between"
    foot={<><div className="flex items-center gap-gutter-sm">
        <button type="button" className="px-gutter-sm py-gutter-xs rounded border border-outline-variant font-label text-label-sm text-error hover:bg-error-container disabled:opacity-40" disabled={state.groups.length < 2} onClick={del}>Delete group</button>
        <button type="button" className="px-gutter-sm py-gutter-xs rounded border border-outline-variant font-label text-label-sm hover:border-accent" onClick={dupG}>Duplicate</button></div>
      <button type="button" className={BTN_PRI} onClick={done}>Done</button></>}>
    <div className="flex flex-col gap-gutter-xs" title="A group is its own sheet made of the shafts you tick. Shafts and their data are shared, so moving a shaft between groups never loses anything.">
      <Lbl htmlFor="gName">Group name</Lbl>
      <Txt id="gName" className={FIELD} value={activeG.name} onChange={(v) => setG((g) => { g.name = v; })} />
    </div>
    <div className="flex items-center justify-between">
      <span className="font-label text-label-sm text-on-surface-variant">Included shafts</span>
      <div className="flex items-center gap-gutter-sm">
        <button type="button" className={ALL} onClick={() => setG((g, d) => { g.ids = d.shafts.map((s) => s.id); })}>Select all</button>
        <span className="text-outline-variant">|</span>
        <button type="button" className={ALL} onClick={() => setG((g) => { g.ids = []; })}>None</button>
      </div>
    </div>
    <div className="grid grid-cols-3 gap-gutter-sm font-mono text-mono-sm">
      {state.shafts.map((s) => <label key={s.id} className="inline-flex items-center gap-gutter-xs min-w-0 cursor-pointer"><Check checked={activeG.ids.includes(s.id)} onChange={() => toggleInGroup(s.id)} /><span className="truncate">{s.name}</span></label>)}
      {!state.shafts.length && <p className="col-span-3 font-body text-body-sm text-on-surface-variant">No shafts in the project yet.</p>}
    </div>
  </Modal>;
}

function Import({ close }) {
  const { update, activeG, replaceProject, setTab, say } = useApp();
  const [text, setText] = useState(''), [err, setErr] = useState(''), [rep, setRep] = useState(true);
  function doImport() {
    setErr('');
    const t = text.trim();
    if (!t) { setErr('Paste something first.'); return; }
    let res;
    try {
      if (t.charAt(0) === '{') {
        let d; try { d = JSON.parse(t); } catch (e) { throw new Error('This looks like a backup but it is not valid JSON.'); }
        const p = normalizeProject(d);
        if (rep) { replaceProject(p); close(); setTab('sheet'); say('Imported ' + p.shafts.length + ' shafts'); return; }
        res = { shafts: p.shafts, floors: p.floors.map((f) => ({ key: f.id, label: f.label })), roofLabel: null, bad: 0 };
      } else res = importTsv(t);
    } catch (e) { setErr(e.message || 'Could not read the pasted data.'); return; }
    update((d) => {
      const g = d.groups.find((x) => x.id === activeG.id) || d.groups[0];
      if (rep) {
        const gone = new Set(g.ids);
        d.shafts = d.shafts.filter((s) => !gone.has(s.id));
        d.groups.forEach((x) => { x.ids = x.ids.filter((i) => !gone.has(i)); });
      }
      /* match pasted floors to existing ones by name, in order; add the rest at the bottom */
      const map = {}, used = new Set();
      res.floors.forEach((f) => {
        let ex = d.floors.find((x) => x.label === f.label && !used.has(x.id));
        if (!ex) { ex = { id: uid(), label: f.label }; d.floors.push(ex); }
        used.add(ex.id); map[f.key] = ex.id;
      });
      res.shafts.forEach((s) => {
        const cfm = {}, over = {};
        Object.keys(s.cfm).forEach((k) => { if (map[k]) cfm[map[k]] = s.cfm[k]; });
        Object.keys(s.over).forEach((k) => { if (map[k]) over[map[k]] = s.over[k]; });
        const n = { ...s, id: uid(), cfm, over };
        d.shafts.push(n); g.ids.push(n.id);
      });
      if (res.roofLabel && rep) { d.settings.roofLabel = res.roofLabel; d.settings.showRoof = true; }
    });
    close(); setTab('sheet');
    say('Imported ' + res.shafts.length + ' shafts' + (res.bad ? ', skipped ' + res.bad + ' cells that were not numbers' : ''));
  }
  return <Modal title="Paste from Excel" close={close}
    foot={<><button type="button" className={BTN_SEC} onClick={close}>Cancel</button><button type="button" className={BTN_PRI} onClick={doImport}>Import</button></>}>
    <textarea id="impTxt" rows="6" value={text} onChange={(e) => setText(e.target.value)} autoFocus aria-label="Pasted data"
      placeholder="Copy the block in Excel starting at the FLOOR header cell and paste it here. A saved project (.json text) also works."
      className="w-full p-gutter-sm rounded-sm bg-field border border-outline-variant font-mono text-mono-sm whitespace-pre focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"></textarea>
    {err && <p className="font-body text-body-sm text-error">{err}</p>}
    <label className="inline-flex items-center gap-gutter-sm cursor-pointer"><Check checked={rep} onChange={setRep} />
      <span className="font-body text-body-sm">Replace the current sheet{text.trim().startsWith('{') ? ' (a project replaces everything)' : ''}</span></label>
  </Modal>;
}

function CopyBox({ close }) {
  const { copyText } = useApp();
  return <Modal title="Copy manually" sub="Your browser blocked automatic copying. Select all, copy, then paste into Excel." close={close}
    foot={<button type="button" className={BTN_PRI} onClick={close}>Done</button>}>
    <textarea rows="9" readOnly value={copyText} onFocus={(e) => e.target.select()} autoFocus aria-label="Text to copy"
      className="w-full p-gutter-sm rounded-sm bg-field border border-outline-variant font-mono text-mono-sm whitespace-pre focus:border-accent focus:outline-none"></textarea>
  </Modal>;
}
