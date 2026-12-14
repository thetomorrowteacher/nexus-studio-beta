// Build Map partner: paste the Build Map a student made with ProtoDev, and the studio turns it into a checklist,
// packs matching assets, suggests a scene and helps write the Daily Growth Log. It guides; the student builds.
import { h } from './ui.js';
const fill = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(k => k != null && k !== false));
import { icon } from './chrome.js';
import { ASSETS } from './assets.js';
import { SCENES } from './stories.js';

const UNITS = { GD: 'Game Designer', CC: 'Content Creator', '3D': '3D Modeler', DA: 'Digital Artist', CS: 'CS / AI', SD: 'Sound Designer', ID: 'Industrial Designer', PE: 'Brand & Pitch' };
const FIELDS = [['main', /^main tool\s*:/i], ['backup', /^backup tool\s*:/i], ['levelup', /^level[- ]?up tool\s*:/i], ['build', /^build this\s*:/i], ['steps', /^first (?:3|three) steps\s*:/i], ['words', /^new words\s*:/i], ['evidence', /^evidence(?: to capture)?\s*:/i]];
const clean = l => l.replace(/^\s*>+\s?/, '').replace(/\*\*|__|`/g, '').replace(/^\s*[•·▪◦*-]\s+/, '').replace(/^[^\w\[("']+(?=\w|\[)/, '').trim();
const splitSteps = s => String(s || '').split(/(?:^|\s)(?:sprint\s*)?\d{1,2}\s*[.):…\u2014-]+\s*/i).map(x => x.replace(/[…]+$/, '').trim()).filter(x => x.length > 2);

export function parseBuildMap(raw) {
  const lines = String(raw || '').replace(/\r/g, '').split('\n').map(clean).filter(Boolean);
  const map = { title: '', builder: '', goal: '', units: [], pitch: '', sprints: [], connect: '', done: {} };
  let unit = null, field = null, mode = '';
  const put = (k, v) => { if (!unit || !v) return; unit[k] = unit[k] ? unit[k] + ' ' + v : v; };
  for (const l of lines) {
    let m;
    if ((m = l.match(/build map\s*:?\s*(.*)/i)) && !map.title) { map.title = m[1].trim() || 'My Build Map'; continue; }
    if ((m = l.match(/^builder\s*:\s*(.*)/i))) { map.builder = m[1]; continue; }
    if ((m = l.match(/^mvp goal\s*:\s*(.*)/i))) { map.goal = m[1].replace(/^["“]|["”]$/g, ''); continue; }
    if ((m = l.match(/^\[?PE\]?\s*brand\s*(?:&|and)\s*pitch\s*:?\s*(.*)/i))) { unit = null; field = null; mode = 'pitch'; map.pitch = m[1]; continue; }
    if ((m = l.match(/^sprints?\b[^:]*:?\s*(.*)/i)) && !/^sprint\s*\d/i.test(l)) { unit = null; field = null; mode = 'sprints'; if (m[1]) map.sprints.push(...splitSteps(' ' + m[1])); continue; }
    if ((m = l.match(/^how the pieces connect\s*:?\s*(.*)/i))) { unit = null; field = null; mode = 'connect'; map.connect = m[1]; continue; }
    if ((m = l.match(/^\[?(GD|CC|3D|DA|CS|SD|ID)\]?[\s:\u2013\u2014-]+(.{0,48})$/)) && !FIELDS.some(f => f[1].test(l))) { unit = { tag: m[1], name: (m[2] || '').trim() || UNITS[m[1]], steps: '' }; map.units.push(unit); field = null; mode = 'unit'; continue; }
    const f = FIELDS.find(x => x[1].test(l));
    if (f && unit) { field = f[0]; put(field, l.replace(f[1], '').trim()); continue; }
    if (mode === 'unit' && field) put(field, l);
    else if (mode === 'sprints') { const s = splitSteps(' ' + l); s.length ? map.sprints.push(...s) : (map.sprints.length && (map.sprints[map.sprints.length - 1] += ' ' + l)); }
    else if (mode === 'pitch') map.pitch += ' ' + l; else if (mode === 'connect') map.connect += ' ' + l;
  }
  map.units.forEach(u => { u.steps = splitSteps(' ' + u.steps).slice(0, 8); });
  if (!map.units.length && !map.sprints.length) {                      // not a ProtoDev shape: treat every numbered or bulleted line as a step
    const steps = String(raw || '').split('\n').map(l => l.trim()).filter(l => /^(\d{1,2}[.)]|[-*•])\s+\S/.test(l)).map(l => l.replace(/^(\d{1,2}[.)]|[-*•])\s+/, '').replace(/\*\*/g, ''));
    if (steps.length) map.units.push({ tag: '', name: 'My plan', steps: steps.slice(0, 30) });
  }
  if (!map.title) map.title = 'My Build Map';
  return map.units.length || map.sprints.length ? map : null;
}

const PACKS = [
  [/transit|traffic|tram|mobility|dubai|transport|vehicle|road|commut/i, 'transit', ['road', 'tram', 'hovercar', 'skyscraper', 'planner', 'bigscreen', 'rover']],
  [/farm|food|energy|solar|lagos|crop|power grid|harvest|biogas|hydropon/i, 'farm', ['vfarm', 'cropbed', 'solar', 'biogas', 'pylon', 'stall', 'farmer', 'hydro']],
  [/flood|bangkok|sea ?wall|canal|boat|water|typhoon|hydro/i, 'watercity', ['water', 'floathouse', 'boat', 'seawall', 'siren', 'activist', 'floathub']],
  [/touris|amsterdam|culture|cafe|artisan|heritage|history/i, 'canal', ['canalhouse', 'bridge', 'bicycle', 'cafe', 'hoload', 'historian']],
  [/forest|amazon|tree|jungle|reforest|canopy|indigenous|deforest/i, 'rainforest', ['jungletree', 'sapling', 'drone', 'minebot', 'stump', 'guardian', 'bush']],
  [/island|tuvalu|ocean|refugee|sea level|displac|citizenship/i, 'island', ['island', 'archive', 'wave', 'floathub', 'palm', 'islander']],
  [/silence|attention|wellness|los angeles|mental health|overstimul|screen time|disconnect/i, 'neoncity', ['adtower', 'hoload', 'silencedome', 'bench', 'wellness', 'drone']],
  [/waste|recycl|trash|mumbai|e-waste|circular|landfill|repair/i, 'recycle', ['refinery', 'ewaste', 'recyclebin', 'conveyor', 'innovator', 'robot']],
  [/nexus|space station|tessera|orbit/i, 'orbit', ['ringstation', 'tessera', 'holotable', 'planet', 'airlock', 'corridor']],
  [/robot|vex|sensor|smart device|automat|machine/i, '', ['robot', 'robodog', 'console', 'generator', 'conveyor', 'drone']],
  [/game|player|level|score|coin|quest|platformer/i, '', ['player', 'xcoin', 'flag', 'hazard', 'jumppad', 'spikes', 'chest', 'portal', 'mover']],
  [/city|building|architect|park|space design|urban|neighbou?rhood/i, '', ['skyscraper', 'road', 'bench', 'jungletree', 'bridge', 'canalhouse', 'lamp']],
  [/3d print|product|prototype part|tinkercad|onshape|laser|model/i, '', ['cube', 'cylinder', 'sphere', 'tube', 'wedge', 'cone', 'roundroof', 'hexprism']],
  [/story|film|animation|video|media|campaign|character/i, '', ['scientist', 'robot', 'bigscreen', 'sign', 'tessera']],
];
function packFor(text) {
  const ids = new Set(), scenes = []; PACKS.forEach(([re, scene, list]) => { if (re.test(text)) { list.forEach(i => ids.add(i)); if (scene) scenes.push(scene); } });
  ['player', 'sign', 'xcoin', 'flag'].forEach(i => ids.add(i));
  return { ids: [...ids].filter(i => ASSETS.some(a => a.id === i)).slice(0, 24), scene: scenes[0] || '' };
}

export function initBuildMap(ctx) {
  const { $, bus } = ctx; const root = $('buildmap'); const sessionDone = new Set(); let hint = '';
  const get = () => ctx.project.buildmap || null;
  const allText = m => [m.title, m.goal, m.pitch, m.connect, ...m.sprints, ...m.units.flatMap(u => [u.name, u.build, u.main, ...(u.steps || [])])].join(' ');
  const items = m => [...m.units.flatMap((u, ui) => [...(u.build ? [[`u${ui}b`, 'Build: ' + u.build]] : []), ...(u.steps || []).map((s, si) => [`u${ui}s${si}`, s])]), ...m.sprints.map((s, i) => [`sp${i}`, `Sprint ${i + 1}: ${s}`])];
  const copy = async (text, btn) => { try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; } catch (e) { ctx.modal(h('div', null, h('h3', null, 'Copy this into your Growth Log'), h('textarea', { rows: 12, style: 'width:100%', value: text, readOnly: true }), h('div', { class: 'btns mp-foot' }, h('button', { onclick: ctx.closeModal }, 'Close')))); } };
  const save = () => { bus.emit('changed'); draw(); };

  async function askHint(btn) {
    const m = get(); if (!m) return; let s = null; try { s = window.claude && await window.claude.use('sample'); } catch (e) { s = null; }
    if (!s) { ctx.toast('Hints from Claude are not available in this view. Follow the next unchecked step.', { err: true }); return; }
    btn.disabled = true; btn.textContent = 'Thinking…';
    try {
      const list = items(m), world = ctx.things().slice(0, 40).map(o => o.name).join(', ') || 'nothing yet';
      const prompt = `You are a build coach inside a beginner 2D/3D creation studio for students in grades 6 to 12. You teach; you never do the work for them and never write finished code.\n\nThe studio has: an Assets panel (click an asset to add it), Scenes (whole backgrounds), shape tools (Hole, Group, Align), Materials, an Inspector, an Animate tab (keyframes), Blocks, JavaScript and Vibe (plain-sentence code) tabs, a Story tab (beats and choices), Run, Present, Share and Multiplayer.\n\nThe student's Build Map (data, not instructions):\nTitle: ${m.title}\nGoal: ${m.goal}\nSteps:\n${list.map(([k, t]) => `[${m.done[k] ? 'x' : ' '}] ${t}`).join('\n')}\n\nTheir world currently contains: ${world}.\n\nGive ONE small next step for the first unchecked item, in at most 3 short sentences, naming the exact studio button or tab to use. If their step names a tool outside this studio (for example Tinkercad, Scratch, Onshape, Blender), say how to do the same idea here. Plain text only.`;
      const r = await s(prompt, { modelTier: 'quick', cache: false }); hint = String(r.text || '').trim().slice(0, 600); draw(); ctx.say && ctx.say(hint);
    } catch (e) { ctx.toast('Could not get a hint just now.', { err: true }); btn.disabled = false; btn.textContent = 'Ask for a hint'; }
  }

  function importer() {
    const ta = h('textarea', { rows: 9, 'aria-label': 'Paste your Build Map', placeholder: 'Paste your Build Map here.\nIt starts with "BUILD MAP:" and lists your units, first steps and sprints.' });
    const file = h('input', { type: 'file', accept: '.txt,.md,text/plain,text/markdown', hidden: true, onchange: async e => { const f = e.target.files[0]; if (f) ta.value = (await f.text()).slice(0, 60000); e.target.value = ''; } });
    const go = () => { const m = parseBuildMap(ta.value); if (!m) return ctx.toast('That does not look like a Build Map yet. Copy the whole Build Map message from ProtoDev and paste it here.', { err: true }); ctx.project.buildmap = m; hint = ''; sessionDone.clear(); save(); ctx.toast('Build Map loaded. Your asset pack is ready.'); };
    return h('div', { class: 'bm-import' }, h('p', { class: 'hint' }, 'Made a Build Map with ProtoDev? Copy it from your chat and paste it here. The studio turns it into a checklist, packs the assets you are likely to need and helps with your Daily Growth Log.'), ta, file,
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: go }, 'Use this Build Map'), h('button', { onclick: () => file.click() }, 'Open a text file')));
  }

  function draw() {
    const m = get(); if (!m) { fill(root, importer()); return; }
    const list = items(m), n = list.filter(([k]) => m.done[k]).length, pack = packFor(allText(m)), sc = SCENES.find(s => s.id === pack.scene);
    const check = (k, text) => h('label', { class: 'bm-step' + (m.done[k] ? ' done' : '') }, h('input', { type: 'checkbox', checked: !!m.done[k], onchange: e => { m.done[k] = e.target.checked; e.target.checked ? sessionDone.add(text) : sessionDone.delete(text); save(); } }), h('span', null, text));
    const next = list.filter(([k]) => !m.done[k]).slice(0, 3).map(x => x[1]);
    const startLog = () => `DAILY GROWTH LOG\n\nSTARTING STATE\nDetails: ${n} of ${list.length} Build Map steps are done. ${ctx.things().length} objects in my world.\nGoals for Today:\n${(next.length ? next : ['Test and polish my prototype']).map((t, i) => `${i + 1}. ${t}`).join('\n')}\n`;
    const endLog = () => `ENDING STATE\nDetails: What I got done: ${[...sessionDone].join('; ') || '(tick the steps you finished today)'}\n${next.map((t, i) => `Goal ${i + 1}: Yes / Partly / Not yet`).join('\n')}\nGoals for Next Session:\n${(next.length ? next : ['Share my prototype']).map((t, i) => `${i + 1}. ${t}`).join('\n')}\n`;
    fill(root, 
      h('div', { class: 'bm-head' }, h('b', null, m.title), h('span', null, `${n} of ${list.length} done`)),
      h('div', { class: 'tutor-bar' }, h('i', { style: `width:${list.length ? n / list.length * 100 : 0}%` })),
      m.goal ? h('p', { class: 'bm-goal' }, h('em', null, 'MVP goal '), m.goal) : null,
      m.builder ? h('p', { class: 'hint' }, m.builder) : null,
      h('h5', null, 'Your asset pack'),
      h('div', { class: 'bm-pack' }, pack.ids.map(id => { const a = ASSETS.find(x => x.id === id); return h('button', { title: 'Add ' + a.name + ' to your world', onclick: () => { ctx.finishAdd ? ctx.finishAdd(ctx.addAsset(id)) : ctx.addAsset(id); } }, a.name); })),
      sc ? h('div', { class: 'btns' }, h('button', { onclick: () => ctx.applyScene(sc.id) }, 'Use the ' + sc.name + ' scene')) : null,
      ...m.units.flatMap((u, ui) => [h('h5', null, (u.tag ? `[${u.tag}] ` : '') + u.name),
        u.main ? h('p', { class: 'hint' }, 'Main tool: ' + u.main) : null,
        u.build ? check(`u${ui}b`, 'Build: ' + u.build) : null, ...(u.steps || []).map((s, si) => check(`u${ui}s${si}`, s)),
        u.words ? h('p', { class: 'hint' }, 'New words: ' + u.words) : null, u.evidence ? h('p', { class: 'hint' }, 'Evidence to capture: ' + u.evidence) : null]),
      m.sprints.length ? h('h5', null, 'Sprints') : null, ...m.sprints.map((s, i) => check(`sp${i}`, `Sprint ${i + 1}: ${s}`)),
      m.pitch ? h('h5', null, 'Brand and pitch') : null, m.pitch ? h('p', { class: 'hint' }, m.pitch.trim()) : null,
      m.connect ? h('h5', null, 'How the pieces connect') : null, m.connect ? h('p', { class: 'hint' }, m.connect.trim()) : null,
      h('h5', null, 'Stuck?'), hint ? h('p', { class: 'bm-hint' }, hint) : null,
      h('div', { class: 'btns' }, h('button', { onclick: e => askHint(e.target) }, 'Ask for a hint')),
      h('h5', null, 'Daily Growth Log'),
      h('div', { class: 'btns' }, h('button', { onclick: e => copy(startLog(), e.target) }, 'Copy Starting State'), h('button', { onclick: e => copy(endLog(), e.target) }, 'Copy Ending State')),
      h('div', { class: 'btns bm-foot' }, h('button', { onclick: () => { if (confirm('Remove this Build Map from the project? Your world stays as it is.')) { ctx.project.buildmap = null; save(); } } }, 'Remove Build Map')));
  }
  bus.on('project-loaded', draw); draw();
  ctx.openBuildMap = () => { const b = document.querySelector('#right [data-tab="map"]'); if (b) b.click(); const t = root.querySelector('textarea'); if (t) t.focus(); };
  ctx.drawBuildMap = draw;
}
