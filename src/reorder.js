import { useLayoutEffect, useRef, useState } from 'react';
import { useApp } from './App.jsx';

/* Drag shaft columns on the sheet to reorder. DOM-driven ghost, state-driven order. */
export function useReorder() {
  const { state, update } = useApp();
  const [rd, setRd] = useState(null); // { kind, id } while dragging
  const shaftsRef = useRef(state.shafts); shaftsRef.current = state.shafts;
  const flip = useRef(null);

  useLayoutEffect(() => { if (flip.current) { playCols(flip.current); flip.current = null; } }, [state.shafts]);

  function start(e, kind, id) {
    e.preventDefault();
    const snap = shaftsRef.current.map((s) => s.id);
    let pt = { x: e.clientX, y: e.clientY }, last = 0, ghost = null, gOff = { x: 0, y: 0 };
    setRd({ kind, id });
    const made = makeColGhost(e, id);
    if (made) { ghost = made.el; gOff = made.off; document.body.style.cursor = 'grabbing'; }

    const reorder = (overId, after) => update((d) => {
      const a = d.shafts.findIndex((s) => s.id === id); if (a < 0 || id === overId) return;
      const s = d.shafts.splice(a, 1)[0], b = d.shafts.findIndex((x) => x.id === overId);
      d.shafts.splice(b < 0 ? a : after ? b + 1 : b, 0, s);
    });
    function upd() {
      let over = null;
      {
        const fh = document.querySelector('.sheet th.hd.r1.lf'), x = Math.max(pt.x, fh ? fh.getBoundingClientRect().right + 1 : 0);
        const ths = [...document.querySelectorAll('.sheet th[data-sid]')];
        for (const th of ths) { const rc = th.getBoundingClientRect(); if (x >= rc.left && x < rc.right) { over = th.getAttribute('data-sid'); break; } }
        if (!over && ths.length && x >= ths[ths.length - 1].getBoundingClientRect().right) over = ths[ths.length - 1].getAttribute('data-sid');
      }
      if (!over || over === id || Date.now() - last < 220) return;
      const list = shaftsRef.current, a = list.findIndex((s) => s.id === id), b = list.findIndex((s) => s.id === over);
      if (a < 0 || b < 0) return;
      flip.current = colLefts();
      reorder(over, a < b); last = Date.now();
    }
    function tick() {
      {
        const sc = document.querySelector('.scroller');
        if (sc) { const rc = sc.getBoundingClientRect(); if (pt.x > rc.right - 40) sc.scrollLeft += 16; else if (pt.x < rc.left + 120 && pt.x > rc.left - 40) sc.scrollLeft -= 16; }
      }
      upd();
    }
    const move = (ev) => { pt = { x: ev.clientX, y: ev.clientY }; if (ghost) { ghost.style.left = (pt.x - gOff.x) + 'px'; ghost.style.top = (pt.y - gOff.y) + 'px'; } upd(); };
    const timer = setInterval(tick, 40);
    const end = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      clearInterval(timer); document.body.style.cursor = '';
      if (ev && ev.type === 'pointercancel') update((d) => { d.shafts.sort((p, q) => snap.indexOf(p.id) - snap.indexOf(q.id)); });
      if (!ghost) { setRd(null); return; }
      const g = ghost;
      requestAnimationFrame(() => {
        const og = document.querySelector('.sheet th[data-sid="' + id + '"]');
        if (og) { const r = og.getBoundingClientRect(); g.style.transition = 'left .16s ease, top .16s ease, transform .16s ease, box-shadow .16s ease'; g.style.left = r.left + 'px'; g.style.top = r.top + 'px'; g.style.transform = 'none'; g.style.boxShadow = 'none'; }
        setTimeout(() => { g.remove(); setRd(null); }, 180);
      });
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  return [rd, start];
}

function lift(el) { void el.offsetWidth; el.style.transform = 'rotate(2deg) scale(1.02)'; el.style.boxShadow = 'var(--shadow)'; }
function copyInputs(src, dst) { const a = src.querySelectorAll('input'), b = dst.querySelectorAll('input'); for (let i = 0; i < a.length; i++) b[i].value = a[i].value; }

function makeColGhost(e, id) {
  const th = document.querySelector('.sheet th[data-sid="' + id + '"]'), sc = document.querySelector('.scroller'); if (!th || !sc) return null;
  const sr = sc.getBoundingClientRect(), r0 = th.getBoundingClientRect();
  const tbl = document.createElement('table'); tbl.className = 'sheet';
  tbl.style.cssText = 'border-collapse:separate;border-spacing:0;table-layout:fixed;width:' + r0.width + 'px;';
  const tb = document.createElement('tbody'); tb.className = 'font-mono text-mono-sm tabular-nums'; tbl.appendChild(tb); let started = false;
  document.querySelectorAll('.sheet tr').forEach((tr) => {
    const mine = [...tr.children].filter((c) => c.getAttribute('data-col') === id || c.getAttribute('data-sid') === id);
    if (!started && !mine.length) return; started = true;
    const row = document.createElement('tr'); tb.appendChild(row);
    mine.forEach((cell) => {
      const c = cell.cloneNode(true); copyInputs(cell, c);
      c.removeAttribute('data-col'); c.removeAttribute('data-sid'); c.style.transform = ''; c.style.transition = '';
      c.classList.remove('dcol', 'dr-src');
      c.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      c.querySelectorAll('.fh').forEach((n) => n.remove());
      if (!(+c.getAttribute('colspan') > 1)) c.style.width = cell.getBoundingClientRect().width + 'px';
      row.appendChild(c);
    });
  });
  const w = document.createElement('div');
  w.style.cssText = 'position:fixed;left:' + r0.left + 'px;top:' + r0.top + 'px;width:' + r0.width + 'px;max-height:' + sr.height + 'px;overflow:hidden;margin:0;z-index:90;pointer-events:none;background:rgb(var(--c-card));border:1px solid rgb(var(--c-accent));border-radius:4px;box-shadow:none;transform:none;transition:transform .15s ease,box-shadow .15s ease;';
  w.appendChild(tbl); document.body.appendChild(w); lift(w);
  return { el: w, off: { x: e.clientX - r0.left, y: e.clientY - r0.top } };
}

function colLefts() { const o = {}; document.querySelectorAll('.sheet th[data-sid]').forEach((t) => { o[t.getAttribute('data-sid')] = t.getBoundingClientRect().left; }); return o; }
function playCols(before) {
  const now = colLefts();
  Object.keys(now).forEach((id) => {
    const dx = (before[id] === undefined ? now[id] : before[id]) - now[id];
    if (Math.abs(dx) < 1) return;
    const els = [...document.querySelectorAll('.sheet [data-col="' + id + '"], .sheet th[data-sid="' + id + '"]')];
    els.forEach((el) => { el.style.transition = 'none'; el.style.transform = 'translateX(' + dx + 'px)'; });
    void document.body.offsetWidth;
    els.forEach((el) => { el.style.transition = 'transform .2s cubic-bezier(.2,.7,.3,1)'; el.style.transform = ''; });
    setTimeout(() => els.forEach((el) => { el.style.transition = ''; }), 230);
  });
}
