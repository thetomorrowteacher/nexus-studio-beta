// Nexus Studio — Mission mode: run the story world as a live class mission. A Mission has a brief and an SDG angle, a crew
// (first names only, each with a crew role and optionally a character from the world), Checkpoints named by Greek letter
// (each tied to a place, with a goal, a challenge, a d20 check and a reward that can unlock a world entry), session plans,
// a presenter screen to run a session on the classroom display, and a debrief that writes what happened back into the
// world as a timeline event. Stored in project.lore.mission. Runs on one screen: there are no invite links and no X-Coin.
import { h } from './ui.js';
import { askPrompt } from './commands.js';

const uid = () => Math.random().toString(36).slice(2, 9);
export const GREEK = [['Α', 'Alpha'], ['Β', 'Beta'], ['Γ', 'Gamma'], ['Δ', 'Delta'], ['Ε', 'Epsilon'], ['Ζ', 'Zeta'], ['Η', 'Eta'], ['Θ', 'Theta'], ['Ι', 'Iota'], ['Κ', 'Kappa'], ['Λ', 'Lambda'], ['Μ', 'Mu'], ['Ν', 'Nu'], ['Ξ', 'Xi'], ['Ο', 'Omicron'], ['Π', 'Pi'], ['Ρ', 'Rho'], ['Σ', 'Sigma'], ['Τ', 'Tau'], ['Υ', 'Upsilon'], ['Φ', 'Phi'], ['Χ', 'Chi'], ['Ψ', 'Psi'], ['Ω', 'Omega']];
const ROLES = ['Navigator', 'Scribe', 'Maker', 'Speaker', 'Scout', 'Medic', 'Engineer', 'Diplomat'];
const CHECKS = [['create', 'Creativity'], ['team', 'Collaboration'], ['think', 'Critical thinking'], ['speak', 'Communication'], ['brave', 'Courage'], ['care', 'Empathy']];
const SDGS = ['', 'No poverty', 'Zero hunger', 'Good health', 'Quality education', 'Gender equality', 'Clean water', 'Clean energy', 'Decent work', 'Industry and innovation', 'Reduced inequalities', 'Sustainable cities', 'Responsible consumption', 'Climate action', 'Life below water', 'Life on land', 'Peace and justice', 'Partnerships'];
const DEBRIEF = [['decide', 'What did the crew decide, and why?'], ['change', 'What changed in the world because of it?'], ['sdg', 'How did the mission connect to its SDG angle?'], ['next', 'What should happen at the next Checkpoint?']];
const STATES = [['locked', 'Locked'], ['active', 'Active'], ['cleared', 'Cleared']];

export function initMission(ctx) {
  const M = L => { if (!L.mission || typeof L.mission !== 'object') L.mission = {}; const m = L.mission; m.crew = Array.isArray(m.crew) ? m.crew : []; m.cps = Array.isArray(m.cps) ? m.cps : []; m.sessions = Array.isArray(m.sessions) ? m.sessions : []; return m; };
  const letter = i => GREEK[i % 24][1] + (i >= 24 ? ' ' + (Math.floor(i / 24) + 1) : '');
  const glyph = i => GREEK[i % 24][0];
  let tab = 'brief', run = null;

  function view(api) { const L = api.L(), m = M(L), save = () => api.save(), redraw = () => api.draw();
    const byType = t => L.entries.filter(e => e.type === t);
    const field = (label, input) => { const fb = input.querySelector && input.querySelector('.rt-fmt-btn'); if (fb) { fb.setAttribute('aria-label', 'Format ' + label); fb.dataset.title = label; } return h('label', { class: 'ms-f' }, h('span', null, label), input); };
    const text = (o, k, ph, multi) => { const el = h(multi ? 'textarea' : 'input', { placeholder: ph || '', rows: multi ? 3 : null, value: o[k] || '' }); if (multi) el.value = o[k] || ''; el.oninput = () => { o[k] = el.value.slice(0, 1200); save(); }; return multi && ctx.rich ? h('div', { class: 'ms-rich' }, el, ctx.rich.formatButton(el, { label: ph ? 'Text' : 'Notes', maxLength: 1200 })) : el; };
    const pick = (o, k, opts, onc) => h('select', { onchange: ev => { o[k] = ev.target.value || undefined; save(); onc && onc(); } }, opts.map(([v, n]) => h('option', { value: v, selected: (o[k] || '') === v }, n)));
    const entryOpts = t => [['', '—']].concat(byType(t).map(e => [e.id, e.name]));
    const nameOf = id => (L.entries.find(e => e.id === id) || {}).name || '';
    const stateCount = s => m.cps.filter(c => (c.state || 'locked') === s).length;

    const tabs = h('div', { class: 'ms-tabs', role: 'tablist', 'aria-label': 'Mission sections' }, [['brief', 'Brief'], ['crew', 'Crew'], ['cps', 'Checkpoints'], ['sessions', 'Sessions & debrief']].map(([k, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), class: tab === k ? 'on' : '', onclick: () => { tab = k; redraw(); } }, n)));
    const head = h('header', { class: 'ms-head' }, h('div', null, h('small', { class: 'nx-eyebrow' }, 'Mission'), h('h2', null, m.title || 'Untitled mission'),
      h('p', { class: 'hint' }, m.crew.length + ' crew · ' + m.cps.length + ' Checkpoints (' + stateCount('cleared') + ' cleared) · ' + m.sessions.length + ' sessions')),
      h('div', { class: 'ms-track', 'aria-label': 'Checkpoint progress' }, m.cps.map((c, i) => h('span', { class: 'ms-pip ' + (c.state || 'locked'), title: letter(i) + ': ' + (c.name || 'unnamed') + ' (' + (c.state || 'locked') + ')' }, glyph(i)))),
      h('button', { type: 'button', class: 'primary', disabled: !m.cps.length, title: m.cps.length ? 'Show the mission on the class display' : 'Add a Checkpoint first', onclick: () => present(api) }, 'Run on the big screen'));

    let body;
    if (tab === 'brief') body = h('div', { class: 'ms-grid' }, field('Mission name', text(m, 'title', 'The Drowned Lantern')), field('SDG angle', pick(m, 'sdg', SDGS.map((s, i) => [s ? String(i) : '', s ? 'SDG ' + i + ': ' + s : 'Choose one'])), ),
      field('The call to adventure', text(m, 'brief', 'What has gone wrong in the world, and why does this crew have to fix it?', true)), field('Starting place', pick(m, 'start', entryOpts('place'))),
      field('What winning looks like', text(m, 'win', 'The lighthouse shines again and the harbour is safe', true)), field('Ground rules', text(m, 'rules', 'Every voice is heard before the crew decides. Ideas over arguments.', true)),
      h('p', { class: 'hint ms-wide' }, 'Missions run on one screen: a teacher or game lead shows the presenter view, and the crew plays at their tables. Nobody joins from a link, and Missions never pay X-Coin.'));
    else if (tab === 'crew') body = h('div', { class: 'ms-list' }, m.crew.length ? m.crew.map((p, i) => h('div', { class: 'ms-row' }, h('b', { class: 'ms-num' }, String(i + 1)),
        field('First name', text(p, 'name', 'First name only')), field('Crew role', pick(p, 'role', [['', '—']].concat(ROLES.map(r => [r, r])))), field('Plays as', pick(p, 'char', entryOpts('char'))),
        h('button', { type: 'button', class: 'icon-only', 'aria-label': 'Remove ' + (p.name || 'crew member'), title: 'Remove', onclick: () => { m.crew.splice(i, 1); save(); redraw(); } }, '×'))) : h('p', { class: 'hint' }, 'No crew yet. Add each player’s first name, a crew role and, if you like, a character from your world to play.'),
      h('div', { class: 'btns' }, h('button', { type: 'button', disabled: m.crew.length >= 40, onclick: () => { m.crew.push({ id: uid(), role: ROLES[m.crew.length % ROLES.length] }); save(); redraw(); } }, '+ Crew member'),
        m.crew.length > 1 ? h('button', { type: 'button', title: 'Hand out crew roles at random', onclick: () => { const r = ROLES.slice().sort(() => Math.random() - .5); m.crew.forEach((p, i) => { p.role = r[i % r.length]; }); save(); redraw(); } }, 'Shuffle roles') : null));
    else if (tab === 'cps') body = h('div', { class: 'ms-list' }, m.cps.length ? m.cps.map((c, i) => h('details', { class: 'ms-cp ' + (c.state || 'locked'), open: c._open || null, ontoggle: ev => { c._open = ev.target.open || undefined; } },
        h('summary', null, h('span', { class: 'ms-glyph', 'aria-hidden': 'true' }, glyph(i)), h('b', null, 'Checkpoint ' + letter(i)), h('span', null, c.name || 'unnamed'), h('em', null, (STATES.find(s => s[0] === (c.state || 'locked')) || STATES[0])[1])),
        h('div', { class: 'ms-grid' }, field('Name', text(c, 'name', 'The flooded stair')), field('Where', pick(c, 'place', entryOpts('place'))),
          field('Goal', text(c, 'goal', 'Reach the lamp room before the tide turns', true)), field('Challenge', text(c, 'challenge', 'The stair is blocked: how does the crew get past without harming the seals nesting there?', true)),
          field('Check', pick(c, 'check', [['', 'No dice: the crew decides']].concat(CHECKS))), field('Target on a d20', (() => { const el = h('input', { type: 'number', min: 2, max: 20, value: c.dc || 12 }); el.oninput = () => { c.dc = Math.max(2, Math.min(20, +el.value || 12)); save(); }; return el; })()),
          field('Reward or clue', text(c, 'reward', 'A brass key and a map of the cliffs', true)), field('Unlocks entry', pick(c, 'unlock', [['', '—']].concat(L.entries.filter(e => e.type !== 'chapter').map(e => [e.id, e.name])))),
          field('Status', pick(c, 'state', STATES, redraw)),
          h('div', { class: 'btns ms-wide' }, i ? h('button', { type: 'button', onclick: () => { m.cps.splice(i - 1, 0, m.cps.splice(i, 1)[0]); save(); redraw(); } }, 'Move earlier') : null,
            h('button', { type: 'button', class: 'danger', onclick: async () => { if (await ctx.confirm('Remove Checkpoint ' + letter(i) + '? Later Checkpoints take the next letter down.', { title: 'Remove this Checkpoint?', ok: 'Remove', danger: true })) { m.cps.splice(i, 1); save(); redraw(); } } }, 'Remove'))))) : h('p', { class: 'hint' }, 'Checkpoints are the stops on the mission, named Alpha, Beta, Gamma and on. Each has a place, a goal, a challenge and a reward.'),
      h('div', { class: 'btns' }, h('button', { type: 'button', disabled: m.cps.length >= 48, onclick: () => { m.cps.push({ id: uid(), state: m.cps.length ? 'locked' : 'active', dc: 12, _open: true }); save(); redraw(); } }, '+ Checkpoint ' + letter(m.cps.length)),
        byType('place').length && !m.cps.length ? h('button', { type: 'button', title: 'One Checkpoint for each place in your world', onclick: () => { byType('place').slice(0, 12).forEach((p, i) => m.cps.push({ id: uid(), name: p.name, place: p.id, state: i ? 'locked' : 'active', dc: 12 })); save(); redraw(); } }, 'Start from my places') : null));
    else body = h('div', { class: 'ms-list' }, m.sessions.length ? m.sessions.map((s, i) => h('details', { class: 'ms-cp' + (s.done ? ' cleared' : ''), open: s._open || null, ontoggle: ev => { s._open = ev.target.open || undefined; } },
        h('summary', null, h('b', null, 'Session ' + (i + 1)), h('span', null, s.date || 'no date'), h('em', null, s.done ? 'Debriefed' : (s.plan || []).length + ' Checkpoints planned')),
        h('div', { class: 'ms-grid' }, field('Date', (() => { const el = h('input', { type: 'date', value: s.date || '' }); el.onchange = () => { s.date = el.value; save(); }; return el; })()),
          field('Minutes', (() => { const el = h('input', { type: 'number', min: 10, max: 180, step: 5, value: s.mins || 45 }); el.oninput = () => { s.mins = Math.max(10, Math.min(180, +el.value || 45)); save(); }; return el; })()),
          field('Warm-up', text(s, 'warm', 'Each crew member says one thing their character is afraid of')),
          h('fieldset', { class: 'ms-wide ms-plan' }, h('legend', null, 'Checkpoints this session'), m.cps.length ? m.cps.map((c, j) => h('label', null, h('input', { type: 'checkbox', checked: (s.plan || []).includes(c.id), onchange: ev => { s.plan = (s.plan || []).filter(x => x !== c.id); if (ev.target.checked) s.plan.push(c.id); save(); } }), glyph(j) + ' ' + (c.name || letter(j)))) : h('span', { class: 'hint' }, 'Add Checkpoints first.')),
          h('fieldset', { class: 'ms-wide ms-debrief' }, h('legend', null, 'Debrief'), DEBRIEF.map(([k, q]) => { s.debrief = s.debrief || {}; return field(q, text(s.debrief, k, '', true)); }),
            h('div', { class: 'btns' }, h('button', { type: 'button', class: 'primary', disabled: !!s.done, title: s.done ? 'Already added to the timeline' : 'Write this session into the world as a timeline event', onclick: () => debrief(api, s, i) }, s.done ? 'In the timeline' : 'Add to the world timeline'))),
          h('div', { class: 'btns ms-wide' }, h('button', { type: 'button', onclick: () => printPlan(api, s, i) }, 'Print session plan'), h('button', { type: 'button', class: 'danger', onclick: async () => { if (await ctx.confirm('Remove Session ' + (i + 1) + ' and its debrief notes?', { title: 'Remove this session?', ok: 'Remove', danger: true })) { m.sessions.splice(i, 1); save(); redraw(); } } }, 'Remove'))))) : h('p', { class: 'hint' }, 'Plan each class session: which Checkpoints you will reach, a warm-up and how long it runs. Afterwards, the debrief turns what happened into part of your world.'),
      h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => { m.sessions.push({ id: uid(), mins: 45, plan: m.cps.filter(c => c.state === 'active').map(c => c.id), _open: true }); save(); redraw(); } }, '+ Session')));
    return h('section', { class: 'ms' }, head, tabs, body);
  }

  function debrief(api, s, i) { const L = api.L(), m = M(L), d = s.debrief || {}, names = (s.plan || []).map(id => { const j = m.cps.findIndex(c => c.id === id); return j < 0 ? null : glyph(j) + ' ' + (m.cps[j].name || letter(j)); }).filter(Boolean);
    const body = [d.decide && 'The crew decided: ' + d.decide, d.change && 'What changed: ' + d.change, d.sdg && 'SDG angle: ' + d.sdg, d.next && 'Next: ' + d.next].filter(Boolean).join('\n\n');
    if (!body) return ctx.toast('Answer at least one debrief question first.');
    const e = ctx.storyStudio && ctx.storyStudio.add ? ctx.storyStudio.add('event', (m.title || 'Mission') + ': Session ' + (i + 1), { body: body + (names.length ? '\n\nCheckpoints: ' + names.join(', ') : ''), fields: { when: String(i + 1), where: m.start ? (L.entries.find(x => x.id === m.start) || {}).name || '' : '', result: (d.change || '').slice(0, 300) } }) : null;
    s.done = true; if (e && e.id) s.event = e.id; api.save(); api.draw(); ctx.toast('Session ' + (i + 1) + ' is now an event in your world’s timeline.'); }

  function printPlan(api, s, i) { const L = api.L(), m = M(L), x = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), nm = id => (L.entries.find(e => e.id === id) || {}).name || '';
    const cps = (s.plan || []).map(id => [m.cps.findIndex(c => c.id === id), m.cps.find(c => c.id === id)]).filter(([j]) => j >= 0);
    const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + x(m.title || 'Mission') + ' · Session ' + (i + 1) + '</title><style>body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:32px auto;padding:0 20px;color:#111}h1{margin:0}small{color:#555}section{border:1px solid #bbb;border-radius:10px;padding:12px 16px;margin:12px 0;break-inside:avoid}h2{margin:0 0 6px;font-size:18px}dt{font-weight:700}dd{margin:0 0 6px}ul{padding-left:18px}</style></head><body>' +
      '<small>Mission plan · Session ' + (i + 1) + (s.date ? ' · ' + x(s.date) : '') + ' · ' + (s.mins || 45) + ' minutes</small><h1>' + x(m.title || 'Untitled mission') + '</h1>' + (m.brief ? (ctx.rich ? '<div>' + ctx.rich.toHtml(m.brief, { xhtml: true }) + '</div>' : '<p>' + x(m.brief) + '</p>') : '') +
      (m.crew.length ? '<h2>Crew</h2><ul>' + m.crew.map(p => '<li>' + x(p.name || '—') + (p.role ? ' · ' + x(p.role) : '') + (p.char ? ' · plays ' + x(nm(p.char)) : '') + '</li>').join('') + '</ul>' : '') + (s.warm ? '<p><b>Warm-up:</b> ' + x(s.warm) + '</p>' : '') +
      cps.map(([j, c]) => '<section><h2>' + GREEK[j % 24][0] + ' Checkpoint ' + x(letter(j)) + ': ' + x(c.name || '') + '</h2><dl>' + (c.place ? '<dt>Where</dt><dd>' + x(nm(c.place)) + '</dd>' : '') + (c.goal ? '<dt>Goal</dt><dd>' + x(c.goal) + '</dd>' : '') + (c.challenge ? '<dt>Challenge</dt><dd>' + x(c.challenge) + '</dd>' : '') + (c.check ? '<dt>Check</dt><dd>' + x((CHECKS.find(k => k[0] === c.check) || [, ''])[1]) + ', roll ' + (c.dc || 12) + ' or more on a d20</dd>' : '') + (c.reward ? '<dt>Reward</dt><dd>' + x(c.reward) + '</dd>' : '') + '</dl></section>').join('') +
      '<h2>Debrief questions</h2><ul>' + DEBRIEF.map(q => '<li>' + x(q[1]) + '</li>').join('') + '</ul></body></html>';
    ctx.download(((m.title || 'mission').replace(/[^\w-]+/g, '-')) + '-session-' + (i + 1) + '.html', new Blob([html], { type: 'text/html' })); ctx.toast('Session plan saved. Open it and print.'); }

  // The presenter screen: one Checkpoint at a time, big type, a timer and a d20, for the classroom display.
  function present(api) { const L = api.L(), m = M(L); let at = Math.max(0, m.cps.findIndex(c => c.state === 'active')), roll = null, t0 = Date.now(), tick = null;
    const nm = id => (L.entries.find(e => e.id === id) || {}).name || '';
    const root = h('div', { class: 'ms-show', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Mission presenter' }); document.body.append(root);
    const close = () => { clearInterval(tick); document.removeEventListener('keydown', key, true); root.remove(); api.draw(); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowRight') { at = Math.min(m.cps.length - 1, at + 1); roll = null; draw(); } else if (e.key === 'ArrowLeft') { at = Math.max(0, at - 1); roll = null; draw(); } };
    document.addEventListener('keydown', key, true);
    const clock = h('span', { class: 'ms-clock', 'aria-label': 'Time in this session' });
    const time = () => { const s = Math.floor((Date.now() - t0) / 1000); clock.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }; tick = setInterval(time, 1000); time();
    function draw() { const c = m.cps[at] || {}, chk = CHECKS.find(k => k[0] === c.check);
      const dice = chk ? h('div', { class: 'ms-dice' }, h('button', { type: 'button', class: 'ms-d20' + (roll ? ' rolled' : ''), 'aria-label': 'Roll a d20 for ' + chk[1], onclick: () => { roll = 1 + Math.floor(Math.random() * 20); draw(); } }, roll ? String(roll) : 'd20'),
        h('p', null, chk[1] + ' check · roll ' + (c.dc || 12) + ' or more'), roll ? h('p', { class: 'ms-verdict ' + (roll >= (c.dc || 12) ? 'win' : 'twist'), role: 'status' }, roll >= (c.dc || 12) ? (roll === 20 ? 'A brilliant success!' : 'Success!') : (roll === 1 ? 'A big twist: something unexpected happens.' : 'Not yet: add a complication and try another way.')) : null) : null;
      root.replaceChildren(h('header', null, h('b', null, m.title || 'Mission'), h('span', { class: 'ms-track' }, m.cps.map((x, i) => h('button', { type: 'button', class: 'ms-pip ' + (x.state || 'locked') + (i === at ? ' now' : ''), 'aria-label': 'Go to Checkpoint ' + letter(i), onclick: () => { at = i; roll = null; draw(); } }, glyph(i)))), clock, h('button', { type: 'button', onclick: close }, 'Close (Esc)')),
        h('main', null, h('div', { class: 'ms-big' }, glyph(at)), h('small', null, 'Checkpoint ' + letter(at) + (c.place ? ' · ' + nm(c.place) : '')), h('h1', null, c.name || 'Unnamed Checkpoint'),
          c.goal ? h('p', { class: 'ms-goal' }, c.goal) : null, c.challenge ? h('p', null, c.challenge) : null, dice,
          (c.state || 'locked') === 'cleared' ? h('div', { class: 'ms-reward' }, h('p', null, 'Reward: ' + (c.reward || 'Checkpoint cleared')), c.unlock ? (() => { const e = L.entries.find(x => x.id === c.unlock); return e ? h('div', { class: 'ms-unlock' }, h('small', null, 'Unlocked'), h('b', null, e.name), e.body ? h('p', null, String(e.body).replace(/\[\[([^\]|]+)(\|[^\]]*)?\]\]/g, '$1').slice(0, 220)) : null) : null; })() : null) : null),
        h('footer', null, h('button', { type: 'button', disabled: at === 0, onclick: () => { at--; roll = null; draw(); } }, '← Back'),
          (c.state || 'locked') !== 'cleared' ? h('button', { type: 'button', class: 'primary', onclick: () => { c.state = 'cleared'; const n = m.cps[at + 1]; if (n && (n.state || 'locked') === 'locked') n.state = 'active'; api.save(); draw(); } }, 'Checkpoint cleared') : h('span', { class: 'ms-done' }, 'Cleared'),
          h('button', { type: 'button', disabled: at >= m.cps.length - 1, onclick: () => { at++; roll = null; draw(); } }, 'Next →')));
      root.querySelector('footer .primary, footer button')?.focus(); }
    draw(); }

  ctx.mission = { view, GREEK };
}
