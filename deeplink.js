// Nexus Studio — open a studio (and a tool in it) from the address.
//   ?studio=design            opens the Design studio
//   ?studio=sound&tool=step-sequencer   opens Sound and turns on that tab or tool (lit for a moment so it is easy to find);
//   a button that adds something (for example Rectangle) is lit and focused, not pressed
// Studio names may be ids (world, design, art, sound, video, board, storyboard, story, chars, script, plan, post, arcade)
// or plain words (3d, games, whiteboard, characters, pre-production, post-production…). A Core Pathways module sidebar
// uses this to put students straight into the studio its step needs.
const ALIAS = { '3d': 'world', games: 'world', '3d-games': 'world', world: 'world', whiteboard: 'board', board: 'board', storyboard: 'storyboard',
  story: 'story', 'story-world': 'story', characters: 'chars', character: 'chars', chars: 'chars', script: 'script', design: 'design', art: 'art',
  sound: 'sound', music: 'sound', video: 'video', arcade: 'arcade', plan: 'plan', 'pre-production': 'plan', preproduction: 'plan', preprod: 'plan',
  post: 'post', 'post-production': 'post', postproduction: 'post', postprod: 'post' };
const norm = s => String(s || '').trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '');

export function studioFromName(name) { return ALIAS[norm(name)] || null; }

// find a tool control: a data attribute or id that matches, else a button whose label or text is the tool's name
export function findTool(root, tool) {
  const t = norm(tool), words = t.replace(/-/g, ' ');
  if (!t) return null;
  const vis = el => el && el.offsetParent !== null && !el.disabled;
  const scopes = [root, document].filter(Boolean);
  for (const sc of scopes) {
    for (const sel of [`[data-tool="${t}"]`, `[data-cmd="${t}"]`, `[data-mode="${t}"]`, `[data-id="${t}"]`, `#${CSS.escape(t)}`]) {
      const el = [...sc.querySelectorAll(sel)].find(vis); if (el) return el;
    }
    const btns = [...sc.querySelectorAll('button,[role=button],[role=tab],a')].filter(vis);
    const name = b => (b.getAttribute('aria-label') || b.getAttribute('data-tip') || b.textContent || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const el = btns.find(b => name(b) === words) || btns.find(b => name(b).startsWith(words));
    if (el) return el;
  }
  return null;
}

export function initDeepLink(ctx) {
  let q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
  const want = q.get('studio'), tool = q.get('tool');
  if (!want) return;
  const id = studioFromName(want);
  if (!id) { console.warn('Nexus: unknown studio in the address:', want); return; }
  const go = () => {
    try { ctx.closeHomePage && ctx.closeHomePage(); ctx.goStudio(id); } catch (e) { console.warn('Nexus: could not open studio', id, e); return; }
    if (!tool) return;
    let tries = 0;
    const tick = () => {
      const root = document.getElementById(id === 'plan' ? 'preprod' : id) || document.querySelector('.studio:not([hidden])');
      const el = findTool(root, tool);
      if (el) {
        // switch on tabs, modes and toggles; a plain button that makes something (Rectangle, Add track…) is only pointed at,
        // so opening the same link again never adds a second copy
        const isMode = el.matches('[role=tab],[role=radio],[aria-pressed],[aria-selected],[data-tool],[data-mode]');
        if (isMode) el.click(); else el.focus({ preventScroll: true });
        // some panels redraw on a click, so light up whatever now stands for the tool
        setTimeout(() => { const now = el.isConnected ? el : findTool(root, tool); if (!now) return; now.classList.add('acad-glow'); now.scrollIntoView({ block: 'nearest', inline: 'nearest' }); setTimeout(() => now.classList.remove('acad-glow'), 4500); }, 120);
        ctx.lastDeepLink = { studio: id, tool: norm(tool), at: Date.now() };
        return;
      }
      if (++tries < 20) setTimeout(tick, 250); else console.warn('Nexus: no tool named', tool, 'in', id);
    };
    setTimeout(tick, 400);
  };
  // wait until the saved session is back, so it does not move us away again
  let n = 0; const wait = () => { if (ctx.booting === false || ++n > 120) setTimeout(go, 300); else setTimeout(wait, 100); }; wait();
}
