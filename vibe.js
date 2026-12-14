// Vibe — a small, readable, intent-first programming language for 3D stories and games.
//
//  * Plain sentences, indentation for blocks, no punctuation tax:      when player touches Energy Coin
//                                                                        add 1 to score
//  * A `vibe "describe it"` line is a *prompt in your source*. Claude expands it into ordinary Vibe lines
//    underneath, which you can read and edit. The source is the lockfile: nothing is hidden or regenerated.
//  * AI output is never trusted as code: it must pass this same deterministic compiler (grammar-checked, only
//    world commands allowed, only known words), and failures are fed back for one automatic repair attempt.
//  * `expect` lines are tests that run inside your world.
//  * The compiler is world-aware: object names, camera views and story beats are part of the grammar.
import { ASSETS } from './assets.js';

const BEH = 'spin|float|pulse|sway|orbit|patrol|rotors|walk|wave|dance|idle';
const SOUNDS = ['coin', 'win', 'hit', 'click', 'whoosh', 'alarm', 'blip', 'powerup'];
export const COLORS = { cyan: '#25e4ff', magenta: '#ff3df0', amber: '#ffb22e', lime: '#39ff88', green: '#39ff88', red: '#ff4455', blue: '#3b7bff', purple: '#9b5cff', gold: '#ffcc33', white: '#ffffff', grey: '#8c98a8', gray: '#8c98a8', black: '#15171b', orange: '#ff7a1a', pink: '#ff8ac8', yellow: '#ffe14d' };
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
class VibeError extends Error { constructor(msg, hint) { super(msg); this.hint = hint; } }

/* ---------- statement grammar (also generates the cheat-sheet the AI is given) ---------- */
const SLOT = { O: '(@o\\d+@)', S: '(@s\\d+@)', N: '(.+?)', V: '\\(?\\s*(.+?)\\s*,\\s*(.+?)\\s*,\\s*(.+?)\\s*\\)?', ID: '([a-z_]\\w*)', C: '(#[0-9a-f]{3,8}|[a-z]+)', A: '(?:(x|y|z) )?', L: '(.+)', W: '(.+)' };
const toRe = pat => new RegExp('^' + pat.replace(/\{(\w+)\}/g, (_, k) => SLOT[k] || `{${k}}`).replace(/ /g, '\\s+') + '$');
const P = [];
const def = (cat, pat, fn, ex) => P.push({ cat, pat, re: toRe(pat), fn, ex });
const at = (a, i) => a[i];

// speaking
def('Talk', 'say {S} as {O} for {N}', (a, h) => `await ${h.o(a[1])}.say(${h.s(a[0])}, ${h.n(a[2])});`, 'say "Hello!" as Robo for 2s');
def('Talk', 'say {S} as {O}', (a, h) => `await ${h.o(a[1])}.say(${h.s(a[0])}, 2);`);
def('Talk', '{O} says {S} for {N}', (a, h) => `await ${h.o(a[0])}.say(${h.s(a[1])}, ${h.n(a[2])});`, 'Robo says "Beep!" for 2s');
def('Talk', '{O} says {S}', (a, h) => `await ${h.o(a[0])}.say(${h.s(a[1])}, 2);`);
def('Talk', 'say {S} for {N}', (a, h) => `await message(${h.s(a[0])}, ${h.n(a[1])});`, 'say "Go!" for 2s   (banner on screen)');
def('Talk', 'say {S}', (a, h) => `await message(${h.s(a[0])}, 2);`);
def('Talk', 'narrate {S} as {O}', (a, h) => `await narrate(${h.s(a[0])}, ${JSON.stringify(h.name(a[1]))});`);
def('Talk', 'narrate {S} as {S}', (a, h) => `await narrate(${h.s(a[0])}, ${h.s(a[1])});`);
def('Talk', 'narrate {S}', (a, h) => `await narrate(${h.s(a[0])}, '');`, 'narrate "Long ago, on a quiet station…"   (click to continue)');
def('Talk', 'ask {S} with {L} into {ID}', (a, h) => { const opts = (a[1].match(/@s\d+@/g) || []).map(x => h.s(x)); if (opts.length < 2) throw new VibeError('ask needs at least two choices in quotes'); return `${h.v(a[2])} = await ask(${h.s(a[0])}, [${opts.join(', ')}]);`; }, 'ask "Which door?" with "Red", "Blue" into door');
def('Talk', 'log {S}', (a, h) => `log(${h.s(a[0])});`);
def('Talk', 'show message {S} for {N}', (a, h) => `await message(${h.s(a[0])}, ${h.n(a[1])});`);
def('Talk', 'show message {S}', (a, h) => `await message(${h.s(a[0])}, 2);`);
def('Talk', 'start story at {S}', (a, h) => `startStory(${JSON.stringify(h.beat(a[0]))});`, 'start story at "Welcome"');
def('Talk', 'start story', () => `startStory('');`);
// motion
def('Move', 'move {O} by {V}', (a, h) => `${h.o(a[0])}.moveBy(${h.n(a[1])}, ${h.n(a[2])}, ${h.n(a[3])});`, 'move Crate by (1, 0, 0)');
def('Move', '{O} moves by {V}', (a, h) => `${h.o(a[0])}.moveBy(${h.n(a[1])}, ${h.n(a[2])}, ${h.n(a[3])});`);
def('Move', '{O} (?:moves|walks) forward {N}', (a, h) => `${h.o(a[0])}.forward(${h.n(a[1])});`, 'Robo moves forward 2');
def('Move', 'move {O} forward {N}', (a, h) => `${h.o(a[0])}.forward(${h.n(a[1])});`);
def('Move', '{O} (?:glides|slides|floats|moves) to {V} in {N}', (a, h) => `await ${h.o(a[0])}.glideTo(${h.n(a[1])}, ${h.n(a[2])}, ${h.n(a[3])}, ${h.n(a[4])});`, 'Crate glides to (0, 2, 0) in 1.5s');
def('Move', 'glide {O} to {V} in {N}', (a, h) => `await ${h.o(a[0])}.glideTo(${h.n(a[1])}, ${h.n(a[2])}, ${h.n(a[3])}, ${h.n(a[4])});`);
def('Move', '(?:place|put|teleport) {O} (?:at|to) {V}', (a, h) => `${h.o(a[0])}.moveTo(${h.n(a[1])}, ${h.n(a[2])}, ${h.n(a[3])});`, 'teleport player to (0, 1, 0)');
def('Move', '{O} (?:goes|jumps|teleports) to {V}', (a, h) => `${h.o(a[0])}.moveTo(${h.n(a[1])}, ${h.n(a[2])}, ${h.n(a[3])});`);
def('Move', '{O} (?:spins|rotates) {A}{N} in {N}', (a, h) => `await ${h.o(a[0])}.spin(${JSON.stringify(a[1] || 'y')}, ${h.n(a[2])}, ${h.n(a[3])});`, 'Zork spins y 360 in 2s');
def('Move', 'spin {O} {A}{N} in {N}', (a, h) => `await ${h.o(a[0])}.spin(${JSON.stringify(a[1] || 'y')}, ${h.n(a[2])}, ${h.n(a[3])});`);
def('Move', '{O} (?:turns|rotates) {A}{N}', (a, h) => `${h.o(a[0])}.turn(${JSON.stringify(a[1] || 'y')}, ${h.n(a[2])});`, 'Robo turns y 90');
def('Move', '(?:turn|rotate) {O} {A}{N}', (a, h) => `${h.o(a[0])}.turn(${JSON.stringify(a[1] || 'y')}, ${h.n(a[2])});`);
def('Move', '{O} (?:looks|faces) at {O}', (a, h) => `${h.o(a[0])}.lookAt(${h.o(a[1])});`, 'Robo looks at player');
// looks
def('Look', '(?:color|colour|paint) {O} {C}', (a, h) => `${h.o(a[0])}.setColor(${h.c(a[1])});`, 'color Crate red   (or a #hex)');
def('Look', '{O} (?:becomes|turns|changes to) {C}', (a, h) => `${h.o(a[0])}.setColor(${h.c(a[1])});`);
def('Look', '{O} glows {N}', (a, h) => `${h.o(a[0])}.glow(${h.n(a[1])});`, 'Beacon glows 3');
def('Look', '{O} fades to {N}', (a, h) => `${h.o(a[0])}.opacity(${h.n(a[1])});`, 'Wall fades to 30%');
def('Look', '(?:resize|scale) {O} to {N}', (a, h) => `${h.o(a[0])}.size(${h.n(a[1])});`, 'resize Planet to 150%');
def('Look', '(show|hide|delete|remove) {O}', (a, h) => `${h.o(a[1])}.${{ show: 'show', hide: 'hide', delete: 'remove', remove: 'remove' }[a[0]]}();`, 'hide Wall');
def('Look', '(start|stop) (' + BEH + ') on {O}', (a, h) => `${h.o(a[2])}.${a[0] === 'start' ? 'play' : 'stop'}(${JSON.stringify(a[1])});`, 'start spin on Planet     (spin float pulse sway orbit patrol rotors walk wave dance idle)');
def('Look', '{O} (starts|stops) (' + BEH + ')', (a, h) => `${h.o(a[0])}.${a[1] === 'starts' ? 'play' : 'stop'}(${JSON.stringify(a[2])});`);
def('Look', 'play animation {S} on {O}', (a, h) => `${h.o(a[1])}.clip(${h.s(a[0])});`, 'play animation "Walk" on Robo   (imported models)');
def('Look', '(?:spawn|create) (.+?) (?:named {S} )?at {V}', (a, h) => { const id = h.asset(a[0]); const nm = a[1] ? h.s(a[1]) : 'undefined'; return `spawn(${JSON.stringify(id)}, ${h.n(a[2])}, ${h.n(a[3])}, ${h.n(a[4])}, ${nm});`; }, 'spawn Energy Coin named "Bonus" at (2, 0, 3)');
def('Look', 'clone {O} as {S} at {V}', (a, h) => `${h.o(a[0])}.clone(${h.s(a[1])}, ${h.n(a[2])}, ${h.n(a[3])}, ${h.n(a[4])});`, 'clone Crate as "Crate B" at (3, 0, 0)');
// sound
def('Sound', 'play sound (\\w+)', (a, h) => { if (!SOUNDS.includes(a[0])) throw new VibeError(`I don't know the sound "${a[0]}"`, 'Sounds: ' + SOUNDS.join(', ')); return `sound(${JSON.stringify(a[0])});`; }, 'play sound coin');
def('Sound', 'play note {N} for {N}', (a, h) => `await note(${h.n(a[0])}, ${h.n(a[1])});`, 'play note 64 for 0.5s');
// flow
def('Flow', 'wait {N}', (a, h) => `await wait(${h.n(a[0])});`, 'wait 2 seconds');
def('Flow', 'wait until {W}', (a, h) => `while (!(${h.n(a[0])})) await frame();`, 'wait until score is at least 3');
def('Flow', 'broadcast {S} and wait', (a, h) => `await broadcastAndWait(${h.s(a[0])});`);
def('Flow', 'broadcast {S}', (a, h) => `broadcast(${h.s(a[0])});`, 'broadcast "open-door"');
def('Flow', 'stop all', () => 'stopAll();');
def('Flow', '(?:do|run|call) {ID}', (a, h) => `await ${h.proc(a[0])}();`, 'do celebrate      (runs a  "to celebrate"  routine)');
// game
// Side-scroller sentences. The runtime functions arrive with the 2D game engine; until then each line logs instead of stopping the program.
const g2 = (call, name) => `(typeof ${name} === 'function' ? ${call} : log(${JSON.stringify('This needs the 2D game engine: ' + name)}));`;
def('Game', 'lose (?:a|one|1) life', () => g2('loseLife()', 'loseLife'), 'lose a life');
def('Game', 'add (?:a|one|1) life', () => g2('addLife(1)', 'addLife'), 'add a life');
def('Game', 'add {N} lives', (a, h) => g2(`addLife(${h.n(a[0])})`, 'addLife'));
def('Game', '(?:go to )?(?:the )?next level', () => g2('nextLevel()', 'nextLevel'), 'go to next level');
def('Game', 'restart (?:the |this )?level', () => g2('restartLevel()', 'restartLevel'), 'restart level');
def('Game', 'set (?:a )?checkpoint(?: here)?', () => g2('setCheckpoint()', 'setCheckpoint'), 'set checkpoint here');
def('Game', 'play effect {S}', (a, h) => g2(`effect(${h.s(a[0])})`, 'effect'), 'play effect "sparkle"');
def('Game', 'play effect ([a-z][a-z ]{0,30})', (a) => g2(`effect(${JSON.stringify(a[0].trim())})`, 'effect'));
def('Game', 'add {N} to score', (a, h) => `addScore(${h.n(a[0])});`, 'add 1 to score');
def('Game', '(?:take|subtract) {N} from score', (a, h) => `addScore(-(${h.n(a[0])}));`);
def('Game', 'set score to {N}', (a, h) => `setScore(${h.n(a[0])});`);
def('Game', '(?:start|reset) timer', (a, h, raw) => `startTimer(${/reset/.test(raw)});`, 'start timer');
def('Game', 'win {S}', (a, h) => `win(${h.s(a[0])});`, 'win "Mission complete!"');
def('Game', 'win', () => `win('You win!');`);
def('Game', '(?:lose|game over) {S}', (a, h) => `lose(${h.s(a[0])});`);
def('Game', '(?:lose|game over)', () => `lose('Game over');`);
def('Game', 'restart(?: game)?', () => 'restart();');
def('Game', 'set playerspeed to {N}', (a, h) => `playerSpeed(${h.n(a[0])});`, 'set player speed to 8');
def('Game', 'camera (third person|first person|free(?: orbit)?)', (a) => `cameraMode(${JSON.stringify(a[0])});`, 'camera first person');
def('Game', 'camera (?:moves? )?to view {S} in {N}', (a, h) => `await cameraTo(${JSON.stringify(h.cam(a[0]))}, ${h.n(a[1])});`, 'camera moves to view "Overview" in 2s');
def('Game', 'camera (?:moves? )?to view {S}', (a, h) => `await cameraTo(${JSON.stringify(h.cam(a[0]))}, 1.5);`);
// variables
def('Vars', 'set {ID} to {W}', (a, h) => `${h.v(a[0])} = ${h.n(a[1])};`, 'set lives to 3');
def('Vars', 'change {ID} by {N}', (a, h) => `${h.v(a[0])} += ${h.n(a[1])};`, 'change lives by -1');
def('Vars', 'add {N} to {ID}', (a, h) => `${h.v(a[1])} += ${h.n(a[0])};`);
def('Vars', 'expect {W}', (a, h, raw, ln) => `if (!(${h.n(a[0])})) log(${JSON.stringify(`✗ expect failed (line ${ln}): ${raw.replace(/^\s*expect\s+/i, '')}`)}); else log(${JSON.stringify(`✓ line ${ln}: ${raw.replace(/^\s*expect\s+/i, '')}`)});`, 'expect score is 3     (a test that runs in your world)');

/* ---------- event heads ---------- */
const E = [];
const ev = (pat, fn, ex) => E.push({ re: toRe(pat), fn, ex });
ev('when (?:the )?game starts|when play starts|at start', () => `onStart(async () => {`, 'when game starts');
ev('when {O} (?:is |gets )?clicked', (a, h) => `onClick(${JSON.stringify(h.name(a[0]))}, async () => {`, 'when Robo is clicked');
ev('when key (\\w+) is pressed|when (\\w+) key is pressed|when (\\w+) is pressed', (a) => `onKey(${JSON.stringify(a.find(Boolean))}, async () => {`, 'when key space is pressed');
const g2ev = (name, args) => `(typeof ${name} === 'function' ? ${name} : () => log(${JSON.stringify('This needs the 2D game engine: ' + name)}))(${args}async () => {`;
ev('when {O} stomps (?:on )?(?:anything|an enemy|any enemy)', (a, h) => g2ev('onStomp', '"anything", '));
ev('when {O} stomps (?:on )?{O}', (a, h) => g2ev('onStomp', JSON.stringify(h.name(a[1])) + ', '), 'when player stomps Slime');
ev('when (?:the |all )?lives run out', () => g2ev('onLivesOut', ''), 'when lives run out');
ev('when {O} touches anything', (a, h) => `onTouch(${JSON.stringify(h.name(a[0]))}, "anything", async () => {`);
ev('when {O} touches {O}', (a, h) => `onTouch(${JSON.stringify(h.name(a[0]))}, ${JSON.stringify(h.name(a[1]))}, async () => {`, 'when player touches Energy Coin');
ev('every second', () => `every(1, async () => {`);
ev('every {N}', (a, h) => `every(${h.n(a[0])}, async () => {`, 'every 5 seconds');
ev('when i hear {S}|when message {S} (?:arrives|is received)|when {S} is received', (a, h) => `onMessage(${h.s(a.find(Boolean))}, async () => {`, 'when I hear "open-door"');
ev('when story reaches {S}', (a, h) => `onMessage(${JSON.stringify('beat:' + h.beat(a[0]))}, async () => {`, 'when story reaches "Welcome"');
ev('when (?:the )?story ends', () => `onMessage("story:end", async () => {`);
ev('when all (?:coins|items|collectibles) (?:are )?collected', () => `onMessage("all-collected", async () => {`, 'when all coins collected');
ev('when {O} (?:is )?collected', (a, h) => `onMessage(${JSON.stringify('collect:' + h.name(a[0]))}, async () => {`);
ev('when (?:the )?player (?:gets |is )?hurt', () => `onMessage("hurt", async () => {`, 'when player gets hurt');
ev('when (?:the )?player (?:reaches|wins|gets) (?:the )?goal', () => `onMessage("goal", async () => {`);

/* ---------- helpers ---------- */
function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }

export function compileVibe(src, world) {
  const names = ['Player', ...world.names.filter(n => n.toLowerCase() !== 'player')].sort((a, b) => b.length - a.length);
  const errors = [], needsExpand = [];
  const raw = src.split('\n');
  // pass 0: variables and routines declared anywhere
  const vars = new Set(), procs = new Set();
  const RES = new Set(['score', 'timer', 'player', 'true', 'false', 'and', 'or', 'not', 'is', 'to', 'by']);
  raw.forEach(l => {
    const t = l.replace(/#.*$/, '').trim().toLowerCase(); let m;
    if ((m = /^set ([a-z_]\w*) to /.exec(t)) && !RES.has(m[1]) && m[1] !== 'playerspeed') vars.add(m[1]);
    if ((m = / into ([a-z_]\w*)$/.exec(t))) vars.add(m[1]);
    if ((m = /^for each ([a-z_]\w*) in /.exec(t))) vars.add(m[1]);
    if ((m = /^to ([a-z_]\w*)$/.exec(t))) procs.add(m[1]);
  });

  /* per-line preparation: protect strings and object names, normalise spacing/units */
  function prep(line) {
    const strs = [], objs = [];
    let t = line.replace(/"([^"]*)"|“([^”]*)”/g, (_, a, b) => { strs.push(a ?? b); return ` @s${strs.length - 1}@ `; });
    t = t.replace(/\bplayer speed\b/gi, 'playerspeed');
    for (const n of names) {
      const re = new RegExp(`(^|[^\\w@])${esc(n)}(?![\\w@])`, 'gi');
      t = t.replace(re, (m, p) => { let i = objs.indexOf(n); if (i < 0) { objs.push(n); i = objs.length - 1; } return `${p} @o${i}@ `; });
    }
    t = t.replace(/\b(?:the|a|an)\s+(?=@o)/gi, '').replace(/(\d(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b/gi, '$1').replace(/(\d)\s*(?:degrees?|deg|°)/gi, '$1').replace(/(\d)\s*%/g, '$1').replace(/\s+/g, ' ').trim().toLowerCase();
    return { t, strs, objs };
  }
  const nameOf = (T, tok) => T.objs[+/@o(\d+)@/.exec(tok)[1]];
  const objJs = (T, tok) => `obj(${JSON.stringify(nameOf(T, tok))})`;

  function interpolate(str, T0, depth = 0) { // "You have {score} points"
    if (!/\{[^}]+\}/.test(str) || depth > 1) return JSON.stringify(str);
    const parts = []; let last = 0; str.replace(/\{([^}]+)\}/g, (m, e, i) => { parts.push(JSON.stringify(str.slice(last, i))); parts.push(`(${expr(e, depth + 1)})`); last = i + m.length; return m; });
    parts.push(JSON.stringify(str.slice(last))); return parts.filter(p => p !== '""').join(' + ') || '""';
  }
  function expr(text, depth = 0) {
    const T = prep(text); const stash = []; const S = js => { stash.push(js); return `\u0001${stash.length - 1}\u0001`; };
    let t = ' ' + T.t + ' ';
    t = t.replace(/@s(\d+)@/g, (_, i) => S(interpolate(T.strs[i], T, depth)));
    const O = tok => objJs(T, tok);
    t = t.replace(/\b(x|y|z)(?: position)? of (@o\d+@)/g, (_, a, o) => S(`${O(o)}.${a}`));
    t = t.replace(/(@o\d+@)'s (x|y|z)\b/g, (_, o, a) => S(`${O(o)}.${a}`));
    t = t.replace(/\bdistance (?:from|between) (@o\d+@) (?:to|and) (@o\d+@)/g, (_, a, b) => S(`${O(a)}.distanceTo(${O(b)})`));
    t = t.replace(/(@o\d+@) (?:is touching|touches|is touched by) (@o\d+@)/g, (_, a, b) => S(`touching(${JSON.stringify(nameOf(T, a))}, ${JSON.stringify(nameOf(T, b))})`));
    t = t.replace(/(@o\d+@) is (hidden|invisible)/g, (_, o) => S(`!${O(o)}.visible`)).replace(/(@o\d+@) is (visible|shown)/g, (_, o) => S(`${O(o)}.visible`));
    t = t.replace(/\bkey (\w+) is (?:down|pressed|held)/g, (_, k) => S(`keyDown(${JSON.stringify(k)})`)).replace(/\b(\w+) key is (?:down|pressed|held)/g, (_, k) => S(`keyDown(${JSON.stringify(k)})`));
    t = t.replace(/\brandom (-?[\w.]+) to (-?[\w.]+)/g, (_, a, b) => S(`random(${/^[a-z_]/.test(a) && vars.has(a) ? 'v_' + a : a}, ${/^[a-z_]/.test(b) && vars.has(b) ? 'v_' + b : b})`));
    t = t.replace(/\bscore\b/g, () => S('getScore()')).replace(/\btimer\b/g, () => S('getTimer()'));
    t = t.replace(/ plus /g, ' + ').replace(/ minus /g, ' - ').replace(/ times /g, ' * ').replace(/ divided by /g, ' / ').replace(/ mod /g, ' % ');
    t = t.replace(/ is not | isn't | is different from /g, ' !== ').replace(/ (?:is )?at least /g, ' >= ').replace(/ (?:is )?at most /g, ' <= ')
      .replace(/ (?:is )?(?:more than|greater than|above|bigger than) /g, ' > ').replace(/ (?:is )?(?:less than|below|smaller than|under) /g, ' < ')
      .replace(/ (?:is|equals|=) /g, ' === ').replace(/(?<![<>=!])={1,2}(?!=)/g, '===');
    t = t.replace(/ and /g, ' && ').replace(/ or /g, ' || ').replace(/\bnot /g, '!');
    t = t.replace(/\b[a-z_]\w*\b/g, w => vars.has(w) ? 'v_' + w : w);
    let js = t.replace(/\u0001(\d+)\u0001/g, (_, i) => stash[i]).trim();
    // validate: only numbers, operators, strings, known words
    const noStr = js.replace(/"(?:[^"\\]|\\.)*"/g, '""');
    const okIds = new Set(['obj', 'getScore', 'getTimer', 'touching', 'keyDown', 'random', 'true', 'false', 'distanceTo', 'visible', 'x', 'y', 'z', ...[...vars].map(v => 'v_' + v)]);
    for (const m of noStr.matchAll(/[A-Za-z_]\w*/g)) if (!okIds.has(m[0])) {
      const w = m[0]; const near = [...vars, ...names.map(n => n.toLowerCase())].find(v => lev(v, w) <= 1 && v !== w);
      throw new VibeError(`I don't know the word "${w}" here`, near ? `Did you mean "${near}"? Set variables with  set ${w} to 0  first.` : `If it's a variable, create it first:  set ${w} to 0`);
    }
    if (!/^[\w\s.+\-*/%()<>=!&|,?:"]*$/.test(noStr)) throw new VibeError(`I can't read "${text}" as a value`);
    if (!js) throw new VibeError('A value is missing here');
    return js;
  }

  /* ---------- parse indentation into a tree ---------- */
  const root = { children: [], indent: -1 }; const stack = [root];
  raw.forEach((l, i) => {
    const noC = l.replace(/(^|\s)#.*$/, '').replace(/\s+$/, ''); if (!noC.trim()) return;
    const ind = noC.match(/^[ \t]*/)[0].replace(/\t/g, '  ').length; const node = { text: noC.trim(), line: i + 1, indent: ind, children: [] };
    while (stack.length > 1 && stack.at(-1).indent >= ind) stack.pop(); stack.at(-1).children.push(node); stack.push(node);
  });

  /* ---------- compile ---------- */
  const fail = (node, e) => errors.push({ line: node.line, msg: e.message, hint: e.hint, text: node.text });
  const H = T => ({
    o: tok => objJs(T, tok), name: tok => nameOf(T, tok), s: tok => interpolate(T.strs[+/@s(\d+)@/.exec(tok)[1]], T), n: txt => expr(txt),
    v: id => { if (!vars.has(id)) throw new VibeError(`Unknown variable "${id}"`); return 'v_' + id; },
    c: w => { if (/^#/.test(w)) return JSON.stringify(w); if (COLORS[w]) return JSON.stringify(COLORS[w]); throw new VibeError(`I don't know the colour "${w}"`, 'Colours: ' + Object.keys(COLORS).join(', ') + ' — or a #hex'); },
    proc: id => { if (!procs.has(id)) throw new VibeError(`There's no routine called "${id}"`, `Define it with  to ${id}  and indent its lines`); return 'p_' + id; },
    cam: tok => { const q = T.strs[+/@s(\d+)@/.exec(tok)[1]].toLowerCase(); const c = world.cams.find(x => x.name.toLowerCase() === q || x.id === q); if (!c) throw new VibeError(`No saved camera view called "${q}"`, 'Saved views: ' + (world.cams.map(c => c.name).join(', ') || 'none yet — save one in the World tab')); return c.id; },
    beat: tok => { const q = T.strs[+/@s(\d+)@/.exec(tok)[1]].toLowerCase(); const b = world.beats.find(x => (x.title || '').toLowerCase() === q || x.id === q); if (!b) throw new VibeError(`No story beat called "${q}"`, 'Beats: ' + (world.beats.map(b => b.title || b.id).join(', ') || 'none yet — add some in the Story tab')); return b.id; },
    asset: txt => { txt = txt.replace(/@o(\d+)@/g, (_, i) => T.objs[i]); const q = txt.trim().toLowerCase(); const a = ASSETS.find(x => x.id === q || x.name.toLowerCase() === q); if (!a) { const near = ASSETS.find(x => lev(x.name.toLowerCase(), q) <= 2); throw new VibeError(`I don't have an asset called "${txt}"`, near ? `Did you mean "${near.name}"?` : 'Try: ' + ASSETS.slice(0, 8).map(x => x.name).join(', ') + '…'); } return a.id; },
  });
  function statement(node) {
    const T = prep(node.text), h = H(T);
    for (const p of P) { const m = p.re.exec(T.t); if (!m) continue; const a = m.slice(1); return p.fn(a, h, node.text, node.line); }
    // routine call by bare name
    if (procs.has(T.t)) return `await p_${T.t}();`;
    // help: nearest object name / typo
    const words = T.t.split(' ').filter(w => w.length > 3 && !w.startsWith('@')); const near = names.find(n => words.some(w => lev(n.toLowerCase(), w) <= 1));
    throw new VibeError(`I don't understand this line`, near ? `Did you mean the object "${near}"? Check spelling and capital letters.` : 'Open the cheat-sheet for the sentences I know, or press Describe and Claude will write it.');
  }
  function block(nodes, ctx) {
    let out = '';
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]; const T = prep(n.text); const t = T.t;
      try {
        let m;
        if (/^vibe\b/i.test(n.text)) { if (n.children.length) { out += block(n.children, ctx); } else { needsExpand.push({ line: n.line, text: n.text }); errors.push({ line: n.line, msg: 'This vibe line has not been expanded yet', hint: 'Press Expand and Claude will write the lines underneath.', text: n.text, expand: true }); } continue; }
        if ((m = /^repeat (.+?)(?: times?)?$/.exec(t)) && n.children.length) { out += `for (let _i${n.line} = 0; _i${n.line} < (${expr(m[1])}); _i${n.line}++) {\nawait __loop();\n${block(n.children, ctx)}}\n`; continue; }
        if (t === 'forever' && n.children.length) { out += `while (true) {\nawait frame();\n${block(n.children, ctx)}}\n`; continue; }
        if ((m = /^while (.+)$/.exec(t)) && n.children.length) { out += `while (${expr(m[1])}) {\nawait __loop();\n${block(n.children, ctx)}}\n`; continue; }
        if ((m = /^for each ([a-z_]\w*) in (.+?) to (.+)$/.exec(t)) && n.children.length) { const v = 'v_' + m[1]; out += `for (${v} = ${expr(m[2])}; ${v} <= (${expr(m[3])}); ${v}++) {\nawait __loop();\n${block(n.children, ctx)}}\n`; continue; }
        if ((m = /^if (.+)$/.exec(t)) && n.children.length) {
          out += `if (${expr(m[1])}) {\n${block(n.children, ctx)}}`;
          while (nodes[i + 1]) { const nx = nodes[i + 1], nt = nx.text.toLowerCase(); let mm;
            if ((mm = /^else if (.+)$/.exec(nt)) && nx.children.length) { try { out += ` else if (${expr(nx.text.replace(/^else if /i, ''))}) {\n${block(nx.children, ctx)}}`; } catch (e) { fail(nx, e); } i++; }
            else if (nt === 'else' && nx.children.length) { out += ` else {\n${block(nx.children, ctx)}}`; i++; break; } else break; }
          out += '\n'; continue;
        }
        if (/^(repeat|forever|while|if|for each)\b/.test(t) && !n.children.length) throw new VibeError('This needs indented lines underneath it', 'Indent the lines that belong inside with 2 spaces.');
        if (n.children.length && !ctx.top) throw new VibeError('This line has indented lines under it, but it is not a block', 'Blocks are: if, else, repeat, forever, while, for each, when…, every…, to…');
        out += statement(n) + '\n';
      } catch (e) { if (e instanceof VibeError) fail(n, e); else fail(n, new VibeError('Something went wrong: ' + e.message)); }
    }
    return out;
  }
  // flatten top level
  let js = 'var ' + [...vars].map(v => 'v_' + v).concat('__v').join(', ') + ';\n'; const loose = []; let procJs = '';
  const top = [];
  (function flatten(nodes) { nodes.forEach(n => { if (/^vibe\b/i.test(n.text) && n.children.length) flatten(n.children); else if (/^vibe\b/i.test(n.text)) top.push(n); else top.push(n); }); })(root.children);
  for (const n of top) {
    const T = prep(n.text);
    try {
      if (/^vibe\b/i.test(n.text)) { needsExpand.push({ line: n.line, text: n.text }); errors.push({ line: n.line, msg: 'This vibe line has not been expanded yet', hint: 'Press Expand and Claude will write the lines underneath.', text: n.text, expand: true }); continue; }
      let m = /^to ([a-z_]\w*)$/.exec(T.t);
      if (m) { if (!n.children.length) throw new VibeError('A routine needs indented lines under it'); procJs += `async function p_${m[1]}() {\n${block(n.children, { top: false })}}\n`; continue; }
      const head = E.find(e => e.re.test(T.t));
      if (head) { const a = head.re.exec(T.t).slice(1); if (!n.children.length) throw new VibeError('This event needs indented lines under it'); js += head.fn(a, H(T)) + '\n' + block(n.children, { top: false }) + '});\n'; continue; }
      if (/^when\b|^every\b/.test(T.t)) throw new VibeError('I don\'t know that kind of event', 'Events I know: when game starts · when X is clicked · when key K is pressed · when A touches B · every N seconds · when I hear "msg" · when story reaches "beat" · when all coins collected · when player gets hurt · when player stomps X · when lives run out');
      loose.push(n);
    } catch (e) { fail(n, e instanceof VibeError ? e : new VibeError(e.message)); }
  }
  if (loose.length) js += `onStart(async () => {\n${block(loose, { top: true })}});\n`;
  return { js: procJs + js, errors, needsExpand, vars: [...vars] };
}

/* ---------- reference (shared by the UI cheat-sheet and the AI prompt) ---------- */
export function cheatsheet() {
  const groups = {}; P.forEach(p => p.ex && (groups[p.cat] ||= []).push(p.ex));
  groups.Events = E.filter(e => e.ex).map(e => e.ex);
  groups.Blocks = ['if score is at least 3', '  say "Nice!" for 2s', 'else', '  say "Keep going" for 2s', 'repeat 4 times', '  Crate turns y 90', '  wait 0.5s', 'forever', '  Drone turns y 5', 'while player is touching Crate', 'for each i in 1 to 5', 'to celebrate      (a routine; run it with  do celebrate)', '  play sound win'];
  return groups;
}
export const LANGUAGE_RULES = `Vibe is an indentation-based language of plain sentences. One statement per line. Blocks are made by indenting 2 spaces under: when…/every… (events), to NAME (routine), if/else if/else, repeat N times, forever, while COND, for each i in A to B.
Object names are written exactly as they appear in the world (any capitalisation). "player" means the Player. Strings use double quotes and may embed values: "Score: {score}". Numbers may carry units (2s, 90 degrees, 50%). Positions are (x, y, z) with y up, 1 unit = 1 metre.
Conditions use words: is, is not, is at least, is at most, is more than, is less than, and, or, not, "X is touching Y", "distance from A to B", "key space is down", "score", "timer", "x of Robo", "random 1 to 6". Variables are created by "set NAME to value".
Allowed sounds: ${SOUNDS.join(', ')}. Behaviours: ${BEH.replace(/\|/g, ', ')}. Colours: ${Object.keys(COLORS).join(', ')} or #hex.
A line  vibe "…"  is a request, never write one yourself.`;
