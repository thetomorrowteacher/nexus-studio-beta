// Nexus Studio — Story Loop: a four-step wheel for building tension, one loop at a time.
//   Stakes        a character to root for, something at risk, and a reason it must happen soon (small is fine if it feels personal)
//   Big question  the question the audience will ask
//   Head fake     what the audience expects (A) versus what actually happens (B)
//   Rehook        the new question opened right after the reveal
// Loops chain: a new loop starts from the last one's Rehook, which becomes its Big question, and keeps the same character at stake.
// The four step names are fixed: the Core Pathways Storybuilding module uses the same words.
// Saved in project.lore.loops = [{ id, name, prev, who, whoText, risk, urgency, question, expect, actual, rehook, ch, beat, chars: [ids] }].
// Story & World draws this as the "Story Loop" view; compile.js adds ctx.storyLoop.md() to the Markdown book.
import { h } from './ui.js';

const uid = () => Math.random().toString(36).slice(2, 9);
const S = v => String(v == null ? '' : v).trim();
export const STEPS = [
  { key: 'stakes', name: 'Stakes', tip: 'A character to root for, something they could lose, and a reason it has to happen soon. It can be small, as long as it feels personal.',
    fields: [['whoText', 'Who do we root for?', 'Mira, who is twelve'], ['risk', 'What could they lose?', 'Her grandmother’s house, the one place that feels like home'], ['urgency', 'Why now? (the clock)', 'She must finish the mission before the house is sold on Friday']] },
  { key: 'question', name: 'Big question', tip: 'The question your audience will ask themselves. Can they…? Will she…? What is…?',
    fields: [['question', 'The question the audience will ask', 'Can Mira find the missing deed before Friday?']] },
  { key: 'fake', name: 'Head fake', tip: 'Let the audience expect one thing (A), then show them something else (B). B should surprise, but still make sense looking back.',
    fields: [['expect', 'A: what the audience expects', 'The deed is in the locked trunk in the attic'], ['actual', 'B: what actually happens', 'The trunk holds only a map of the town, in Mira’s own handwriting']] },
  { key: 'rehook', name: 'Rehook', tip: 'Right after the reveal, open a new question so the audience keeps going. This question starts your next loop.',
    fields: [['rehook', 'The new question opened by the reveal', 'How did Mira draw a map she does not remember making?']] },
];
const NAMES = STEPS.map(s => s.name);   // exactly: Stakes, Big question, Head fake, Rehook

export const filled = (lp, s) => s.fields.some(([k]) => S(lp[k])) || (s.key === 'stakes' && !!lp.who);
export const emptySteps = lp => STEPS.filter(s => !filled(lp, s)).map(s => s.name);
// gentle nudges, never errors: half a head fake, stakes without a person or a clock
export function nudges(lp) { const out = [];
  if (filled(lp, STEPS[0])) { if (!S(lp.whoText) && !lp.who) out.push('Stakes: who are we rooting for?'); if (!S(lp.risk)) out.push('Stakes: what could they lose?'); if (!S(lp.urgency)) out.push('Stakes: a clock makes it urgent. Why must it happen soon?'); }
  if (S(lp.expect) && !S(lp.actual)) out.push('Head fake: you have A. What actually happens (B)?');
  if (!S(lp.expect) && S(lp.actual)) out.push('Head fake: you have B. What did the audience expect (A)?');
  if (S(lp.question) && !/\?\s*$/.test(S(lp.question))) out.push('Big question: try writing it as a question, ending in “?”.');
  return out; }

// chains: every loop without a (living) previous loop starts one; each loop has at most one next
export function chains(loops) { const ids = new Set(loops.map(l => l.id)), roots = loops.filter(l => !l.prev || !ids.has(l.prev)), used = new Set();
  return roots.map(r => { const c = []; let x = r; while (x && !used.has(x.id)) { used.add(x.id); c.push(x); x = loops.find(l => l.prev === x.id && !used.has(l.id)); } return c; }); }

const arc = (cx, cy, r0, r1, a0, a1) => { const p = (r, a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r].map(n => n.toFixed(2)).join(' '), big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r1, a0)} A${r1} ${r1} 0 ${big} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${big} 0 ${p(r0, a0)} Z`; };
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// the wheel: four segments clockwise from the top, a return arrow closing the loop
export function wheelSvg(lp, { size = 300, labels = true, center = '' } = {}) { const c = 50, gap = .05, r1 = 48, r0 = labels ? 27 : 30;
  const seg = STEPS.map((s, i) => { const a0 = -Math.PI / 2 + i * Math.PI / 2 + gap, a1 = a0 + Math.PI / 2 - gap * 2, mid = (a0 + a1) / 2, on = filled(lp, s), tx = c + Math.cos(mid) * (r0 + r1) / 2, ty = c + Math.sin(mid) * (r0 + r1) / 2;
    return `<g class="sl-seg sl-s${i}${on ? ' on' : ' empty'}" data-step="${i}"><path d="${arc(c, c, r0, r1, a0, a1)}"/>${labels ? `<text x="${tx.toFixed(1)}" y="${(ty - (on ? 1.6 : 0)).toFixed(1)}">${esc(s.name)}</text>${on ? `<text class="sl-ok" x="${tx.toFixed(1)}" y="${(ty + 4.4).toFixed(1)}">✓</text>` : `<text class="sl-ok" x="${tx.toFixed(1)}" y="${(ty + 4.4).toFixed(1)}">empty</text>`}` : ''}</g>`; }).join('');
  const ring = `<path class="sl-return" d="M${c + 6} ${c - r0 + 4.5} A${r0 - 4.5} ${r0 - 4.5} 0 1 1 ${c - 1} ${c - r0 + 4.5}" /><path class="sl-return-head" d="M${c - 1} ${c - r0 + 2.3} L${c + 2.2} ${c - r0 + 4.5} L${c - 1} ${c - r0 + 6.7} Z"/>`;
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true" focusable="false">${seg}${labels ? ring : ''}${center ? `<text class="sl-center" x="50" y="52">${esc(center)}</text>` : ''}</svg>`; }

export function loopsMd(L, lead = '') { const loops = (L && L.loops) || []; if (!loops.length) return ''; const E = id => (L.entries || []).find(e => e.id === id);
  let out = lead + '## Story loops\n'; chains(loops).forEach((c, ci) => { out += '\n### Chain ' + (ci + 1) + '\n';
    c.forEach((lp, i) => { const miss = emptySteps(lp), ch = E(lp.ch), cast = (lp.chars || []).map(E).filter(Boolean).map(e => e.name);
      out += '\n#### Loop ' + (i + 1) + ': ' + (S(lp.name) || 'Untitled loop') + '\n\n';
      out += '- **Stakes:** ' + ([S(lp.whoText), S(lp.risk) && 'could lose ' + S(lp.risk), S(lp.urgency) && 'clock: ' + S(lp.urgency)].filter(Boolean).join(' · ') || '_empty_') + '\n';
      out += '- **Big question:** ' + (S(lp.question) || '_empty_') + '\n';
      out += '- **Head fake:** ' + (S(lp.expect) || S(lp.actual) ? 'A (expected): ' + (S(lp.expect) || '_empty_') + ' → B (what happens): ' + (S(lp.actual) || '_empty_') : '_empty_') + '\n';
      out += '- **Rehook:** ' + (S(lp.rehook) || '_empty_') + '\n';
      const links = [ch && 'Scene: ' + ch.name, lp.beat && 'Beat: ' + lp.beat, cast.length && 'Characters: ' + cast.join(', ')].filter(Boolean); if (links.length) out += '- ' + links.join(' · ') + '\n';
      if (miss.length) out += '\n> Check: ' + miss.join(', ') + (miss.length === 1 ? ' is empty.' : ' are empty.') + '\n'; }); });
  return out; }

export function initStoryLoop(ctx) {
  let cur = null, focusStep = -1;
  const lists = L => { if (!Array.isArray(L.loops)) L.loops = []; return L; };
  const reduced = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.body.classList.contains('motion-off');
  const beatList = L => { const B = ctx.bible && ctx.bible.BEATS; if (!B) return []; const m = B[(L.bible && L.bible.model) || 'cat'] || B.cat; return m ? m.beats.map(b => [b[1], b[1]]) : []; };

  function example(L, api) { const chars = L.entries.filter(e => e.type === 'char'), mira = chars.find(c => /mira/i.test(c.name));
    const a = { id: uid(), name: 'The sale sign', prev: null, who: mira ? mira.id : '', whoText: 'Mira, who is twelve', risk: 'Her grandmother’s house, the one place that still feels like home', urgency: 'She must finish the mission before the house is sold on Friday', question: 'Can Mira find the missing deed before Friday?', expect: 'The deed is in the locked trunk in the attic', actual: 'The trunk holds only a map of the town, in Mira’s own handwriting', rehook: 'How did Mira draw a map she does not remember making?', ch: '', beat: '', chars: mira ? [mira.id] : [] };
    const b = { id: uid(), name: 'The old map', prev: a.id, who: a.who, whoText: a.whoText, risk: 'Trust in her own memory', urgency: 'The buyers come to look tomorrow morning', question: a.rehook, expect: 'Her cousin copied her handwriting as a prank', actual: 'The map is dated twenty years ago, before Mira was born', rehook: 'Who in her family writes exactly like her, and why did they hide this map?', ch: '', beat: '', chars: a.chars.slice() };
    const c = { id: uid(), name: 'The other writer', prev: b.id, who: a.who, whoText: a.whoText, risk: 'Her mum’s trust, if Mira keeps digging', urgency: 'Moving day is Saturday', question: b.rehook, expect: '', actual: '', rehook: '', ch: '', beat: '', chars: a.chars.slice() };
    L.loops.push(a, b, c); cur = a.id; api.save(); api.draw(); ctx.toast('Example added: a chain of three loops. The last one is unfinished, so the check flags it. Change anything, or delete it.'); }

  function newLoop(L, api, prev) { const p = prev && L.loops.find(l => l.id === prev);
    const lp = { id: uid(), name: p ? 'Loop ' + (chains(L.loops).find(c => c.includes(p)).length + 1) : 'New loop', prev: p ? p.id : null, who: p ? p.who : '', whoText: p ? p.whoText : '', risk: '', urgency: '', question: p ? S(p.rehook) : '', expect: '', actual: '', rehook: '', ch: p ? p.ch : '', beat: '', chars: p ? (p.chars || []).slice() : [] };
    L.loops.push(lp); cur = lp.id; focusStep = p ? 0 : 0; api.save(); api.draw();
    if (p) ctx.toast(S(p.rehook) ? 'New loop chained. Its Big question is the last Rehook, and the same character is at stake.' : 'New loop chained. Write a Rehook in the last loop and it becomes this loop’s Big question.'); }

  function view(api) { const L = lists(api.L()), loops = L.loops, E = id => L.entries.find(e => e.id === id), chars = L.entries.filter(e => e.type === 'char'), chapters = L.entries.filter(e => e.type === 'chapter');
    if (!loops.some(l => l.id === cur)) cur = loops[0] ? loops[0].id : null;
    const lp = loops.find(l => l.id === cur), all = chains(loops), chain = lp ? all.find(c => c.includes(lp)) || [lp] : [], idx = lp ? chain.indexOf(lp) : -1, next = lp ? loops.find(l => l.prev === lp.id) : null;
    const go = id => { cur = id; focusStep = -1; api.draw(); };
    const head = h('div', { class: 'sd-line' }, h('h4', null, 'Story Loop'), h('span', { class: 'hint' }, 'Stakes → Big question → Head fake → Rehook. Each Rehook starts the next loop, so the story keeps pulling the audience forward.'), h('span', { class: 'st-spacer' }),
      api.btn('New loop', () => newLoop(L, api, null), 'Start a new chain of loops', loops.length ? '' : 'primary'), api.btn('Try an example', () => example(L, api), 'Adds a chain of three loops you can change or delete'),
      api.btn('Save as Markdown', async () => { if (!loops.length) return ctx.toast('Make a loop first.'); const base = ((ctx.$('proj-name') && ctx.$('proj-name').value) || 'story').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'story';
        if (await ctx.download(base + '-story-loops.md', new Blob([loopsMd(L)], { type: 'text/markdown' }))) ctx.toast('Story loops saved as Markdown. They are also in the Markdown book from Book, cover and cards.'); }, 'Every chain and loop as a Markdown file'));
    const mkCheck = () => { const flagged = loops.filter(l => emptySteps(l).length); return h('div', { class: 'sl-check' + (flagged.length ? ' warn' : loops.length ? ' ok' : ''), role: 'status' }, !loops.length ? 'No loops yet. Start one, or try the example to see how a chain works.'
      : flagged.length ? [h('b', null, flagged.length + (flagged.length === 1 ? ' loop has' : ' loops have') + ' an empty step. '), ...flagged.slice(0, 6).map(l => h('button', { type: 'button', class: 'sy-link', onclick: () => { cur = l.id; focusStep = STEPS.findIndex(s => !filled(l, s)); api.draw(); } }, (S(l.name) || 'Untitled') + ' (' + emptySteps(l).join(', ') + ')'))]
      : 'Every loop has all four steps. Nice work.'); }; const check = mkCheck();
    if (!lp) return h('div', { class: 'sy-main wide sl-main' }, h('section', { class: 'sd-card' }, head, check, h('div', { class: 'nx-empty sl-empty' }, h('div', { class: 'sl-demo', innerHTML: wheelSvg({}, { size: 200 }) }),
      h('p', null, 'A story loop has four steps. ', h('b', null, 'Stakes'), ': someone to root for, something to lose, a clock. ', h('b', null, 'Big question'), ': what the audience will wonder. ', h('b', null, 'Head fake'), ': they expect A, you show B. ', h('b', null, 'Rehook'), ': a new question right after the reveal.'))));

    // chain strip: smaller linked wheels
    const strip = h('ol', { class: 'sl-chain', 'aria-label': 'Loops in this chain' }, chain.map((l, i) => h('li', { class: 'sl-link' + (l === lp ? ' on' : '') + (emptySteps(l).length ? ' flag' : '') },
      h('button', { type: 'button', 'aria-current': l === lp ? 'true' : null, 'aria-label': 'Loop ' + (i + 1) + ': ' + (S(l.name) || 'Untitled') + (emptySteps(l).length ? '. Empty: ' + emptySteps(l).join(', ') : '. All four steps done'), onclick: () => go(l.id) },
        h('span', { class: 'sl-mini', innerHTML: wheelSvg(l, { size: 64, labels: false, center: String(i + 1) }) }), h('small', null, S(l.name) || 'Untitled')))).concat([h('li', { class: 'sl-link add' }, h('button', { type: 'button', 'aria-label': 'Chain a new loop after this one', title: 'Chain a new loop: this Rehook becomes its Big question', onclick: () => newLoop(L, api, chain[chain.length - 1].id) }, h('span', { class: 'sl-plus', 'aria-hidden': 'true' }, '+'), h('small', null, 'Chain next')))]));
    const chainPick = all.length > 1 ? h('select', { 'aria-label': 'Chain', onchange: ev => go(ev.target.value) }, all.map((c, i) => h('option', { value: c[0].id, selected: c.includes(lp) }, 'Chain ' + (i + 1) + ': ' + (S(c[0].name) || 'Untitled') + ' (' + c.length + ')'))) : null;

    // the big wheel; its segments jump to a step
    const big = h('div', { class: 'sl-wheel' + (reduced() ? '' : ' spin'), role: 'group', 'aria-label': 'Loop wheel. Choose a step to edit it.' }); big.innerHTML = wheelSvg(lp, { size: 280, center: 'Loop ' + (idx + 1) });

    // editor: one card per step, then the links
    const setF = (k, v, el) => { const old = lp[k]; lp[k] = v; if (k === 'rehook' && next && S(next.question) === S(old)) next.question = v; api.save();
      const seg = big.querySelector('[data-step="' + STEPS.findIndex(s => s.fields.some(f => f[0] === k)) + '"]'); if (seg) { /* refresh the wheel and strip in place */ big.innerHTML = wheelSvg(lp, { size: 280, center: 'Loop ' + (idx + 1) }); wire(); }
      const li = strip.children[idx]; if (li) { li.querySelector('.sl-mini').innerHTML = wheelSvg(lp, { size: 64, labels: false, center: String(idx + 1) }); li.classList.toggle('flag', emptySteps(lp).length > 0); }
      nud.replaceChildren(...nudges(lp).map(n => h('li', null, n))); { const nc = mkCheck(); if (nc.textContent !== check.textContent) { check.className = nc.className; check.replaceChildren(...nc.childNodes); } } el && el.closest('.sl-step') && el.closest('.sl-step').classList.toggle('empty', !filled(lp, STEPS[+el.closest('.sl-step').dataset.step])); };
    const wire = () => big.querySelectorAll('.sl-seg').forEach(g => { const i = +g.dataset.step; g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', STEPS[i].name + (filled(lp, STEPS[i]) ? ', done' : ', empty') + '. Edit');
      const pick = () => { const f = ed.querySelector('[data-step="' + i + '"]'); if (f) { f.scrollIntoView({ block: 'nearest' }); const inp = f.querySelector('input,textarea,select'); if (inp) inp.focus(); } }; g.onclick = pick; g.onkeydown = k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); pick(); } }; });
    const prevLp = lp.prev ? loops.find(l => l.id === lp.prev) : null;
    const field = (k, label, ph, long) => { const id = 'sl-' + k; const inp = h(long ? 'textarea' : 'input', { id, class: 'sl-in', value: lp[k] || '', placeholder: 'For example: ' + ph, maxlength: 400, rows: long ? 2 : null, oninput: ev => setF(k, ev.target.value.slice(0, 400), ev.target) }); if (long) inp.value = lp[k] || ''; return h('label', { class: 'sl-f', for: id }, h('span', null, label), inp); };
    const ed = h('div', { class: 'sl-ed' }, STEPS.map((s, i) => h('fieldset', { class: 'sl-step sl-s' + i + (filled(lp, s) ? '' : ' empty'), 'data-step': i },
      h('legend', null, h('i', { 'aria-hidden': 'true' }), s.name), h('p', { class: 'hint' }, s.tip),
      i === 0 && chars.length ? h('label', { class: 'sl-f' }, h('span', null, 'Pick a character from your story bible'), h('select', { onchange: ev => { const c = E(ev.target.value); lp.who = c ? c.id : ''; if (c) { lp.whoText = c.name; lp.chars = [...new Set([...(lp.chars || []), c.id])]; } api.save(); api.draw(); } }, h('option', { value: '' }, 'Someone not in the bible yet'), chars.map(c => h('option', { value: c.id, selected: lp.who === c.id }, c.name)))) : null,
      i === 1 && prevLp && S(prevLp.rehook) ? h('p', { class: 'sl-fed' }, 'From the last Rehook: “' + S(prevLp.rehook) + '”') : null,
      i === 0 && prevLp && S(prevLp.rehook) ? h('p', { class: 'sl-fed' }, 'The last Rehook asks: “' + S(prevLp.rehook) + '” What does that question put at risk?') : null,
      s.fields.map(([k, label, ph]) => field(k, label, ph, k !== 'whoText')))));
    const nud = h('ul', { class: 'sl-nudge', 'aria-label': 'Suggestions' }, nudges(lp).map(n => h('li', null, n)));
    const chipRow = chars.length ? h('div', { class: 'sl-chips', role: 'group', 'aria-label': 'Characters in this loop' }, chars.map(c => { const on = (lp.chars || []).includes(c.id); return h('button', { type: 'button', class: 'w2-chip' + (on ? ' on' : ''), 'aria-pressed': String(on), style: '--hue:' + api.hue('char'), onclick: () => { lp.chars = on ? lp.chars.filter(x => x !== c.id) : [...(lp.chars || []), c.id]; if (on && lp.who === c.id) lp.who = ''; api.save(); api.draw(); } }, c.name); })) : h('p', { class: 'hint' }, 'Add characters in Story & World and you can link them here.');
    const links = h('fieldset', { class: 'sl-links' }, h('legend', null, 'This loop'),
      h('label', { class: 'sl-f' }, h('span', null, 'Loop name'), h('input', { class: 'sl-in', value: lp.name || '', maxlength: 60, oninput: ev => { lp.name = ev.target.value.slice(0, 60); api.save(); const li = strip.children[idx]; if (li) li.querySelector('small').textContent = lp.name || 'Untitled'; } })),
      h('div', { class: 'sl-two' }, h('label', { class: 'sl-f' }, h('span', null, 'Scene (chapter)'), h('select', { onchange: ev => { lp.ch = ev.target.value; api.save(); } }, h('option', { value: '' }, chapters.length ? 'Not linked' : 'No chapters yet'), chapters.map((c, i) => h('option', { value: c.id, selected: lp.ch === c.id }, (i + 1) + '. ' + String(c.name).slice(0, 40))))),
        h('label', { class: 'sl-f' }, h('span', null, 'Story beat'), h('select', { onchange: ev => { lp.beat = ev.target.value; api.save(); } }, h('option', { value: '' }, 'Not linked'), beatList(L).map(([v, n]) => h('option', { value: v, selected: lp.beat === v }, n))))),
      h('span', { class: 'sl-lbl' }, 'Characters'), chipRow,
      h('div', { class: 'btns' }, lp.ch && E(lp.ch) ? api.btn('Open the scene', () => api.go(lp.ch)) : null, next ? api.btn('Next loop →', () => go(next.id)) : api.btn('Chain next loop', () => newLoop(L, api, lp.id), 'This Rehook becomes the next loop’s Big question', 'primary'),
        api.btn('Delete loop', () => { const kids = loops.filter(l => l.prev === lp.id); kids.forEach(k => { k.prev = lp.prev || null; }); L.loops = loops.filter(l => l !== lp); cur = (kids[0] || chain[idx - 1] || L.loops[0] || {}).id || null; api.save(); api.draw(); ctx.toast('Loop deleted. Undo brings it back.'); }, 'Removes this loop; the loops after it stay in the chain')));
    wire();
    if (focusStep >= 0) { const fs = focusStep; focusStep = -1; requestAnimationFrame(() => { const f = ed.querySelector('[data-step="' + fs + '"]'); if (f) { f.scrollIntoView({ block: 'nearest' }); const i = f.querySelector('input,textarea'); if (i) i.focus(); } }); }
    return h('div', { class: 'sy-main wide sl-main' }, h('section', { class: 'sd-card' }, head, check,
      h('div', { class: 'sl-chainbar' }, chainPick, h('span', { class: 'hint' }, 'Each Rehook feeds the next loop’s Stakes and Big question.')), strip,
      h('div', { class: 'sl-body' }, h('div', { class: 'sl-left' }, big, nud, links), ed))); }

  ctx.storyLoop = { view, select: id => { cur = id; focusStep = -1; }, STEPS, NAMES, emptySteps, nudges, chains, md: lead => loopsMd(ctx.project.lore || {}, lead), wheelSvg,
    check: () => { const L = ctx.project.lore || {}; return (L.loops || []).map(l => ({ id: l.id, name: l.name, empty: emptySteps(l) })).filter(x => x.empty.length); } };
}
