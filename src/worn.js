// Worn print: every border on the site has small nicks and chips, like the letters. A page only has to load this part once;
// it finds all borders by itself and keeps them right when something changes size, colour or state. Nothing in the CSS has to change.
export function wornPrint() {
  const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // one line of length L and thickness b: closed shapes in [along, across]
  const line = (L, b, r) => {
    const amp = b < 1.6 ? 0.18 : 0.3, E = [[], []]; let s = 0, next = [8 + r() * 30, 8 + r() * 30];
    while (s < L) { E.forEach((e, i) => { const y = (t) => (i ? b - t : t); e.push([s, y((r() - 0.35) * amp)]); if (s > next[i]) { const d = Math.min(b * 0.5, 0.5 + r() * 1.1), w = 1.2 + r() * 3.2; if (s + w + 0.7 < L) e.push([s + 0.4, y(d)], [s + w, y(d * (0.5 + r() * 0.5))], [s + w + 0.7, y(0)]); next[i] = s + 20 + r() * 90; } }); s += 5 + r() * 9; }
    E[0].push([L, 0]); E[1].push([L, b]); const out = [[...E[0].sort((p, q) => p[0] - q[0]), ...E[1].sort((p, q) => q[0] - p[0])]];
    if (b > 4) for (let x = r() * 40; x < L - 6; x += 26 + r() * 70) { const y = 1.4 + r() * (b - 3), w = 1 + r() * 3.4; out.push([[x, y], [x + w * 0.5, y + 0.9], [x + w, y + 0.2], [x + w * 0.6, y - 0.6]]); } // chips inside a heavy line
    return out;
  };
  // dashes that are not all as long, with ragged ends
  const dashes = (L, b, r) => { const n = Math.max(1, Math.round(L / (b * 2.6 + 4.5))), step = L / n, out = []; for (let i = 0; i < n; i++) { const a = i * step + (i ? step * 0.2 + r() * 0.8 : 0), z = (i + 1) * step - (i < n - 1 ? step * 0.2 + r() * 0.8 : 0); out.push([[a, r() * 0.3], [z, r() * 0.3], [z - r() * 0.9, b * 0.5], [z - r() * 0.5, b], [a + r() * 0.7, b - r() * 0.3], [a + r() * 0.9, b * 0.5]]); } return out; };
  const stroke = (L, b, kind, r) => (kind === 'dashed' ? dashes(L, b, r) : kind === 'double' && b >= 3 ? [...line(L, b / 3, r), ...line(L, b / 3, r).map((l) => l.map(([s, t]) => [s, t + (b * 2) / 3]))] : line(L, b, r));
  const n = (x) => +x.toFixed(1), O = 1, SIDE = ['Top', 'Right', 'Bottom', 'Left'], made = new Map();
  const uri = (w, h, d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w + 2 * O}" height="${h + 2 * O}">${d}</svg>`)}")`, shape = (P, c) => `<path fill="${c}" fill-rule="evenodd" d="${P.map((l) => 'M' + l.map((p) => p.map(n).join(' ')).join('L') + 'Z').join('')}"/>`;
  const box = (w, h, b, c, k, seed) => {
    const r = seeded(seed), g = [(s, t) => [O + s, O + t], (s, t) => [O + w - t, O + s], (s, t) => [O + s, O + h - t], (s, t) => [O + t, O + s]];
    const d = b.map((x, i) => (x ? shape(stroke(i % 2 ? h : w, x, k[i], r).map((l) => l.map(([s, t]) => g[i](s, t))), c[i]) : '')).join('');
    const cut = (x, other, all) => (x ? Math.min(Math.ceil(O + x + 2), other ? Math.floor(all / 2 + O) : all + 2 * O) : 0), q = [cut(b[0], b[2], h), cut(b[1], b[3], w), cut(b[2], b[0], h), cut(b[3], b[1], w)];
    return `${uri(w, h, d)} ${q.join(' ')} / ${q.map((x) => x + 'px').join(' ')} / ${O}px stretch`;
  };
  // round: the whole ring is one picture, cut in four
  const ring = (w, h, b, c, kind, seed) => {
    const r = seeded(seed), L = Math.PI * (w + h - 2 * b) / 2, P = stroke(L, b, kind, r).map((l) => { const m = []; l.forEach((p, i) => { const q = l[(i + 1) % l.length], k = Math.max(1, Math.ceil(Math.abs(q[0] - p[0]) / 3)); for (let j = 0; j < k; j++) m.push([p[0] + ((q[0] - p[0]) * j) / k, p[1] + ((q[1] - p[1]) * j) / k]); }); return m.map(([s, t]) => { const a = (s / L) * 2 * Math.PI; return [O + w / 2 + Math.cos(a) * (w / 2 - t), O + h / 2 + Math.sin(a) * (h / 2 - t)]; }); });
    const x = w / 2 + O, y = h / 2 + O; return `${uri(w, h, shape(P, c))} ${y} ${x} / ${y}px ${x}px / ${O}px stretch`;
  };
  // what a border should look like, or '' when there is none
  const look = (s, w, h, seed) => {
    const k = SIDE.map((x) => s['border' + x + 'Style']), c = SIDE.map((x) => s['border' + x + 'Color']), b = SIDE.map((x, i) => (/solid|dashed|double/.test(k[i]) && !/^rgba\(.*, 0\)$|^transparent$/.test(c[i]) ? parseFloat(s['border' + x + 'Width']) : 0)); if (!b.some(Boolean)) return null;
    if (w < 6 && h < 6) return ''; const R = parseFloat(s.borderTopLeftRadius) || 0, round = R && (/%/.test(s.borderTopLeftRadius) ? R >= 45 : R * 2 >= Math.min(w, h) - 1); if (R && !round) return ''; if (round && !b.every((x) => x === b[0])) return '';
    const key = [w, h, b, c, k, !!round, seed].join('|'); if (!made.has(key)) { if (made.size > 6000) made.clear(); made.set(key, round ? ring(w, h, b[0], c[0], k[0], seed) : box(w, h, b, c, k, seed)); } return made.get(key);
  };
  let count = 0; const sheet = document.head.appendChild(document.createElement('style')), pseudo = new Map(); let late = 0;
  const one = (e) => {
    if (e.nodeType !== 1 || e.namespaceURI !== 'http://www.w3.org/1999/xhtml' || !e.isConnected) return; if (e.closest('[data-own-border]')) return;
    const s = getComputedStyle(e); if (s.borderCollapse === 'collapse' && /^t/i.test(e.tagName)) return; e.__seed = e.__seed || ++count * 7919;
    if (!e.__worn && s.borderImageSource !== 'none') return; // it has a drawn edge of its own, such as a hide
    const v = look(s, e.offsetWidth, e.offsetHeight, e.__seed); if (v === null && !e.__worn) return; if (!e.__eyed) { e.__eyed = 1; size.observe(e); }
    if ((v || '') === (e.__worn || '') && (!v || e.style.borderImageSource)) return; e.__worn = v || '';
    if (v) e.style.borderImage = v; else e.style.removeProperty('border-image'); if (v && !/dashed/.test(s.borderTopStyle) && s.backgroundClip === 'border-box') { e.style.backgroundClip = 'padding-box'; e.__clip = 1; } else if (!v && e.__clip) { e.style.backgroundClip = ''; e.__clip = 0; }
  };
  // borders on ::before and ::after cannot be set on the element: they get a rule of their own
  let sel = [], seen = 0;
  const rules = () => { if (document.styleSheets.length === seen) return; seen = document.styleSheets.length; const S = new Set(), walk = (l) => { for (const r of l) { if (r.cssRules && r.cssRules.length) walk(r.cssRules); if (r.selectorText && /::?(before|after)/.test(r.selectorText) && /border/.test(r.cssText)) r.selectorText.split(',').forEach((x) => { const m = /^(.*?)::?(before|after)/.exec(x.trim()); if (m) S.add((m[1] || '*') + '§' + m[2]); }); } }; for (const f of document.styleSheets) { if (f.ownerNode === sheet) continue; try { walk(f.cssRules); } catch (e) { /* a sheet of another site: only fonts */ } } sel = [...S].map((x) => x.split('§')); };
  const extras = () => { rules(); let ch = false; const live = new Set(); sel.forEach(([q, side]) => { let l = []; try { l = document.querySelectorAll(q); } catch (e) { return; } l.forEach((e) => { if (e.closest('[data-own-border]')) return; const s = getComputedStyle(e, '::' + side); if (s.content === 'none') return; const add = (a, b) => parseFloat(s[a]) + parseFloat(s[b]) || 0, bb = s.boxSizing === 'border-box', w = Math.round(parseFloat(s.width) + (bb ? 0 : add('paddingLeft', 'paddingRight') + add('borderLeftWidth', 'borderRightWidth'))), h = Math.round(parseFloat(s.height) + (bb ? 0 : add('paddingTop', 'paddingBottom') + add('borderTopWidth', 'borderBottomWidth'))); if (!w && !h) return; e.__seed = e.__seed || ++count * 7919; const v = look(s, w, h, e.__seed + 3); if (!v) return; const id = String(e.__seed); if (e.dataset.worn !== id) e.dataset.worn = id; const k = `[data-worn="${id}"]::${side}`; live.add(k); if (pseudo.get(k) !== v) { pseudo.set(k, v); ch = true; } }); }); for (const k of [...pseudo.keys()]) if (!live.has(k)) { pseudo.delete(k); ch = true; } if (ch) sheet.textContent = [...pseudo].map(([k, v]) => `${k}{border-image:${v}!important;background-clip:padding-box!important}`).join('\n'); };
  // only what changed is looked at again, once per picture
  let deep = new Set(), flat = new Set(), raf = 0; const run = () => { raf = 0; const D = deep, F = flat; deep = new Set(); flat = new Set(); const all = new Set(F); D.forEach((e) => { if (e.isConnected) { all.add(e); e.querySelectorAll('*').forEach((x) => all.add(x)); } }); all.forEach(one); if (D.size) { clearTimeout(late); late = setTimeout(extras, 60); } };
  const ask = (e, d) => { if (!e || e.nodeType !== 1) return; (d ? deep : flat).add(e); if (!raf) raf = requestAnimationFrame(run); };
  const size = new ResizeObserver((l) => l.forEach((x) => ask(x.target)));
  new MutationObserver((l) => l.forEach((m) => { if (m.type === 'childList') { if (m.addedNodes.length) ask(m.target === document.head ? null : m.target, true); if (m.target === document.head) ask(document.body, true); } else if (m.attributeName === 'style') { ask(m.target); if (!m.target.__worn) ask(m.target, m.target.childElementCount < 40); } else ask(m.target.parentElement || m.target, true); })).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'disabled', 'open', 'hidden', 'aria-pressed', 'aria-checked', 'aria-expanded', 'aria-current', 'aria-selected', 'aria-hidden', 'data-now'] });
  const near = (e) => { let x = e.target; if (!x || x.nodeType !== 1) return; const b = x.closest('a,button,label,li,tr,summary'); if (b) ask(b, b.childElementCount < 12); for (let i = 0; x && i < 7; i++, x = x.parentElement) ask(x); };
  ['pointerover', 'pointerout', 'pointerdown', 'pointerup', 'focusin', 'focusout', 'change', 'transitionend'].forEach((t) => document.addEventListener(t, near, true));
  document.addEventListener('change', (e) => ask(e.target.closest('ul,fieldset,form,section,div'), true), true);
  addEventListener('resize', () => ask(document.body, true)); document.fonts.ready.then(() => ask(document.body, true)); ask(document.body, true); setTimeout(() => ask(document.body, true), 1500);
}
