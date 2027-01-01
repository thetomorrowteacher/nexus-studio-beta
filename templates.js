// Nexus Studio — 6. templates, brand kit, approval before export and publish presets (CapCut templates, Canva brand kits and
// approvals, VEED and Google Vids presets).
//   Templates: a video's layout with drop-in slots. Fill the slots with your own clips and the titles are ready to edit.
//     Built-in ones, your own (saved on this device), and the class's (a Class Hub teacher can share one with the class).
//   Brand kit: colours, a logo and intro/outro cards. Locked, the export checks every title against the kit.
//   Approval: when the host turns it on in Team, a video exports only after its latest version is Approved.
//   Publish presets: the shape, length and safe zones for Reels and TikTok, Shorts, YouTube and square posts. Nexus only
//     saves the file; posting stays with you.
import { h } from './ui.js';
import { VIDEO_TEMPLATES } from './packs-media.js';

const T = (text, start, dur, o = {}) => ({ kind: 'text', track: o.track || 'main', start, dur, text, color: o.color || '#ffffff', bg: o.bg === undefined ? '#101830' : o.bg, size: o.size || 84, pos: o.pos || 'center', anim: o.anim || 'rise', fadeIn: .3, fadeOut: .3 });
const S = (n, start, dur, track = 'main') => ({ slot: n, kind: 'text', track, start, dur, text: 'Slot ' + n + ': drop a clip here', color: '#9fb3d9', bg: '#1a2238', size: 44, pos: 'center', anim: '', fadeIn: 0, fadeOut: 0 });
const BUILT = [
  { id: 'news', name: 'Class news report', fmt: '16:9', about: 'Title, three stories with name captions, sign-off', clips: [T('CLASS NEWS', 0, 3), S(1, 3, 8), T('Reporter name', 3.5, 3, { track: 'over', bg: null, size: 44, pos: 'bottom' }), S(2, 11, 8), S(3, 19, 8), T('That\'s the news. See you next week!', 27, 3)] },
  { id: 'reel', name: 'Reel: hook, three points, call to action', fmt: '9:16', about: 'Tall, about 20 seconds, captions on top', clips: [S(1, 0, 3), T('Wait for it…', 0, 3, { track: 'over', bg: null, size: 70, pos: 'top', anim: 'pop' }), S(2, 3, 5), T('1', 3, 5, { track: 'over', bg: null, size: 90, pos: 'top', anim: 'pop' }), S(3, 8, 5), T('2', 8, 5, { track: 'over', bg: null, size: 90, pos: 'top', anim: 'pop' }), S(4, 13, 5), T('3', 13, 5, { track: 'over', bg: null, size: 90, pos: 'top', anim: 'pop' }), T('Follow for more', 18, 2.5, { anim: 'pop' })] },
  { id: 'howto', name: 'How-to in three steps', fmt: '16:9', about: 'Intro, step cards and clips, recap', clips: [T('How to …', 0, 3), T('Step 1', 3, 2, { size: 72 }), S(1, 5, 7), T('Step 2', 12, 2, { size: 72 }), S(2, 14, 7), T('Step 3', 21, 2, { size: 72 }), S(3, 23, 7), T('Now you try!', 30, 3)] },
  { id: 'beforeafter', name: 'Before and after', fmt: '9:16', about: 'Two clips with labels and a reveal', clips: [S(1, 0, 4), T('BEFORE', 0, 4, { track: 'over', bg: null, size: 80, pos: 'top' }), S(2, 4, 5), T('AFTER', 4, 5, { track: 'over', bg: null, size: 80, pos: 'top', anim: 'pop' })] },
  { id: 'trailer', name: 'Book or film trailer', fmt: '16:9', about: 'Mood shots, three title beats, the name', clips: [S(1, 0, 4), T('In a world…', 4, 2.5, { anim: 'type' }), S(2, 6.5, 4), T('one choice…', 10.5, 2.5, { anim: 'type' }), S(3, 13, 4), T('changes everything.', 17, 2.5, { anim: 'type' }), T('THE TITLE', 19.5, 3.5, { size: 110, anim: 'pop' })] },
];
BUILT.push(...VIDEO_TEMPLATES);
const LS = 'nexus.templates.v1';
const ls = { get() { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch (e) { return []; } }, set(v) { try { localStorage.setItem(LS, JSON.stringify(v)); } catch (e) { /* private mode */ } } };
const long = c => { const m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(String(c || '')); return (m ? '#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3] : String(c || '')).toLowerCase(); };
const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(long(c)); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : null; };

export function initTemplates(ctx) {
  const R = ctx.review, v = () => ctx.video, V = () => ctx.video.state, toast = m => ctx.toast(m);
  const canEdit = () => { if (R.can && !R.can('edit')) { toast('Only Editors can change the video in this session.'); return false; } return true; };
  const brand = () => { const b = R.data.brand; b.colors = Array.isArray(b.colors) ? b.colors : []; return b; };
  const classKit = () => { const c = ctx.classHub && ctx.classHub.current, db = ctx.classHub && ctx.classHub.db; return c && db ? db.doc('classes/' + c.code + '/kit/video') : null; };
  let classItems = [], classBrand = null;
  async function pullClass() { const d = classKit(); if (!d) return; try { const s = await d.get(); const x = s.exists ? s.data() : {}; classItems = Array.isArray(x.templates) ? x.templates : []; classBrand = x.brand || null; } catch (e) { /* the class kit is optional */ } }

  /* ---------- templates ---------- */
  function apply(tp) {
    if (!canEdit()) return; const go = () => {
      V().fmt = tp.fmt || V().fmt; V().clips = tp.clips.map(c => ({ ...JSON.parse(JSON.stringify(c)), id: v().uid() })); V().markers = []; v().seek(0); v().commit();
      const n = V().clips.filter(c => c.slot).length; toast(tp.name + ' is on the timeline. ' + (n ? 'Fill its ' + n + ' slots with Fill slots, or drag clips over them.' : ''));
      if (n) fillSlots();
    };
    if (V().clips.length) R.modal('Use ' + tp.name + '?', h('p', null, 'This replaces what is on the timeline. Undo brings it back.'), h('div', { class: 'btns' }, h('button', { onclick: () => ctx.closeModal() }, 'Keep my video'), h('button', { class: 'primary', onclick: () => { ctx.closeModal(); go(); } }, 'Use the template')));
    else go();
  }
  const metaDur = (blob) => new Promise(res => { const el = document.createElement('video'), u = URL.createObjectURL(blob); el.preload = 'metadata'; el.onloadedmetadata = () => { URL.revokeObjectURL(u); res(isFinite(el.duration) ? el.duration : 5); }; el.onerror = () => { URL.revokeObjectURL(u); res(5); }; el.src = u; });
  const dataUrl = f => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
  function fillSlots() {
    const slots = V().clips.filter(c => c.slot).sort((a, b) => a.slot - b.slot); if (!slots.length) return toast('This video has no empty slots.');
    const inp = h('input', { type: 'file', accept: 'video/*,image/*', multiple: true, hidden: true }); document.body.append(inp);
    inp.onchange = async () => {
      const files = [...inp.files].slice(0, slots.length); inp.remove(); let n = 0;
      for (let i = 0; i < files.length; i++) {
        const f = files[i], s = slots[i], before = V().clips.length, kind = f.type.startsWith('image') ? 'image' : 'video';
        if (kind === 'image') ctx.videoAdd({ kind, data: await dataUrl(f), name: f.name, dur: s.dur }); else ctx.videoAdd({ kind, blob: f, name: f.name, dur: await metaDur(f) });
        const c = V().clips[before]; if (!c) continue;
        c.track = s.track; c.start = s.start; c.dur = Math.min(s.dur, kind === 'video' ? (V().media.find(m => m.id === c.media) || {}).dur || s.dur : s.dur); V().clips.splice(V().clips.indexOf(s), 1); n++;
      }
      v().commit(); toast(n + ' slots filled.' + (slots.length > n ? ' ' + (slots.length - n) + ' left.' : ''));
    };
    inp.click();
  }
  function saveAsTemplate() {
    const name = h('input', { class: 'rv-in', placeholder: 'Template name', 'aria-label': 'Template name' }); let k = 0;
    const clips = V().clips.map(c => { const x = JSON.parse(JSON.stringify(c)); delete x.id; if (x.kind !== 'text' || x.slot) { const n = ++k; return { ...S(n, x.start, x.dur, x.track), m: x.m, kf: x.kf, fx: x.fx, trans: x.trans }; } return x; });
    if (!clips.length) return toast('The timeline is empty.');
    const share = R.isTeacher() ? h('label', { class: 'rv-check' }, h('input', { type: 'checkbox' }), ' Share with my class') : null;
    R.modal('Save as a template', h('p', { class: 'hint' }, 'Titles stay; every video, picture and sound clip becomes a drop-in slot (' + k + ').'), name, share,
      h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: async () => {
        const tp = { id: 'u' + Date.now().toString(36), name: name.value.trim() || 'My template', fmt: V().fmt, about: k + ' slots', clips, by: R.me().name };
        ls.set([tp, ...ls.get()].slice(0, 30)); ctx.closeModal(); v().drawMedia(); toast(tp.name + ' is saved in Templates.');
        if (share && share.querySelector('input').checked) { const d = classKit(); if (d) try { await pullClass(); classItems = [tp, ...classItems.filter(x => x.id !== tp.id)].slice(0, 30); await d.set({ templates: classItems, brand: classBrand }, { merge: true }); toast('Shared with your class.'); } catch (e) { toast('Could not share it with the class.'); } }
      } }, 'Save')));
  }
  async function openTemplates() {
    await pullClass(); const mine = ls.get();
    const card = (tp, del) => h('div', { class: 'rv-tcard' }, h('button', { class: 'rv-tool', onclick: () => { ctx.closeModal(); apply(tp); } }, h('b', null, tp.name), h('span', null, (tp.fmt || '') + ' · ' + (tp.about || ''))), del ? h('button', { class: 'rv-mini', 'aria-label': 'Delete ' + tp.name, onclick: () => { ls.set(ls.get().filter(x => x.id !== tp.id)); ctx.closeModal(); openTemplates(); } }, 'Delete') : null);
    R.modal('Templates',
      h('section', { class: 'rv-grp' }, h('h4', null, 'Built in'), h('div', { class: 'rv-tools' }, ...BUILT.map(tp => card(tp)))),
      classItems.length ? h('section', { class: 'rv-grp' }, h('h4', null, 'From my class'), h('div', { class: 'rv-tools' }, ...classItems.map(tp => card(tp)))) : null,
      h('section', { class: 'rv-grp' }, h('h4', null, 'Mine'), h('div', { class: 'rv-tools' }, ...(mine.length ? mine.map(tp => card(tp, true)) : [h('p', { class: 'hint' }, 'Save any video as a template and it shows here.')]))),
      h('div', { class: 'btns' }, h('button', { onclick: () => { ctx.closeModal(); openBrand(); } }, 'Brand kit'), h('button', { onclick: () => { ctx.closeModal(); saveAsTemplate(); } }, 'Save this video as a template'), V().clips.some(c => c.slot) ? h('button', { onclick: () => { ctx.closeModal(); fillSlots(); } }, 'Fill slots') : null));
  }

  /* ---------- brand kit ---------- */
  function openBrand() {
    const b = brand(), lockedForMe = b.lock && R.live && !R.isHost();
    const sw = h('div', { class: 'rv-swatches' }), draw = () => sw.replaceChildren(...b.colors.map((c, i) => h('span', { class: 'rv-sw' }, h('input', { type: 'color', value: c, disabled: lockedForMe, 'aria-label': 'Brand colour ' + (i + 1), onchange: e => { b.colors[i] = e.target.value; R.save(true); } }), lockedForMe ? null : h('button', { class: 'rv-x', 'aria-label': 'Remove colour', onclick: () => { b.colors.splice(i, 1); R.save(true); draw(); } }, '×'))), lockedForMe || b.colors.length >= 6 ? null : h('button', { class: 'rv-mini', onclick: () => { b.colors.push('#00d4ff'); R.save(true); draw(); } }, '+ Colour'));
    draw();
    const logo = h('div', { class: 'rv-logo' }, b.logo ? h('img', { src: b.logo, alt: 'Brand logo' }) : 'No logo yet');
    const pickLogo = () => { const i = h('input', { type: 'file', accept: 'image/png,image/svg+xml,image/jpeg,image/webp' }); i.onchange = async () => { const f = i.files[0]; if (!f) return; const img = new Image(), u = URL.createObjectURL(f); img.src = u; await img.decode().catch(() => {}); const k = Math.min(1, 400 / Math.max(img.width || 1, img.height || 1)), c = document.createElement('canvas'); c.width = Math.max(1, img.width * k); c.height = Math.max(1, img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); b.logo = c.toDataURL('image/png'); R.save(true); logo.replaceChildren(h('img', { src: b.logo, alt: 'Brand logo' })); }; i.click(); };
    const lock = h('label', { class: 'rv-check' }, h('input', { type: 'checkbox', checked: !!b.lock, disabled: R.live && !R.isHost(), onchange: e => { b.lock = e.target.checked; R.save(); } }), ' Lock the kit: titles must use these colours to export (the host can change this)');
    R.modal('Brand kit',
      h('p', { class: 'hint' }, 'Colours and a logo for this project. Quick tools\' Brand caption style and the cards below use them.'),
      h('h4', null, 'Colours'), sw, h('h4', null, 'Logo'), logo,
      lockedForMe ? h('p', { class: 'hint' }, 'The kit is locked by the host.') : h('div', { class: 'btns' }, h('button', { onclick: pickLogo }, b.logo ? 'Change logo' : 'Add a logo'),
        classBrand ? h('button', { onclick: () => { Object.assign(b, JSON.parse(JSON.stringify(classBrand))); R.save(); ctx.closeModal(); openBrand(); } }, 'Use my class\'s kit') : null,
        R.isTeacher() ? h('button', { onclick: async () => { const d = classKit(); if (!d) return; try { await pullClass(); classBrand = JSON.parse(JSON.stringify(b)); await d.set({ templates: classItems, brand: classBrand }, { merge: true }); toast('Your class can now use this kit.'); } catch (e) { toast('Could not share the kit.'); } } }, 'Share with my class') : null),
      lock,
      h('div', { class: 'btns' },
        h('button', { onclick: () => { ctx.closeModal(); addLogo(); } }, 'Put the logo on the video'),
        h('button', { onclick: () => { ctx.closeModal(); addCards(); } }, 'Add intro and outro cards')));
  }
  function addLogo() {
    if (!canEdit()) return; const b = brand(); if (!b.logo) return toast('Add a logo to the brand kit first.');
    ctx.videoAdd({ kind: 'image', data: b.logo, name: 'Logo', dur: 4 });
    const c = V().clips[V().clips.length - 1]; if (!c) return; c.track = 'over2'; c.start = 0; c.dur = Math.max(2, v().total()); c.m = { scale: .16, x: .4, y: -.4, op: .9 }; v().commit(); toast('The logo sits in the top corner for the whole video.');
  }
  function addCards() {
    if (!canEdit()) return; const b = brand(), bg = b.colors[0] || '#101830', fg = b.colors[1] || '#ffffff';
    V().clips.forEach(c => { if (c.track === 'main') c.start += 3; }); V().clips.push({ ...T((ctx.project.name || document.getElementById('proj-name')?.value || 'My video'), 0, 3, { bg, color: fg, anim: 'pop' }), id: v().uid(), brandCard: 'intro' });
    const end = v().total(); V().clips.push({ ...T('Made with Nexus Studio', end, 3, { bg, color: fg, size: 64 }), id: v().uid(), brandCard: 'outro' }); v().commit(); toast('Intro and outro cards in your brand colours are on the Main track.');
  }

  /* ---------- the checks before export ---------- */
  let bypass = false;
  const near = (c, pal) => { const x = hex(c); if (!x) return c; let best = pal[0], d0 = 1e9; pal.forEach(p => { const y = hex(p); if (!y) return; const d = (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2; if (d < d0) { d0 = d; best = p; } }); return best; };
  R.hooks.beforeExport.push(() => {
    if (bypass) { bypass = false; return true; }
    // approval: the latest video version must be Approved (the host and a Class Hub teacher can always export)
    if (R.data.rules && R.data.rules.approval && !R.isHost()) {
      const lv = R.versions && R.versions.latest('video');
      if (!lv || lv.status !== 'ok') {
        R.modal('Approval needed first', h('p', null, lv ? 'The latest version is "' + R.versions.statusName(lv.status) + '". The host approves it in Versions; then you can export.' : 'Save a version and ask for review. Once the host approves it, you can export.'),
          h('div', { class: 'btns' }, h('button', { class: 'primary', onclick: async () => { ctx.closeModal(); const x = await R.versions.save('video', 'Ready for review', 'review'); if (x) { toast('Saved as v' + x.n + ' and sent for review.'); R.send('ping', { to: [R.data.roles.host || ''], txt: 'please review the video (v' + x.n + ').', st: 'video' }); } } }, 'Save a version for review')));
        return false;
      }
    }
    // a locked brand kit: words in other colours are caught here
    const b = brand(); if (b.lock && b.colors.length) {
      const ok = new Set([...b.colors.map(long), '#ffffff', '#000000']), off = V().clips.filter(c => c.kind === 'text' && ((c.color && !ok.has(long(c.color))) || (c.bg && !ok.has(long(c.bg)))));
      if (off.length) {
        R.modal('Off-brand colours', h('p', null, off.length + (off.length === 1 ? ' title uses' : ' titles use') + ' colours outside the locked brand kit.'),
          h('div', { class: 'btns' },
            h('button', { onclick: () => { ctx.closeModal(); v().select(off[0]); v().seek(off[0].start); } }, 'Show me'),
            h('button', { class: 'primary', onclick: () => { off.forEach(c => { if (c.color && !ok.has(long(c.color))) c.color = near(c.color, b.colors); if (c.bg && !ok.has(long(c.bg))) c.bg = near(c.bg, b.colors); }); v().commit(); ctx.closeModal(); bypass = true; v().exportVideo(); } }, 'Fix the colours and export'),
            R.isHost() ? h('button', { onclick: () => { ctx.closeModal(); bypass = true; v().exportVideo(); } }, 'Export anyway') : null));
        return false;
      }
    }
    return true;
  });

  /* ---------- publish presets ---------- */
  const PRESETS = [['reels', 'Instagram Reels and TikTok', '9:16', 90], ['shorts', 'YouTube Shorts', '9:16', 60], ['youtube', 'YouTube video', '16:9', 0], ['square', 'Square post (Instagram, LinkedIn)', '1:1', 0]];
  function openPublish() {
    const total = v().total();
    R.modal('Publish presets',
      h('p', { class: 'hint' }, 'Pick where it is going: Nexus sets the shape and checks the length. It saves the file; you post it yourself.'),
      h('div', { class: 'rv-tools' }, ...PRESETS.map(([id, name, fmt, max]) => {
        const long = max && total > max;
        return h('div', { class: 'rv-tool rv-pick' }, h('b', null, name), h('span', null, fmt + (max ? ' · up to ' + max + ' s' : '') + (long ? ' · yours is ' + Math.round(total) + ' s' : '')),
          h('div', { class: 'btns' },
            h('button', { class: 'rv-mini', onclick: () => { if (!canEdit()) return; V().fmt = fmt; v().commit(); ctx.closeModal(); if (fmt === '9:16' && R.quick) { if (V().clips.some(c => c.kind === 'video') && !V().clips.some(c => c.kf && c.kf.x)) toast('Tip: Quick tools > Auto reframe keeps the action in the tall frame.'); } if (long && R.quick) R.quick.highlight(Math.min(max, 60)); else v().exportVideo(); } }, long ? 'Make a short first' : 'Set and export'),
            fmt === '9:16' && R.quick ? h('button', { class: 'rv-mini', onclick: () => { ctx.closeModal(); V().fmt = fmt; v().commit(); R.quick.safeZones(); } }, 'Safe zones') : null));
      })),
      h('div', { class: 'btns' }, R.quick ? h('button', { onclick: () => { ctx.closeModal(); R.quick.srt(); } }, 'Save captions (.srt)') : null));
  }

  R.templates = { open: openTemplates, apply, fillSlots, saveAsTemplate, brand: openBrand, publish: openPublish, BUILT };
  // Templates live in Video's left panel, next to Media, Text and Tools
  let pulled = false;
  let shape = '';
  const tplTab = () => {
    if (!pulled) { pulled = true; pullClass().then(() => { if (classItems.length) v().drawMedia(); }); }
    const card = (tp, del) => h('div', { class: 'rv-tcard' }, h('button', { class: 'rv-tool', onclick: () => apply(tp) }, ctx.mediaPacks ? ctx.mediaPacks.thumb(tp) : null, h('b', null, tp.name), h('span', null, (tp.fmt || '') + ' · ' + (tp.about || ''))), del ? h('button', { class: 'rv-mini', 'aria-label': 'Delete ' + tp.name, onclick: () => { ls.set(ls.get().filter(x => x.id !== tp.id)); v().drawMedia(); } }, 'Delete') : null);
    const mine = ls.get();
    return [h('div', { class: 'vd-add' }, h('button', { class: 'primary', onclick: openBrand }, 'Brand kit'), h('button', { onclick: saveAsTemplate }, 'Save as template'), V().clips.some(c => c.slot) ? h('button', { onclick: fillSlots }, 'Fill slots') : null),
      h('div', { class: 'rv-side' },
        h('section', { class: 'rv-grp' }, h('h4', null, 'Built in'), h('div', { class: 'pm-shapes', role: 'group', 'aria-label': 'Shape' }, ...[['', 'All'], ['16:9', 'Wide'], ['9:16', 'Tall'], ['1:1', 'Square']].map(([k, l]) => h('button', { 'aria-pressed': String(shape === k), class: shape === k ? 'on' : '', onclick: () => { shape = k; v().drawMedia(); } }, l))), h('div', { class: 'rv-tools pm-two' }, ...BUILT.filter(tp => !shape || tp.fmt === shape).map(tp => card(tp)))),
        classItems.length ? h('section', { class: 'rv-grp' }, h('h4', null, 'From my class'), h('div', { class: 'rv-tools' }, ...classItems.map(tp => card(tp)))) : null,
        mine.length ? h('section', { class: 'rv-grp' }, h('h4', null, 'Mine'), h('div', { class: 'rv-tools' }, ...mine.map(tp => card(tp, true)))) : null)];
  };
  (function tab() { if (!ctx.video || !ctx.video.addTab) return setTimeout(tab, 200); ctx.video.addTab({ id: 'tpl', label: 'Templates', render: tplTab }); })();
  ctx.brandKit = { open: openBrand, addLogo, addCards, get: brand };   /* smart.js uses this for brand in one click */
  R.button({ id: 'rv-pub', label: 'Publish', title: 'Publish presets: Reels, TikTok, Shorts, YouTube and square', onclick: openPublish, show: here => here === 'video' });
}
