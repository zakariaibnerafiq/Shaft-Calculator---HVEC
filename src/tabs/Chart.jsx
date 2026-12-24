import { useState, Fragment } from 'react';
import { useApp } from '../App.jsx';
import { CommitInput, Card, Icon, FIELD, BTN } from '../ui.jsx';
import { parseHeights } from '../lib/sizing.js';
import { defaultChart, numOrNull, ROUND_FLEX, ROUND_METAL } from '../lib/core.js';

/* write one chart cell on a draft; trailing empty rows are trimmed */
function chartCell(g, c, i, v) {
  while (g.rows.length <= i) g.rows.push([null, null]);
  g.rows[i][c] = v;
  while (g.rows.length && g.rows[g.rows.length - 1].every((x) => x === null)) g.rows.pop();
}

export default function Chart({ hidden }) {
  const { state, update, say } = useApp();
  const st = state.settings, chart = st.chart;
  const [newH, setNewH] = useState('');
  const allowed = parseHeights(st.heights, [6, 8]);
  const nRows = Math.max(20, Math.max(0, ...chart.map((g) => g.rows.length)) + 2);

  function addHeight() {
    const h = parseFloat(newH);
    if (!(h > 0)) { say('Enter a height in inches'); return; }
    if (chart.some((g) => g.h === h)) { say(h + '" is already in the chart'); return; }
    update((d) => { d.settings.chart.push({ h, rows: [] }); d.settings.chart.sort((a, b) => a.h - b.h); });
    setNewH('');
  }
  function setChartH(gi, raw) {
    const h = parseFloat(raw);
    if (!(h > 0) || chart.some((x, k) => k !== gi && x.h === h)) { say('Enter a height not already in the chart'); return false; }
    update((d) => { d.settings.chart[gi].h = h; d.settings.chart.sort((a, b) => a.h - b.h); });
  }
  function onCell(gi, c, i, raw) {
    const v = numOrNull(raw);
    if (v === undefined) { say('Chart cells take numbers of 0 or more'); return false; }
    update((d) => chartCell(d.settings.chart[gi], c, i, v));
  }
  function key(e, gi, c, i) {
    const dir = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return; e.preventDefault();
    document.querySelector('[data-x="' + gi + '-' + c + '-' + (i + dir) + '"]')?.focus();
  }
  function paste(e, gi, c, i) {
    const txt = (e.clipboardData || window.clipboardData).getData('text');
    if (!/[\n\t]/.test(txt.trim())) return;
    e.preventDefault();
    const lines = txt.replace(/\r/g, '').split('\n'); if (lines[lines.length - 1] === '') lines.pop();
    let bad = 0;
    update((d) => {
      lines.forEach((ln, k) => ln.split('\t').forEach((cell, j) => {
        const col = gi * 2 + c + j, g = d.settings.chart[col >> 1]; if (!g) return;
        const v = numOrNull(cell); if (v === undefined) { bad++; return; }
        chartCell(g, col & 1, i + k, v);
      }));
    });
    say('Pasted ' + lines.length + ' rows' + (bad ? ', skipped ' + bad + ' cells that were not numbers' : ''));
  }
  const val = (g, i, c) => (g.rows[i] && g.rows[i][c] !== null ? g.rows[i][c] : '');

  const CELL = 'w-full bg-transparent border-0 p-0 font-mono text-mono-sm tabular-nums text-on-surface outline-none focus:bg-selection-tint focus:outline focus:outline-2 focus:outline-accent focus:-outline-offset-2';
  return <div hidden={hidden} className="flex-1 min-h-0 overflow-y-auto">
    <main className="p-gutter-md xl:p-gutter-xl max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 xl:grid-cols-4 gap-gutter-md xl:gap-gutter-xl items-start">
      {/* left: editable sizing chart */}
      <section className="lg:col-span-8 xl:col-span-3 min-w-0 bg-card border border-outline-variant rounded-md overflow-hidden">
        <header className="px-gutter-md xl:px-gutter-lg py-gutter-sm xl:py-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-xs">
          <div className="flex items-center gap-gutter-sm"><span className="w-2 h-2 rounded-full bg-accent"></span><h1 className="font-headline text-headline-md">Duct sizing chart</h1></div>
          <span className="font-body text-body-sm text-on-surface-variant">Underlined heights are allowed in Settings · paste a block from Excel</span>
        </header>
        <div className="overflow-x-auto">
          <table className="border-collapse font-mono text-mono-sm tabular-nums text-right table-fixed" style={{ width: Math.max(36 + chart.length * 136, 0), minWidth: '100%' }}>
            <colgroup><col style={{ width: 36 }} />{chart.map((g) => <Fragment key={g.h}><col style={{ width: 68 }} /><col style={{ width: 68 }} /></Fragment>)}</colgroup>
            <thead className="bg-sub border-b border-outline-variant">
              <tr className="border-b border-outline-variant">
                <th rowSpan={2} className="px-gutter-xs py-1 border-r border-outline-variant text-center text-on-surface-variant font-normal">#</th>
                {chart.map((g, gi) => { const ok = allowed.includes(g.h); return <th key={g.h} colSpan={2}
                  className={'px-gutter-sm py-1.5 border-r border-outline-variant text-center ' + (ok ? 'border-b-2 border-b-accent bg-selection-tint text-primary' : '')}>
                  <div className="inline-flex items-center gap-gutter-xs">
                    <CommitInput type="number" step="0.5" value={g.h} onCommit={(v) => setChartH(gi, v)} aria-label={'Duct height ' + g.h}
                      className="w-10 bg-transparent border border-transparent hover:border-outline-variant focus:border-accent focus:outline-none rounded-xs text-right font-semibold" />
                    <span className="font-semibold -ml-1">"</span>
                    <button type="button" onClick={() => update((d) => { d.settings.chart.splice(gi, 1); })} aria-label={'Remove height ' + g.h} className={(ok ? '' : 'text-on-surface-variant ') + 'hover:text-error'}>×</button>
                  </div>
                </th>; })}
              </tr>
              <tr className="text-on-surface-variant font-label">
                {chart.map((g) => <Fragment key={g.h}><th className="px-gutter-sm py-1 border-r border-outline-variant font-medium">CFM</th><th className="px-gutter-sm py-1 border-r border-outline-variant text-center font-medium">WIDTH</th></Fragment>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {Array.from({ length: nRows }, (_, i) => <tr key={i}>
                <td className="bg-sub border-r border-outline-variant text-center py-1 text-on-surface-variant">{i + 1}</td>
                {chart.map((g, gi) => <Fragment key={g.h}>
                  {[0, 1].map((c) => <td key={c} className="px-gutter-sm py-1 border-r border-outline-variant">
                    <CommitInput className={CELL + (c ? ' text-center' : ' text-right')} inputMode="decimal" data-x={gi + '-' + c + '-' + i} value={val(g, i, c)}
                      onCommit={(v) => onCell(gi, c, i, v)} onKeyDown={(e) => key(e, gi, c, i)} onPaste={(e) => paste(e, gi, c, i)}
                      aria-label={g.h + ' inch row ' + (i + 1) + (c ? ' width' : ' CFM')} />
                  </td>)}
                </Fragment>)}
              </tr>)}
            </tbody>
          </table>
        </div>
      </section>

      {/* right: reference and action cards */}
      <div className="lg:col-span-4 xl:col-span-1 min-w-0 flex flex-col gap-gutter-md xl:gap-gutter-lg">
        <Card title="Duct heights">
          <div className="flex gap-gutter-xs">
            <input type="number" step="0.5" placeholder="e.g. 14" value={newH} onChange={(e) => setNewH(e.target.value)} aria-label="New duct height in inches"
              onKeyDown={(e) => { if (e.key === 'Enter') addHeight(); }} className={'flex-1 min-w-0 ' + FIELD} />
            <button type="button" onClick={addHeight} className="shrink-0 px-gutter-md py-gutter-xs rounded-sm bg-btn-primary hover:bg-accent text-white font-label text-label-sm transition-colors duration-state-change">Add</button>
          </div>
          <button type="button" className={BTN + ' w-full bg-sub'} onClick={() => { update((d) => { d.settings.chart = defaultChart(); }); say('Chart reset to the field chart'); }}>Reset to field chart</button>
        </Card>
        <Card title="How the chart is used" gap="gap-gutter-sm">
          <p className="font-body text-body-sm text-on-surface-variant leading-relaxed">One column pair per duct height: the design CFM and the width that carries it. For each allowed height, the first row at or above the airflow is a candidate. Click a cell and type, or paste a block from Excel.</p>
        </Card>
        <Card title="Round duct estimate">
          <div className="grid grid-cols-2 gap-gutter-sm font-mono text-mono-sm tabular-nums">
            <RoundTable title="Flexible duct" tip="0.05 in.wg/100ft" rows={ROUND_FLEX} />
            <RoundTable title="Round metal" tip="0.06 in.wg/100ft" rows={ROUND_METAL} />
          </div>
        </Card>
        {st.mode !== 'chart' && <div className="p-gutter-md rounded-md bg-selection-tint border border-accent/40 flex items-start gap-gutter-sm">
          <Icon name="info" size={18} className="text-primary" />
          <p className="font-body text-body-sm text-on-surface">When sizing is set to <strong>Calculator</strong>, this chart is bypassed in favour of equal-friction calculations.</p>
        </div>}
      </div>
    </main>
  </div>;
}

function RoundTable({ title, tip, rows }) {
  return <div title={tip}>
    <span className="block font-label text-on-surface-variant mb-1">{title}</span>
    <table className="w-full border border-outline-variant border-collapse"><tbody>
      {rows.map((r) => <tr key={r[0]} className="border-b border-outline-variant last:border-b-0"><td className="px-gutter-xs py-0.5">{r[0]}"</td><td className="px-gutter-xs py-0.5 text-right">{r[1]}</td></tr>)}
    </tbody></table>
  </div>;
}
