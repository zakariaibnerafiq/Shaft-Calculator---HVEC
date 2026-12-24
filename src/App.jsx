import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useImmer } from 'use-immer';
import { produce } from 'immer';
import { loadState, normalizeProject, projectJson, buildModel, KEY, THEME_KEY, uid } from './lib/core.js';
import { buildTsv, buildHtml } from './lib/io.js';
import { Txt, Icon, Tooltips } from './ui.jsx';
import Ribbon from './Ribbon.jsx';
import { ContextMenu } from './Menu.jsx';
import Sheet from './tabs/Sheet.jsx';
import Floors from './tabs/Floors.jsx';
import Chart from './tabs/Chart.jsx';
import Settings from './tabs/Settings.jsx';
import Dialogs from './Dialogs.jsx';
import CalcPanel from './CalcPanel.jsx';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
const TABS = [{ id: 'sheet', label: 'Sheet' }, { id: 'floors', label: 'Floors' }, { id: 'chart', label: 'Chart' }, { id: 'settings', label: 'Settings' }];

function useTheme() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; } });
  const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const [sysDark, setSysDark] = useState(!!(mq && mq.matches));
  useEffect(() => { if (!mq) return; const f = (e) => setSysDark(e.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, [mq]);
  useEffect(() => { if (theme) document.documentElement.setAttribute('data-theme', theme); }, [theme]);
  const isDark = theme ? theme === 'dark' : sysDark;
  const toggle = () => { const t = isDark ? 'light' : 'dark'; setTheme(t); try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* private mode */ } };
  return [isDark, toggle];
}

export default function App() {
  const [state, setState] = useImmer(loadState);
  const latest = useRef(state); latest.current = state;
  /* ---- undo / redo: the last 5 changes; edits closer than 0.7 s together are one step ---- */
  const UNDO_MAX = 5;
  const hist = useRef({ past: [], future: [], t: 0 });
  const [, bumpHist] = useState(0);
  const update = useCallback((fn) => {
    const cur = latest.current, next = produce(cur, fn);
    if (next === cur) return; // nothing changed, nothing to undo
    const h = hist.current, now = Date.now();
    if (now - h.t > 700) { h.past.push(cur); if (h.past.length > UNDO_MAX) h.past.shift(); }
    h.t = now; h.future = [];
    latest.current = next; setState(next); bumpHist((x) => x + 1);
  }, [setState]);
  const travel = useCallback((from, to) => {
    const h = hist.current; if (!h[from].length) return false;
    h[to].push(latest.current); if (h[to].length > UNDO_MAX) h[to].shift();
    const s = h[from].pop(); h.t = 0;
    latest.current = s; setState(s); bumpHist((x) => x + 1); return true;
  }, [setState]);
  const undo = useCallback(() => travel('past', 'future'), [travel]);
  const redo = useCallback(() => travel('future', 'past'), [travel]);
  const canUndo = hist.current.past.length > 0, canRedo = hist.current.future.length > 0;
  const [tab, setTab] = useState('sheet');
  const [dlg, setDlg] = useState(null);
  const [toast, setToast] = useState('');
  const [calcOpen, setCalcOpen] = useState(false);
  const [ov, setOv] = useState(null);
  const [copyText, setCopyText] = useState('');
  const [renaming, setRenaming] = useState(null);
  const [gcm, setGcm] = useState(null);
  const [prop, setProp] = useState(null); // shaft shown in the Properties panel
  const [zoom, setZoom] = useState(100);
  const [isDark, toggleTheme] = useTheme();
  const undoRef = useRef(), redoRef = useRef(), fileRef = useRef(), toastT = useRef(), renameOld = useRef(''), sheetApi = useRef({}), saveRef = useRef(), copyRef = useRef();

  const say = useCallback((msg) => { setToast(msg); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(''), 2600); }, []);

  /* ---- autosave: debounced, flushed when the page is hidden, and loud when storage fails ---- */
  const saveErr = useRef(false);
  const persist = useCallback(() => {
    try { localStorage.setItem(KEY, JSON.stringify(latest.current)); saveErr.current = false; }
    catch (e) { if (!saveErr.current) { saveErr.current = true; say('Could not save in this browser. Use File > Save project.'); } }
  }, [say]);
  useEffect(() => { const t = setTimeout(persist, 300); return () => clearTimeout(t); }, [state, persist]);
  useEffect(() => {
    const f = () => persist();
    window.addEventListener('pagehide', f); document.addEventListener('visibilitychange', f);
    return () => { window.removeEventListener('pagehide', f); document.removeEventListener('visibilitychange', f); };
  }, [persist]);

  /* ---- derived ---- */
  const activeG = state.groups.find((g) => g.id === state.activeGroup) || state.groups[0];
  const activeShafts = useMemo(() => state.shafts.filter((s) => activeG.ids.includes(s.id)), [state.shafts, activeG]);
  const model = useMemo(() => buildModel(state.settings, state.floors, activeShafts), [state.settings, state.floors, activeShafts]);

  /* ---- global keys and clicks ---- */
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') { setDlg(null); setCalcOpen(false); }
      /* Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z, except while typing in a box (that keeps the browser's own text undo) */
      const typing = e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]');
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); if (!undoRef.current()) say('Nothing to undo'); }
        else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); if (!redoRef.current()) say('Nothing to redo'); }
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); saveRef.current(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  /* ---- shared actions ---- */
  function openOverride(m, z) {
    if (z.blank) return;
    setOv({ sid: m.s.id, name: m.s.name, from: z.from, to: z.to, value: z.manual ? z.size : '' });
    setDlg('override');
  }
  function toggleInGroup(sid) {
    update((d) => { const g = d.groups.find((x) => x.id === activeG.id); if (!g) return; const i = g.ids.indexOf(sid); if (i >= 0) g.ids.splice(i, 1); else g.ids.push(sid); });
  }
  function copyPlain(text, okMsg) {
    const fail = () => {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* blocked */ } ta.remove();
      if (ok) say(okMsg); else { setCopyText(text); setDlg('copy'); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => say(okMsg), fail); else fail();
  }
  function guardEmpty() {
    if (!model.length || !state.floors.length) { say('Nothing to copy: this sheet needs floors and shafts.'); return true; }
    return false;
  }
  function copyTsv() { if (!guardEmpty()) copyPlain(buildTsv(state.settings, model, state.floors), 'Copied as text. Paste into Excel.'); }
  function copyExcel() {
    if (guardEmpty()) return;
    const html = buildHtml(state.settings, model, state.floors), tsv = buildTsv(state.settings, model, state.floors);
    if (navigator.clipboard && window.ClipboardItem) {
      navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([tsv], { type: 'text/plain' }) })])
        .then(() => say('Copied. Paste into Excel with merged sizes.'), () => legacyHtmlCopy(html, tsv));
    } else legacyHtmlCopy(html, tsv);
  }
  function legacyHtmlCopy(html, tsv) {
    const host = document.createElement('div'); let ok = false;
    host.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none;z-index:-1;background:#fff';
    host.innerHTML = html; document.body.appendChild(host);
    try { const sel = window.getSelection(), r = document.createRange(); r.selectNode(host.firstChild); sel.removeAllRanges(); sel.addRange(r); ok = document.execCommand('copy'); sel.removeAllRanges(); } catch (e) { /* blocked */ }
    host.remove();
    if (ok) say('Copied. Paste into Excel with merged sizes.'); else { setCopyText(tsv); setDlg('copy'); }
  }
  function saveProject() {
    const text = projectJson(state), fname = (String(state.name || '').replace(/[^\w\- ]+/g, '').trim() || 'shaft-schedule') + '.json';
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a');
      a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000); say('Project saved');
    } catch (e) { copyPlain(text, 'Could not save a file, so the project was copied instead'); }
  }
  saveRef.current = saveProject; copyRef.current = copyExcel; undoRef.current = undo; redoRef.current = redo;
  function replaceProject(p) { update(() => p); }
  function openProject(ev) {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try { replaceProject(normalizeProject(JSON.parse(String(rd.result)))); setTab('sheet'); say('Opened ' + f.name); }
      catch (e) { say('Could not open that file: ' + (e instanceof SyntaxError ? 'not valid JSON' : e.message)); }
    };
    rd.onerror = () => say('Could not read that file');
    rd.readAsText(f);
  }

  /* ---- groups ---- */
  function startRename(g) { update((d) => { d.activeGroup = g.id; }); renameOld.current = g.name; setRenaming(g.id); requestAnimationFrame(() => { const el = document.getElementById('gr-' + g.id); if (el) { el.focus(); el.select(); } }); }
  function endRename(id) { update((d) => { const g = d.groups.find((x) => x.id === id); if (g) g.name = String(g.name || '').trim() || 'SHEET ' + (d.groups.indexOf(g) + 1); }); setRenaming(null); }
  function cancelRename(id) { update((d) => { const g = d.groups.find((x) => x.id === id); if (g) g.name = renameOld.current; }); setRenaming(null); }
  function addGroup() { setTab('sheet'); const g = { id: uid(), name: 'SHEET ' + (state.groups.length + 1), ids: [] }; update((d) => { d.groups.push(g); }); startRename(g); }

  const ctx = { state, update, say, tab, setTab, dlg, setDlg, model, activeG, activeShafts, openOverride, toggleInGroup, saveProject, replaceProject,
    openFile: () => fileRef.current?.click(), ov, setOv, copyText, isDark, sheetApi, prop, setProp, zoom, setZoom, undo, redo, canUndo, canRedo };
  const actions = {
    saveProject, copyExcel, copyTsv, toggleTheme, addGroup,
    openFile: () => fileRef.current?.click(), importDlg: () => setDlg('import'),
    newProject: () => { if (window.confirm('Start a new empty project? Save first if you need this one. Your settings and chart are kept.')) { const p = normalizeProject({ shafts: [] }); p.settings = JSON.parse(JSON.stringify(state.settings)); replaceProject(p); setTab('sheet'); say('New empty project'); } },
    clearAll: () => { if (window.confirm('Clear the CFM and size overrides of every shaft?')) { update((d) => d.shafts.forEach((s) => { s.cfm = {}; s.over = {}; })); say('All CFM cleared'); } },
  };

  function groupMenu(e, g) {
    e.preventDefault(); e.stopPropagation();
    update((d) => { d.activeGroup = g.id; });
    const r = e.type === 'contextmenu' ? { x: e.clientX, y: e.clientY } : (() => { const b = e.currentTarget.getBoundingClientRect(); return { x: b.left, y: b.top - 4 }; })();
    setGcm({ ...r, items: [
      { label: 'Rename', on: () => startRename(g) }, { label: 'Choose shafts…', on: () => setDlg('group') },
      { label: 'Duplicate', on: () => { const c = { id: uid(), name: g.name + ' COPY', ids: g.ids.slice() }; update((d) => { d.groups.push(c); d.activeGroup = c.id; }); } }, '-',
      { label: 'Copy this sheet for Excel', on: () => requestAnimationFrame(() => copyRef.current()) }, '-',
      { label: 'Delete', danger: true, disabled: state.groups.length < 2, on: () => { if (window.confirm('Delete group ' + g.name + '? Its shafts stay in the project.')) update((d) => { d.groups = d.groups.filter((x) => x.id !== g.id); d.activeGroup = d.groups[0].id; }); } },
    ] });
  }
  const st = state.settings, fr = +st.chartFriction > 0 ? +st.chartFriction : 0.07;
  const status = tab === 'chart' ? st.chart.length + ' duct heights · ' + (st.mode === 'chart' ? 'chart sizing' : 'calculator sizing')
    : tab === 'floors' ? state.floors.length + ' floors' + (st.showRoof ? ' + ' + st.roofLabel : '')
    : st.mode === 'chart' ? 'Chart sizing' : 'Calculator sizing · ' + fr.toFixed(2) + ' in.wg/100 ft';
  const GB = 'w-7 h-7 inline-flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors duration-state-change';

  return <Ctx.Provider value={ctx}>
    <div className="h-full flex flex-col bg-background text-on-surface font-body antialiased">
      <Ribbon tabs={TABS} actions={actions} calcOpen={calcOpen} setCalcOpen={setCalcOpen} />
      <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={openProject} />

      <Sheet hidden={tab !== 'sheet'} />
      <Floors hidden={tab !== 'floors'} />
      <Chart hidden={tab !== 'chart'} />
      <Settings hidden={tab !== 'settings'} />

      {/* bottom bar: Google Sheets-style sheet-group tabs */}
      <footer className="shrink-0 z-30 bg-surface-container-low border-t border-outline-variant px-gutter-md flex items-center justify-between gap-gutter-md h-8">
        <div className="flex items-center h-full min-w-0 overflow-x-auto" role="tablist" aria-label="Sheet groups">
          <div className="flex items-center gap-0.5 pr-gutter-sm shrink-0">
            <button type="button" title="Add sheet group" aria-label="Add sheet group" onClick={addGroup} className={GB}><Icon name="add" size={17} /></button>
            <button type="button" title="Edit sheet group" aria-label="Edit sheet group" onClick={() => setDlg('group')} className={GB}><Icon name="tune" size={15} /></button>
          </div>
          {state.groups.map((g) => {
            const on = g.id === activeG.id;
            if (renaming === g.id) return <Txt key={g.id} id={'gr-' + g.id} value={g.name} aria-label="Sheet name"
              className="h-full w-36 px-gutter-md bg-field border-x border-accent font-mono text-mono-sm font-semibold text-primary outline-none"
              onChange={(v) => update((d) => { d.groups.find((x) => x.id === g.id).name = v; })}
              onBlur={() => endRename(g.id)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); endRename(g.id); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelRename(g.id); } }} />;
            return <button key={g.id} type="button" role="tab" aria-selected={on} title="Double-click to rename, right-click for more"
              onClick={() => update((d) => { d.activeGroup = g.id; })} onDoubleClick={() => startRename(g)} onContextMenu={(e) => groupMenu(e, g)}
              className={'h-full shrink-0 inline-flex items-center gap-1 px-gutter-md font-mono text-mono-sm whitespace-nowrap transition-colors duration-state-change '
                + (on ? 'bg-field text-primary border-x border-outline-variant -mt-px pt-px font-semibold' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high border-r border-outline-variant/60')}>
              <span>{g.name} ({g.ids.length})</span>
              {on && <span role="button" aria-label="Sheet group menu" className="inline-flex opacity-75 hover:opacity-100" onClick={(e) => groupMenu(e, g)}><Icon name="arrow_drop_down" /></span>}
            </button>;
          })}
        </div>
        <span className="font-mono text-mono-sm text-on-surface-variant truncate shrink-0">{status}</span>
      </footer>

      <Dialogs />
      <Tooltips />
      <ContextMenu at={gcm} onClose={() => setGcm(null)} />
      {calcOpen && <CalcPanel onClose={() => setCalcOpen(false)} />}
      {toast && <div role="status" className="fixed bottom-12 left-1/2 -translate-x-1/2 z-[60] px-gutter-lg py-gutter-sm rounded bg-inverse-surface text-inverse-on-surface font-body text-body-sm flex items-center gap-gutter-sm border border-outline-variant">
        <Icon name="check_circle" className="text-accent" />{toast}</div>}
    </div>
  </Ctx.Provider>;
}
