// Nexus Studio — genre workspaces for the writing surfaces (Story & World, Script).
// A genre re-tints only the writing card, the manuscript paper and the backdrop behind them, and gives titles a display
// font to match. The interface skin keeps the chrome; a PFLX Reality Warp switches the genre colours off while it is on
// (hud.css: html:not([data-warp])). Saved per project as project.lore.genre = { id, base?, accent?, font? }.
import { h } from './ui.js';

// Display fonts are fetched from Google Fonts the first time any genre is used. Every stack falls back to a system font.
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Fraunces:opsz,wght@9..144,600&family=Orbitron:wght@600&family=Comfortaa:wght@600&family=IM+Fell+English&display=swap';
export const FONTS = {
  gothic: ['Engraved capitals', '"Cinzel", "Trajan Pro", Georgia, serif'],
  cozy: ['Storybook serif', '"Fraunces", Georgia, serif'],
  space: ['Starship', '"Orbitron", "Eurostile", system-ui, sans-serif'],
  solar: ['Rounded', '"Comfortaa", "Varela Round", system-ui, sans-serif'],
  hist: ['Old print', '"IM Fell English", "Iowan Old Style", Georgia, serif'],
  serif: ['Book serif', 'Georgia, "Times New Roman", serif'],
};
export const GENRES = [
  { id: 'gothic', name: 'Gothic horror', hint: 'Candlelight, crimson and long shadows', font: 'gothic', sw: ['#17101a', '#e0566e'] },
  { id: 'cozy', name: 'Cozy fantasy', hint: 'Warm lamplight, moss and honey', font: 'cozy', sw: ['#1d1a12', '#f2b544'] },
  { id: 'space', name: 'Space opera', hint: 'Starfields and bright signal blue', font: 'space', sw: ['#0a0f22', '#6ec8ff'] },
  { id: 'solar', name: 'Solarpunk', hint: 'Leaf green, sunlight and clean air', font: 'solar', sw: ['#0f1d16', '#8fe07a'] },
  { id: 'hist', name: 'Historical', hint: 'Parchment, ink and sealing wax', font: 'hist', sw: ['#1c1712', '#d6a46a'] },
  { id: 'custom', name: 'Custom', hint: 'Start from one of these and pick your own accent and title font', font: 'serif', sw: ['#1c2752', '#a78bfa'] },
];
// The same colours as hud.css, as a palette other studios can take (paper, ink, dim, accent, light accent, light paper).
export const SWATCH = {
  gothic: ['#17101a', '#efe6ea', '#c9b6bf', '#e0566e', '#9c1f35', '#f6f0ee'],
  cozy: ['#1d1a12', '#f5ecd8', '#d4c5a3', '#f2b544', '#7a5a00', '#fbf6ea'],
  space: ['#0a0f22', '#e8f0ff', '#a9b9e6', '#6ec8ff', '#1f5fbf', '#f2f5fc'],
  solar: ['#0f1d16', '#eaf7ec', '#b3d4bb', '#8fe07a', '#2c7a1f', '#f3faf1'],
  hist: ['#1c1712', '#efe5d3', '#cdbb9c', '#d6a46a', '#8a4e14', '#f7f0e1'],
};
// Design's own font keys that sit closest to each genre's title font.
export const DESIGN_FONT = { gothic: 'serif', cozy: 'serif', hist: 'serif', space: 'display', solar: 'clean' };
const ok = id => GENRES.some(g => g.id === id);
const hexOk = c => /^#[0-9a-f]{6}$/i.test(String(c || ''));

export function initGenre(ctx) {
  let fontsIn = false;
  const loadFonts = () => { if (fontsIn || document.getElementById('nx-genre-fonts')) return; fontsIn = true; document.head.append(h('link', { id: 'nx-genre-fonts', rel: 'stylesheet', href: FONT_URL })); };
  const get = () => { const g = ctx.project && ctx.project.lore && ctx.project.lore.genre; return g && ok(g.id) ? g : null; };
  const roots = () => ['story', 'script'].map(id => document.getElementById(id)).filter(Boolean);
  function apply() {
    const g = get(); roots().forEach(r => {
      ['--g-ac', '--g-font'].forEach(p => r.style.removeProperty(p));
      if (!g) { delete r.dataset.genre; return; }
      loadFonts(); const base = g.id === 'custom' ? (ok(g.base) && g.base !== 'custom' ? g.base : 'space') : g.id;
      r.dataset.genre = base; r.dataset.genreName = g.id;
      r.style.setProperty('--g-font', FONTS[g.id === 'custom' && FONTS[g.font] ? g.font : GENRES.find(x => x.id === base).font][1]);
      if (g.id === 'custom' && hexOk(g.accent)) r.style.setProperty('--g-ac', g.accent);
    });
  }
  function set(g) { if (!ctx.project) return; const lore = ctx.project.lore && typeof ctx.project.lore === 'object' ? ctx.project.lore : (ctx.project.lore = { entries: [] });
    if (!Array.isArray(lore.entries)) lore.entries = [];
    if (!g || !ok(g.id)) delete lore.genre; else lore.genre = { id: g.id, ...(g.id === 'custom' ? { base: ok(g.base) && g.base !== 'custom' ? g.base : 'space', accent: hexOk(g.accent) ? g.accent : null, font: FONTS[g.font] ? g.font : 'serif' } : {}) };
    apply(); ctx.bus.emit('changed'); ctx.bus.emit('genre', lore.genre || null); }

  // The picker: one card per genre with a live sample of the paper, ink, accent and title font.
  function open() { if (!ctx.modal) return; loadFonts(); const cur = get();
    let custom = { base: (cur && cur.base) || 'space', accent: (cur && cur.accent) || '#a78bfa', font: (cur && cur.font) || 'serif' };
    const card = g => h('button', { type: 'button', class: 'gn-card', 'data-genre': g.id === 'custom' ? custom.base : g.id, 'aria-pressed': String(!!cur && cur.id === g.id), style: g.id === 'custom' ? '--g-ac:' + custom.accent + ';--g-font:' + FONTS[custom.font][1] : '--g-font:' + FONTS[g.font][1],
      onclick: () => { set(g.id === 'custom' ? { id: 'custom', ...custom } : { id: g.id }); ctx.closeModal(); ctx.toast && ctx.toast(g.name + ' is on for this project\'s writing pages.'); } },
      h('span', { class: 'gn-sample', 'aria-hidden': 'true' }, h('b', null, 'Chapter One'), h('i', null, 'The first line of your story…')), h('strong', null, g.name), h('small', null, g.hint));
    const grid = h('div', { class: 'gn-grid', role: 'group', 'aria-label': 'Genre' }, GENRES.map(card));
    const redraw = () => grid.replaceChildren(...GENRES.map(card));
    const customRow = h('div', { class: 'gn-custom' }, h('h4', { class: 'nx-eyebrow' }, 'Custom'),
      h('label', null, 'Start from ', h('select', { 'aria-label': 'Custom genre starts from', onchange: e => { custom.base = e.target.value; redraw(); } }, GENRES.filter(g => g.id !== 'custom').map(g => h('option', { value: g.id, selected: g.id === custom.base }, g.name)))),
      h('label', null, 'Accent ', h('input', { type: 'color', 'aria-label': 'Custom accent colour', value: custom.accent, oninput: e => { custom.accent = e.target.value; redraw(); } })),
      h('label', null, 'Title font ', h('select', { 'aria-label': 'Custom title font', onchange: e => { custom.font = e.target.value; redraw(); } }, Object.entries(FONTS).map(([k, f]) => h('option', { value: k, selected: k === custom.font }, f[0])))));
    ctx.modal(h('div', { class: 'gn-dlg' }, h('h3', null, 'Genre workspace'),
      h('p', { class: 'hint' }, 'Gives this project\'s writing pages a look to match the story: paper, ink, a backdrop and a title font. Saved with the project. The rest of Nexus keeps your skin, and a Reality Warp from PFLX shows instead while it is on.'),
      grid, customRow, h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => { set(null); ctx.closeModal(); } }, 'No genre'), h('button', { type: 'button', class: 'primary', onclick: () => ctx.closeModal() }, 'Done'))), { label: 'Genre workspace' }); }

  ctx.bus.on('project-loaded', () => setTimeout(apply, 0)); ctx.bus.on('shared-part', p => { if (p === 'lore') setTimeout(apply, 0); });
  ctx.bus.on('studio', () => apply()); setTimeout(apply, 0);
  // What other studios are offered: a palette, a title font and a name. A custom accent replaces the genre's accent.
  function suggest() { const g = get(); if (!g) return null; const base = g.id === 'custom' ? (ok(g.base) && g.base !== 'custom' ? g.base : 'space') : g.id;
    const c = SWATCH[base].slice(); if (g.id === 'custom' && hexOk(g.accent)) { c[3] = g.accent; c[4] = g.accent; }
    return { id: g.id, base, name: GENRES.find(x => x.id === g.id).name, colors: c, accent: c[3], font: FONTS[g.id === 'custom' && FONTS[g.font] ? g.font : GENRES.find(x => x.id === base).font][1], designFont: DESIGN_FONT[base] || 'display' }; }
  ctx.genre = { get, set, open, apply, suggest, list: () => GENRES.map(g => ({ ...g })) };
  if (ctx.addCommand) ctx.addCommand({ id: 'genre:open', label: 'Genre workspace: a look for your writing pages', run: open });
}
