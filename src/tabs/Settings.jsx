import { useApp } from '../App.jsx';
import { Num, Switch, Seg, Card, Select, useConfirm, FIELD, BTN, BTN_DANGER } from '../ui.jsx';
import { defaultSettings, emptyProject } from '../lib/core.js';

/* label + short description on the left, control on the right; the full explanation sits in the tooltip */
const Row = ({ label, desc, tip, id, children }) => <div className="flex items-center justify-between gap-gutter-md" title={tip}>
  <div className="min-w-0">
    {id ? <label htmlFor={id} className="block font-label text-label-lg">{label}</label> : <p className="font-label text-label-lg">{label}</p>}
    {desc && <p className="font-body text-body-sm text-on-surface-variant">{desc}</p>}
  </div>
  <div className="flex items-center gap-gutter-sm shrink-0">{children}</div>
</div>;
const NUM = 'shrink-0 text-right ' + FIELD + ' py-1';

export default function Settings({ hidden }) {
  const { state, update, say, saveProject, openFile, replaceProject, setTab } = useApp();
  const st = state.settings;
  const set = (k) => (v) => update((d) => { d.settings[k] = v; });
  const [armedNew, askNew] = useConfirm();
  const [armedClr, askClr] = useConfirm();

  function newProject() {
    if (!askNew('new')) return;
    const p = emptyProject(); p.settings = JSON.parse(JSON.stringify(st));
    replaceProject(p); setTab('sheet'); say('New empty project');
  }
  function clearAll() {
    if (!askClr('clr')) return;
    update((d) => d.shafts.forEach((s) => { s.cfm = {}; s.over = {}; })); say('All CFM cleared');
  }

  return <div hidden={hidden} className="flex-1 min-h-0 overflow-y-auto">
    <main className="p-gutter-md xl:p-gutter-xl max-w-[1440px] w-full mx-auto">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md xl:gap-gutter-lg items-start">
        <div className="flex flex-col gap-gutter-md xl:gap-gutter-lg min-w-0">
          <Card title="Sizing method">
            <Row label="Active engine" desc="Lookup table or equal-friction formula" tip="Chart looks sizes up in your CFM table. Calculator uses equal friction and sizes any airflow.">
              <Seg label="Sizing method" value={st.mode} onChange={set('mode')} options={[{ value: 'chart', label: 'Chart' }, { value: 'calc', label: 'Calculator' }]} />
            </Row>
          </Card>
          <Card title="Duct size rules">
            <Row id="cCF" label="Friction limit" desc="Max in.wg per 100 ft (Calculator)" tip="Calculator mode only. Chart mode sizes straight from the chart and ignores friction. Empty or 0 uses 0.07.">
              <Num id="cCF" className={NUM + ' w-20'} step="0.01" min="0" value={st.chartFriction} onChange={set('chartFriction')} /></Row>
            <Row id="cOv" label="Allowed overshoot (%)" desc="Over the friction limit before a size steps up" tip="Calculator mode: no auto size goes above the limit plus this allowance; a size is kept up to that point, then it steps up. Both modes: the last floors of a shaft may use it (see Size continuity).">
              <Num id="cOv" className={NUM + ' w-20'} step="1" min="0" value={st.overshoot} onChange={set('overshoot')} /></Row>
            <Row id="cH" label="Duct heights" desc="Default allowed heights (in)" tip="Only these heights are used for automatic sizes, e.g. 6, 8, 10, 12. A shaft can set its own list in Properties.">
              <input id="cH" type="text" className={NUM + ' w-28'} value={st.heights} placeholder="6, 8" onChange={(e) => set('heights')(e.target.value)} /></Row>
            <Row id="cW" label="Minimum width" desc="Smallest duct width (in)" tip="Empty or 0 uses 8.">
              <Num id="cW" className={NUM + ' w-20'} min="0" value={st.minW} onChange={set('minW')} /></Row>
            <Row label="Round override sizes up to even inches" desc="Snap custom sizes to 2&quot; steps">
              <Switch label="Round override sizes up to even inches" checked={st.evenUp} onChange={set('evenUp')} /></Row>
          </Card>
        </div>

        <div className="flex flex-col gap-gutter-md xl:gap-gutter-lg min-w-0">
          <Card title="Size continuity">
            <Row id="sAsp" label="Max aspect ratio" desc="Width-to-height warning limit, 0 for none" tip="Sizes aim for 1:1 and this is only the warning limit. Along the airflow neither side ever shrinks. Dotted sizes break a rule, usually because of a manual size.">
              <Num id="sAsp" className={NUM + ' w-20'} step="0.5" min="0" value={st.maxAspect} onChange={set('maxAspect')} /></Row>
            <Row id="sRg" label="Minimum CFM between size changes" desc="Prevent frequent riser transitions" tip="A size is kept until it hits the limit. If it would change before this much CFM has been added since the last change, the new size is picked for the next floors combined, so it lasts at least this much CFM. A shaft can set its own value in Properties.">
              <Num id="sRg" className={NUM + ' w-16'} min="0" step="10" value={st.rangeDefault} disabled={!st.rangeOn} onChange={set('rangeDefault')} />
              <Switch label="Minimum CFM between size changes" checked={st.rangeOn} onChange={set('rangeOn')} /></Row>
            <Row id="sTail" label="Last floors may use the overshoot" desc="Floors at the end of the airflow, 0 for off" tip="When only this many floors are left at the end of the airflow and the previous size still fits them within the limit plus the allowed overshoot, they keep that size instead of getting a new one. Works in Chart mode too.">
              <Num id="sTail" className={NUM + ' w-20'} min="0" step="1" value={st.tailFloors} onChange={set('tailFloors')} /></Row>
          </Card>
          <Card title="Calculator">
            <Row id="cV" label="Max velocity (fpm)" desc="Upper airspeed threshold" tip="Empty or 0 uses 1500.">
              <Num id="cV" className={NUM + ' w-24'} step="50" min="0" value={st.maxVel} onChange={set('maxVel')} /></Row>
            <Row id="cS" label="Width step (in)" desc="Increment for calculated ducts" tip="Picks the smallest rectangular duct whose equivalent round diameter meets the friction limit, within the velocity limit. Imperial units.">
              <Num id="cS" className={NUM + ' w-20'} min="0" value={st.step} onChange={set('step')} /></Row>
          </Card>
        </div>

        <div className="flex flex-col gap-gutter-md xl:gap-gutter-lg min-w-0">
          <Card title="Sheet layout">
            <Row id="sDir" label="Airflow direction" desc="Where the airflow accumulates" tip="Floors and the roof row are set up on the Floors page.">
              <Select id="sDir" mono={false} className="w-40" value={st.dir} onChange={set('dir')} options={[{ value: 'roof', label: 'Roof / exhaust' }, { value: 'cellar', label: 'Bottom / supply' }]} /></Row>
            <Row label="Column letters & row numbers" desc="Show Excel-style grid indices">
              <Switch label="Show Excel column letters and row numbers" checked={st.showRef} onChange={set('showRef')} /></Row>
          </Card>
          <Card title="Excel copy colours" right={<button type="button" className="font-label text-label-sm text-primary hover:underline"
            onClick={() => update((d) => { const x = defaultSettings(); d.settings.floorColor = x.floorColor; d.settings.shaftColors = x.shaftColors; })}>Reset</button>}>
            <Row label="Floor panel colour" desc="Floor and header fill in Excel" tip="Used only by Copy for Excel. The screen follows the app theme.">
              <input type="color" className="w-7 h-7" value={st.floorColor} onChange={(e) => set('floorColor')(e.target.value)} aria-label="Floor and roof panel colour" title={st.floorColor} /></Row>
            <Row label="Alternating shaft colours" desc="Repeat across the copied shafts" tip="Colours repeat in order across the shafts of the copied group. With none, shaft values copy without fill. Hover a swatch to remove it.">
              <div className="flex flex-wrap items-center justify-end gap-gutter-xs">
                {st.shaftColors.map((c, i) => <span key={i} className="relative group inline-flex">
                  <input type="color" className="w-6 h-6" value={c} onChange={(e) => update((d) => { d.settings.shaftColors[i] = e.target.value; })} aria-label={'Shaft colour ' + (i + 1)} title={c} />
                  <button type="button" onClick={() => update((d) => { d.settings.shaftColors.splice(i, 1); })} aria-label={'Remove shaft colour ' + (i + 1)}
                    className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-error text-white text-[10px] leading-none hidden group-hover:flex group-focus-within:flex items-center justify-center">×</button>
                </span>)}
                <button type="button" aria-label="Add swatch" onClick={() => update((d) => { d.settings.shaftColors.push('#FFFFFF'); })}
                  className="w-6 h-6 rounded-sm border border-outline-variant text-on-surface-variant hover:border-accent hover:text-accent flex items-center justify-center">+</button>
              </div></Row>
          </Card>
          <Card title="Saved data">
            <p className="font-body text-body-sm text-on-surface-variant -mt-gutter-xs">Everything saves in this browser automatically. Save project downloads a .json file you can open later.</p>
            <div className="grid grid-cols-2 gap-gutter-sm">
              <button type="button" className={BTN + ' bg-sub'} onClick={saveProject}>Save project</button>
              <button type="button" className={BTN + ' bg-sub'} onClick={openFile}>Open project</button>
              <button type="button" className={BTN_DANGER} onClick={clearAll}>{armedClr ? 'Click again to clear' : 'Clear all CFM'}</button>
              <button type="button" className={BTN_DANGER} onClick={newProject}>{armedNew ? 'Click again to erase' : 'New project'}</button>
            </div>
          </Card>
        </div>
      </div>
    </main>
  </div>;
}
