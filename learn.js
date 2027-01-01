// The learning hub: a Start screen, step-by-step lessons read aloud, scene templates, Present mode and sharing.
import { h } from './ui.js';
import { askConfirm } from './commands.js';
const fill = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(k => k != null && k !== false));
import { icon } from './chrome.js';
import { SCENES, STORIES } from './stories.js';

const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };

/* A lesson is a list of steps. `sel` is what to point at, `done` says when the student has done it, `tab` opens a panel first. */
const count = (ctx, f) => ctx.things().filter(f).length;
const blocksN = ctx => { try { return (JSON.stringify(ctx.blocks.save() || {}).match(/"type"/g) || []).length; } catch (e) { return 0; } };
/* helpers for lessons that run inside a studio */
const q = (css, txt) => [...document.querySelectorAll(css)].find(e => e.offsetParent !== null && (e.textContent.trim() === txt || (e.title || '').startsWith(txt))) || null;
const up = e => e ? e.parentElement : null, on = e => !!(e && e.classList.contains('on'));
const vclips = c => c.video.state.clips, clipsN = c => vclips(c).length, mainN = c => vclips(c).filter(x => x.track === 'main').length, overN = c => vclips(c).filter(x => x.track !== 'main' && x.kind === 'text').length;
const mainDur = c => vclips(c).filter(x => x.track === 'main').reduce((n, x) => n + x.dur, 0), need = (c, n) => { for (let i = mainN(c); i < n; i++) c.video.addTitle(false); };
const kfN = (c, k) => Math.max(0, ...vclips(c).map(x => x.kf && x.kf[k] ? x.kf[k].length : 0)), kfStr = c => JSON.stringify(vclips(c).map(x => [x.m, x.kf && x.kf.x, x.kf && x.kf.y]));
export const LESSONS = [
  { id: 'first', title: 'Your first world', mins: 4, about: 'Look around, add a shape, colour it and press Run.', steps: [
    { t: 'Welcome to the studio. This big window is your world. I will show you one small thing at a time. Press Next when you are ready.' },
    { t: 'Look around. Hold the left mouse button on the world and drag. Scroll to zoom in and out.', sel: '#viewport', start: (c, m) => { m.cam = c.camera.position.clone(); }, done: (c, m) => c.camera.position.distanceTo(m.cam) > 1.5 },
    { t: 'Now add something. Click Cube in the top bar.', sel: '[data-add="cube"]', start: (c, m) => { m.n = count(c, o => o.userData.assetId === 'cube'); }, done: (c, m) => count(c, o => o.userData.assetId === 'cube') > m.n },
    { t: 'Your cube has coloured arrows. Drag an arrow to slide the cube somewhere new.', sel: '#viewport', start: (c, m) => { const o = c.getSelected(); m.o = o; m.p = o ? o.position.clone() : null; }, done: (c, m) => { const o = c.getSelected(); if (o && o !== m.o) { m.o = o; m.p = o.position.clone(); } return !!(o && m.p && o.position.distanceTo(m.p) > .4); } },
    { t: 'Give it a new look. Open Materials on the left and click any material.', sel: '#left [data-tab="materials"]', start: (c, m) => { m.mats = false; }, done: (c, m) => m.mats },
    { t: 'Time to play. Press the green Run button at the top.', sel: '#btn-run', done: c => c.playing },
    { t: 'You are playing your world. Press Stop to go back to building. Everything goes back where you put it.', sel: '#btn-stop', done: c => !c.playing },
    { t: 'You did it. You moved the camera, added a shape, changed its material and ran your world. Try the next lesson when you like.' } ] },
  { id: 'shapes', title: 'Build with shapes', mins: 5, about: 'Join shapes and cut holes, like modelling with clay.', steps: [
    { t: 'Big things are made from simple shapes. We will make a block with a hole through it.' },
    { t: 'Click Cube to add a box.', sel: '[data-add="cube"]', start: (c, m) => { m.n = count(c, o => o.userData.assetId === 'cube'); }, done: (c, m) => count(c, o => o.userData.assetId === 'cube') > m.n },
    { t: 'Now click Cylinder. It lands in the same place, poking through the box. That is what we want.', sel: '[data-add="cylinder"]', start: (c, m) => { m.n = count(c, o => o.userData.assetId === 'cylinder'); }, done: (c, m) => count(c, o => o.userData.assetId === 'cylinder') > m.n },
    { t: 'With the cylinder selected, click Hole. It turns see-through. A hole removes material instead of adding it.', sel: '#t-hole', done: c => count(c, o => o.userData.hole) > 0 },
    { t: 'Select both shapes. Hold Shift and click the box, or press Control and A to select everything.', sel: '#viewport', done: c => (c.selection ? c.selection().length : 0) >= 2 },
    { t: 'Click Group. The hole is cut out and the two shapes become one.', sel: '#t-group', done: c => count(c, o => o.userData.combo) > 0 },
    { t: 'That is how real 3D designers work: add shapes, cut holes, group. You can print your model later with File, Export for 3D printing.' } ] },
  { id: 'code', title: 'Your first code', mins: 5, about: 'Snap blocks together to make things happen.', steps: [
    { t: 'Code is a list of instructions. Here you write it by snapping blocks together, like puzzle pieces.' },
    { t: 'Open the Blocks tab at the bottom.', sel: '#bottom [data-tab="blocks"]', done: () => { const b = document.querySelector('#bottom [data-tab="blocks"]'); return !!b && b.classList.contains('on') && !document.body.classList.contains('code-min'); } },
    { t: 'Click Events, then drag the block that says "when starts" into the empty space.', sel: '#blockly', start: (c, m) => { m.n = blocksN(c); }, done: (c, m) => blocksN(c) > m.n },
    { t: 'Click Game, then drag "show message" and snap it inside the first block. Type your own message in it.', sel: '#blockly', start: (c, m) => { m.n = blocksN(c); }, done: (c, m) => blocksN(c) > m.n },
    { t: 'Press Run and watch your message appear.', sel: '#btn-run', done: c => c.playing },
    { t: 'Press Stop. You just wrote a program: when the game starts, show a message. Every game begins like this.', sel: '#btn-stop', done: c => !c.playing } ] },
  { id: 'game', title: 'Make a mini game', mins: 6, about: 'A player, coins to collect and a flag to reach.', steps: [
    { t: 'A game needs a player, something to collect and a goal. Let us build all three.' },
    { t: 'Click Player in the top bar. This is where you start when you press Run.', sel: '[data-add="player"]', done: c => count(c, o => o.userData.role === 'player') > 0 },
    { t: 'On the left, open Assets, choose Game, and click a coin three times. Drag each coin to a different spot.', sel: '#left [data-tab="assets"]', done: c => count(c, o => o.userData.role === 'collectible') >= 3 },
    { t: 'Now add a Goal Flag from the Game assets and move it far from the player.', sel: '#asset-grid', done: c => count(c, o => o.userData.role === 'goal') > 0 },
    { t: 'Press Run. Move with W, A, S and D, jump with Space, and drag the mouse to look.', sel: '#btn-run', done: c => c.playing },
    { t: 'Collect your coins and touch the flag to win. Press Stop when you are done.', sel: '#btn-stop', done: c => !c.playing },
    { t: 'You made a game. Make it harder: add a Laser Hazard, or more coins in tricky places.' } ] },
  { id: 'story', title: 'Tell a story', mins: 5, about: 'Characters talk, and the player chooses what happens.', steps: [
    { t: 'Stories are made of beats. A beat is one moment: someone speaks, and then something happens next.' },
    { t: 'Open the Story tab at the bottom.', sel: '#bottom [data-tab="story"]', done: () => { const b = document.querySelector('#bottom [data-tab="story"]'); return !!b && b.classList.contains('on'); } },
    { t: 'Press the button to add a beat.', sel: '#story-list .primary', start: (c, m) => { m.n = c.project.story.beats.length; }, done: (c, m) => c.project.story.beats.length > m.n },
    { t: 'Click your new beat. Type who is speaking and what they say.', sel: '#story-ui', done: c => c.project.story.beats.some(b => (b.text || '').trim().length > 3) },
    { t: 'Turn on Auto-start so the story begins when you press Run. Then press Run.', sel: '#btn-run', done: c => c.playing },
    { t: 'Press Stop. To let the player choose, add Choices to a beat and point each one at a different beat.', sel: '#btn-stop', done: c => !c.playing } ] },
  { id: 'animate', title: 'Make it move', mins: 5, about: 'Record poses and let the computer fill in the motion.', steps: [
    { t: 'Animation is a trick. You set a start pose and an end pose, and the computer draws everything in between.' },
    { t: 'Click any object in your world to select it.', sel: '#viewport', done: c => !!c.getSelected() },
    { t: 'On the right, open Animate.', sel: '#right [data-tab="animate"]', done: () => { const b = document.querySelector('#right [data-tab="animate"]'); return !!b && b.classList.contains('on'); } },
    { t: 'Add a keyframe. That records where the object is now.', sel: '#animate', done: c => { const o = c.getSelected(); return !!(o && (o.userData.keys || []).length >= 1); } },
    { t: 'Drag the time slider forward, move the object, then add another keyframe.', sel: '#animate', done: c => { const o = c.getSelected(); return !!(o && (o.userData.keys || []).length >= 2); } },
    { t: 'Press Run to watch it move between your two poses. That is how motion graphics and cartoons are made.', sel: '#btn-run', done: c => c.playing },
    { t: 'Press Stop. Add more keyframes for longer moves, or try spinning and scaling.', sel: '#btn-stop', done: c => !c.playing } ] },
  { id: 'vibe', title: 'Code in plain sentences', mins: 4, about: 'Write what you want and let Vibe turn it into code.', steps: [
    { t: 'Vibe is a language made of plain sentences. You can write it yourself, or describe an idea and let Claude write it with you.' },
    { t: 'Open the Vibe tab at the bottom.', sel: '#bottom [data-tab="vibe"]', done: () => { const b = document.querySelector('#bottom [data-tab="vibe"]'); return !!b && b.classList.contains('on'); } },
    { t: 'Type this on the first line: when game starts. On the next line press Space twice and type: say "Hello" for 2s', sel: '#vibe-src', done: c => /when\s+game\s+starts/i.test(c.vibe ? c.vibe.source : '') },
    { t: 'Press Run to see it happen.', sel: '#btn-run', done: c => c.playing },
    { t: 'Press Stop. The list on the right of the Vibe tab shows every sentence you can use. Click one to add it.', sel: '#btn-stop', done: c => !c.playing } ] },
  { id: 'together', title: 'Build together', mins: 3, about: 'Save to the cloud and invite up to five friends.', steps: [
    { t: 'You can build in the same world as your friends, at the same time, from different computers.' },
    { t: 'Click Multiplayer at the top.', sel: '#btn-collab', done: () => !document.getElementById('modal').hidden || false },
    { t: 'Choose "Save to cloud and get a join code". Your friends type that code under "Join with a code". Up to six people can build together.', sel: '#modal-card', done: c => !!(c.collab && c.collab.live) },
    { t: 'Your project now saves by itself, and it will be waiting for you next time you open the studio.' } ] },
  /* ---------- Video Studio lessons. Title cards stand in for clips, so no files are needed. ---------- */
  { id: 'v-first', studio: 'video', title: 'Video: two clips and play', mins: 3, about: 'Put two clips on the timeline and watch them run.', steps: [
    { t: 'This is the Video Studio. Clips sit on the timeline at the bottom, and the big screen shows your video. Press Next when you are ready.' },
    { t: 'Open the Text tab on the left. A title card works as a clip, so you do not need any files yet.', sel: () => q('#video .vd-tabs button', 'Text'), done: () => on(q('#video .vd-tabs button', 'Text')) },
    { t: 'Click Title card to add your first clip.', sel: () => up(q('#video .vd-list b', 'Title card')), start: (c, m) => { m.n = mainN(c); }, done: (c, m) => mainN(c) > m.n },
    { t: 'Add one more Title card. It lands after the first one.', sel: () => up(q('#video .vd-list b', 'Title card')), start: (c, m) => { m.n = mainN(c); }, done: (c, m) => mainN(c) > m.n },
    { t: 'Press Play, or the Space bar, and watch them run one after the other.', sel: '#video .vd-keys .big', start: (c, m) => { m.t = c.video.t; }, done: (c, m) => Math.abs(c.video.t - m.t) > .4 },
    { t: 'That is a video: clips in a row, played in order. Next you can trim them and add words.' } ] },
  { id: 'v-trim', studio: 'video', title: 'Video: trim and split', mins: 4, about: 'Shorten a clip, cut it in two and remove a piece.', steps: [
    { t: 'Every clip can be made shorter, or cut in two. I have put a clip on the timeline if you had none.', start: c => need(c, 1) },
    { t: 'Click the clip on the timeline to select it.', sel: '#video .vd-clip', done: () => !!document.querySelector('#video .vd-clip.on') },
    { t: 'Drag the right edge of the clip to the left. That makes it shorter. Nothing is lost: drag it back and the rest returns.', sel: '#video .vd-clip.on', start: (c, m) => { m.d = mainDur(c); }, done: (c, m) => mainDur(c) < m.d - .2 },
    { t: 'Click the ruler above the clip to put the playhead in its middle. Then press Split, or the S key.', sel: () => q('#video .vd-tools button', 'Split'), start: (c, m) => { m.n = clipsN(c); }, done: (c, m) => clipsN(c) > m.n },
    { t: 'Now there are two pieces. Click the one you do not want and press Delete.', sel: () => q('#video .vd-tools button', 'Delete'), start: (c, m) => { m.n = clipsN(c); }, done: (c, m) => clipsN(c) < m.n },
    { t: 'Trim, split, delete. Those three moves are most of editing. Undo brings anything back.' } ] },
  { id: 'v-title', studio: 'video', title: 'Video: add a title', mins: 3, about: 'Put words on top of a clip and make them move in.', steps: [
    { t: 'Words on top of a clip tell people what they are watching.', start: c => need(c, 1) },
    { t: 'Press the T tool to add words at the playhead.', sel: () => q('#video .vd-rail button', 'Add words on top'), start: (c, m) => { m.n = overN(c); }, done: (c, m) => overN(c) > m.n },
    { t: 'Type your own words in the box on the right.', sel: () => document.querySelector('#video .vd-props textarea, #video aside textarea'), done: c => vclips(c).some(x => x.kind === 'text' && x.track !== 'main' && x.text && x.text !== 'Your words here') },
    { t: 'Choose how the words arrive. Pick one from Animate, and it plays for you.', sel: '#video select[aria-label="Text animation"]', done: c => vclips(c).some(x => x.kind === 'text' && x.track !== 'main' && x.anim) },
    { t: 'You can drag the words along the timeline to change when they appear, and drag their edge to change how long they stay.' } ] },
  { id: 'v-trans', studio: 'video', title: 'Video: transition and save', mins: 3, about: 'Blend one clip into the next, then save the finished video.', steps: [
    { t: 'A transition is how one clip arrives from the one before it. You need two clips, so I have made sure you have them.', start: c => need(c, 2) },
    { t: 'Open the Transitions tab on the left.', sel: () => q('#video .vd-tabs button', 'Transitions'), done: () => on(q('#video .vd-tabs button', 'Transitions')) },
    { t: 'Click the second clip on the timeline, then pick Cross dissolve. It plays for you.', sel: '#video .vd-list', done: c => vclips(c).some(x => x.track === 'main' && x.trans) },
    { t: 'Try a few others. Use them sparingly: a plain cut is right most of the time.' },
    { t: 'When you are happy, press Save video. Keep this tab open while it is made. The file goes to your downloads.', sel: () => q('#video .st-top button', 'Save video') } ] },
  { id: 'v-keys', studio: 'video', title: 'Video: two keyframes', mins: 4, about: 'Make a clip grow over time with two keyframes.', steps: [
    { t: 'A keyframe remembers a value at one moment. Set two, and the clip changes smoothly between them.', start: c => { need(c, 1); c.video.seek(0); } },
    { t: 'Click a clip on the timeline to select it.', sel: '#video .vd-clip', done: () => !!document.querySelector('#video .vd-clip.on') },
    { t: 'Open Motion on the right.', sel: () => q('#video .vd-tabs button', 'Motion'), done: () => on(q('#video .vd-tabs button', 'Motion')) },
    { t: 'Press the diamond beside Size. That sets the first keyframe, here at the playhead.', sel: '#video .vd-key[aria-label="Size keyframe"]', done: c => kfN(c, 'scale') >= 1 },
    { t: 'Now click later on the ruler to move the playhead along the same clip.', start: (c, m) => { m.t = c.video.t; }, done: (c, m) => Math.abs(c.video.t - m.t) > .5 },
    { t: 'Drag the Size slider. A second keyframe appears, and the clip grows between the two.', sel: '#video input[aria-label="Size"]', done: c => kfN(c, 'scale') >= 2 },
    { t: 'Press Play to watch it. The Keyframes button above the timeline shows the same thing as a curve you can shape.' } ] },
  { id: 'v-zoom', studio: 'video', title: 'Video: zoom to a spot', mins: 4, about: 'Zoom in on one part of the picture, then back out.', steps: [
    { t: 'Zooming in shows people where to look. It is useful for screen recordings and for detail in a photo.', start: c => { need(c, 1); c.video.seek(0); } },
    { t: 'Click a clip on the timeline to select it.', sel: '#video .vd-clip', done: () => !!document.querySelector('#video .vd-clip.on') },
    { t: 'Open Motion on the right.', sel: () => q('#video .vd-tabs button', 'Motion'), done: () => on(q('#video .vd-tabs button', 'Motion')) },
    { t: 'Press Zoom in here. The clip zooms in over half a second.', sel: () => q('#video button', 'Zoom in here'), start: (c, m) => { m.n = kfN(c, 'scale'); }, done: (c, m) => kfN(c, 'scale') > m.n },
    { t: 'Now drag the picture on the big screen until the part you want is in the middle.', sel: '#video .vd-canvas', start: (c, m) => { m.s = kfStr(c); }, done: (c, m) => kfStr(c) !== m.s },
    { t: 'Click later on the ruler, then press Zoom back out.', sel: () => q('#video button', 'Zoom back out'), start: (c, m) => { m.n = kfN(c, 'scale'); }, done: (c, m) => kfN(c, 'scale') > m.n },
    { t: 'Play it from the start. In, hold, and out again. You can also pinch or scroll on the big screen to change the size.' } ] },
  // 2D side-scrollers. The tile palette (#g2-palette), its tiles ([data-tile]) and the Levels strip (#g2-levels) belong to the 2D level editor;
  // a step whose target is not on screen simply shows without a spotlight.
  { id: 'g2-paint', title: '2D game: paint a level', mins: 5, about: 'Paint ground, coins and a flag on the grid, then play your level.', steps: [
    { t: 'A side-scroller is a level you run and jump through. You paint it on a grid, one tile at a time.', start: c => to2d(c) },
    { t: 'This is the tile palette. Click the ground tile to pick it.', sel: () => tileBtn(['sp_grass', 'ground', 'sp_brick']) || document.querySelector('#g2-palette') },
    { t: 'Now drag across the stage to paint a row of ground for your hero to run on. Leave a small gap to jump over.', sel: '#viewport', start: (c, m) => { to2d(c); m.n = c.things().length; }, done: (c, m) => c.things().length >= m.n + 5 },
    { t: 'Pick the coin tile and paint three coins above the ground.', sel: () => tileBtn(['sp_coin', 'coin']) || document.querySelector('#g2-palette'), start: (c, m) => { m.n = count(c, isCoin); }, done: (c, m) => count(c, isCoin) >= m.n + 3 },
    { t: 'Every level needs an end. Pick the goal flag and place it at the far side.', sel: () => tileBtn(['sp_flag', 'goal', 'flag']) || document.querySelector('#g2-palette'), done: c => count(c, o => o.userData.role === 'goal') > 0 },
    { t: 'Press Run. Move with A and D or the arrow keys, and jump with Space.', sel: '#btn-run', done: c => c.playing },
    { t: 'Collect the coins and reach the flag. Press Stop when you are done.', sel: '#btn-stop', done: c => !c.playing },
    { t: 'You painted a level. Make it yours: add platforms to climb, or a second level in the Levels strip.', sel: '#g2-levels' } ] },
  { id: 'g2-enemy', title: '2D game: an enemy and a checkpoint', mins: 5, about: 'Add a walking enemy to dodge or stomp, and a checkpoint so a mistake is not the end.', steps: [
    { t: 'Good levels have a little danger and a fair second chance. Let us add both.', start: c => to2d(c) },
    { t: 'Pick the walker in the tile palette and place it on a long piece of ground. It walks until it meets an edge or a wall, then turns round.', sel: () => tileBtn(['walker']) || document.querySelector('#g2-palette'), start: (c, m) => { m.n = count(c, isWalker); }, done: (c, m) => count(c, isWalker) > m.n },
    { t: 'Now pick the checkpoint and place it before the hard part. If the hero is hurt, they start again from the last checkpoint they touched.', sel: () => tileBtn(['checkpoint']) || document.querySelector('#g2-palette'), start: (c, m) => { m.n = count(c, o => o.userData.tile === 'checkpoint'); }, done: (c, m) => count(c, o => o.userData.tile === 'checkpoint') > m.n },
    { t: 'Press Run. Jump on the walker from above to stomp it. Touching it from the side costs a life.', sel: '#btn-run', done: c => c.playing },
    { t: 'Touch the checkpoint, then press Stop when you are done.', sel: '#btn-stop', done: c => !c.playing },
    { t: 'Try it: add a coin that is risky to reach, so players must choose between safe and brave.' } ] },
  { id: 'g2-hero', studio: 'art', title: '2D game: draw your own hero', mins: 6, about: 'Draw a hero in Art with two or more frames and send it to your game as a moving sprite.', steps: [
    { t: 'Your hero can be your own drawing. Each frame you draw in Art becomes one step of its animation.', start: c => c.goStudio('art') },
    { t: 'Draw your hero on the page. Keep it simple: a body, a face and legs.', sel: '#art .ar-canvas' },
    { t: 'Press Copy frame, then change the legs a little so the hero looks like it is running. You need two frames or more.', sel: () => q('#art .ar-fbtns button', 'Copy frame'), done: c => !!(c.art && c.art.frameCount && c.art.frameCount() >= 2) },
    { t: 'Press Play to see your frames move. Press it again to stop.', sel: () => q('#art .ar-fbtns button', 'Play') || q('#art .ar-fbtns button', 'Stop') },
    { t: 'Open Send to and choose 2D game sprite. Your frames become a hero you can place in any level.', sel: '#art .nx-send', start: (c, m) => { m.n = sprN(c); }, done: (c, m) => sprN(c) > m.n },
    { t: 'Here is your game. Find your hero in the tile palette, place it at the start of the level and press Run. When you change the drawing in Art, the game changes too.', sel: '#g2-palette', start: c => { c.goStudio('world'); to2d(c); } } ] },
];
function to2d(c) { try { if (!c.settings.mode2d) c.setMode2d(true); } catch (e) { /* the 2D editor is not here yet */ } }
function tileBtn(ids) { for (const id of ids) { const el = document.querySelector('#g2-palette [data-tile="' + id + '"]'); if (el) return el; } return null; }
const isCoin = o => o.userData.role === 'collectible' || /coin/.test(o.userData.tile || o.userData.assetId || '');
const isWalker = o => o.userData.tile === 'walker' || (Array.isArray(o.userData.beh) && o.userData.beh.some(b => b && (b.type === 'walker' || b.type === 'patrol')));
function sprN(c) { let n = 0; try { n += c.listAssets().length; const g = c.plus && c.plus.data && c.plus.data.game2d; if (g && Array.isArray(g.sprites)) n += g.sprites.length; if (c.game2d && typeof c.game2d.sprites === 'function') n += c.game2d.sprites().length; } catch (e) { /* not ready */ } return n; }

export function initLearn(ctx) {
  const { $, bus } = ctx;
  const done = new Set(JSON.parse(ls.get('nexus.learn.done') || '[]'));
  let voiceOn = ls.get('nexus.learn.voice') !== 'off';

  /* ---------- voice ---------- */
  const synth = window.speechSynthesis;
  const say = text => { if (!synth || !voiceOn) return; try { synth.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/"/g, '')); u.rate = .95; u.pitch = 1.05; const v = synth.getVoices().find(x => /en[-_](US|GB)/i.test(x.lang) && /female|samantha|google|aria|jenny|libby/i.test(x.name)) || synth.getVoices().find(x => /^en/i.test(x.lang)); if (v) u.voice = v; synth.speak(u); } catch (e) { /* no voice on this device */ } };
  const hush = () => { try { synth && synth.cancel(); } catch (e) { /* ignore */ } };
  ctx.say = say;

  /* ---------- the tutor card and spotlight ---------- */
  const spot = h('div', { id: 'tutor-spot', hidden: true });
  const card = h('div', { id: 'tutor', hidden: true, role: 'dialog', 'aria-label': 'Lesson' });
  document.body.append(spot, card);
  let run = null, tick = 0;
  const target = s => { if (!s.sel) return null; let el = null; try { el = typeof s.sel === 'function' ? s.sel(ctx) : document.querySelector(s.sel); } catch (e) { el = null; } return el && el.offsetParent !== null ? el : null; };
  function place() {
    if (!run) return; const el = target(run.lesson.steps[run.i]);
    if (!el) { spot.hidden = true; return; } const r = el.getBoundingClientRect(), big = r.width > 500 && r.height > 300;
    spot.hidden = false; spot.classList.toggle('soft', big); Object.assign(spot.style, { left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
  }
  function draw() {
    const L = run.lesson, s = L.steps[run.i], last = run.i === L.steps.length - 1, ok = !s.done || run.ok;
    const voice = h('button', { class: 'icon-only', 'aria-pressed': String(voiceOn), title: voiceOn ? 'Voice is on. Click to turn it off.' : 'Voice is off. Click to turn it on.', 'aria-label': 'Read steps aloud', onclick: () => { voiceOn = !voiceOn; ls.set('nexus.learn.voice', voiceOn ? 'on' : 'off'); voiceOn ? say(s.t) : hush(); draw(); } }, icon(voiceOn ? 'speaker' : 'mute'));
    fill(card, 
      h('div', { class: 'tutor-head' }, h('b', null, L.title), h('span', null, `Step ${run.i + 1} of ${L.steps.length}`), voice,
        h('button', { class: 'icon-only', title: 'Close the lesson', 'aria-label': 'Close the lesson', onclick: () => stop() }, icon('close'))),
      h('div', { class: 'tutor-bar' }, h('i', { style: `width:${(run.i + (ok && s.done ? 1 : 0)) / L.steps.length * 100}%` })),
      h('p', { class: 'tutor-text' }, s.t),
      run.ok && s.done ? h('p', { class: 'tutor-ok' }, icon('check'), 'Nice work!') : null,
      h('div', { class: 'tutor-foot' },
        h('button', { onclick: () => say(s.t), title: 'Hear this step again' }, 'Say it again'),
        h('span', { class: 'spacer' }),
        run.i > 0 ? h('button', { onclick: () => go(run.i - 1) }, 'Back') : null,
        last ? h('button', { class: 'primary', onclick: () => finish() }, 'Finish') : h('button', { class: ok ? 'primary' : '', onclick: () => go(run.i + 1) }, ok ? 'Next' : 'Skip this step')));
    card.hidden = false; place();
  }
  function go(i) {
    const L = run.lesson; run.i = Math.max(0, Math.min(L.steps.length - 1, i)); run.ok = false; run.m = { mats: false }; const s = L.steps[run.i];
    try { s.start && s.start(ctx, run.m); } catch (e) { /* a step that cannot prepare still shows */ }
    draw(); say(s.t);
  }
  function check() {
    if (!run) return; place(); const s = run.lesson.steps[run.i]; if (!s.done || run.ok) return; let ok = false;
    try { ok = !!s.done(ctx, run.m); } catch (e) { ok = false; }
    if (ok) { run.ok = true; draw(); if (ctx.rt && ctx.rt.sound) { try { ctx.rt.sound('powerup'); } catch (e) { /* quiet */ } } const at = run.i, L = run.lesson; setTimeout(() => { if (run && run.lesson === L && run.i === at && at < L.steps.length - 1) go(at + 1); }, 1400); }
  }
  bus.on('mats', () => { if (run) run.m.mats = true; });
  function start(id) { const L = LESSONS.find(l => l.id === id); if (!L) return; ctx.closeModal(); if (ctx.playing) ctx.stopPlay(); ctx.goStudio(L.studio || 'world'); card.classList.toggle('in-studio', !!L.studio); card.style.cssText = ''; run = { lesson: L, i: 0, ok: false, m: {} }; clearInterval(tick); tick = setInterval(check, 350); go(0); }
  function stop() { run = null; clearInterval(tick); card.hidden = true; spot.hidden = true; hush(); }
  function finish() { const L = run.lesson; if (L.hidden) { stop(); ctx.toast('Step done. Tick it in the Module Desk.', { ms: 4000 }); return; } done.add(L.id); ls.set('nexus.learn.done', JSON.stringify([...done])); stop(); const next = LESSONS[LESSONS.indexOf(L) + 1]; ctx.toast('Lesson finished: ' + L.title, next ? { ms: 8000, action: { label: 'Next lesson', fn: () => start(next.id) } } : { ms: 5000 }); }
  window.addEventListener('resize', place);
  /* the card can be dragged out of the way by its title */
  { let d = null; card.addEventListener('pointerdown', e => { if (!e.target.closest('.tutor-head') || e.target.closest('button')) return; const r = card.getBoundingClientRect(); d = { x: e.clientX - r.left, y: e.clientY - r.top }; card.setPointerCapture(e.pointerId); });
    card.addEventListener('pointermove', e => { if (!d) return; const w = card.offsetWidth, hh = card.offsetHeight; Object.assign(card.style, { left: Math.max(8, Math.min(innerWidth - w - 8, e.clientX - d.x)) + 'px', top: Math.max(8, Math.min(innerHeight - hh - 8, e.clientY - d.y)) + 'px', bottom: 'auto', right: 'auto', transform: 'none' }); });
    const end = () => { d = null; }; card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end); }

  /* ---------- Start screen ---------- */
  const dirty = () => ctx.things().length > 0 && !(ctx.collab && ctx.collab.live);
  const sure = async what => !dirty() || await askConfirm(ctx, 'It replaces the world you have open. Save it first from the File menu if you want to keep it.', { title: what + ': start now?', ok: 'Continue' });
  function home(tabId = 'learn') { if (tabId === 'lessons' || tabId === 'paths') tabId = 'learn';   /* the Core Pathways live on Home, the one start screen */
    const pane = h('div', { class: 'home-pane' });
    const tabs = [['learn', 'Lessons'], ['stories', 'Story worlds'], ['scenes', 'Scenes'], ['games', 'Games'], ['start', 'Start building']];
    const nav = h('div', { class: 'home-tabs', role: 'tablist' }, tabs.map(([id, name]) => h('button', { role: 'tab', 'data-home': id, onclick: () => show(id) }, name)));
    const cardBtn = (title, sub, extra, fn, cls = '') => h('button', { class: 'home-card ' + cls, onclick: fn }, extra, h('b', null, title), h('span', null, sub));
    function show(id) {
      nav.querySelectorAll('button').forEach(b => { const on = b.dataset.home === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
      const pw = (k, name, sub, fn) => cardBtn(name, sub, h('img', { class: 'pw', src: 'pathways/' + k + '.png', alt: '' }), () => { ctx.closeModal(); fn(); }, 'path');
      const to3d = on2d => { if (!!ctx.settings.mode2d !== on2d) { ctx.settings.mode2d = on2d; ctx.applySettings(); ctx.setMode2d(on2d); } ctx.goStudio('world'); };
      if (id === 'paths') fill(pane, h('p', { class: 'hint' }, 'Pick a Core Pathway. Each one opens the studio where that work happens, from Entry to Mid to Advanced, and everything you make can move between them. Plan any of them first in the Pre-Production Workspace.'),
        h('div', { class: 'home-grid' },
          pw('cc', 'Content Creator', 'Script, storyboard and edit clips, titles and music into a video you can share.', () => ctx.goStudio('video')),
          pw('da', 'Digital Artist', 'Paint, draw vector shapes, trace drawings and animate frames.', () => ctx.goStudio('art')),
          pw('sd', 'Sound Designer', 'Make beats, melodies, scores and game music.', () => ctx.goStudio('sound')),
          pw('3d', '3D Modeler', 'Shape, place and import 3D models in the 3D & Games studio.', () => to3d(false)),
          pw('gd', 'Game Designer', 'Build a 2D or 3D world, add rules with code blocks and play it.', () => ctx.goStudio('world')),
          pw('cs', 'CS / AI Specialist', 'Describe a world and let the AI builder start it, then read and change its code.', () => { ctx.goStudio('world'); ctx.aiBuild(); })));
      if (id === 'learn') fill(pane, h('p', { class: 'hint' }, 'Short lessons that show you one step at a time and read each step aloud. You do every step yourself in your own world.'),
        h('div', { class: 'home-grid' }, LESSONS.map((l, i) => cardBtn(`${i + 1}. ${l.title}`, l.about, h('em', { class: done.has(l.id) ? 'ok' : '' }, done.has(l.id) ? 'Done' : l.mins + ' min'), () => start(l.id)))));
      if (id === 'stories') fill(pane, h('p', { class: 'hint' }, 'Nine worlds from the Nexus Narratives. Meet the character, hear the problem, play the scene, then build your own solution into it.'),
        h('div', { class: 'home-grid' }, STORIES.map(s => { const sc = SCENES.find(x => x.id === s.scene); return cardBtn(s.title, s.hook, h('i', { class: 'sw', style: `background:linear-gradient(160deg,${sc.swatch[0]} 55%,${sc.swatch[1]} 55%)` }, h('small', null, s.place)), async () => { if (!await sure('Opening a story world')) return; ctx.closeModal(); ctx.collab && ctx.collab.live && ctx.collab.leave({ quiet: true }); ctx.openStory(s.id); say(s.title + '. ' + s.hook); }, 'tall'); })));
      if (id === 'scenes') fill(pane, h('p', { class: 'hint' }, 'A scene changes the whole background: sky, ground and scenery. Whatever you have built stays where it is.'),
        h('div', { class: 'home-grid' }, SCENES.map(sc => cardBtn(sc.name, sc.id === ctx.settings.scene ? 'In use now' : 'Use this scene', h('i', { class: 'sw', style: `background:linear-gradient(160deg,${sc.swatch[0]} 55%,${sc.swatch[1]} 55%)` }), () => { ctx.closeModal(); ctx.applyScene(sc.id); }, 'tall'))));
      if (id === 'games' && ctx.worldPacks) fill(pane, ...ctx.worldPacks.gamesPane(sure));
      if (id === 'start') fill(pane, h('div', { class: 'home-grid' },
        cardBtn('New empty world', 'A blank studio to build anything.', icon('cube'), async () => { if (!await sure('Starting a new world')) return; ctx.closeModal(); ctx.collab && ctx.collab.live && ctx.collab.leave({ quiet: true }); ctx.newProject(); }),
        cardBtn('Join with a code', 'Build with friends, or open a world someone shared.', icon('person'), () => { ctx.closeModal(); ctx.collab.open(); }),
        cardBtn('Use my Build Map', 'Paste the Build Map you made with ProtoDev and follow it here.', icon('map'), () => { ctx.closeModal(); ctx.openBuildMap && ctx.openBuildMap(); }),
        cardBtn('Open a file', 'A saved project, or a 3D model from Blender, Tinkercad and others.', icon('upload'), () => { ctx.closeModal(); $('btn-import').click(); }),
        cardBtn('Demo world', 'The space station demo with a robot, coins and a story.', icon('play'), async () => { if (!await sure('Opening the demo')) return; ctx.closeModal(); ctx.buildDemo(); })));
    }
    ctx.modal(h('div', { class: 'home' }, h('h3', null, 'What would you like to do?'), nav, pane, h('div', { class: 'btns mp-foot' }, h('button', { onclick: ctx.closeModal }, 'Close'))));
    show(tabId);
  }
  ctx.home = home; ctx.startLesson = start; ctx.openLessons = () => ctx.home('learn');
  $('btn-learn').onclick = () => home('learn');
  $('t-scene').onclick = () => home('scenes');

  /* ---------- Present: the world fills the screen and plays ---------- */
  const exitBtn = h('button', { id: 'present-exit', hidden: true, onclick: () => present(false) }, 'Exit (Esc)');
  document.body.append(exitBtn);
  async function present(on = true) {
    document.body.classList.toggle('present', on); exitBtn.hidden = !on;
    if (on) { stop(); try { await document.documentElement.requestFullscreen(); } catch (e) { /* the frame may not allow it: the page still fills its window */ } if (!ctx.playing) ctx.startPlay(); }
    else { if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch (e) { /* already out */ } } if (ctx.playing) ctx.stopPlay(); }
    window.dispatchEvent(new Event('resize'));
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('present')) present(false); });
  bus.on('mode', () => { if (!ctx.playing && document.body.classList.contains('present') && !presentRestart) setTimeout(() => { if (!ctx.playing) present(false); }, 400); });
  let presentRestart = false; const rs = ctx.restartPlay; ctx.restartPlay = () => { presentRestart = true; rs(); setTimeout(() => { presentRestart = false; }, 600); };
  ctx.present = present; $('btn-present').onclick = () => present(true);

  /* ---------- Share ---------- */
  const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  async function shareCode() {
    let db = null; try { db = (window.claude && window.claude.use) ? await window.claude.use('db') : null; } catch (e) { db = null; }
    if (!db) { ctx.toast('Share codes need you to be signed in. You can still share a project file.', { err: true }); return null; }
    try {
      const p = await ctx.serializeProject({ glb: false }), json = JSON.stringify(p);
      if (json.length > 240000) { ctx.toast('This world is too big for a share code. Share it as a project file.', { err: true }); return null; }
      let code = '', ref = null; for (let i = 0; i < 6; i++) { code = Array.from({ length: 6 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join(''); ref = db.doc('shares/' + code); if (!(await ref.get()).exists && !(await db.doc('projects/' + code).get()).exists) break; ref = null; }
      if (!ref) throw new Error('no code'); await ref.set({ v: 1, name: p.name || 'Shared world', json, at: Date.now() }); return code;
    } catch (e) { ctx.toast(e && e.code === 'invalid_argument' ? 'You need Contributor access to this page to make a share code.' : 'Could not make a share code. Try again in a moment.', { err: true }); return null; }
  }
  ctx.openShared = async (data) => {                       // called by the join box when a code is a share code
    try { const p = JSON.parse(data.json); await ctx.loadProject(p, { quiet: true }); ctx.toast('This is a copy of "' + (data.name || 'a shared world') + '". Press Present to play it, or change anything: the original stays as it was.', { ms: 8000 }); return true; }
    catch (e) { ctx.toast('That shared world could not be opened.', { err: true }); return false; }
  };
  function share() {
    const out = h('div', { class: 'mp-codebox', hidden: true });
    const row = (title, sub, label, fn) => h('div', { class: 'share-row' }, h('div', null, h('b', null, title), h('span', null, sub)), h('button', { onclick: fn }, label));
    ctx.modal(h('div', { class: 'mp' }, h('h3', null, 'Share your world'),
      row('Share a copy to play', 'Makes a share code. Anyone who can open this studio types it under Join with a code and gets their own copy. Your world does not change.', 'Get a share code', async e => { e.target.disabled = true; const c = await shareCode(); e.target.disabled = false; if (!c) return; out.hidden = false; out.replaceChildren(h('span', { class: 'mp-code' }, c), h('button', { onclick: async ev => { try { await navigator.clipboard.writeText(c); ev.target.textContent = 'Copied'; } catch (x) { ev.target.textContent = c; } } }, 'Copy code')); }),
      out,
      row('Build together, live', 'Up to six people edit the same world at once with a join code.', 'Multiplayer', () => { ctx.closeModal(); ctx.collab.open(); }),
      row('Present it', 'Fill the screen and play, for showing your work to the class.', 'Present', () => { ctx.closeModal(); present(true); }),
      row('Save a project file', 'A file you can hand in, email or open again later.', 'Save file', () => { ctx.closeModal(); $('btn-save').click(); }),
      row('Export a 3D model', 'A GLB file that opens in Blender, slides and AR viewers.', 'Export GLB', () => { ctx.closeModal(); $('btn-export').click(); }),
      h('div', { class: 'btns mp-foot' }, h('button', { onclick: ctx.closeModal }, 'Close'))));
  }
  $('btn-share').onclick = share;

  /* ---------- first visit: the Start screen instead of a blank stare ---------- */
  if (!ls.get('nexus.home.seen')) { const wait = setInterval(() => { if (ctx.booting === false) { clearInterval(wait); ls.set('nexus.home.seen', '1'); if ($('modal').hidden) { $('coach').hidden = true; if (ctx.homePage) ctx.homePage(); else ctx.home(); } } }, 300); }
}
