export const FLOOR_MAX = 300;
const MAX = FLOOR_MAX;

/* Labels described by the builder, in top-to-bottom order. Returns { labels, err }. */
export function buildLabels(b) {
  let out = [];
  if (b.kind === 'num') {
    const a = Math.round(+b.from), z = Math.round(+b.to);
    if (b.from === '' || b.to === '' || !isFinite(a) || !isFinite(z)) return { labels: [], err: 'Enter both floor numbers.' };
    if (Math.abs(a - z) + 1 > MAX) return { labels: [], err: 'At most ' + MAX + ' floors at a time.' };
    for (let f = a, st = a >= z ? -1 : 1; st < 0 ? f >= z : f <= z; f += st) out.push(String(f));
  } else if (b.kind === 'pre') {
    const n = Math.round(+b.count), s = Math.round(+b.start);
    if (!(n > 0) || b.start === '' || !isFinite(s)) return { labels: [], err: 'Enter a start number and how many.' };
    if (n > MAX) return { labels: [], err: 'At most ' + MAX + ' floors at a time.' };
    for (let i = 0; i < n; i++) out.push(String(b.prefix || '').toUpperCase() + (s + i));
  } else {
    out = String(b.list || '').split(/\r?\n|,/).map((t) => t.trim().toUpperCase()).filter(Boolean);
    if (!out.length) return { labels: [], err: 'Type or paste floor names, one per line.' };
    if (out.length > MAX) return { labels: [], err: 'At most ' + MAX + ' floors at a time.' };
  }
  return { labels: b.reverse ? out.reverse() : out, err: '' };
}

