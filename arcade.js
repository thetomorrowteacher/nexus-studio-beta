// Nexus Studio — Arcade. A shelf of games made in Nexus Studio by the people who share this page. Play one, or remix it:
// a remix opens a copy you can change, and it carries a credit to the game it came from.
import { h } from './ui.js';
import { askConfirm, askPrompt } from './commands.js';
const uid = () => Math.random().toString(36).slice(2, 10);
const LOCAL = 'nexus.arcade.local', MAX = 240000;
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };

export function initArcade(ctx) {
  const { bus } = ctx;
  const root = h('div', { id: 'arcade', class: 'studio', hidden: true, role: 'dialog', 'aria-label': 'Arcade' }); document.body.append(root);
  const top = h('div', { class: 'st-top' }), body = h('div', { class: 'ac-body' }); root.append(top, body);
  let open = false, games = [], db = null, me = null, myName = '', loading = false, q = '', sort = 'new', stash = null;
  const ls = { get: () => { try { return JSON.parse(localStorage.getItem(LOCAL) || '[]'); } catch (e) { return []; } }, set: v => { try { localStorage.setItem(LOCAL, JSON.stringify(v)); } catch (e) { /* storage full */ } } };
  const btn = (label, fn, title, cls) => h('button', { class: cls || '', title: title || null, onclick: fn }, label);
  async function connect() {
    if (db !== null || !window.claude || !window.claude.use) return;
    try { db = await window.claude.use('db'); } catch (e) { db = false; }
    try { const u = await window.claude.use('user'); me = u ? await u.id() : null; if (u && u.profiles && me) { const p = await u.profiles([me]); myName = (p && p[me] && p[me].name) || ''; } } catch (e) { /* names are optional */ }
  }
  async function refresh() {
    loading = true; draw(); await connect(); let list = [];
    if (db) { try { const s = await db.collection('arcade').get(); list = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(g => g && g.json); } catch (e) { list = []; } }
    const seen = new Set(list.map(g => g.id)); ls.get().forEach(g => { if (!seen.has(g.id)) list.push({ ...g, local: true }); });
    games = list; loading = false; draw();
  }
  function thumb() { try { ctx.renderer.render(ctx.scene, ctx.camera); const s = ctx.renderer.domElement, c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d'), k = Math.max(320 / s.width, 180 / s.height); g.fillStyle = '#0a0920'; g.fillRect(0, 0, 320, 180); g.drawImage(s, (320 - s.width * k) / 2, (180 - s.height * k) / 2, s.width * k, s.height * k); return c.toDataURL('image/jpeg', .7); } catch (e) { return ''; } }

  function publishDialog() {
    const name = h('input', { 'aria-label': 'Game name', value: (ctx.$('proj-name') && ctx.$('proj-name').value) || 'My game', maxlength: 60 }), by = h('input', { 'aria-label': 'Your maker name', value: myName || localStorage.getItem('nexus.maker') || '', placeholder: 'Your first name or a nickname', maxlength: 30 }), about = h('textarea', { rows: 2, 'aria-label': 'How to play', placeholder: 'How do you play? What is the goal?', maxlength: 200 });
    const from = ctx.project.remixOf;
    // Results for PFLX: off unless the maker turns it on. Nexus only suggests an amount; a PFLX host approves every award.
    const R = ctx.results, cap = (R && R.cap) || 100, pf = R ? R.clean(ctx.plus && ctx.plus.data && ctx.plus.data.pflx) : { send: false, perCorrect: 0, finish: 0 };
    const num = (label, v) => h('input', { type: 'number', min: 0, max: cap, step: 1, value: v, 'aria-label': label, style: 'width:6em;min-height:44px', oninput: e => { if (+e.target.value > cap) e.target.value = cap; if (+e.target.value < 0) e.target.value = 0; } });
    const pfOn = h('input', { type: 'checkbox', checked: pf.send, onchange: () => { pfBox.hidden = !pfOn.checked; } }), pfC = num('Suggested XC for each correct answer', pf.perCorrect), pfF = num('Suggested XC for finishing', pf.finish);
    const pfBox = h('div', { hidden: !pf.send, style: 'display:grid;gap:8px;margin:6px 0 0 28px' }, h('label', { class: 'ac-field' }, 'Suggested XC for each correct answer', pfC), h('label', { class: 'ac-field' }, 'Suggested XC for finishing', pfF),
      h('p', { class: 'hint' }, 'These are suggestions only, at most ' + cap + ' XC for one play. A PFLX host approves every award.'));
    const pfRow = R ? h('div', { class: 'ac-pflx' }, h('label', { class: 'st-check', style: 'min-height:44px;display:flex;align-items:center;gap:8px' }, pfOn, 'Send results to PFLX'), pfBox) : null;
    ctx.modal(h('div', null, h('h3', null, 'Put my game in the Arcade'), h('p', { class: 'hint' }, 'Everyone who can open this page will be able to play and remix it. Use a first name or nickname, not your full name.'),
      h('label', { class: 'ac-field' }, 'Game name', name), h('label', { class: 'ac-field' }, 'Made by', by), h('label', { class: 'ac-field' }, 'How to play', about), pfRow,
      from ? h('p', { class: 'ac-credit' }, 'Remix of “' + from.name + '” by ' + (from.byName || 'a classmate') + '. This credit stays on your game.') : null,
      h('div', { class: 'btns' }, h('button', { onclick: ctx.closeModal }, 'Cancel'), h('button', { class: 'primary', onclick: async () => {
        const nm = name.value.trim() || 'My game', maker = by.value.trim() || 'Anonymous'; try { localStorage.setItem('nexus.maker', maker); } catch (e) { /* fine */ }
        ctx.closeModal(); ctx.toast('Packing up your game…');
        if (R && ctx.plus && ctx.plus.data) { const set = R.clean({ send: pfOn.checked, perCorrect: pfC.value, finish: pfF.value }); if (set.send || ctx.plus.data.pflx) { ctx.plus.data.pflx = set; bus.emit('changed'); } }
        try { const p = await ctx.serializeProject({ glb: false }); p.name = nm; const json = JSON.stringify(p); if (json.length > MAX) return ctx.toast('This game is too big for the Arcade. Remove some imported models or pictures and try again.', { err: true });
          const g = { id: (ctx.project.arcadeId && games.some(x => x.id === ctx.project.arcadeId && x.by === me)) ? ctx.project.arcadeId : uid(), v: 1, name: nm, byName: maker, by: me || null, about: about.value.trim(), json, thumb: thumb(), at: Date.now(), plays: 0, from: from ? { id: from.id, name: from.name, byName: from.byName, ...(Array.isArray(from.chain) && from.chain.length ? { chain: from.chain.slice(0, 4).map(c => ({ id: c.id, name: c.name, byName: c.byName })) } : {}) } : null }; if (p.settings && p.settings.mode2d) g.two = { levels: Math.max(1, (p.plus && p.plus.game2d && Array.isArray(p.plus.game2d.levels) && p.plus.game2d.levels.length) || 1) };   /* optional: older Arcade entries do not have it */
          let cloud = false; await connect(); if (db) { try { const { id, ...doc } = g; await db.doc('arcade/' + id).set(doc); cloud = true; } catch (e) { cloud = false; } }
          if (!cloud) ls.set([g, ...ls.get().filter(x => x.id !== g.id)].slice(0, 12)); ctx.project.arcadeId = g.id;
          ctx.toast(cloud ? '“' + nm + '” is in the Arcade.' : '“' + nm + '” is saved on this device only. Sign in to share it with your class.'); if (open) refresh();
        } catch (e) { ctx.toast('Could not publish the game. Try again in a moment.', { err: true }); } } }, 'Publish'))));
  }
  async function keepMine() { if (stash) return; try { stash = await ctx.serializeProject({ glb: false }); } catch (e) { stash = null; } }
  async function start(g, remix) {
    let p; try { p = JSON.parse(g.json); } catch (e) { return ctx.toast('This game could not be opened.', { err: true }); }
    if (remix) { if (!await askConfirm(ctx, 'It opens as a copy in the World studio and replaces what is there now. Save your own project first if you need it.', { title: 'Remix “' + g.name + '”?', ok: 'Remix' })) return; stash = null; }
    else await keepMine();
    try { await ctx.loadProject(p, { quiet: true }); } catch (e) { return ctx.toast('This game could not be opened.', { err: true }); }
    if (remix) { const chain = [g.from ? { id: g.from.id, name: g.from.name, byName: g.from.byName || 'a classmate' } : null, ...((g.from && Array.isArray(g.from.chain)) ? g.from.chain : [])].filter(Boolean).slice(0, 4);   /* optional: who the game you remix was itself remixed from */
      ctx.project.remixOf = { id: g.id, name: g.name, byName: g.byName || 'a classmate', at: Date.now(), ...(chain.length ? { chain } : {}) }; ctx.project.arcadeId = null; if (ctx.plus && ctx.plus.data && ctx.plus.data.pflx) delete ctx.plus.data.pflx;   /* sending results is the new maker's own choice, off until they turn it on */ if (ctx.$('proj-name')) ctx.$('proj-name').value = 'Remix of ' + g.name; bus.emit('changed'); ctx.goStudio('world'); credit(); ctx.toast('You are remixing “' + g.name + '” by ' + (g.byName || 'a classmate') + '. Change anything. The credit stays with it.'); }
    else { if (ctx.results) ctx.results.setGame({ id: g.id, title: g.name, makerUid: g.by || '', local: !!g.local, pflx: (p.plus && p.plus.pflx) || null }); ctx.goStudio('world'); ctx.startPlay(); backPill(g); if (db && !g.local) { try { await db.doc('arcade/' + g.id).update({ plays: (g.plays || 0) + 1 }); } catch (e) { /* counting is optional */ } } }
  }
  // See inside: what a game is made of, before you take a copy. The copy keeps the maker's credit (ctx.project.remixOf), and publishing it shows "Remix of …".
  function inside(g) {
    let p = null; try { p = JSON.parse(g.json); } catch (e) { return ctx.toast('This game could not be opened.', { err: true }); }
    const objs = Array.isArray(p.objects) ? p.objects : [], count = (o, k) => { let n = 0; (function walk(x) { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(walk); if (typeof x[k] === 'string') n++; Object.values(x).forEach(walk); })(o); return n; };
    const blocks = p.blocks ? count(p.blocks, 'type') : 0, js = String(p.js || '').split('\n').filter(l => l.trim()).length, vibe = String(p.vibe || '').split('\n').filter(l => l.trim()).length;
    const g2 = p.plus && p.plus.game2d, levels = g2 && Array.isArray(g2.levels) ? g2.levels : [], decks = p.plus && Array.isArray(p.plus.decks) ? p.plus.decks : [], beats = p.story && Array.isArray(p.story.beats) ? p.story.beats.length : 0;
    const names = {}; objs.forEach(o => { const n = String(o.name || 'Thing').replace(/\s*\d+$/, ''); names[n] = (names[n] || 0) + 1; });
    const top = Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, c]) => c > 1 ? n + ' ×' + c : n).join(', ');
    const rows = [['Things in the world', objs.length + (top ? ' (' + top + ')' : '')], levels.length ? ['2D levels', levels.map((l, i) => (l && l.name) || 'Level ' + (i + 1)).join(', ')] : null, ['Code blocks', blocks || 'none'], vibe ? ['Vibe sentences', vibe] : null, js ? ['Lines of JavaScript', js] : null,
      decks.length ? ['Question decks', decks.map(d => String((d && d.name) || 'Deck') + ' (' + ((d && d.cards && d.cards.length) || 0) + ')').join(', ')] : null, beats ? ['Story beats', beats] : null].filter(Boolean);
    const chain = [g.from, ...((g.from && Array.isArray(g.from.chain)) ? g.from.chain : [])].filter(Boolean);
    ctx.modal(h('div', { class: 'ac-inside' }, h('h3', null, 'Inside “' + g.name + '”'), h('p', { class: 'ac-by' }, 'Made by ' + (g.byName || 'a classmate')),
      chain.length ? h('p', { class: 'ac-credit' }, 'Built on ' + chain.map(c => '“' + c.name + '” by ' + (c.byName || 'a classmate')).join(', then ') + '.') : null,
      g.about ? h('p', null, g.about) : null,
      h('dl', { style: 'display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px;margin:12px 0' }, rows.flatMap(([k, v]) => [h('dt', { style: 'opacity:.75' }, k), h('dd', { style: 'margin:0' }, String(v))])),
      h('p', { class: 'hint' }, 'Make your own copy to see how it works and change anything. Your copy keeps the credit to ' + (g.byName || 'the maker') + '.'),
      h('div', { class: 'btns' }, h('button', { onclick: ctx.closeModal }, 'Close'), h('button', { onclick: () => { ctx.closeModal(); start(g, false); } }, 'Play'), h('button', { class: 'primary', onclick: () => { ctx.closeModal(); start(g, true); } }, 'Make my own copy'))), { label: 'See inside' });
  }
  // Play a game from the shelf with other people: a lobby with a six-digit code. It runs on a copy, so nobody's own project changes.
  let lobbied = false;
  async function lobby(g) { if (!ctx.collab || !ctx.collab.lobby) return ctx.toast('Lobbies need you to be signed in.', { err: true }); lobbied = true; const code = await ctx.collab.lobby({ host: true }); if (!code) lobbied = false; }
  let pill = null;
  function backPill(g) { if (pill) pill.remove(); pill = h('div', { class: 'ac-pill', role: 'status' }, h('span', null, 'Playing “' + g.name + '” by ' + (g.byName || 'a classmate')), btn('Launch lobby', () => { if (ctx.playing) ctx.stopPlay(); lobby(g); }, 'Get a six-digit code so others can join and play this with you'), btn('See inside', () => { endPlay(false); inside(g); }, 'See what this game is made of and make your own copy'), btn('Back to the Arcade', () => endPlay(true), null, 'primary')); document.body.append(pill); }
  async function endPlay(back) { if (pill) { pill.remove(); pill = null; } if (ctx.playing) ctx.stopPlay(); if (ctx.results) ctx.results.setGame(null); if (lobbied) { lobbied = false; if (ctx.collab && ctx.collab.live) { try { await ctx.collab.leave({ quiet: true }); } catch (e) { /* already gone */ } } }   /* leave the lobby before the player's own project comes back, so it is never written into the lobby */ if (back) { if (stash) { try { await ctx.loadProject(stash, { quiet: true }); } catch (e) { /* keep what is loaded */ } stash = null; } ctx.goStudio('arcade'); } }
  async function remove(g) { if (!await askConfirm(ctx, 'Take “' + g.name + '” out of the Arcade?', { ok: 'Take it out', danger: true })) return; if (g.local) ls.set(ls.get().filter(x => x.id !== g.id)); else if (db) { try { await db.doc('arcade/' + g.id).delete(); } catch (e) { return ctx.toast('Only the maker can remove a game.', { err: true }); } } refresh(); }

  function bar() { top.replaceChildren(ctx.pageTabs('arcade'), h('input', { type: 'search', class: 'ac-search', placeholder: 'Search games…', 'aria-label': 'Search games', value: q, oninput: e => { q = e.target.value.trim().toLowerCase(); grid(); } }),
    h('label', null, 'Show ', h('select', { 'aria-label': 'Sort games', onchange: e => { sort = e.target.value; grid(); } }, [['new', 'Newest'], ['plays', 'Most played'], ['mine', 'My games'], ['remix', 'Remixes']].map(([k, l]) => h('option', { value: k, selected: k === sort }, l)))),
    h('span', { class: 'st-spacer' }), btn('Refresh', refresh, 'Look for new games'), btn('Put my game in the Arcade', publishDialog, 'Share the world you are building so others can play and remix it', 'primary')); }
  const shelf = h('div', { class: 'ac-grid' });
  // A 2D game says so on its card, with its level count. Entries published before this field existed are read once from their saved project.
  const twoOf = g => { if (g.two && typeof g.two === 'object') return { levels: Math.max(1, Math.min(99, +g.two.levels || 1)) }; if (g._two !== undefined) return g._two; let t = null; if (typeof g.json === 'string' && g.json.includes('"mode2d":true')) { let n = 1; try { const pj = JSON.parse(g.json); n = (pj.plus && pj.plus.game2d && Array.isArray(pj.plus.game2d.levels) && pj.plus.game2d.levels.length) || 1; } catch (e) { n = 1; } t = { levels: n }; } Object.defineProperty(g, '_two', { value: t, enumerable: false, writable: true }); return t; };
  function grid() {
    let list = games.filter(g => !q || (g.name + ' ' + (g.byName || '') + ' ' + (g.about || '')).toLowerCase().includes(q));
    if (sort === 'mine') list = list.filter(g => g.local || (me && g.by === me)); if (sort === 'remix') list = list.filter(g => g.from);
    list.sort((a, b) => sort === 'plays' ? (b.plays || 0) - (a.plays || 0) : (b.at || 0) - (a.at || 0));
    shelf.replaceChildren(...(loading ? [h('p', { class: 'hint' }, 'Looking for games…')] : list.length ? list.map(g => { const kids = games.filter(x => x.from && x.from.id === g.id).length;
      return h('article', { class: 'ac-card' }, g.thumb ? h('img', { src: g.thumb, alt: '', loading: 'lazy' }) : h('div', { class: 'ac-nothumb' }, '▶'),
        h('div', { class: 'ac-info' }, h('h4', null, g.name, twoOf(g) ? h('span', { class: 'ac-tag chip nx-chip', 'data-tone': 'info', style: 'margin-left:8px;font-size:11px;font-weight:600;vertical-align:middle', title: 'A 2D side-scrolling game' }, '2D · ' + twoOf(g).levels + (twoOf(g).levels === 1 ? ' level' : ' levels')) : null), h('p', { class: 'ac-by' }, 'by ' + (g.byName || 'a classmate') + ' · ' + ago(g.at || Date.now()) + (g.local ? ' · this device only' : '')),
          g.from ? h('p', { class: 'ac-credit' }, 'Remix of “' + g.from.name + '” by ' + (g.from.byName || 'a classmate')) : null, g.about ? h('p', { class: 'ac-about' }, g.about) : null,
          h('p', { class: 'ac-stats' }, (g.plays || 0) + (g.plays === 1 ? ' play' : ' plays') + (kids ? ' · ' + kids + (kids === 1 ? ' remix' : ' remixes') : '')),
          h('div', { class: 'btns' }, btn('▶ Play', () => start(g, false), 'Play ' + g.name, 'primary'), btn('See inside', () => inside(g), 'See what this game is made of, then make your own copy. The maker is credited.'), (g.local || (me && g.by === me)) ? btn('Remove', () => remove(g), 'Take this game out of the Arcade') : null))); })
      : [h('div', { class: 'sd-card ac-empty' }, h('h4', null, games.length ? 'No games match' : 'The Arcade is empty'), h('p', null, games.length ? 'Try a different search or filter.' : 'Be the first. Build a world with a goal in the World studio, press Run to test it, then put it here for your class to play and remix.'), games.length ? null : btn('Put my game in the Arcade', publishDialog, null, 'primary'))]));
  }
  function draw() { if (!open) return; bar(); grid(); if (!shelf.isConnected) body.replaceChildren(h('div', { class: 'ac-head' }, h('h2', null, 'Arcade'), h('p', null, 'Games made in Nexus Studio by the people who share this page. Play one, then see inside: you can make your own copy to change, and it keeps a credit to the game it came from.')), shelf); }

  // the credit travels with the project and is shown while you build
  const credit = () => { const r = ctx.project.remixOf; if (ctx.hud && ctx.hud.status) ctx.hud.status('world', r && r.name ? [{ k: 'REMIX OF', v: '“' + String(r.name).slice(0, 40) + '” by ' + String(r.byName || 'a classmate').slice(0, 30) }] : [], 'remix'); };
  bus.on('project-loaded', credit); bus.on('studio', credit); setTimeout(credit, 1500);
  ctx.openArcade = () => { if (ctx.playing) ctx.stopPlay(); if (pill) { pill.remove(); pill = null; } open = true; root.hidden = false; draw(); refresh(); };
  ctx.closeArcade = () => { open = false; root.hidden = true; };
  bus.on('mode', () => { if (pill && !ctx.playing) { /* the game ended or was stopped: keep the pill so the player can go back */ } });
  ctx.arcade = { get games() { return games; }, refresh, publish: publishDialog, start, endPlay, inside, lobby, credit: () => ctx.project.remixOf || null };
}
