import { useState } from 'react';
import { useApp } from './App.jsx';
import { Txt, Icon, Seg } from './ui.jsx';
import { ContextMenu } from './Menu.jsx';

const ZOOMS = [50, 75, 90, 100, 125, 150];
const Tb = ({ icon, label, on, disabled, pressed, accent, className = '' }) =>
  <button type="button" title={label} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={on}
    className={'p-1 rounded-sm transition-colors duration-state-change disabled:opacity-35 disabled:pointer-events-none ' + className + ' '
      + (accent || pressed ? 'text-primary hover:bg-selection-tint' + (pressed ? ' bg-selection-tint' : '') : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high')}>
    <Icon name={icon} size={17} />
  </button>;
const Sep = () => <span className="w-px h-4 bg-outline-variant mx-gutter-xs shrink-0" aria-hidden="true"></span>;
function LabeledSwitch({ label, checked, onChange, title }) {
  return <label className="inline-flex items-center gap-gutter-xs cursor-pointer px-gutter-xs shrink-0" title={title}>
    <span className="font-label text-label-sm text-on-surface whitespace-nowrap">{label}</span>
    <button type="button" role="switch" aria-checked={!!checked} onClick={() => onChange(!checked)}
      className={'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-state-change ' + (checked ? 'bg-accent' : 'bg-surface-container-highest')}>
      <span className={'inline-block h-3 w-3 rounded-full bg-surface-container-lowest transition-transform duration-state-change ' + (checked ? 'translate-x-3.5' : 'translate-x-0.5')}></span>
    </button>
  </label>;
}

export default function Ribbon({ tabs, actions, calcOpen, setCalcOpen }) {
  const { state, update, tab, setTab, sheetApi, model, isDark, prop, setProp, zoom, setZoom, say, undo, redo, canUndo, canRedo } = useApp();
  const [zm, setZm] = useState(null);
  const st = state.settings, api = () => sheetApi.current, onSheet = tab === 'sheet';
  const ready = onSheet && model.length > 0 && state.floors.length > 0;
  const sheet = (fn) => () => { setTab('sheet'); requestAnimationFrame(() => api()[fn] && api()[fn]()); };
  const set = (k, v) => update((d) => { d.settings[k] = v; });
  const stepZoom = (d) => setZoom(Math.max(50, Math.min(150, zoom + d)));
  function toggleProps() {
    if (prop) { setProp(null); return; }
    if (!model.length) { say('Add a shaft first'); return; }
    setTab('sheet'); requestAnimationFrame(() => api().props && api().props());
  }

  return <header className="shrink-0 z-30 bg-card border-b border-outline-variant">
    {/* row 1: brand, project name, page tabs */}
    <div className="flex items-center justify-between gap-gutter-md xl:gap-gutter-lg px-gutter-md xl:px-gutter-lg py-1.5 xl:py-gutter-sm">
      <div className="flex items-center gap-gutter-sm xl:gap-gutter-md min-w-0">
        <div className="w-8 h-8 rounded bg-accent flex items-center justify-center shrink-0" aria-hidden="true"><Icon name="air" size={18} className="text-white" /></div>
        <div className="flex flex-col min-w-0">
          <Txt id="projName" value={state.name} aria-label="Project name" onChange={(v) => update((d) => { d.name = v; })} onBlur={() => update((d) => { d.name = d.name.trim() || 'UNTITLED PROJECT'; })}
            className="bg-transparent border border-transparent hover:border-outline-variant focus:border-accent focus:bg-field rounded-xs px-gutter-xs py-0 font-headline text-title-sm text-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-accent w-52 xl:w-64" />
          <span className="font-body text-body-sm text-on-surface-variant px-gutter-xs truncate">{model.length} of {state.shafts.length} shafts · {state.floors.length} floors</span>
        </div>
      </div>
      <nav aria-label="Primary pages" className="flex items-center gap-gutter-xs shrink-0" role="tablist">
        {tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}
          className={'px-gutter-sm xl:px-gutter-md py-gutter-xs rounded-sm font-label text-label-lg transition-colors duration-state-change '
            + (tab === t.id ? 'bg-selection-tint text-primary' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low')}>{t.label}</button>)}
      </nav>
    </div>

    {/* row 2: pill toolbar */}
    <div className="flex items-center justify-between gap-gutter-sm px-gutter-md xl:px-gutter-lg py-gutter-xs bg-surface overflow-x-auto">
      <div role="toolbar" aria-label="Sheet tools" className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-field border border-outline-variant shrink-0">
        <Tb icon="undo" label="Undo (Ctrl+Z)" on={undo} disabled={!canUndo} />
        <Tb icon="redo" label="Redo (Ctrl+Y)" on={redo} disabled={!canRedo} />
        <Sep />
        <Tb icon="folder_open" label="Open project" on={actions.openFile} />
        <Tb icon="save" label="Save project (Ctrl+S)" on={actions.saveProject} />
        <Tb icon="table_view" label="Paste from Excel" on={actions.importDlg} />
        <Sep />
        <Tb icon="content_cut" label="Cut (Ctrl+X)" on={sheet('cut')} disabled={!ready} />
        <Tb icon="content_copy" label="Copy (Ctrl+C)" on={sheet('copy')} disabled={!ready} />
        <Tb icon="content_paste" label="Paste (Ctrl+V)" on={sheet('paste')} disabled={!ready} />
        <Sep />
        <Tb icon="backspace" label="Clear selection (Del)" on={sheet('clear')} disabled={!ready} />
        <Tb icon="south" label="Fill down (Ctrl+D)" on={sheet('fillDown')} disabled={!ready} />
        <Tb icon="east" label="Fill right (Ctrl+R)" on={sheet('fillRight')} disabled={!ready} />
        <Sep />
        <Tb icon="straighten" label="Override duct size" accent on={sheet('overrideSel')} disabled={!ready} />
        <Seg round label="Sizing method" value={st.mode} onChange={(v) => set('mode', v)} options={[{ value: 'chart', label: 'Chart' }, { value: 'calc', label: 'Calc' }]} />
        <Sep />
        <Tb icon="view_column" label="Add shaft" on={sheet('addShaft')} />
        <Tb icon="add_row_below" label="Insert floor below" on={() => { setTab('sheet'); requestAnimationFrame(() => api().insertFloor(true)); }} />
        <Sep />
        <LabeledSwitch label="Cumulative CFM" title="Display only, not copied to Excel" checked={st.showCum} onChange={(v) => set('showCum', v)} />
        <LabeledSwitch label="Friction" title="Display only, not copied to Excel" checked={st.showFric} onChange={(v) => set('showFric', v)} />
        <Sep />
        <Tb icon="ios_share" label="Copy for Excel" on={actions.copyExcel} />
        <Tb icon="calculate" label="Duct calculator" pressed={calcOpen} on={() => setCalcOpen(!calcOpen)} className="calc-btn" />
        <Sep />
        <div className="inline-flex items-center">
          <button type="button" title="Zoom out" aria-label="Zoom out" disabled={zoom <= 50} onClick={() => stepZoom(-10)} className="p-1 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high disabled:opacity-35"><Icon name="remove" /></button>
          <button type="button" title="Zoom percentage" aria-label="Zoom percentage" aria-haspopup="true" aria-expanded={!!zm}
            onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setZm({ x: r.left, y: r.bottom + 4 }); }}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm font-mono text-mono-sm tabular-nums text-on-surface hover:bg-surface-container-high">
            <span>{zoom}%</span><Icon name="arrow_drop_down" size={15} className="text-on-surface-variant" />
          </button>
          <button type="button" title="Zoom in" aria-label="Zoom in" disabled={zoom >= 150} onClick={() => stepZoom(10)} className="p-1 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high disabled:opacity-35"><Icon name="add" /></button>
        </div>
      </div>

      <div className="flex items-center gap-gutter-xs shrink-0">
        {onSheet && <button type="button" onClick={toggleProps} title="Toggle shaft properties" aria-pressed={!!prop}
          className={'inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-field border font-label text-label-sm text-on-surface hover:border-accent transition-colors duration-state-change ' + (prop ? 'border-accent' : 'border-outline-variant')}>
          <Icon name="tune" size={15} className="text-accent" /><span>Properties</span>
        </button>}
        <button type="button" onClick={actions.toggleTheme} title="Toggle light / dark mode" aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-7 h-7 inline-flex items-center justify-center rounded-full bg-field border border-outline-variant text-on-surface-variant hover:text-on-surface transition-colors duration-state-change">
          <Icon name={isDark ? 'light_mode' : 'dark_mode'} />
        </button>
      </div>
    </div>
    <ContextMenu at={zm && { ...zm, items: ZOOMS.map((z) => ({ label: z + '%', check: z === zoom, on: () => setZoom(z) })) }} onClose={() => setZm(null)} />
  </header>;
}
