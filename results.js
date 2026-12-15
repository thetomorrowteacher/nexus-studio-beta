// Nexus Studio — game results for PFLX. Nexus never pays X-Coin and touches no balance: it only writes a record of how a play went,
// with a SUGGESTED amount, and a PFLX host approves every award.
//   The maker turns it on per game when publishing to the Arcade ("Send results to PFLX", off by default). The setting travels with the game
//   in ctx.plus.data.pflx = { send, perCorrect, finish } (optional; old games do not have it).
//   When a play of a published game ends (win, game over, or the player stops / the lobby closes), this device writes ONE record for its own
//   player into the db collection 'game_results'. Nothing is written when the setting is off, when the game is not a published Arcade game
//   (a maker testing their own unpublished game), or when db / the signed-in user are not available. Failures are silent.
export const XC_CAP = 100;
const int = (v, max = XC_CAP) => Math.max(0, Math.min(max, Math.round(+v || 0)));
export const cleanPflx = p => (p && typeof p === 'object' ? { send: !!p.send, perCorrect: int(p.perCorrect), finish: int(p.finish) } : { send: false, perCorrect: 0, finish: 0 });
export const suggestXc = (set, correct, finished) => { const s = cleanPflx(set); return Math.min(XC_CAP, int(s.perCorrect * Math.max(0, correct | 0)) + (finished ? s.finish : 0)); };

export function initResults(ctx) {
  const { bus } = ctx;
  let game = null, sent = false, db = null, uid = null, ready = null;
  const connect = () => ready || (ready = (async () => {
    try { db = window.claude && window.claude.use ? await window.claude.use('db') : null; } catch (e) { db = null; }
    try { const u = window.claude && window.claude.use ? await window.claude.use('user') : null; uid = u ? await u.id() : null; } catch (e) { uid = null; }
  })());
  const settings = () => cleanPflx(game && game.pflx ? game.pflx : (ctx.plus && ctx.plus.data && ctx.plus.data.pflx));
  // the published game being played: { id, title, makerUid, local, pflx? }. null = not a published game (the editor, a draft).
  function setGame(g) {
    if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !g.id) { game = null; return; }
    game = { id: g.id.slice(0, 40), title: String(g.title || g.name || 'Game').slice(0, 60), makerUid: typeof g.makerUid === 'string' ? g.makerUid.slice(0, 80) : '', local: !!g.local, pflx: g.pflx ? cleanPflx(g.pflx) : null };
  }
  function note(text) {
    const card = document.querySelector('#endcard.on > div');
    if (card) { let el = card.querySelector('.rs-note'); if (!el) { el = document.createElement('p'); el.className = 'rs-note hint'; el.setAttribute('role', 'status'); el.style.cssText = 'margin-top:10px;font-size:13px;opacity:.85'; card.append(el); } el.textContent = text; }
    else ctx.toast(text);
  }
  const clearNote = () => { const el = document.querySelector('#endcard .rs-note'); if (el) el.remove(); };
  // what is true at the moment the play ends (taken at once: the lobby and the game may be gone a moment later)
  function context() { const lp = ctx.livePlay, lobby = !!(lp && lp.on && ctx.collab && ctx.collab.live), stand = lobby && lp.standing ? lp.standing() : { rank: 1, of: 1 };
    return { g: game ? { ...game } : null, set: settings(), stand, code: lobby ? String(ctx.collab.code || '') || null : null, ts: Date.now() }; }
  // the record for this player; null when nothing may be written
  function build(st, c = context(), player = uid) {
    const { g, set } = c; if (!g || g.local || !set.send || !player || !st) return null;
    const correct = Math.max(0, st.correct | 0), incorrect = Math.max(0, st.incorrect | 0), total = correct + incorrect, finished = !!st.finished;
    return { id: `${g.id}-${player}-${c.ts}`, gameId: g.id, gameTitle: g.title, makerUid: g.makerUid, playerUid: player, playedAt: new Date(c.ts).toISOString(), correct, incorrect, accuracy: total ? +(correct / total).toFixed(4) : 0,
      levelReached: Math.max(1, st.level | 0), finished, rank: Math.max(1, c.stand.rank | 0), of: Math.max(1, c.stand.of | 0), suggestedXc: suggestXc(set, correct, finished), lobbyCode: c.code };
  }
  async function end(st) {
    if (sent || !game || !st || (!st.finished && !st.over && st.secs < 3)) return null;
    const c = context(); if (c.g.local || !c.set.send) return null;
    sent = true;                                   // one record per play, whatever ends it
    try { await connect(); if (!db || !uid) return null; const rec = build(st, c, uid); if (!rec) return null;
      await db.doc('game_results/' + rec.id).set(rec); note('Sent to PFLX for approval'); bus.emit('game-result', rec); return rec;
    } catch (e) { return null; }
  }
  bus.on('play-start', () => { sent = false; clearNote(); });
  bus.on('play-end', st => { end(st); });
  ctx.results = { setGame, game: () => (game ? { ...game } : null), settings, cap: XC_CAP, clean: cleanPflx, suggest: suggestXc, end, build };
}
