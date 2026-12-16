// Nexus Studio — Video: takes (auditions) and bins (O7 B and F). Alt+T tries the next take (Video keeps every plain and Shift letter for itself; Alt+T is free app-wide).
//   Takes: a clip can hold several takes of the same moment. The "Takes" tab on the clip swaps one for another in place: the clip
//   keeps its place, effects, colour and motion; only the file changes (and its length, if the new take is shorter).
//   Bins: a "Bins" tab in the media pane. Smart bins sort the project's files by kind, length and whether they are used yet;
//   keyword tags typed on a file become bins of their own. Click a file to look at it, double-click to add it to the end.
// Saved, optional: on a clip takes: [mediaId, …] (the current file is always one of them); on a media item tags: [word, …].
import { h } from './ui.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const tc = s => { s = Math.max(0, +s || 0); const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
const tagOk = w => String(w || '').toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 24);

// waits for motion.js to set video.tabs (it assigns, so wrapping it earlier would be lost); gives up waiting after 6 s
const T0 = Date.now(); (function wait() { const ctx = window.nexus; const v = ctx && ctx.video; if (!v || !v.addTab || (typeof v.tabs !== 'function' && Date.now() - T0 < 6000)) return setTimeout(wait, 200); init(ctx, v); })();

function init(ctx, v) {
  const S = () => v.state, media = () => S().media || [], used = () => new Set(S().clips.map(c => c.media).filter(Boolean));
  const pic = m => m && (m.kind === 'image' || m.kind === 'video'), snd = m => m && (m.kind === 'audio' || m.kind === 'song');
  const same = (a, b) => (pic(a) && pic(b)) || (snd(a) && snd(b));

  /* ---------- takes ---------- */
  function takesOf(c) { const t = Array.isArray(c.takes) ? c.takes.filter(id => media().some(m => m.id === id)) : []; if (c.media && !t.includes(c.media)) t.unshift(c.media); return t; }
  function useTake(c, id) { const m = media().find(x => x.id === id), cur = v.mediaOf(c); if (!m || !c || id === c.media || (cur && !same(cur, m))) return false;
    c.takes = takesOf(c); c.media = id; if (m.kind === 'image') { c.kind = 'image'; c.in = 0; } else if (m.kind === 'video' || m.kind === 'audio' || m.kind === 'song') { c.kind = m.kind === 'song' ? 'audio' : m.kind; c.in = cl(c.in || 0, 0, Math.max(0, (m.dur || 0) - .3)); if (m.dur) c.dur = cl(c.dur, .3, (m.dur - c.in) / (c.speed || 1)); }
    v.layout(); v.commit(); return true; }
  function addTake(c, id) { const m = media().find(x => x.id === id), cur = v.mediaOf(c); if (!m || !cur || !same(cur, m)) return false; const t = takesOf(c); if (!t.includes(id)) t.push(id); c.takes = t; v.commit(); return true; }
  function dropTake(c, id) { if (id === c.media) return false; c.takes = takesOf(c).filter(x => x !== id); if (c.takes.length < 2) delete c.takes; v.commit(); return true; }
  const nextTake = c => { const t = takesOf(c); if (t.length < 2) return false; return useTake(c, t[(t.indexOf(c.media) + 1) % t.length]); };
  function takesTab(c) { const cur = v.mediaOf(c), t = takesOf(c), others = media().filter(m => same(m, cur) && !t.includes(m.id));
    return h('div', { class: 'vd-takes' }, h('p', { class: 'hint' }, 'Keep other takes of this moment here and swap between them in place. The clip keeps its place, effects, colour and motion. Press Alt+T (Option+T on a Mac) to try the next take.'),
      h('ol', { class: 'vd-take-list' }, t.map((id, i) => { const m = media().find(x => x.id === id), on = id === c.media;
        return h('li', { class: on ? 'on' : '' }, h('b', null, 'Take ' + (i + 1)), h('span', null, m ? m.name : 'Missing file'), m && m.dur && m.kind !== 'image' ? h('em', null, tc(m.dur)) : null,
          on ? h('span', { class: 'chip' }, 'In use') : h('button', { type: 'button', onclick: () => { useTake(c, id); v.drawProps(); } }, 'Use this take'),
          on ? null : h('button', { type: 'button', 'aria-label': 'Remove take ' + (i + 1) + ' from this clip', title: 'Remove from the takes (the file stays in the project)', onclick: () => { dropTake(c, id); v.drawProps(); } }, '×')); })),
      others.length ? h('label', { class: 'vd-row' }, h('span', null, 'Add a take'), h('select', { 'aria-label': 'Add another file as a take', onchange: e => { if (addTake(c, e.target.value)) v.drawProps(); } }, h('option', { value: '' }, 'Choose a file…'), others.map(m => h('option', { value: m.id }, m.name)))) : h('p', { class: 'hint' }, 'Import more files of the same kind to add them as takes.'),
      t.length > 1 ? h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => { nextTake(c); v.drawProps(); } }, 'Try the next take')) : null); }
  const prev = v.tabs; v.tabs = c => { const out = prev ? (prev(c) || []).slice() : []; const m = c && v.mediaOf(c); if (m && (pic(m) || snd(m))) out.push({ id: 'takes', label: 'Takes' + (takesOf(c).length > 1 ? ' ' + takesOf(c).length : ''), render: takesTab }); return out; };
  addEventListener('keydown', e => { if (document.body.dataset.page !== 'video' || e.code !== 'KeyT' || e.ctrlKey || e.metaKey || !e.altKey || e.shiftKey) return; const tg = e.target; if (tg && tg.closest && tg.closest('input,textarea,select,[contenteditable="true"],[role=slider]')) return; const c = v.sel; if (c && nextTake(c)) { e.preventDefault(); e.stopImmediatePropagation(); v.drawProps(); ctx.toast('Take ' + (takesOf(c).indexOf(c.media) + 1) + ' of ' + takesOf(c).length + '.'); } }, true);

  /* ---------- bins ---------- */
  let bin = 'all', q = '';
  const SMART = [['all', 'Everything', () => true], ['pics', 'Pictures', m => m.kind === 'image'], ['vids', 'Video clips', m => m.kind === 'video'], ['snds', 'Sounds and music', snd],
    ['short', 'Short (under 5 s)', m => m.kind !== 'image' && +m.dur > 0 && +m.dur < 5], ['long', 'Long (30 s or more)', m => +m.dur >= 30], ['unused', 'Not used yet', m => !used().has(m.id)]];
  const tagsAll = () => [...new Set(media().flatMap(m => Array.isArray(m.tags) ? m.tags : []))].sort();
  const test = () => { if (bin.startsWith('#')) { const w = bin.slice(1); return m => Array.isArray(m.tags) && m.tags.includes(w); } const s = SMART.find(x => x[0] === bin); return s ? s[2] : () => true; };
  const redraw = () => v.drawMedia();
  function addTag(m, w) { w = tagOk(w); if (!w) return; m.tags = Array.isArray(m.tags) ? m.tags : []; if (!m.tags.includes(w)) m.tags.push(w); v.commit(); redraw(); }
  function delTag(m, w) { m.tags = (m.tags || []).filter(x => x !== w); if (!m.tags.length) delete m.tags; if (bin === '#' + w && !tagsAll().includes(w)) bin = 'all'; v.commit(); redraw(); }
  function row(m) { const inUse = used().has(m.id);
    const input = h('input', { type: 'text', class: 'vd-tag-in', placeholder: '+ keyword', 'aria-label': 'Add a keyword to ' + m.name, maxlength: '24', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); addTag(m, e.target.value); } e.stopPropagation(); } });
    return h('li', { class: 'vd-bin-row' + (inUse ? ' used' : '') },
      h('button', { type: 'button', class: 'vd-bin-name', title: 'Click to look at it in the Source monitor. Double-click to add it to the end.', onclick: () => v.openSrc && v.openSrc(m), ondblclick: () => { v.place(m); v.commit(); } },
        h('b', null, m.name), h('em', null, (m.kind === 'image' ? 'Picture' : m.kind === 'video' ? 'Video ' + tc(m.dur) : 'Sound ' + tc(m.dur)) + (inUse ? ' · in the edit' : ''))),
      h('span', { class: 'vd-tags' }, (m.tags || []).map(w => h('button', { type: 'button', class: 'chip', title: 'Remove this keyword', 'aria-label': 'Remove keyword ' + w + ' from ' + m.name, onclick: () => delTag(m, w) }, w, ' ×')), input)); }
  function render() { const list = media().filter(test()).filter(m => !q || (m.name || '').toLowerCase().includes(q) || (m.tags || []).some(w => w.includes(q)));
    const bins = SMART.map(([id, label, fn]) => [id, label, media().filter(fn).length]).concat(tagsAll().map(w => ['#' + w, '# ' + w, media().filter(m => (m.tags || []).includes(w)).length]));
    const search = h('input', { type: 'search', placeholder: 'Find a file or keyword', 'aria-label': 'Find a file or keyword', value: q, oninput: e => { q = e.target.value.trim().toLowerCase(); const pos = e.target.selectionStart; redraw(); const s2 = document.querySelector('#video .vd-bin-find'); if (s2) { s2.focus(); try { s2.setSelectionRange(pos, pos); } catch (er) { /* */ } } }, onkeydown: e => e.stopPropagation(), class: 'vd-bin-find' });
    return [h('div', { class: 'vd-bins', role: 'group', 'aria-label': 'Bins' }, bins.map(([id, label, n]) => h('button', { type: 'button', class: 'chip' + (bin === id ? ' on' : ''), 'aria-pressed': String(bin === id), disabled: !n && id !== 'all' && bin !== id, onclick: () => { bin = id; redraw(); } }, label + ' ' + n))),
      search, list.length ? h('ul', { class: 'vd-bin-list' }, list.map(row)) : h('p', { class: 'hint' }, media().length ? 'Nothing in this bin.' : 'Import pictures, videos or sounds in the Media tab first.'),
      h('p', { class: 'hint' }, 'Type a keyword under a file and press Enter. Every keyword becomes a bin.')]; }
  v.addTab({ id: 'bins', label: 'Bins', render });
  if (!document.getElementById('nx-vbins-style')) document.head.append(h('style', { id: 'nx-vbins-style' },
    ':where(.vd-looks button[aria-pressed="true"]){background:var(--ac);color:var(--ac-ink)}:where(.vd-bins){display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}:where(.vd-bins .chip.on){background:var(--ac);color:var(--ac-ink)}:where(.vd-bin-find){width:100%;margin-bottom:8px}' +
    ':where(.vd-bin-list){list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}:where(.vd-bin-row){display:flex;flex-direction:column;gap:4px;padding:6px 8px;border-radius:var(--r2);background:var(--s2)}' +
    ':where(.vd-bin-name){display:flex;justify-content:space-between;gap:8px;background:none;border:0;padding:0;text-align:left;color:var(--tx);min-height:32px}:where(.vd-bin-name em){color:var(--dim);font-style:normal;font-size:var(--t-sm);white-space:nowrap}' +
    ':where(.vd-tags){display:flex;flex-wrap:wrap;gap:4px;align-items:center}:where(.vd-tag-in){flex:1;min-width:90px;font-size:var(--t-sm)}' +
    ':where(.vd-take-list){list-style:none;margin:6px 0;padding:0;display:flex;flex-direction:column;gap:6px}:where(.vd-take-list li){display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 8px;border-radius:var(--r2);background:var(--s2)}:where(.vd-take-list li.on){box-shadow:inset 3px 0 0 var(--ac)}:where(.vd-take-list em){color:var(--dim);font-style:normal}'));

  Object.assign(v, { takes: c => takesOf(c || v.sel), useTake: (id, c) => useTake(c || v.sel, id), addTake: (id, c) => addTake(c || v.sel, id), nextTake: c => nextTake(c || v.sel), tag: (mediaId, w) => { const m = media().find(x => x.id === mediaId); if (m) addTag(m, w); return m ? m.tags || [] : null; }, bins: () => ({ smart: SMART.map(x => x[0]), tags: tagsAll() }) });
}
