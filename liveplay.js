// Nexus Studio — Live Play. Inside a live session (the one join code from Multiplayer), the host presses
// "Play together" and everyone plays the same world at once. collab.js already shows each player as an avatar
// with their name; this adds what makes it one game: a shared start and stop, picked-up items vanish for
// everyone, a live scoreboard, messages scripts can send to every player, and safe quick chat the host can turn off.
// Everything travels on the session room's 'lp' topic through ctx.collab.send / ctx.collab.on.
import { h } from './ui.js';

const CHAT = ['Hi!', 'Follow me', 'Over here!', 'Need help?', 'Nice!', 'Wait for me', 'Thanks!', 'Good game!'];

export function initLivePlay(ctx) {
  const { bus } = ctx; const plus = ctx.plus;
  const S = { on: false, host: null, iHost: false, chat: true, scores: new Map(), acc: new Map(), lastQ: '', gone: new Set(), lastScore: -1, seen: new Set(), invite: null };
  const collab = () => ctx.collab;
  const live = () => !!(collab() && collab().live);
  const send = (t, d = {}) => { if (live()) collab().send('lp', { t, ...d }).catch(() => {}); };
  const RT = () => ctx.rt && ctx.rt.RT;
  const myName = () => { const c = collab(); return (c && (c.me.nick || c.me.fallback)) || 'Me'; };
  const nameOf = id => { const p = (collab() && collab().peers || []).find(x => x.id === id); return p ? p.name : 'A player'; };
  const colorOf = id => { const p = (collab() && collab().peers || []).find(x => x.id === id); return p ? p.color : '#00D4FF'; };
  const keyOf = o => o.userData.nid || o.name;
  const findObj = k => (ctx.byNid && ctx.byNid(k)) || ctx.byName(k);

  /* ---------- the panel: scoreboard + quick chat ---------- */
  const board = h('div', { class: 'lp-board', 'aria-live': 'polite', style: 'max-height:40vh;overflow:auto' });   // a class-sized lobby scrolls
  const chips = h('div', { class: 'lp-chips' });
  const feed = h('div', { class: 'lp-feed', 'aria-live': 'polite' });
  const chatToggle = h('label', { class: 'lp-host' }, h('input', { type: 'checkbox', checked: true, onchange: e => { S.chat = e.target.checked; send('chat-on', { on: S.chat }); drawChips(); } }), 'Quick chat on');
  const panel = h('div', { id: 'lp-panel', class: 'plus-panel', hidden: true, role: 'region', 'aria-label': 'Play together' },
    h('div', { class: 'lp-head' }, h('span', { class: 'lp-dot', 'aria-hidden': 'true' }), h('b', null, 'Playing together'), chatToggle),
    board, chips, feed);
  document.body.append(panel);
  function drawChips() {
    chatToggle.hidden = !S.iHost;
    chips.replaceChildren(...(S.chat ? CHAT.map((c, i) => h('button', { class: 'plus-chip', onclick: () => { send('chat', { i }); say(null, i); } }, c)) : [h('span', { class: 'hint' }, 'The host turned quick chat off.')]));
  }
  function drawBoard() {
    const mq = RT() && RT().quiz, accOf = id => { const a = id === null ? (mq && mq.asked ? [mq.right, mq.asked] : null) : S.acc.get(id); return a ? ' · ' + a[0] + ' of ' + a[1] + ' right' : ''; };   // answers from question decks, when the game asks any
    const rows = [[null, myName(), (RT() && RT().score) || 0, (collab() && collab().me.color) || '#00D4FF'], ...[...S.scores].map(([id, s]) => [id, nameOf(id), s, colorOf(id)])].sort((a, b) => b[2] - a[2]);
    board.replaceChildren(...rows.map(([id, n, s, c]) => h('div', { class: 'lp-row' + (id === null ? ' me' : '') }, h('i', { style: 'background:' + c }), h('span', null, n + (id === null ? ' (you)' : '') + ((id === S.host) || (id === null && S.iHost) ? ' ★host' : '')), h('b', null, String(s) + accOf(id)))));
  }
  function say(from, i) {
    const t = CHAT[i]; if (!t) return;
    const el = h('p', null, h('b', { style: 'color:' + (from ? colorOf(from) : '#00D4FF') }, (from ? nameOf(from) : 'You') + ': '), t);
    feed.append(el); while (feed.children.length > 4) feed.firstChild.remove(); setTimeout(() => el.remove(), 6000);
  }

  /* ---------- starting and stopping together ---------- */
  function begin(host, chat) {
    S.on = true; S.host = host; S.chat = chat !== false; S.scores.clear(); S.acc.clear(); S.lastQ = ''; S.gone.clear(); S.seen.clear(); S.lastScore = -1;
    chatToggle.querySelector('input').checked = S.chat; panel.hidden = false; drawChips(); drawBoard(); renderBtn();
  }
  function end() { if (!S.iHost && S.game && ctx.results) ctx.results.setGame(null); S.game = null; S.on = false; S.iHost = false; S.host = null; panel.hidden = true; renderBtn(); }
  function hostStart() {
    if (!live()) { const c = collab(); if (c && c.lobby) return c.lobby(); ctx.toast('Start a live session first (Multiplayer), then everyone with the code can play together.'); return c && c.open(); }
    S.iHost = true; begin(null, S.chat);
    if (document.body.dataset.page !== 'world') ctx.goStudio('world');
    if (!ctx.playing) ctx.startPlay();
    send('start', { chat: S.chat, game: (ctx.results && ctx.results.game()) || null });   // which published game this is, so each player's own device can report its result
  }
  function hostStop() { if (ctx.playing) ctx.stopPlay(); end(); send('stop'); }   // stop first: each player's result is taken while the scoreboard is still up
  function join() { closeInvite(); if (ctx.results) ctx.results.setGame(S.game ? { ...S.game, local: false } : null); const inv = S.invite || {}; begin(inv.from, inv.chat); if (document.body.dataset.page !== 'world') ctx.goStudio('world'); if (!ctx.playing) ctx.startPlay(); send('joined'); }

  function closeInvite() { const el = document.getElementById('lp-invite'); if (el) el.remove(); }
  function showInvite(from, chat) {
    S.invite = { from, chat }; closeInvite();
    document.body.append(h('div', { id: 'lp-invite', class: 'plus-panel lp-invite', role: 'dialog', 'aria-label': 'Play together invite' },
      h('p', null, h('b', null, nameOf(from)), ' started Play together.'),
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: join }, 'Join the game'), h('button', { onclick: closeInvite }, 'Not now'))));
  }

  // what to send while playing
  bus.on('frame', () => {
    if (!S.on || !ctx.playing || !live()) return; const R = RT(); if (!R) return;
    const qz = R.quiz, qk = qz ? qz.right + '/' + qz.asked : '';
    if (R.score !== S.lastScore || qk !== S.lastQ) { S.lastScore = R.score; S.lastQ = qk; send('score', qz && qz.asked ? { s: R.score, r: qz.right, q: qz.asked } : { s: R.score }); drawBoard(); }
    for (const o of ctx.things()) {             // something I picked up or removed goes for everyone
      const k = keyOf(o); if (!k || S.seen.has(k)) continue;
      if ((o.userData.role === 'collectible' && !o.visible) || (R.deleted && R.deleted.has(o))) { S.seen.add(k); S.gone.add(k); send('gone', { k }); }
    }
  });
  bus.on('mode', m => {
    if (m === 'build' && S.on) { if (S.iHost) send('stop'); else send('left'); end(); }
  });

  // what arrives
  const hook = () => { const c = collab(); if (!c || hook.done === c) return; hook.done = c; c.on('lp', (d, { from }) => {
    if (!d || typeof d.t !== 'string') return;
    if (d.t === 'start') { if (S.on) return; S.game = d.game && typeof d.game === 'object' ? d.game : null; showInvite(from, d.chat); }
    else if (d.t === 'stop') { closeInvite(); if (S.on && from === S.host) { if (ctx.playing) ctx.stopPlay(); end(); ctx.toast(nameOf(from) + ' ended the game.'); } }
    else if (d.t === 'joined') { if (S.on) { send('score', { s: (RT() && RT().score) || 0 }); if (S.iHost) send('chat-on', { on: S.chat }); S.gone.forEach(k => send('gone', { k })); } }
    else if (d.t === 'left') { S.scores.delete(from); drawBoard(); }
    else if (d.t === 'score' && S.on) { S.scores.set(from, +d.s || 0); if (+d.q > 0) S.acc.set(from, [Math.max(0, +d.r | 0), Math.max(1, +d.q | 0)]); drawBoard(); }
    else if (d.t === 'gone' && S.on && ctx.playing && typeof d.k === 'string') { S.seen.add(d.k); S.gone.add(d.k); const o = findObj(d.k); if (o && o.visible) { o.visible = false; const R = RT(); if (R) { R.dirty = true; if (R.deleted) R.deleted.add(o); } } }
    else if (d.t === 'chat' && S.on && S.chat) say(from, d.i | 0);
    else if (d.t === 'chat-on' && from === S.host) { S.chat = !!d.on; drawChips(); }
    else if (d.t === 'msg' && S.on && ctx.playing && typeof d.m === 'string') fire(d.m);
  }); };
  bus.on('collab-state', () => { hook(); renderBtn(); if (!live() && S.on) end(); }); hook();

  /* ---------- scripts: messages to every player ---------- */
  function fire(m) { const R = RT(); (R && R.handlers['msg:' + m] || []).forEach(f => { try { f(); } catch (e) { /* the script's own error */ } }); }
  const api = ctx.rt.api;
  api.sendToAll = m => { m = String(m); fire(m); if (S.on) send('msg', { m: m.slice(0, 80) }); };
  api.playersOnline = () => (S.on ? S.scores.size + 1 : 1);
  api.isHost = () => !S.on || S.iHost;
  plus.addBlocks({ name: 'Play Together', colour: '#22c55e' }, def => {
    def('lp_send', 'send message {text:m=go} to every player', 'stmt', H => `sendToAll(${H.v('m')});\n`);
    def('lp_count', 'players in the game', 'value', () => 'playersOnline()', { out: 'Number' });
    def('lp_host', 'I am the host', 'value', () => 'isHost()', { out: 'Boolean' });
  });

  /* ---------- the button, next to Run ---------- */
  const btn = h('button', { id: 'btn-together', class: 'chip lp-btn', title: 'Play this world together with everyone in your live session', onclick: () => (S.on ? (S.iHost ? hostStop() : (send('left'), end(), ctx.stopPlay())) : hostStart()) }, 'Play together');
  const anchor = ctx.$('btn-collab'); if (anchor) anchor.before(btn);
  function renderBtn() { btn.textContent = S.on ? (S.iHost ? 'End game' : 'Leave game') : 'Play together'; btn.classList.toggle('on', S.on); btn.classList.toggle('off', !live()); }
  renderBtn();
  // where this player stands on the live scoreboard right now
  const standing = () => { const mine = (RT() && RT().score) || 0, others = [...S.scores.values()]; return { rank: 1 + others.filter(s => s > mine).length, of: others.length + 1 }; };
  ctx.livePlay = { get on() { return S.on; }, start: hostStart, stop: hostStop, standing };
}
