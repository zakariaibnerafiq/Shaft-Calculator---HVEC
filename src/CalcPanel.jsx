import { useEffect, useMemo, useState } from 'react';
import { useApp } from './App.jsx';
import { analyze, equivD, roundDiaFor, frLimit, checkSizes, nearLimit } from './lib/sizing.js';
import { heightsFor, sizeFor, ROUND_FLEX, ROUND_METAL } from './lib/core.js';
import { Icon, FIELD } from './ui.jsx';

let lastQ = 600; // survives closing the panel
const roundFor = (tbl, q) => { for (const r of tbl) if (q <= r[1]) return r[0] + ' in'; return 'over 20 in'; };

/* Equal-friction rectangular duct: height for (q, dp, w), then the resulting flow properties. */
export function calcDuct(c) {
  const q = +c.q, dp = +c.dp, w = +c.w, none = { raw: '-', loss: '-', de: '-', area: '-', vel: '-', re: '-', f: '-', vp: '-', sug: '' };
  if (!(q > 0 && dp > 0 && w > 0)) return none;
  const need = Math.pow(0.109136 * Math.pow(q, 1.9) / dp, 1 / 5.02); let lo = 0.1, hi = 2000;
  if (equivD(w, hi) < need) return none;
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (equivD(w, mid) < need) lo = mid; else hi = mid; }
  const raw = (lo + hi) / 2, sug = Math.ceil(raw - 1e-6), h = c.h !== '' && +c.h > 0 ? +c.h : sug;
  const de = equivD(w, h), loss = 0.109136 * Math.pow(q, 1.9) / Math.pow(de, 5.02);
  const area = w * h / 144, vel = q / area, dh = 2 * w * h / (w + h) / 12;
  const re = 0.075 * (vel * 60) * dh / 0.0432, rel = 0.00093 / dh; let fr = 0.02;
  for (let k = 0; k < 60; k++) fr = Math.pow(-2 * Math.log10(rel / 3.7 + 2.51 / (re * Math.sqrt(fr))), -2);
  return { raw: raw.toFixed(2), loss: loss.toFixed(3), de: de.toFixed(2) + ' in', area: area.toFixed(3) + ' ft\u00b2', vel: Math.round(vel).toLocaleString('en-US') + ' ft/min', re: Math.round(re).toLocaleString('en-US'), f: (fr * 1.08).toFixed(5), vp: Math.pow(vel / 4005, 2).toFixed(4) + ' in.WC', sug };
}

export default function CalcPanel({ onClose }) {
  const { state, update } = useApp();
  const st = state.settings, c = state.calc;
  const [q, setQ] = useState(lastQ);
  useEffect(() => { lastQ = q; }, [q]);
  useEffect(() => {
    const out = (e) => { if (e.target.closest && (e.target.closest('.calc-panel') || e.target.closest('.calc-btn') || e.target.closest('.menu-pop'))) return; onClose(); };
    document.addEventListener('pointerdown', out, true);
    return () => document.removeEventListener('pointerdown', out, true);
  }, [onClose]);

  const Q = +q || 0, hs = heightsFor(null, st);
  const checkRows = useMemo(() => (Q > 0 ? checkSizes(Q, st, hs) : []), [Q, st]); // eslint-disable-line
  const nearRows = useMemo(() => {
    if (!(Q > 0)) return [];
    const shown = []; checkRows.forEach((r) => { shown.push(r.chart.size); if (r.calc) shown.push(r.calc.size); });
    return nearLimit(Q, st, hs, shown);
  }, [Q, st, checkRows]); // eslint-disable-line
  const active = sizeFor(Q, null, st.mode, st), aa = analyze(Q, active);
  const out = useMemo(() => calcDuct(c), [c]);
  /* changing q, dp or w drops a manual height back to the suggestion */
  const setC = (k, v) => update((d) => { d.calc[k] = v; if (k !== 'h') d.calc.h = ''; });
  const numIn = (k) => ({ type: 'number', step: 'any', inputMode: 'decimal', className: FIELD, value: c[k] ?? '', onChange: (e) => setC(k, e.target.value === '' ? '' : +e.target.value) });
  const TH = 'px-gutter-sm py-1 font-label font-medium text-on-surface-variant';
  const TBL = 'w-full border border-outline-variant border-collapse font-mono text-mono-sm tabular-nums';
  const Box = ({ label, children }) => <div className="p-gutter-sm rounded-sm bg-sub border border-outline-variant min-w-0"><span className="block font-label text-on-surface-variant">{label}</span><span className="font-semibold">{children}</span></div>;
  const Lab = ({ id, label, children, primary }) => <label htmlFor={id} className="flex flex-col gap-gutter-xs"><span className={'font-label text-label-sm ' + (primary ? 'text-primary' : 'text-on-surface-variant')}>{label}</span>{children}</label>;
  const KV = ({ k, v }) => <div className="flex justify-between gap-gutter-sm"><span className="text-on-surface-variant">{k}</span><span className="text-right">{v}</span></div>;

  return <section role="dialog" aria-label="Duct size calculator"
    className="calc-panel fixed bottom-12 right-4 z-40 w-[900px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-150px)] overflow-y-auto bg-card border border-outline-variant rounded-md shadow-whisper">
    <header className="sticky top-0 z-10 flex items-center justify-between px-gutter-lg py-gutter-sm border-b border-outline-variant bg-sub">
      <div className="flex items-center gap-gutter-sm"><span className="w-2 h-2 rounded-full bg-accent"></span><h2 className="font-headline text-title-sm">Duct size calculator</h2></div>
      <button type="button" onClick={onClose} aria-label="Close calculator" className="p-1 rounded-sm text-on-surface-variant hover:bg-surface-container"><Icon name="close" size={18} /></button>
    </header>
    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-outline-variant">
      {/* left: check a duct */}
      <div className="p-gutter-lg flex flex-col gap-gutter-md min-w-0">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h3 className="font-headline text-title-sm">Check a duct</h3>
          <label className="inline-flex items-center gap-gutter-xs"><span className="font-label text-label-sm text-on-surface-variant">Airflow (CFM)</span>
            <input id="chkQ" type="number" min="0" value={q} onChange={(e) => setQ(e.target.value)} className={'w-24 text-right ' + FIELD} /></label>
        </div>
        {checkRows.length ? <table className={TBL}>
          <thead className="bg-sub border-b border-outline-variant"><tr><th className={TH + ' text-left'}>Method</th><th className={TH + ' text-center'}>Size</th><th className={TH + ' text-right'}>Friction</th></tr></thead>
          <tbody>{checkRows.map((r) => [
            <tr key={r.h + 'c'} className="border-b border-outline-variant"><td className="px-gutter-sm py-1">Chart size</td><td className="px-gutter-sm py-1 text-center font-semibold">{r.chart.size}</td><td className={'px-gutter-sm py-1 text-right ' + (r.chart.bad ? 'text-error font-semibold' : '')}>{r.chart.fr}</td></tr>,
            r.calc && <tr key={r.h + 'k'} className="border-b border-outline-variant"><td className="px-gutter-sm py-1">Calculator size</td><td className="px-gutter-sm py-1 text-center font-semibold text-primary">{r.calc.size}</td><td className={'px-gutter-sm py-1 text-right ' + (r.calc.bad ? 'text-error font-semibold' : '')}>{r.calc.fr}</td></tr>,
          ])}</tbody>
        </table> : <p className="font-body text-body-sm text-on-surface-variant">{Q > 0 ? 'The chart has no size for this airflow.' : 'Enter an airflow above 0.'}</p>}
        {nearRows.length > 0 && <div>
          <span className="block font-label text-label-sm text-on-surface-variant mb-gutter-xs">More sizes close to the friction limit</span>
          <table className={TBL}><tbody>{nearRows.map((r) => { const a = analyze(Q, r.size); return <tr key={r.size} className="border-b border-outline-variant last:border-b-0" title={'Aspect ' + r.ratio + (r.over ? ', within the overshoot' : ', within the limit')}>
            <td className={'px-gutter-sm py-1 font-semibold ' + (r.over ? 'text-primary' : '')}>{r.size}</td><td className="px-gutter-sm py-1 text-right">{r.fr} in.wg</td><td className="px-gutter-sm py-1 text-right">{a ? Math.round(a.vel).toLocaleString('en-US') + ' fpm' : ''}</td></tr>; })}</tbody></table>
        </div>}
        <div className="grid grid-cols-2 gap-gutter-sm font-mono text-mono-sm">
          <Box label="Required round">{roundDiaFor(Math.max(Q, 1), frLimit(st)).toFixed(1)} in</Box>
          <Box label="Active velocity / fric">{aa ? active + ' · ' + Math.round(aa.vel).toLocaleString('en-US') + ' fpm · ' + aa.fr.toFixed(3) : active || '-'}</Box>
          <Box label="Round flex">{roundFor(ROUND_FLEX, Q)}</Box>
          <Box label="Round metal">{roundFor(ROUND_METAL, Q)}</Box>
        </div>
      </div>
      {/* right: equal-friction calculator */}
      <div className="p-gutter-lg flex flex-col gap-gutter-md min-w-0">
        <h3 className="font-headline text-title-sm">Calculator</h3>
        <div className="grid grid-cols-2 gap-gutter-sm">
          <Lab id="cq" label="Flow rate (CFM)"><input id="cq" {...numIn('q')} /></Lab>
          <Lab id="cdp" label="Head loss (in.wg/100ft)"><input id="cdp" {...numIn('dp')} /></Lab>
          <Lab id="cw" label="Width (in)"><input id="cw" {...numIn('w')} /></Lab>
          <Lab id="ch" label="Calculated height (in)" primary>
            <input id="ch" type="number" step="any" inputMode="decimal" value={c.h === '' ? out.sug : c.h}
              onChange={(e) => { const v = parseFloat(e.target.value); setC('h', e.target.value.trim() === '' || !(v > 0) ? '' : v); }}
              title={c.h === '' ? 'Suggested from the three values above. Type to override, clear to go back to the suggestion.' : 'Manual height. Clear the field to use the suggestion.'}
              className={FIELD + ' font-semibold ' + (c.h === '' ? '!bg-selection-tint !border-accent' : '!border-accent')} />
          </Lab>
        </div>
        <div className="p-gutter-md rounded-sm bg-sub border border-outline-variant grid grid-cols-2 gap-x-gutter-lg gap-y-gutter-sm font-mono text-mono-sm tabular-nums">
          <KV k="Raw height" v={out.raw + (out.raw === '-' ? '' : ' in')} />
          <KV k="Actual loss" v={out.loss + (out.loss === '-' ? '' : ' in.wg')} />
          <KV k="Eq. diameter" v={out.de} />
          <KV k="Flow area" v={out.area} />
          <KV k="Velocity" v={out.vel} />
          <KV k="Reynolds No." v={out.re} />
          <KV k="Friction factor" v={out.f} />
          <KV k="Vel. pressure" v={out.vp} />
        </div>
      </div>
    </div>
  </section>;
}
