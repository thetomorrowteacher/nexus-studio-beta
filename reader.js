// Nexus Studio — reader effects: the story as one page to read, in the genre workspace's colours and title font, with an
// ambience track per chapter taken from the student's own Sound work (the song, or recordings in Sound) and a gentle text
// effect per chapter. Readers press the sound button to hear it (nothing plays on its own), and reduced motion turns the
// effects off. Saved in project.lore.reader { ch: { chapterId: { amb: library id, fx } } }. The page is one self-contained
// file: the student saves or previews it here, and it goes public only through the teacher-approved publish flow.
import { h } from './ui.js';

const x = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const FX = [['', 'No effect'], ['rise', 'Paragraphs rise in'], ['type', 'Typewriter opening'], ['glow', 'Names glow'], ['drift', 'Floating title'], ['flicker', 'Candlelight flicker'], ['tide', 'Slow colour tide']];
const plain = s => String(s || '').replace(/\[\[([^\]|]+)(\|([^\]]*))?\]\]/g, (m, a, b, c) => c || a).replace(/@([A-Za-z][\w’'-]*)/g, (m, a) => a.replace(/_/g, ' '));

// Shrink a track for the page: mono, 16 kHz, at most 40 seconds, as a WAV data URL (about 1.3 MB).
export async function shrink(blob, maxSec = 40) { const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext; const ac = new (window.AudioContext || window.webkitAudioContext)();
  try { const buf = await ac.decodeAudioData(await blob.arrayBuffer()), rate = 16000, len = Math.min(buf.duration, maxSec), oc = new AC(1, Math.ceil(len * rate), rate), src = oc.createBufferSource(); src.buffer = buf; src.connect(oc.destination); src.start(); const out = await oc.startRendering(), d = out.getChannelData(0);
    const n = d.length, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const fade = Math.min(1, i / (rate * .8), (n - i) / (rate * .8)); b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i] * fade)) * 32767, true); }
    const bytes = new Uint8Array(b.buffer); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return 'data:audio/wav;base64,' + btoa(s); } finally { ac.close && ac.close(); } }

export function readerHtml({ title, author, chapters, colors, font, names = [], tracks = {} }) {
  const [paper, ink, dim, accent] = colors || ['#14161c', '#ece6d8', '#9a948a', '#c9a227'];
  const nameRe = names.length ? new RegExp('\\b(' + names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|') + ')\\b', 'g') : null;
  const para = (t, glow) => { let s = x(t); if (glow && nameRe) s = s.replace(nameRe, '<span class="nm">$1</span>'); return '<p>' + s + '</p>'; };
  const body = chapters.map((c, i) => '<section class="ch fx-' + (c.fx || 'none') + '" data-amb="' + x(c.amb || '') + '" id="c' + (i + 1) + '"><h2><small>Chapter ' + (i + 1) + '</small><span>' + x(c.name) + '</span></h2>' +
    String(c.body || '').split(/\n{2,}|\n/).filter(p => p.trim()).map((p, j) => para(p, c.fx === 'glow')).join('') + '</section>').join('');
  const audios = Object.entries(tracks).map(([k, url]) => '<audio id="a-' + x(k) + '" src="' + url + '" loop preload="auto"></audio>').join('');
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + x(title) + '</title>' +
    (font && /Cinzel|Fraunces|Orbitron|Comfortaa|IM Fell/.test(font) ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Fraunces:opsz,wght@9..144,600&family=Orbitron:wght@600&family=Comfortaa:wght@600&family=IM+Fell+English&display=swap">' : '') +
    '<style>:root{--paper:' + paper + ';--ink:' + ink + ';--dim:' + dim + ';--ac:' + accent + ';--title:' + (font || 'Georgia, serif') + '}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:19px/1.75 Georgia,"Iowan Old Style",serif}' +
    'header{min-height:70vh;display:grid;place-content:center;text-align:center;padding:10vh 6vw;background:radial-gradient(ellipse at 50% 40%,color-mix(in srgb,var(--ac) 22%,transparent),transparent 70%)}header h1{font-family:var(--title);font-size:clamp(36px,7vw,76px);margin:0;letter-spacing:.02em}header p{color:var(--dim)}' +
    'main{max-width:680px;margin:0 auto;padding:0 6vw 30vh}.ch{padding:14vh 0 4vh}.ch h2{font-family:var(--title);font-weight:600;font-size:clamp(26px,4vw,40px);line-height:1.15;margin:0 0 1.2em}.ch h2 small{display:block;font:600 12px/1 system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:var(--ac);margin-bottom:12px}' +
    '.nm{color:var(--ac);text-shadow:0 0 12px color-mix(in srgb,var(--ac) 60%,transparent)}nav{position:fixed;right:16px;bottom:16px;display:flex;gap:8px}nav button{font:600 14px system-ui,sans-serif;padding:10px 16px;border-radius:999px;border:1px solid color-mix(in srgb,var(--ink) 30%,transparent);background:color-mix(in srgb,var(--paper) 85%,var(--ink));color:var(--ink);cursor:pointer}nav button:focus-visible{outline:3px solid var(--ac);outline-offset:2px}' +
    'footer{text-align:center;color:var(--dim);font:13px system-ui,sans-serif;padding:40px}' +
    '@media (prefers-reduced-motion:no-preference){.fx-rise p{opacity:0;transform:translateY(18px);transition:opacity .9s ease,transform .9s ease}.fx-rise p.in{opacity:1;transform:none}' +
    '.fx-drift h2 span{display:inline-block;animation:drift 6s ease-in-out infinite alternate}@keyframes drift{to{transform:translateY(-6px) rotate(-.6deg)}}' +
    '.fx-flicker{animation:flick 5s infinite}@keyframes flick{0%,100%{filter:brightness(1)}47%{filter:brightness(.92)}50%{filter:brightness(1.04)}53%{filter:brightness(.95)}}' +
    '.fx-tide{background:linear-gradient(180deg,transparent,color-mix(in srgb,var(--ac) 10%,transparent),transparent);background-size:100% 300%;animation:tide 14s ease-in-out infinite alternate}@keyframes tide{to{background-position:0 100%}}' +
    '.fx-type p:first-of-type{border-right:2px solid var(--ac);padding-right:2px}}</style></head><body>' +
    '<header><h1>' + x(title) + '</h1>' + (author ? '<p>by ' + x(author) + '</p>' : '') + '<p>' + chapters.length + ' chapter' + (chapters.length === 1 ? '' : 's') + (Object.keys(tracks).length ? ' · with sound' : '') + '</p></header><main>' + body + '</main>' + audios +
    (Object.keys(tracks).length ? '<nav><button id="snd" aria-pressed="false">Sound: off</button></nav>' : '') + '<footer>Made in Nexus Studio</footer>' +
    '<script>(function(){var red=matchMedia("(prefers-reduced-motion: reduce)").matches,on=false,cur=null,btn=document.getElementById("snd");' +
    'function fade(a,to){if(!a)return;var s=a.volume,t0=performance.now();if(to>0&&a.paused){a.volume=0;a.play().catch(function(){})}(function st(t){var k=Math.min(1,(t-t0)/1200);a.volume=s+(to-s)*k;if(k<1)requestAnimationFrame(st);else if(to===0)a.pause()})(t0)}' +
    'function setAmb(k){var a=k?document.getElementById("a-"+k):null;if(a===cur)return;fade(cur,0);cur=a;if(on)fade(cur,.55)}' +
    'if(btn)btn.onclick=function(){on=!on;btn.textContent="Sound: "+(on?"on":"off");btn.setAttribute("aria-pressed",String(on));if(on)fade(cur,.55);else fade(cur,0)};' +
    'var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting&&e.target.classList.contains("ch"))setAmb(e.target.dataset.amb);if(e.isIntersecting&&e.target.tagName==="P")e.target.classList.add("in")})},{rootMargin:"-40% 0px -40% 0px"});' +
    'document.querySelectorAll(".ch").forEach(function(s){io.observe(s)});var io2=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)e.target.classList.add("in")})},{threshold:.15});document.querySelectorAll(".fx-rise p").forEach(function(p){io2.observe(p)});' +
    'if(!red)document.querySelectorAll(".fx-type").forEach(function(s){var p=s.querySelector("p");if(!p)return;var full=p.textContent,done=false;var o=new IntersectionObserver(function(es){if(done||!es[0].isIntersecting)return;done=true;p.textContent="";var i=0;(function tick(){p.textContent=full.slice(0,i+=2);if(i<full.length)setTimeout(tick,22);else p.style.borderRight="0"})()});o.observe(p)});' +
    '})();</' + 'script></body></html>';
}

export function initReader(ctx) {
  const L = () => ctx.project.lore || { entries: [] };
  const R = () => { const l = L(); if (!l.reader || typeof l.reader !== 'object') l.reader = {}; if (!l.reader.ch || typeof l.reader.ch !== 'object') l.reader.ch = {}; return l.reader; };
  const tracks = () => (ctx.library ? ctx.library.list().filter(i => i.kind === 'audio' && String(i.id).startsWith('sound:')) : []);
  async function build() { const l = L(), chs = l.entries.filter(e => e.type === 'chapter' && !(e.spoil)), r = R(), g = ctx.genre && ctx.genre.suggest ? ctx.genre.suggest() : null, used = {}, all = tracks();
    for (const c of chs) { const k = r.ch[c.id] && r.ch[c.id].amb; if (k && !used[k]) { const it = all.find(t => t.id === k); if (it) try { used[k] = await shrink(await ctx.library.toBlob(it)); } catch (e) { /* skip a track that will not read */ } } }
    const key = k => String(k).replace(/[^\w-]/g, '_'), tr = {}; Object.entries(used).forEach(([k, v]) => { tr[key(k)] = v; });
    return readerHtml({ title: (ctx.compile && ctx.compile.title ? ctx.compile.title() : 'My story'), author: ctx.compile && ctx.compile.author ? ctx.compile.author() : '', colors: g ? g.colors : null, font: g ? g.font : null,
      names: l.entries.filter(e => e.type !== 'chapter' && !e.spoil).flatMap(e => [e.name].concat(e.aliases || [])).filter(n => n && n.length > 2),
      chapters: chs.map(c => ({ name: c.name, body: plain(c.body), fx: (r.ch[c.id] || {}).fx || '', amb: used[(r.ch[c.id] || {}).amb] ? key(r.ch[c.id].amb) : '' })), tracks: tr }); }
  function open() { const l = L(), chs = l.entries.filter(e => e.type === 'chapter'), r = R(), ts = tracks();
    if (!chs.length) return ctx.toast('Write a chapter first: reader effects are set per chapter.');
    const row = c => { const s = r.ch[c.id] || (r.ch[c.id] = {}); return h('li', { class: 'rd-row' }, h('b', null, c.name), c.spoil ? h('small', { class: 'hint' }, 'Spoiler-locked: left out') : null,
      h('label', { class: 'wr-f' }, 'Ambience', h('select', { onchange: ev => { s.amb = ev.target.value || undefined; ctx.bus.emit('changed'); } }, h('option', { value: '' }, 'Silence'), ts.map(t => h('option', { value: t.id, selected: s.amb === t.id }, t.name)))),
      h('label', { class: 'wr-f' }, 'Text effect', h('select', { onchange: ev => { s.fx = ev.target.value || undefined; ctx.bus.emit('changed'); } }, FX.map(([k, n]) => h('option', { value: k, selected: (s.fx || '') === k }, n))))); };
    const status = h('p', { class: 'hint', role: 'status' });
    const run = async save => { status.textContent = 'Mixing the sound and building the page…'; try { const html = await build(), blob = new Blob([html], { type: 'text/html' });
      if (save) { ctx.download(((ctx.compile && ctx.compile.title && ctx.compile.title()) || 'story').replace(/[^\w-]+/g, '-') + '-reader.html', blob); status.textContent = 'Saved. It opens in any browser. To put it online, publish through your teacher.'; }
      else { const url = URL.createObjectURL(blob), fr = h('iframe', { class: 'rd-preview', title: 'Reader preview', sandbox: 'allow-scripts', src: url }); status.replaceChildren(fr); setTimeout(() => URL.revokeObjectURL(url), 60000); } } catch (e) { status.textContent = 'The page could not be built: ' + (e.message || e); } };
    ctx.modal(h('div', { class: 'rd-dlg' }, h('h3', null, 'Reader effects'), h('p', { class: 'hint' }, 'Turn your story into a page to read, in your genre’s colours and title font. Give each chapter a soundtrack from your own Sound work and a gentle text effect. Readers switch the sound on themselves, and effects stay still for readers who turn motion off.'),
      ts.length ? null : h('p', { class: 'hint' }, 'No Sound tracks yet. Make a song or a recording in the Sound studio and it will be listed here.'),
      h('ul', { class: 'rd-list' }, chs.map(row)), h('div', { class: 'btns' }, h('button', { type: 'button', onclick: () => run(false) }, 'Preview'), h('button', { type: 'button', class: 'primary', onclick: () => run(true) }, 'Save reader page')), status), { label: 'Reader effects', wide: true }); }
  ctx.reader = { open, build, FX };
}
