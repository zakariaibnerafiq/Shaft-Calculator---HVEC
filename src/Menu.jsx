import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/* items: [{ label, on, kbd, disabled, check, danger, primary }] or '-' for a separator */
function MenuList({ items, pos, onClose, label }) {
  const ref = useRef();
  const [xy, setXy] = useState(pos);
  /* keep the menu on screen */
  useLayoutEffect(() => {
    const r = ref.current.getBoundingClientRect();
    setXy({ x: Math.max(4, Math.min(pos.x, window.innerWidth - r.width - 4)), y: Math.max(4, pos.y + r.height > window.innerHeight - 4 ? pos.y - r.height : pos.y) });
  }, [pos.x, pos.y]);
  useEffect(() => { ref.current.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); }, []);
  function key(e) {
    const btns = [...ref.current.querySelectorAll('button:not(:disabled)')], i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); }
    else if (e.key === 'Tab') onClose();
  }
  return createPortal(<div ref={ref} className="menu-pop fixed z-50 min-w-[208px] max-w-[320px] max-h-[calc(100vh-8px)] overflow-y-auto bg-menu border border-outline-variant rounded shadow-whisper py-1 font-body text-body-sm text-on-surface" role="menu" aria-label={label} style={{ left: xy.x, top: xy.y }} onKeyDown={key} onContextMenu={(e) => e.preventDefault()}>
    {items.filter(Boolean).map((it, i) => it === '-' ? <div key={i} className="my-1 border-t border-outline-variant" role="separator"></div> :
      <button key={i} type="button" role={it.check !== undefined ? 'menuitemcheckbox' : 'menuitem'} aria-checked={it.check} disabled={it.disabled}
        className={'w-full px-gutter-md py-1.5 flex items-center justify-between gap-gutter-md text-left outline-none disabled:opacity-40 disabled:pointer-events-none '
          + (it.danger ? 'text-error hover:bg-error-container focus:bg-error-container' : (it.primary ? 'text-primary font-semibold ' : it.check ? 'text-primary font-semibold bg-selection-tint ' : '') + 'hover:bg-selection-tint focus:bg-selection-tint')}
        onClick={() => { onClose(); it.on && it.on(); }}>
        <span className="truncate">{it.label}</span>{it.kbd && <span className="font-mono text-mono-sm text-on-surface-variant shrink-0">{it.kbd}</span>}
      </button>)}
  </div>, document.body);
}

/* Close on any press outside the menu (and outside `keep`, e.g. the menu bar itself). */
function useOutside(open, close, keep) {
  useEffect(() => {
    if (!open) return;
    const down = (e) => { if (e.target.closest && (e.target.closest('.menu-pop') || (keep && keep.current && keep.current.contains(e.target)))) return; close(); };
    const blur = () => close();
    document.addEventListener('pointerdown', down, true); window.addEventListener('blur', blur); window.addEventListener('resize', blur);
    return () => { document.removeEventListener('pointerdown', down, true); window.removeEventListener('blur', blur); window.removeEventListener('resize', blur); };
  }, [open, close, keep]);
}

/* at: { x, y, items } or null */
export function ContextMenu({ at, onClose }) {
  useOutside(!!at, onClose);
  if (!at) return null;
  return <MenuList items={at.items} pos={at} label="Context menu" onClose={onClose} />;
}
