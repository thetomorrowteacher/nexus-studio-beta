// Nexus Studio — AI characters. A character designed in Pre-Production (Character Design / Story & World) can talk:
//   • in 3D & Games: any object can be an AI character (Inspector → AI character). In Play, walk up and press T, or click it.
//   • in Character Design: "Interview" chats with the character you are designing, to find their voice before you build them.
//   • in code: talkTo(name), aiSay(name, idea), onTalk(name, fn), with matching blocks.
// Replies come from Claude (the page's `sample` capability), kept short and classroom-safe. Every conversation is kept in the
// project (plus.data.talkLog) so a teacher can read it in the Class Hub; lines that trip the word check are flagged for review.
// Saved per object as userData.talk = { on, char: lore id or '', persona, knows, near, voice }.
import * as THREE from 'three';
import { h } from './ui.js';
import { icon } from './chrome.js';

const DEF = { on: true, char: '', persona: '', knows: '', near: 3, voice: true };
const FLAG = /\b(kill|suicide|sex|porn|drugs?|gun|address|phone number|password|hate you|stupid|idiot|die)\b/i;

export function initAIChar(ctx) {
  const { bus, $ } = ctx;
  ctx.plus.objKeys.push('talk');
  const T = o => o && o.userData.talk && o.userData.talk.on ? { ...DEF, ...o.userData.talk } : null;
  const lore = () => (ctx.project.lore && Array.isArray(ctx.project.lore.entries) ? ctx.project.lore.entries : []);
  const charEntry = id => lore().find(e => e.id === id && e.type === 'char');
  const castOptions = () => lore().filter(e => e.type === 'char').map(e => [e.name || 'Unnamed', e.id]);

  /* ---------- who the character is ---------- */
  function sheet(e) {
    if (!e) return '';
    const f = Object.entries(e.fields || {}).filter(([, v]) => v && typeof v === 'string').map(([k, v]) => `${k}: ${v}`).join('; ');
    const d = e.design || {}, arc = d.arc || {};
    const arcTxt = Object.entries(arc).filter(([, v]) => v && typeof v === 'string').map(([k, v]) => `${k}: ${v}`).join('; ');
    return [f && `Details: ${f}.`, e.body && `Backstory and notes: ${String(e.body).replace(/<[^>]+>/g, ' ').slice(0, 900)}`, arcTxt && `Character arc: ${arcTxt}.`].filter(Boolean).join('\n');
  }
  function who(o) {   // { name, about } for a world object or a lore entry id
    if (typeof o === 'string') { const e = charEntry(o); return { name: e ? e.name : 'Character', about: sheet(e), id: o }; }
    const t = T(o) || DEF, e = charEntry(t.char);
    return { name: e ? e.name : o.name, about: [sheet(e), t.persona && `Personality: ${t.persona}`, t.knows && `What you know: ${t.knows}`].filter(Boolean).join('\n'), id: t.char || o.userData.nid };
  }
  const worldNote = () => { const names = ctx.things().map(o => o.name).slice(0, 40).join(', '); const beats = (ctx.project.story?.beats || []).map(b => b.title).filter(Boolean).slice(0, 12).join(', ');
    return `The world is called "${$('proj-name')?.value || 'a student world'}". Things in it: ${names}.${beats ? ' Story beats: ' + beats + '.' : ''}`; };

  async function reply(c, history, msg, mode) {
    const ai = ctx.ai && ctx.ai.has && ctx.ai.has('sample') ? ctx.ai : null;   // every Claude call goes through ai.js
    const tag = t => '<student>' + String(t || '').replace(/<\/?student>/gi, '').slice(0, 400) + '</student>';
    if (!ai) return { text: `(${c.name} can't talk here: AI replies need Nexus to be open in Claude.)`, off: true };
    const convo = history.slice(-10).map(m => (m.me ? 'Student: ' + tag(m.text) : c.name + ': ' + m.text)).join('\n');
    const prompt = `You are ${c.name}, a character in a school student's ${mode === 'interview' ? 'story that they are designing' : '3D world, made in a classroom media studio'}.
${c.about || 'Invent a friendly, curious personality that fits your name.'}
${mode === 'interview' ? 'The student is the writer interviewing you to discover your voice. Answer in character, revealing feelings, wants and fears that fit the notes, so they can write you better.' : worldNote()}
Rules: stay in character. Reply in 1 to 3 short sentences that a student aged 11 to 18 can read. Keep it kind and classroom-safe: no violence detail, romance, or personal questions, and never ask for real names, addresses or contact details. If the student says something unkind or unsafe, gently steer back to the story. Never say you are an AI unless asked directly.
${convo ? 'Conversation so far:\n' + convo + '\n' : ''}Student: ${tag(msg)}
Reply as ${c.name} only, with no name label.`;
    try { const r = await ai.text(prompt, { safe: 'chat', modelTier: 'quick', cache: false, feature: 'aichar', label: c.name + ' is thinking', quiet: true }); return { text: String(r || '').trim().replace(/^"|"$/g, '').slice(0, 600) }; }
    catch (e) { return { text: e && e.code === 'rate_limited' ? `(${c.name} needs a short rest. Try again in a minute.)` : `(${c.name} is quiet right now. Try again in a moment.)`, off: true }; }
  }
  function log(c, q, a, where) {
    const L = (ctx.plus.data.talkLog ||= []); const flagged = FLAG.test(q) || FLAG.test(a);
    L.push({ at: Date.now(), char: c.name, q: q.slice(0, 400), a: a.slice(0, 600), where, flagged: flagged || undefined }); if (L.length > 300) L.splice(0, L.length - 300);
    bus.emit('changed'); bus.emit('talk-logged', L[L.length - 1]);
  }
  const speak = (text, on) => { if (!on) return; if (ctx.ai && ctx.ai.has && ctx.ai.has('tts')) { ctx.ai.speak(text).catch(() => {}); return; } if (!window.speechSynthesis) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; speechSynthesis.speak(u); } catch (e) { /* no voice */ } };

  /* ---------- the chat panel ---------- */
  const panel = h('div', { id: 'ai-talk', class: 'plus-panel', hidden: true, role: 'dialog', 'aria-label': 'Talk to a character' });
  document.body.append(panel);
  let chat = null;   // { c, o, mode, history, busy }
  function openChat(target, mode = 'world') {
    const c = who(target); chat = { c, o: typeof target === 'string' ? null : target, mode, history: [], busy: false, voice: typeof target === 'string' ? false : (T(target) || DEF).voice };
    if (ctx.playing) { ctx.rt.RT.dialogOpen = true; ctx.rt.RT.keys.clear(); }
    draw(); panel.hidden = false; setTimeout(() => panel.querySelector('input')?.focus(), 30);
    if (chat.o) ctx.rt.api.broadcast && ctx.rt.api.broadcast('talk:' + chat.o.name);
    bus.emit('talk-open', chat);
  }
  function closeChat() { panel.hidden = true; chat = null; if (ctx.playing) ctx.rt.RT.dialogOpen = false; if (ctx.ai && ctx.ai.stopSpeaking) ctx.ai.stopSpeaking(); if (window.speechSynthesis) speechSynthesis.cancel(); }
  function draw() {
    if (!chat) return; const { c } = chat;
    const list = h('div', { class: 'ai-msgs', 'aria-live': 'polite' }, chat.history.length ? chat.history.map(m => h('p', { class: m.me ? 'me' : 'them' }, h('b', null, m.me ? 'You' : c.name), m.text)) : h('p', { class: 'hint' }, chat.mode === 'interview' ? `Interview ${c.name}. Ask what they want, what they fear, or how they would react to a scene.` : `Say hello to ${c.name}.`));
    const inp = h('input', { type: 'text', maxlength: 300, placeholder: chat.busy ? `${c.name} is thinking…` : 'Type and press Enter', 'aria-label': 'Your message', disabled: chat.busy, onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter') send(inp.value); if (e.key === 'Escape') closeChat(); } });
    const starters = chat.mode === 'interview' ? ['What do you want most?', 'What scares you?', 'Who do you trust?'] : ['Hello!', 'What is this place?', 'Can you help me?'];
    panel.replaceChildren(h('div', { class: 'ai-head' }, h('span', { class: 'ai-dot' }), h('b', null, c.name), h('span', { class: 'hint' }, chat.mode === 'interview' ? 'Character interview' : 'AI character'), h('button', { class: 'ai-x', 'aria-label': 'Close', title: 'Close (Esc)', onclick: closeChat }, icon('close'))),
      list, chat.history.length ? null : h('div', { class: 'ai-chips' }, starters.map(s => h('button', { onclick: () => send(s) }, s))),
      h('div', { class: 'ai-row' }, inp, h('button', { class: 'primary', disabled: chat.busy, onclick: () => send(inp.value) }, 'Send')),
      h('div', { class: 'ai-foot hint' }, 'Replies are made by AI and saved with your project for your teacher.'));
    list.scrollTop = list.scrollHeight;
  }
  async function send(text) {
    text = String(text || '').trim(); if (!chat || !text || chat.busy) return; const cur = chat;
    cur.history.push({ me: true, text }); cur.busy = true; draw();
    const r = await reply(cur.c, cur.history.slice(0, -1), text, cur.mode);
    if (chat !== cur) return; cur.busy = false; cur.history.push({ me: false, text: r.text }); draw(); speak(r.text, cur.voice);
    if (!r.off) log(cur.c, text, r.text, cur.mode === 'interview' ? 'Character Design' : '3D & Games');
  }
  ctx.aiChat = { open: openChat, close: closeChat, send, get state() { return chat; }, reply, who };

  /* ---------- in Play: walk up and talk ---------- */
  const hint = h('div', { id: 'ai-near', class: 'plus-chip', hidden: true }); document.body.append(hint);
  let nearest = null; const v3 = new THREE.Vector3();
  bus.on('frame', () => {
    if (!ctx.playing) { if (!hint.hidden) hint.hidden = true; return; }
    const p = ctx.rt.RT.player; nearest = null; let best = Infinity;
    if (p && !chat) for (const o of ctx.things()) { const t = T(o); if (!t || !o.visible || ctx.rt.RT.deleted.has(o)) continue; const d = o.position.distanceTo(p.position); if (d < t.near && d < best) { best = d; nearest = o; } }
    if (nearest) { hint.textContent = `Press T to talk to ${who(nearest).name}`; hint.hidden = false;
      const r = ctx.renderer.domElement.getBoundingClientRect(); v3.copy(nearest.position); v3.y += 2.2; v3.project(ctx.camera); hint.style.left = (r.left + (v3.x + 1) / 2 * r.width) + 'px'; hint.style.top = (r.top + (1 - v3.y) / 2 * r.height) + 'px'; }
    else hint.hidden = true;
  });
  window.addEventListener('keydown', e => { if (!ctx.playing || chat || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key.toLowerCase() === 't' && nearest) { e.preventDefault(); openChat(nearest); } });
  bus.on('mode', m => { if (m !== 'play' && chat && chat.mode === 'world') closeChat(); talkHandlers.length = 0; });
  // clicking an AI character in Play opens the chat (code click handlers still run)
  const click = ctx.rt.click; ctx.rt.click = o => { click(o); if (ctx.playing && T(o) && !chat && !ctx.rt.RT.dialogOpen) openChat(o); };

  /* ---------- scripting ---------- */
  const talkHandlers = [];
  bus.on('talk-open', c => { if (!c.o) return; talkHandlers.filter(t => t.n === c.o.name || t.n === 'anything').forEach(t => { try { const r = t.f(); r && r.catch && r.catch(e => ctx.log('error', e.message || e)); } catch (e) { ctx.log('error', e.message || e); } }); });
  Object.assign(ctx.rt.api, {
    talkTo: n => { const o = ctx.byName(n); if (!o) return ctx.log('warn', `No object named "${n}"`); openChat(o); return new Promise(res => { const iv = setInterval(() => { if (!chat) { clearInterval(iv); res(); } }, 200); }); },
    aiSay: async (n, idea = 'greet the player') => { const o = ctx.byName(n); if (!o) return; const c = who(o); const r = await reply(c, [], `(Stage direction, not the student speaking: say one short line that does this: ${idea})`, 'world'); if (!r.off) log(c, '[line: ' + idea + ']', r.text, '3D & Games'); await ctx.rt.api.obj(n).say(r.text, Math.min(8, 2 + r.text.length / 18)); return r.text; },
    onTalk: (n, f) => talkHandlers.push({ n: String(n), f }),
  });
  ctx.plus.addBlocks({ id: 'ai', name: 'AI Characters', colour: '#a855f7' }, def => {
    def('ai_ontalk', 'when player starts talking to {objany:OBJ} {do:DO}', 'hat', ({ f, q, s }) => `onTalk(${q(f('OBJ'))}, async () => {\n${s('DO')}});\n`);
    def('ai_talk', 'open a chat with {obj:OBJ} and wait', 'stmt', ({ f, q }) => `await talkTo(${q(f('OBJ'))});\n`);
    def('ai_say', '{obj:OBJ} says an AI line that will {text:I=welcome the player}', 'stmt', ({ f, q, v }) => `await aiSay(${q(f('OBJ'))}, ${v('I')});\n`);
  });

  /* ---------- Inspector ---------- */
  const row = (label, ...kids) => h('div', { class: 'row' }, h('label', null, label), ...kids);
  function section() {
    const o = ctx.getSelected(), root = $('inspector'); if (!o || !root || root.querySelector('.ai-sec')) return;
    const t = T(o), set = patch => ctx.setProp(o, 'talk', { ...(o.userData.talk || DEF), ...patch });
    const body = [row('Talks', h('label', { class: 'px-switch' }, h('input', { type: 'checkbox', checked: !!t, onchange: e => set({ on: e.target.checked }) }), t ? 'On' : 'Off'))];
    if (t) {
      const cast = castOptions();
      body.push(row('Character', h('select', { onchange: e => set({ char: e.target.value }) }, h('option', { value: '', selected: !t.char }, `Just "${o.name}"`), cast.map(([n, id]) => h('option', { value: id, selected: id === t.char }, n)))));
      if (!cast.length) body.push(h('div', { class: 'hint' }, 'Design characters in Pre-Production, Character Design, and pick one here so this object talks like them.'));
      body.push(row('Personality', h('textarea', { rows: 2, placeholder: 'Cheerful robot guide who loves puzzles', value: t.persona, onchange: e => set({ persona: e.target.value.slice(0, 400) }), onkeydown: e => e.stopPropagation() })));
      body.push(row('Knows', h('textarea', { rows: 2, placeholder: 'The code to the airlock is 42', value: t.knows, onchange: e => set({ knows: e.target.value.slice(0, 600) }), onkeydown: e => e.stopPropagation() })));
      const val = h('span', { class: 'px-val' }, t.near + ' m'); const r = h('input', { type: 'range', min: 1, max: 10, step: .5, value: t.near, oninput: () => { val.textContent = r.value + ' m'; }, onchange: () => set({ near: +r.value }) });
      body.push(row('Talk range', r, val), row('Voice', h('label', { class: 'px-switch' }, h('input', { type: 'checkbox', checked: t.voice, onchange: e => set({ voice: e.target.checked }) }), 'Read replies aloud')));
      body.push(h('div', { class: 'btns' }, h('button', { onclick: () => openChat(o, 'world') }, 'Test chat'), t.char ? h('button', { onclick: () => { ctx.goStudio('chars'); } }, 'Open in Character Design') : null));
    } else body.push(h('div', { class: 'hint' }, 'Turn on so players can walk up and talk with this object in Play. Its personality can come from Character Design.'));
    const sec = h('div', { class: 'sec ai-sec' }, h('h4', null, 'AI character'), h('div', null, ...body));
    const after = root.querySelector('.px-sec') || [...root.querySelectorAll('.sec')].find(s => /^game$/i.test(s.querySelector('h4')?.firstChild?.textContent?.trim() || ''));
    if (after) after.after(sec); else root.append(sec);
  }
  ['select', 'prop', 'mats', 'added', 'removed', 'project-loaded'].forEach(e => bus.on(e, () => setTimeout(section, 5)));

  /* ---------- Character Design: Interview ---------- */
  ctx.plus.addStudioButton({ id: 'interview', label: 'Interview', cls: 'ai', title: 'Chat with the character you are designing, to find their voice', show: here => here === 'chars',
    onclick: () => { const b = document.querySelector('#chardesign .cd-cast button.on'); const id = b && b.dataset.id; if (!id) return ctx.toast('Add or pick a character first.'); openChat(id, 'interview'); } });
}
