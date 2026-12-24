import { useMemo, useState } from 'react';
import { useApp } from '../App.jsx';
import { Txt, Num, Switch, Seg, Card, Icon, Check, FIELD, BTN, BTN_DANGER, BTN_PRI } from '../ui.jsx';
import { uid } from '../lib/core.js';
import { ContextMenu } from '../Menu.jsx';
import { buildLabels, FLOOR_MAX } from '../lib/floors.js';

const focusLater = (id) => requestAnimationFrame(() => document.getElementById(id)?.focus());
const MAX = FLOOR_MAX;
const isInt = (t) => /^-?\d+$/.test(String(t).trim());

export default function Floors({ hidden }) {
  const { state, update, say } = useApp();
  const st = state.settings, floors = state.floors;
  const [sel, setSel] = useState(() => new Set());
  const [anchor, setAnchor] = useState(null);
  const [dragId, setDragId] = useState(null);
  const [cm, setCm] = useState(null);
  const [b, setB] = useState({ kind: 'num', from: 10, to: 1, prefix: 'C', start: 1, count: 2, list: '', reverse: false, where: 'bottom' });
  const [ext, setExt] = useState(5);

  const selIds = floors.filter((f) => sel.has(f.id)).map((f) => f.id);
  const selIdx = floors.map((f, i) => (sel.has(f.id) ? i : -1)).filter((i) => i >= 0);
  const cfmCount = useMemo(() => { const o = {}; state.shafts.forEach((s) => Object.keys(s.cfm).forEach((k) => { o[k] = (o[k] || 0) + 1; })); return o; }, [state.shafts]);
  const preview = buildLabels(b);
  const existing = new Set(floors.map((f) => f.label));
  const dupes = preview.labels.filter((l) => existing.has(l));
  const needSel = (b.where === 'above' || b.where === 'below') && !selIdx.length;

  /* ---- selection: click, Shift for a range, Ctrl/Cmd to toggle ---- */
  function pick(e, f, i) {
    if (e.shiftKey && anchor) {
      const a = floors.findIndex((x) => x.id === anchor); if (a < 0) return;
      const ids = floors.slice(Math.min(a, i), Math.max(a, i) + 1).map((x) => x.id);
      setSel(new Set(e.ctrlKey || e.metaKey ? [...sel, ...ids] : ids));
    } else if (e.ctrlKey || e.metaKey) {
      const n = new Set(sel); if (n.has(f.id)) n.delete(f.id); else n.add(f.id); setSel(n); setAnchor(f.id);
    } else { setSel(new Set([f.id])); setAnchor(f.id); }
  }
  function toggle(f) { const n = new Set(sel); if (n.has(f.id)) n.delete(f.id); else n.add(f.id); setSel(n); setAnchor(f.id); }
  const allOn = floors.length > 0 && selIds.length === floors.length;

  /* ---- edits ---- */
  function insertAt(i, labels) {
    const add = labels.map((l) => ({ id: uid(), label: l }));
    update((d) => { d.floors.splice(Math.max(0, Math.min(d.floors.length, i)), 0, ...add); });
    setSel(new Set(add.map((f) => f.id))); setAnchor(add[0]?.id || null);
    return add;
  }
  function addBlank(i) { const [f] = insertAt(i, ['']); focusLater('fl-' + f.id); }
  function whereIndex(w) {
    if (w === 'top') return 0;
    if (w === 'above' && selIdx.length) return selIdx[0];
    if (w === 'below' && selIdx.length) return selIdx[selIdx.length - 1] + 1;
    return floors.length;
  }
  function addBuilt() {
    if (preview.err) { say(preview.err); return; }
    if (needSel) { say('Select floors in the list first'); return; }
    insertAt(whereIndex(b.where), preview.labels);
    say('Added ' + preview.labels.length + ' floors');
  }
  /* continue the numbering above the top floor or below the bottom floor */
  const topNum = floors.length && isInt(floors[0].label) ? +floors[0].label : null;
  const botNum = floors.length && isInt(floors[floors.length - 1].label) ? +floors[floors.length - 1].label : null;
  const nExt = Math.round(+ext);
  function extend(up) {
    if (!(nExt > 0) || nExt > MAX) { say('Enter how many floors, 1 to ' + MAX); return; }
    const base = up ? topNum : botNum;
    if (base === null) { say('The ' + (up ? 'top' : 'bottom') + ' floor is not a number. Use Add floors instead.'); return; }
    const labels = []; for (let k = 1; k <= nExt; k++) labels.push(String(up ? base + k : base - k));
    insertAt(up ? 0 : floors.length, up ? labels.reverse() : labels);
    say('Added ' + nExt + ' floors ' + (up ? 'on top' : 'at the bottom'));
  }
  function removeIds(ids) {
    if (!ids.length) return;
    const withCfm = ids.filter((id) => cfmCount[id]).length;
    if (withCfm && !window.confirm('Delete ' + ids.length + ' floor' + (ids.length > 1 ? 's' : '') + '? ' + withCfm + ' of them carry CFM, which is deleted too.')) return;
    update((d) => { d.floors = d.floors.filter((f) => !ids.includes(f.id)); d.shafts.forEach((s) => ids.forEach((k) => { delete s.cfm[k]; delete s.over[k]; })); });
    setSel(new Set()); say('Deleted ' + ids.length + ' floor' + (ids.length > 1 ? 's' : ''));
  }
  function clearCfm(ids) { update((d) => d.shafts.forEach((s) => ids.forEach((k) => { delete s.cfm[k]; delete s.over[k]; }))); say('Cleared CFM on ' + ids.length + ' floor' + (ids.length > 1 ? 's' : '')); }
  /* move the selected floors one step as a block (keeps their order) */
  function moveSel(dir) {
    if (!selIdx.length || (dir < 0 && selIdx[0] === 0) || (dir > 0 && selIdx[selIdx.length - 1] === floors.length - 1)) return;
    update((d) => {
      const ids = new Set(selIds), order = d.floors.map((_, i) => (dir < 0 ? i : d.floors.length - 1 - i));
      order.forEach((i) => { if (ids.has(d.floors[i].id)) { const j = i + dir; [d.floors[i], d.floors[j]] = [d.floors[j], d.floors[i]]; } });
    });
  }
  function moveTo(ids, top) {
    update((d) => { const g = new Set(ids), a = d.floors.filter((f) => g.has(f.id)), rest = d.floors.filter((f) => !g.has(f.id)); d.floors = top ? [...a, ...rest] : [...rest, ...a]; });
  }
  function reverseIds(ids) {
    update((d) => { const g = new Set(ids), idx = d.floors.map((f, i) => (g.has(f.id) ? i : -1)).filter((i) => i >= 0), vals = idx.map((i) => d.floors[i]).reverse(); idx.forEach((i, k) => { d.floors[i] = vals[k]; }); });
  }

  /* ---- drag: moves the row, or the whole selection when the dragged row is selected ---- */
  function startDrag(e, id) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const group = sel.has(id) && sel.size > 1 ? floors.filter((f) => sel.has(f.id)).map((f) => f.id) : [id];
    setDragId(id); document.body.classList.add('nosel', 'grabbing');
    let y = e.clientY;
    const list = e.currentTarget.closest('.fl-scroll');
    const upd = () => {
      const rows = [...list.querySelectorAll('[data-fid]')], from = rows.findIndex((x) => x.dataset.fid === id);
      let to = rows.findIndex((x) => { const r = x.getBoundingClientRect(); return y >= r.top && y < r.bottom; });
      if (to < 0) { const f0 = rows[0]?.getBoundingClientRect(), l0 = rows[rows.length - 1]?.getBoundingClientRect(); if (f0 && y < f0.top) to = 0; else if (l0 && y >= l0.bottom) to = rows.length - 1; }
      if (to < 0 || to === from || group.includes(rows[to].dataset.fid)) return;
      const over = rows[to].dataset.fid;
      update((d) => {
        const g = new Set(group), moving = d.floors.filter((f) => g.has(f.id)), rest = d.floors.filter((f) => !g.has(f.id));
        const target = rest.findIndex((f) => f.id === over); if (target < 0) return;
        rest.splice(to > from ? target + 1 : target, 0, ...moving); d.floors = rest;
      });
    };
    const tick = () => { const r = list.getBoundingClientRect(); if (y > r.bottom - 30) list.scrollTop += 12; else if (y < r.top + 30) list.scrollTop -= 12; upd(); };
    const move = (ev) => { y = ev.clientY; upd(); };
    const timer = setInterval(tick, 40);
    const end = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      clearInterval(timer); document.body.classList.remove('nosel', 'grabbing'); setDragId(null);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }

  function rowMenu(e, f, i) {
    e.preventDefault();
    const inSel = sel.has(f.id), ids = inSel ? selIds : [f.id], n = ids.length, s = n > 1 ? n + ' floors' : 'floor';
    if (!inSel) { setSel(new Set([f.id])); setAnchor(f.id); }
    const first = inSel ? selIdx[0] : i, last = inSel ? selIdx[selIdx.length - 1] : i;
    setCm({ x: e.clientX, y: e.clientY, items: [
      { label: 'Rename', disabled: n > 1, on: () => focusLater('fl-' + f.id) }, '-',
      { label: 'Insert floor above', on: () => addBlank(first) }, { label: 'Insert floor below', on: () => addBlank(last + 1) },
      { label: 'Add several below…', on: () => { setB((x) => ({ ...x, where: 'below' })); focusLater('bFrom'); } },
      { label: 'Duplicate ' + s + ' with CFM', on: () => {
        const src = floors.filter((x) => ids.includes(x.id)), copies = src.map((x) => ({ id: uid(), label: x.label }));
        update((d) => { d.floors.splice(last + 1, 0, ...copies); d.shafts.forEach((sh) => src.forEach((x, k) => { if (sh.cfm[x.id] !== undefined) sh.cfm[copies[k].id] = sh.cfm[x.id]; if (sh.over[x.id]) sh.over[copies[k].id] = sh.over[x.id]; })); });
      } }, '-',
      { label: 'Move to top', on: () => moveTo(ids, true) },
      { label: 'Move to bottom', on: () => moveTo(ids, false) },
      { label: 'Reverse order', disabled: n < 2, on: () => reverseIds(ids) }, '-',
      { label: 'Clear CFM on ' + s, on: () => clearCfm(ids) },
      { label: 'Delete ' + s, danger: true, on: () => removeIds(ids) },
    ] });
  }

  const CHIP = 'px-gutter-sm py-0.5 rounded-xs bg-menu border';
  const L = (t) => <span className="font-label text-label-sm text-on-surface-variant">{t}</span>;
  const IN = 'w-full min-w-0 ' + FIELD;
  return <div hidden={hidden} className="flex-1 min-h-0 overflow-y-auto">
    <ContextMenu at={cm} onClose={() => setCm(null)} />
    <main className="p-gutter-md xl:p-gutter-xl max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-md xl:gap-gutter-xl items-start">
      {/* left: floor list */}
      <section className="lg:col-span-5 min-w-0 bg-card border border-outline-variant rounded-md flex flex-col overflow-hidden">
        <header className="px-gutter-md xl:px-gutter-lg py-gutter-sm xl:py-gutter-md border-b border-outline-variant flex items-center justify-between">
          <div className="flex items-center gap-gutter-sm"><span className="w-2 h-2 rounded-full bg-accent"></span><h1 className="font-headline text-headline-md">Floor list ({floors.length})</h1></div>
          {selIds.length > 0 && <span className="font-mono text-mono-sm text-primary">{selIds.length} selected</span>}
        </header>
        <div className="px-gutter-md py-gutter-sm bg-sub border-b border-outline-variant flex flex-wrap items-center gap-gutter-sm">
          <Check checked={allOn} indeterminate={selIds.length > 0} onChange={() => setSel(allOn ? new Set() : new Set(floors.map((f) => f.id)))} label="Select all floors" disabled={!floors.length} />
          <button type="button" className={BTN + ' py-1'} onClick={() => addBlank(selIdx.length ? selIdx[0] : 0)} title="Insert one floor above the selection (or at the top)">+ Above</button>
          <button type="button" className={BTN + ' py-1'} onClick={() => addBlank(selIdx.length ? selIdx[selIdx.length - 1] + 1 : floors.length)} title="Insert one floor below the selection (or at the bottom)">+ Below</button>
          <button type="button" className={BTN + ' py-1 font-mono'} disabled={!selIdx.length || selIdx[0] === 0} onClick={() => moveSel(-1)} aria-label="Move selected up" title="Move selected up">↑</button>
          <button type="button" className={BTN + ' py-1 font-mono'} disabled={!selIdx.length || selIdx[selIdx.length - 1] === floors.length - 1} onClick={() => moveSel(1)} aria-label="Move selected down" title="Move selected down">↓</button>
          <button type="button" className={BTN_DANGER + ' py-1 ml-auto'} disabled={!selIds.length} onClick={() => removeIds(selIds)}>Delete</button>
        </div>
        {!floors.length && <p className="px-gutter-lg py-gutter-lg font-body text-body-sm text-on-surface-variant">No floors yet. Use Add floors on the right, for example numbered 34 down to 1.</p>}
        <div className="fl-scroll divide-y divide-outline-variant max-h-[380px] xl:max-h-[600px] overflow-y-auto">
          {floors.map((f, i) => {
            const on = sel.has(f.id), dragging = dragId && (dragId === f.id || (sel.has(dragId) && sel.has(f.id)));
            return <div key={f.id} data-fid={f.id} onContextMenu={(e) => rowMenu(e, f, i)} onClick={(e) => { if (e.target.tagName !== 'INPUT') pick(e, f, i); }}
              className={'flex items-center gap-gutter-sm px-gutter-md py-gutter-xs transition-colors duration-state-change ' + (on ? 'bg-selection-tint' : 'hover:bg-sub') + (dragging ? ' shadow-[inset_3px_0_0_rgb(var(--c-accent))]' : '')}>
              <span title={on && sel.size > 1 ? 'Drag to move the selected floors' : 'Drag to reorder'} onPointerDown={(e) => startDrag(e, f.id)}
                className={'inline-flex cursor-grab touch-none ' + (on ? 'text-primary' : 'text-on-surface-variant')}><Icon name="drag_indicator" /></span>
              <Check checked={on} onChange={() => toggle(f)} label={'Select floor ' + (f.label || i + 1)} />
              <span className={'w-6 font-mono text-mono-sm ' + (on ? 'text-primary' : 'text-on-surface-variant')}>{i + 1}</span>
              <Txt id={'fl-' + f.id} value={f.label} placeholder="Floor name" aria-label={'Floor ' + (i + 1) + ' name'}
                className={'flex-1 min-w-0 bg-transparent border border-transparent focus:border-accent focus:outline-none rounded-xs px-gutter-xs py-0.5 font-mono text-mono-md placeholder:text-on-surface-variant/60' + (on ? ' font-semibold' : '')}
                onChange={(v) => update((d) => { d.floors.find((x) => x.id === f.id).label = v; })}
                onBlur={() => update((d) => { const x = d.floors.find((y) => y.id === f.id); if (x) x.label = x.label.trim(); })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addBlank(i + 1);
                  else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); const j = i + (e.key === 'ArrowUp' ? -1 : 1); if (j >= 0 && j < floors.length) update((d) => { [d.floors[i], d.floors[j]] = [d.floors[j], d.floors[i]]; }); focusLater('fl-' + f.id); }
                  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = floors[i + (e.key === 'ArrowUp' ? -1 : 1)]; if (n) focusLater('fl-' + n.id); }
                }} />
              <span className={'font-mono text-mono-sm whitespace-nowrap ' + (on ? 'text-primary' : 'text-on-surface-variant')} title={cfmCount[f.id] ? cfmCount[f.id] + ' shafts have CFM on this floor' : 'No CFM on this floor'}>
                {cfmCount[f.id] ? cfmCount[f.id] + (cfmCount[f.id] === 1 ? ' shaft' : ' shafts') : ''}</span>
            </div>;
          })}
        </div>
        <footer className="px-gutter-md xl:px-gutter-lg py-gutter-sm bg-sub border-t border-outline-variant">
          <p className="font-body text-body-sm text-on-surface-variant">Hold Shift or Ctrl to select multiple floors · drag handles to reorder · right-click for more</p>
        </footer>
      </section>

      {/* right: stacked cards */}
      <div className="lg:col-span-7 min-w-0 flex flex-col gap-gutter-md xl:gap-gutter-lg">
        <Card title="Extend the building">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm xl:gap-gutter-md items-end">
            <label className="flex flex-col gap-gutter-xs min-w-0">{L('Floors to add')}<Num className={IN} min="1" value={ext} onChange={setExt} /></label>
            <button type="button" className="px-gutter-sm xl:px-gutter-md py-gutter-sm rounded bg-sub border border-outline-variant hover:border-accent font-mono text-mono-sm xl:text-mono-md font-semibold disabled:opacity-40 disabled:pointer-events-none" disabled={topNum === null || !(nExt > 0)} onClick={() => extend(true)}>
              ↑ Up{topNum !== null && nExt > 0 ? ': ' + (topNum + 1) + ' to ' + (topNum + nExt) : ''}</button>
            <button type="button" className="px-gutter-sm xl:px-gutter-md py-gutter-sm rounded bg-sub border border-outline-variant hover:border-accent font-mono text-mono-sm xl:text-mono-md font-semibold disabled:opacity-40 disabled:pointer-events-none" disabled={botNum === null || !(nExt > 0)} onClick={() => extend(false)}>
              ↓ Down{botNum !== null && nExt > 0 ? ': ' + (botNum - 1) + ' to ' + (botNum - nExt) : ''}</button>
          </div>
          {floors.length > 0 && (topNum === null || botNum === null) && <p className="font-body text-body-sm text-on-surface-variant">{topNum === null ? 'The top floor' : 'The bottom floor'} has no number, so use Add floors below.</p>}
          {!floors.length && <p className="font-body text-body-sm text-on-surface-variant">Add the first floors below, then extend from here.</p>}
        </Card>

        <Card title="Add floors" right={<Seg label="Floor type" value={b.kind} onChange={(k) => setB({ ...b, kind: k })} options={[{ value: 'num', label: 'Numbered' }, { value: 'pre', label: 'Prefix' }, { value: 'list', label: 'Names' }]} />}>
          {b.kind === 'num' && <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm xl:gap-gutter-md items-end">
            <label className="flex flex-col gap-gutter-xs min-w-0" title="The first number goes on top: 34 to 1, or -1 to -3 for basements.">{L('From')}<Num id="bFrom" className={IN} value={b.from} onChange={(v) => setB({ ...b, from: v })} /></label>
            <div className="flex items-center justify-center pb-1"><button type="button" title="Swap From/To" onClick={() => setB({ ...b, from: b.to, to: b.from })} className="px-gutter-sm py-gutter-xs rounded-sm border border-outline-variant hover:border-accent font-mono text-mono-sm">⇄ Swap</button></div>
            <label className="flex flex-col gap-gutter-xs min-w-0">{L('To')}<Num className={IN} value={b.to} onChange={(v) => setB({ ...b, to: v })} /></label>
          </div>}
          {b.kind === 'pre' && <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm xl:gap-gutter-md items-end" title="C, 1, 3 gives C1, C2, C3. End the prefix with a space for CELLAR 1.">
            <label className="flex flex-col gap-gutter-xs min-w-0">{L('Prefix')}<Txt id="bFrom" className={IN} value={b.prefix} onChange={(v) => setB({ ...b, prefix: v })} /></label>
            <label className="flex flex-col gap-gutter-xs min-w-0">{L('Start')}<Num className={IN} value={b.start} onChange={(v) => setB({ ...b, start: v })} /></label>
            <label className="flex flex-col gap-gutter-xs min-w-0">{L('Count')}<Num className={IN} min="1" value={b.count} onChange={(v) => setB({ ...b, count: v })} /></label>
          </div>}
          {b.kind === 'list' && <label className="flex flex-col gap-gutter-xs">{L('Names, top to bottom (one per line or comma separated)')}
            <textarea id="bFrom" rows="5" className={'w-full uppercase ' + FIELD} value={b.list} onChange={(e) => setB({ ...b, list: e.target.value })} placeholder={'PH\nMECH\n12\n11'}></textarea></label>}
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm xl:gap-gutter-md">
            <label className="inline-flex items-center gap-gutter-sm cursor-pointer shrink-0"><span className="font-label text-label-sm">Reverse order</span><Switch label="Reverse order" checked={b.reverse} onChange={(v) => setB({ ...b, reverse: v })} /></label>
            <div className="flex flex-wrap items-center gap-gutter-xs xl:gap-gutter-sm">
              <span className="font-label text-label-sm text-on-surface-variant" title={selIdx.length ? undefined : 'Select floors in the list to add above or below them.'}>Where:</span>
              <Seg variant="chip" label="Where to add" value={b.where} onChange={(w) => setB({ ...b, where: w })}
                options={[{ value: 'top', label: 'Top' }, { value: 'above', label: 'Above selection', disabled: !selIdx.length }, { value: 'below', label: 'Below selection', disabled: !selIdx.length }, { value: 'bottom', label: 'Bottom' }]} />
            </div>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            {L('Preview' + (preview.labels.length ? ' (' + preview.labels.length + ')' : ''))}
            {preview.err ? <p className="font-body text-body-sm text-error">{preview.err}</p>
              : <div className="flex flex-wrap gap-gutter-xs p-gutter-sm rounded-sm bg-sub border border-outline-variant font-mono text-mono-sm min-h-[34px]">
                {preview.labels.slice(0, 40).map((l, k) => <span key={k} className={CHIP + (existing.has(l) ? ' border-error text-error' : ' border-outline-variant')} title={existing.has(l) ? 'Duplicate floor name' : undefined}>{l}</span>)}
                {preview.labels.length > 40 && <span className={CHIP + ' border-outline-variant text-on-surface-variant'}>+{preview.labels.length - 40} more</span>}
              </div>}
            {dupes.length > 0 && <p className="font-body text-body-sm text-error">{dupes.length} name{dupes.length > 1 ? 's are' : ' is'} already in the list. They will be added again.</p>}
          </div>
          <footer className="flex justify-end pt-gutter-sm border-t border-outline-variant">
            <button type="button" className={BTN_PRI + ' px-gutter-lg py-gutter-sm'} disabled={!!preview.err || needSel || !preview.labels.length} onClick={addBuilt}>Add {preview.labels.length || ''} floor{preview.labels.length === 1 ? '' : 's'}</button>
          </footer>
        </Card>

        <article className="bg-card border border-outline-variant rounded-md p-gutter-md xl:p-gutter-lg flex flex-wrap sm:flex-nowrap items-center justify-between gap-gutter-md xl:gap-gutter-lg">
          <div className="flex items-center gap-gutter-md min-w-0">
            <span className="w-2 h-2 rounded-full bg-accent shrink-0"></span>
            <div><h2 className="font-headline text-title-sm">Roof row</h2><p className="font-body text-body-sm text-on-surface-variant">Top summary row showing total shaft CFM and main riser size.</p></div>
          </div>
          <div className="flex items-center gap-gutter-md shrink-0">
            <Txt id="roofNm" aria-label="Roof row name" className={'w-24 xl:w-28 ' + FIELD} disabled={!st.showRoof} value={st.roofLabel}
              onChange={(v) => update((d) => { d.settings.roofLabel = v; })} onBlur={() => update((d) => { d.settings.roofLabel = d.settings.roofLabel.trim() || 'ROOF'; })} />
            <Switch label="Show roof row" checked={st.showRoof} onChange={(v) => update((d) => { d.settings.showRoof = v; })} />
          </div>
        </article>
      </div>
    </main>
  </div>;
}
