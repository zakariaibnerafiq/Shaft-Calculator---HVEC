import { useEffect, useState } from 'react';
import { useApp } from './App.jsx';
import { Txt, useConfirm, Icon, FIELD } from './ui.jsx';
import { rangeActive, uid } from './lib/core.js';

/*
  A property that falls back to a global setting. Shows the value in use; typing makes it a shaft override
  (marked by the orange icon). Clearing the box, or clicking the icon, goes back to the setting.
*/
function OvField({ id, label, own, global, onSet, num, zero, hint, disabled }) {
  const over = own !== '' && own !== null && own !== undefined;
  const shown = String(over ? own : global ?? '');
  const [text, setText] = useState(shown), [focus, setFocus] = useState(false);
  useEffect(() => { if (!focus) setText(shown); }, [shown, focus]);
  function change(v) {
    setText(v);
    if (v.trim() === '') return; // wait for blur: empty means "use the setting"
    if (!num) { onSet(v); return; }
    const n = parseFloat(v); if (n > 0 || (zero && n === 0)) onSet(n);
  }
  function blur() { setFocus(false); const n = parseFloat(text); if (text.trim() === '' || (num && !(n > 0 || (zero && n === 0)))) onSet(''); }
  const TAG = 'px-1.5 py-0.5 rounded-xs font-label text-[10px] leading-none tracking-wider font-semibold uppercase shrink-0 whitespace-nowrap';
  return <div className={'flex flex-col gap-gutter-xs' + (disabled ? ' opacity-50' : '')}>
    <div className="flex items-center justify-between gap-gutter-sm">
      <label htmlFor={id} className="font-label text-label-sm text-on-surface min-w-0" title={hint}>{label}</label>
      {over ? <button type="button" onClick={() => onSet('')} className={TAG + ' bg-selection-tint text-primary border border-accent/30 hover:border-accent'}
          title={'Set for this shaft. The setting is ' + (global === '' ? 'empty' : global) + '. Click to use the setting.'} aria-label={label + ': user value. Use the setting instead'}>✎ User value</button>
        : <span className={TAG + ' bg-surface-container text-on-surface-variant'} title="Comes from Settings. Type a value to set it for this shaft only.">Settings value</span>}
    </div>
    <input id={id} type="text" inputMode={num ? 'decimal' : undefined} disabled={disabled} value={text} title={hint}
      onChange={(e) => change(e.target.value)} onFocus={() => setFocus(true)} onBlur={blur}
      className={'w-full ' + FIELD + (over ? ' !border-accent' : '')} />
  </div>;
}

/* Right-hand panel for the selected shaft. */
export default function Properties({ sid, onSelect }) {
  const { state, update, activeG, activeShafts, toggleInGroup, say } = useApp();
  const [armed, ask] = useConfirm();
  const st = state.settings, ra = rangeActive(st);
  const s = state.shafts.find((x) => x.id === sid);
  if (!s) return null;
  const set = (p) => update((d) => { Object.assign(d.shafts.find((x) => x.id === sid), p); });
  const i = activeShafts.indexOf(s), served = Object.keys(s.cfm).length, total = Object.values(s.cfm).reduce((a, b) => a + b, 0);

  function move(dir) {
    const t = activeShafts[i + dir]; if (!t) return;
    update((d) => { const a = d.shafts.findIndex((x) => x.id === s.id), b = d.shafts.findIndex((x) => x.id === t.id); [d.shafts[a], d.shafts[b]] = [d.shafts[b], d.shafts[a]]; });
  }
  function dup() {
    const c = { ...JSON.parse(JSON.stringify(s)), id: uid(), name: s.name + ' COPY' };
    update((d) => { d.shafts.splice(d.shafts.findIndex((x) => x.id === s.id) + 1, 0, c); const g = d.groups.find((x) => x.id === activeG.id); g.ids.splice(g.ids.indexOf(s.id) + 1, 0, c.id); });
    say('Duplicated ' + s.name); onSelect(c.id);
  }
  function remove() {
    if (!ask(s.id)) return;
    update((d) => { d.shafts = d.shafts.filter((x) => x.id !== s.id); d.groups.forEach((g) => { g.ids = g.ids.filter((x) => x !== s.id); }); });
    say('Deleted ' + s.name); onSelect(null);
  }

  const PB = 'px-gutter-sm py-gutter-xs rounded-sm bg-field border border-outline-variant font-label text-label-sm text-on-surface transition-colors duration-state-change disabled:opacity-40 disabled:pointer-events-none';
  return <aside aria-label="Shaft properties" className="w-[264px] xl:w-[300px] shrink-0 bg-surface-container-low border-l border-outline-variant flex flex-col min-h-0">
    <div className="flex items-center justify-between px-gutter-md xl:px-gutter-lg py-gutter-sm xl:py-gutter-md border-b border-outline-variant shrink-0">
      <div className="flex items-center gap-gutter-sm"><span className="w-2 h-2 rounded-full bg-accent" aria-hidden="true"></span><h2 className="font-headline text-title-sm text-on-surface">Properties</h2></div>
      <button type="button" onClick={() => onSelect(null)} aria-label="Close properties panel" className="p-1 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container"><Icon name="close" size={18} /></button>
    </div>
    <div className="flex-1 overflow-y-auto p-gutter-md xl:p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex flex-col gap-gutter-xs pb-gutter-md border-b border-outline-variant">
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface-variant">Shaft name</span>
          <Txt id="pName" className={'w-full ' + FIELD} value={s.name} onChange={(v) => set({ name: v })} onBlur={() => set({ name: s.name.trim() || 'TX' })} />
        </label>
        <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">{total.toLocaleString('en-US')} CFM over {served} floor{served === 1 ? '' : 's'}</p>
      </div>
      <div className="flex flex-col gap-gutter-md">
        <OvField key={'w' + s.id} id="pW" label="Min width (in)" num own={s.minW} global={+st.minW > 0 ? +st.minW : 8} onSet={(v) => set({ minW: v })} />
        <OvField key={'f' + s.id} id="pF" label="Friction limit (in.wg/100 ft)" num own={s.fric} global={+st.chartFriction > 0 ? +st.chartFriction : 0.07} onSet={(v) => set({ fric: v })}
          hint={st.mode === 'chart' ? 'Chart sizing ignores friction. This applies in Calculator mode.' : undefined} />
        <OvField key={'o' + s.id} id="pO" label="Allowed overshoot (%)" num zero own={s.overshoot} global={+st.overshoot >= 0 ? +st.overshoot : 15} onSet={(v) => set({ overshoot: v })}
          hint={st.mode === 'chart' ? 'Chart mode uses it only for the last floors of the shaft.' : 'How far above the friction limit a size may be kept.'} />
        <OvField key={'h' + s.id} id="pH" label="Duct heights allowed (in)" own={s.heights} global={st.heights} onSet={(v) => set({ heights: v })} />
        <OvField key={'r' + s.id} id="pR" label="Min CFM between changes" num own={s.range} global={+st.rangeDefault > 0 ? +st.rangeDefault : ''} onSet={(v) => set({ range: v })} disabled={!ra}
          hint={ra ? undefined : 'Off in Settings.'} />
      </div>
      <div className="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-on-surface-variant">Shaft order</span>
        <div className="grid grid-cols-2 gap-gutter-sm">
          <button type="button" className={PB + ' hover:border-accent'} disabled={i <= 0} onClick={() => move(-1)}>← Left</button>
          <button type="button" className={PB + ' hover:border-accent'} disabled={i < 0 || i === activeShafts.length - 1} onClick={() => move(1)}>Right →</button>
        </div>
      </div>
      <div className="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-xs">
        <button type="button" className={PB + ' w-full text-left hover:bg-surface-container-high'} onClick={() => set({ over: {} })} disabled={!Object.keys(s.over).length}>Reset overrides</button>
        <button type="button" className={PB + ' w-full text-left hover:bg-surface-container-high'} onClick={dup}>Duplicate shaft</button>
        <button type="button" className={PB + ' w-full text-left hover:bg-surface-container-high'} onClick={() => { toggleInGroup(s.id); onSelect(null); }} title="Keep the shaft, just hide it from this group">Remove from group</button>
        <button type="button" className={PB + ' w-full text-left !text-error hover:bg-error-container'} onClick={remove}>{armed === s.id ? 'Click again to delete' : 'Delete shaft'}</button>
      </div>
    </div>
  </aside>;
}
