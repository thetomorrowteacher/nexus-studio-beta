// Scratch-style block coding for the 3D world, built on Blockly. Blocks compile to the same JavaScript API the JS editor uses.
const KEYS = 'space|w|a|s|d|up|down|left|right|e|f|q|r|enter|1|2|3';
const SOUNDS = 'coin|win|hit|click|whoosh|alarm|blip|powerup';
const BEHAVIORS = 'spin|float|pulse|sway|orbit|patrol|rotors|walk|wave|dance|idle';
export const CATS = [
  { id: 'events', name: 'Events', colour: '#f5b400' }, { id: 'motion', name: 'Motion', colour: '#4c97ff' }, { id: 'looks', name: 'Looks', colour: '#9966ff' },
  { id: 'sound', name: 'Sound', colour: '#d65cd6' }, { id: 'control', name: 'Control', colour: '#ffab19' }, { id: 'sensing', name: 'Sensing', colour: '#2fbfe0' },
  { id: 'game', name: 'Game', colour: '#ff6680' }, { id: 'quiz', name: 'Questions', colour: '#7c5cff' }, { id: 'story', name: 'Story', colour: '#e8508a' },
];
const COLORS = [['cyan', '#25e4ff'], ['magenta', '#ff3df0'], ['amber', '#ffb22e'], ['lime', '#39ff88'], ['red', '#ff4455'], ['blue', '#3b7bff'], ['purple', '#9b5cff'], ['gold', '#ffcc33'], ['white', '#ffffff'], ['grey', '#8c98a8'], ['black', '#15171b'], ['orange', '#ff7a1a'], ['pink', '#ff8ac8']];
const colourOf = id => CATS.find(c => c.id === id).colour;

export function initBlocks(Blockly, ctx) {
  const gen = Blockly.JavaScript.javascriptGenerator || Blockly.JavaScript;
  const Order = Blockly.JavaScript.Order || gen.ORDER || {};
  const O = { NONE: Order.NONE ?? 99, ATOMIC: Order.ATOMIC ?? 0, CALL: Order.FUNCTION_CALL ?? 2, AWAIT: Order.AWAIT ?? 4 };
  gen.INFINITE_LOOP_TRAP = 'await __loop();\n';
  gen.addReservedWords('gotoCard,addBehaviour,hurt,heal,getHealth,playTune,stopTune,me,askDeck,onAnswer,getAccuracy,getStreak,getQuestionLevel,getAnswered,loseLife,addLife,nextLevel,restartLevel,setCheckpoint,effect,onStomp,onLivesOut,getLives,getLevel,obj,wait,frame,broadcast,broadcastAndWait,spawn,sound,note,message,win,lose,restart,getScore,setScore,addScore,getTimer,startTimer,keyDown,touching,ask,narrate,startStory,cameraTo,cameraMode,teleportPlayer,playerSpeed,stopAll,log,random,onStart,onClick,onKey,onTouch,every,onMessage,world,THREE,story,game,__loop');
  const registry = [];

  const dd = list => list.map(x => [x, x]);
  const objOptions = extra => function () {
    const names = ctx.listObjectNames();
    const cur = this && this.getValue ? this.getValue() : null;
    const list = [...extra, ...names.filter(n => !extra.includes(n))];
    if (cur && cur !== '@me' && !list.includes(cur)) list.push(cur);
    const opts = list.map(n => [n, n]); if (ctx.blockScope || cur === '@me') opts.unshift(['this object', '@me']);   // per-object workspaces (objscript.js)
    return opts.length ? opts : [['(none)', '']];
  };
  const dynOptions = (fn) => function () {
    const l = fn(); const cur = this && this.getValue ? this.getValue() : null;
    if (cur && !l.find(x => x[1] === cur)) l.push([cur, cur]);
    return l.length ? l : [['(none)', '']];
  };

  // spec tokens: word | {kind:NAME=default}
  function parse(spec) {
    return spec.match(/\{[^}]+\}|\S+/g).map(t => {
      if (t[0] !== '{') return { w: t };
      const m = /^\{(\w+):(\w+)(?:=(.*))?\}$/.exec(t); return { k: m[1], n: m[2], d: m[3] };
    });
  }
  function def(cat, type, spec, kind, g, o = {}) {
    const colour = colourOf(cat), toks = parse(spec), shadows = {};
    Blockly.Blocks[type] = {
      init() {
        let pending = [];
        const flush = inp => { pending.forEach(([f, n]) => inp.appendField(f, n)); pending = []; };
        const push = (f, n) => pending.push([f, n]);
        for (const t of toks) {
          if (t.w) { push(t.w); continue; }
          switch (t.k) {
            case 'num': flush(this.appendValueInput(t.n).setCheck('Number')); break;
            case 'text': flush(this.appendValueInput(t.n)); break;
            case 'any': flush(this.appendValueInput(t.n)); break;
            case 'bool': flush(this.appendValueInput(t.n).setCheck('Boolean')); break;
            case 'do': flush(this.appendStatementInput(t.n)); break;
            case 'obj': push(new Blockly.FieldDropdown(objOptions(['Player'])), t.n); break;
            case 'objany': push(new Blockly.FieldDropdown(objOptions(['anything', 'Player'])), t.n); break;
            case 'cam': push(new Blockly.FieldDropdown(dynOptions(() => ctx.listCameras().map(c => [c.name, c.id]))), t.n); break;
            case 'beat': push(new Blockly.FieldDropdown(dynOptions(() => ctx.listBeats().map(b => [b.title || b.id, b.id]))), t.n); break;
            case 'asset': push(new Blockly.FieldDropdown(dynOptions(() => ctx.listAssets().map(a => [a.name, a.id]))), t.n); break;
            case 'tune': push(new Blockly.FieldDropdown(dynOptions(() => (ctx.chip ? ctx.chip.tunes().map(t => [t.name, t.name]) : []))), t.n); break;
            case 'deck': push(new Blockly.FieldDropdown(dynOptions(() => (ctx.decks ? ctx.decks.names() : []).map(n => [n, n]))), t.n); break;
            case 'deckany': push(new Blockly.FieldDropdown(dynOptions(() => [['any deck', 'any deck'], ...(ctx.decks ? ctx.decks.names() : []).map(n => [n, n])])), t.n); break;
            case 'col': push(new Blockly.FieldDropdown(COLORS), t.n); break;
            case 'msg': push(new Blockly.FieldTextInput(t.d || 'message1'), t.n); break;
            case 'key': push(new Blockly.FieldDropdown(dd(KEYS.split('|'))), t.n); break;
            case 'dd': push(new Blockly.FieldDropdown(dd(t.d.split('|'))), t.n); break;
            case 'beh': push(new Blockly.FieldDropdown(dd(BEHAVIORS.split('|'))), t.n); break;
            case 'snd': push(new Blockly.FieldDropdown(function () { const own = ctx.chip ? ctx.chip.sfxNames() : [], cur = this && this.getValue ? this.getValue() : null, list = [...SOUNDS.split('|'), ...own.filter(n => !SOUNDS.split('|').includes(n))]; if (cur && !list.includes(cur)) list.push(cur); return dd(list); }), t.n); break;   // plus the sound effects made in the chiptune maker
            default: throw new Error('bad token ' + t.k);
          }
        }
        if (pending.length) flush(this.appendDummyInput());
        this.setInputsInline(true); this.setColour(colour);
        if (kind === 'hat') { this.hat = 'cap'; }
        else if (kind === 'value') this.setOutput(true, o.out || null);
        else { this.setPreviousStatement(true); this.setNextStatement(true); }
      },
    };
    for (const t of toks) if (t.k === 'num' || t.k === 'text') shadows[t.n] = t.k === 'num'
      ? { type: 'math_number', fields: { NUM: Number(t.d ?? 0) } } : { type: 'text', fields: { TEXT: t.d ?? '' } };
    const helpers = (b) => ({
      v: n => gen.valueToCode(b, n, O.NONE) || '0', f: n => b.getFieldValue(n), s: n => gen.statementToCode(b, n),
      q: s => JSON.stringify(String(s)), ob: n => `obj(${JSON.stringify(b.getFieldValue(n))})`,
    });
    gen.forBlock[type] = (b) => {
      const code = g(helpers(b), b);
      return kind === 'value' ? [code, o.order ?? O.CALL] : code;
    };
    registry.push({ cat, type, shadows, spec, kind, toks, out: o.out || null });   // spec/kind/toks: typedrules.js checks Claude's blocks against these
  }

  /* ---- Events ---- */
  def('events', 'ev_start', 'when ▶ starts {do:DO}', 'hat', ({ s }) => `onStart(async () => {\n${s('DO')}});\n`);
  def('events', 'ev_click', 'when {obj:OBJ} is clicked {do:DO}', 'hat', ({ f, q, s }) => `onClick(${q(f('OBJ'))}, async () => {\n${s('DO')}});\n`);
  def('events', 'ev_key', 'when {key:KEY} key pressed {do:DO}', 'hat', ({ f, q, s }) => `onKey(${q(f('KEY'))}, async () => {\n${s('DO')}});\n`);
  def('events', 'ev_touch', 'when {obj:A} touches {objany:B} {do:DO}', 'hat', ({ f, q, s }) => `onTouch(${q(f('A'))}, ${q(f('B'))}, async () => {\n${s('DO')}});\n`);
  def('events', 'ev_every', 'every {num:SEC=2} seconds {do:DO}', 'hat', ({ v, s }) => `every(${v('SEC')}, async () => {\n${s('DO')}});\n`);
  def('events', 'ev_msg', 'when I receive {msg:MSG=message1} {do:DO}', 'hat', ({ f, q, s }) => `onMessage(${q(f('MSG'))}, async () => {\n${s('DO')}});\n`);
  def('events', 'ev_beat', 'when story reaches {beat:BEAT} {do:DO}', 'hat', ({ f, q, s }) => `onMessage(${q('beat:' + f('BEAT'))}, async () => {\n${s('DO')}});\n`);
  def('events', 'ev_broadcast', 'broadcast {msg:MSG=message1}', 'stmt', ({ f, q }) => `broadcast(${q(f('MSG'))});\n`);
  def('events', 'ev_broadcast_wait', 'broadcast {msg:MSG=message1} and wait', 'stmt', ({ f, q }) => `await broadcastAndWait(${q(f('MSG'))});\n`);

  /* ---- Motion ---- */
  def('motion', 'm_move', 'move {obj:OBJ} by x {num:X=1} y {num:Y=0} z {num:Z=0}', 'stmt', ({ ob, v }) => `${ob('OBJ')}.moveBy(${v('X')}, ${v('Y')}, ${v('Z')});\n`);
  def('motion', 'm_glide', 'glide {obj:OBJ} to x {num:X=0} y {num:Y=1} z {num:Z=0} in {num:T=1} secs', 'stmt', ({ ob, v }) => `await ${ob('OBJ')}.glideTo(${v('X')}, ${v('Y')}, ${v('Z')}, ${v('T')});\n`);
  def('motion', 'm_goto', 'place {obj:OBJ} at x {num:X=0} y {num:Y=0} z {num:Z=0}', 'stmt', ({ ob, v }) => `${ob('OBJ')}.moveTo(${v('X')}, ${v('Y')}, ${v('Z')});\n`);
  def('motion', 'm_forward', 'move {obj:OBJ} forward {num:D=1}', 'stmt', ({ ob, v }) => `${ob('OBJ')}.forward(${v('D')});\n`);
  def('motion', 'm_turn', 'turn {obj:OBJ} around {dd:AX=y|x|z} by {num:DEG=15} degrees', 'stmt', ({ ob, v, q, f }) => `${ob('OBJ')}.turn(${q(f('AX'))}, ${v('DEG')});\n`);
  def('motion', 'm_spin', 'rotate {obj:OBJ} around {dd:AX=y|x|z} by {num:DEG=360} degrees in {num:T=2} secs', 'stmt', ({ ob, v, q, f }) => `await ${ob('OBJ')}.spin(${q(f('AX'))}, ${v('DEG')}, ${v('T')});\n`);
  def('motion', 'm_point', 'point {obj:OBJ} towards {obj:TO}', 'stmt', ({ ob }) => `${ob('OBJ')}.lookAt(${ob('TO')});\n`);
  def('motion', 'm_size', 'set size of {obj:OBJ} to {num:P=100} %', 'stmt', ({ ob, v }) => `${ob('OBJ')}.size(${v('P')});\n`);
  def('motion', 'm_pos', '{dd:AX=x|y|z} position of {obj:OBJ}', 'value', ({ ob, f }) => `${ob('OBJ')}.${f('AX')}`, { out: 'Number' });
  def('motion', 'm_dist', 'distance from {obj:A} to {obj:B}', 'value', ({ ob }) => `${ob('A')}.distanceTo(${ob('B')})`, { out: 'Number' });

  /* ---- Looks ---- */
  def('looks', 'l_color', 'set color of {obj:OBJ} to {col:C}', 'stmt', ({ ob, f, q }) => `${ob('OBJ')}.setColor(${q(f('C'))});\n`);
  def('looks', 'l_color2', 'set color of {obj:OBJ} to {text:C=#ff8800} (hex or name)', 'stmt', ({ ob, v }) => `${ob('OBJ')}.setColor(${v('C')});\n`);
  def('looks', 'l_show', '{dd:W=show|hide} {obj:OBJ}', 'stmt', ({ ob, f }) => `${ob('OBJ')}.${f('W')}();\n`);
  def('looks', 'l_say', '{obj:OBJ} says {text:T=Hello!} for {num:S=2} secs', 'stmt', ({ ob, v }) => `await ${ob('OBJ')}.say(${v('T')}, ${v('S')});\n`);
  def('looks', 'l_glow', 'set glow of {obj:OBJ} to {num:G=2}', 'stmt', ({ ob, v }) => `${ob('OBJ')}.glow(${v('G')});\n`);
  def('looks', 'l_opacity', 'set opacity of {obj:OBJ} to {num:P=100} %', 'stmt', ({ ob, v }) => `${ob('OBJ')}.opacity(${v('P')});\n`);
  def('looks', 'l_beh', '{dd:W=start|stop} {beh:B=spin} on {obj:OBJ}', 'stmt', ({ ob, f, q }) => `${ob('OBJ')}.${f('W') === 'start' ? 'play' : 'stop'}(${q(f('B'))});\n`);
  def('looks', 'l_clip', 'play model animation {text:N=Walk} on {obj:OBJ}', 'stmt', ({ ob, v }) => `${ob('OBJ')}.clip(${v('N')});\n`);
  def('looks', 'l_spawn', 'create {asset:A} named {text:N=Thing} at x {num:X=0} y {num:Y=0} z {num:Z=0}', 'stmt', ({ f, q, v }) => `spawn(${q(f('A'))}, ${v('X')}, ${v('Y')}, ${v('Z')}, ${v('N')});\n`);
  def('looks', 'l_clone', 'clone {obj:OBJ} as {text:N=Copy} at x {num:X=0} y {num:Y=0} z {num:Z=0}', 'stmt', ({ ob, v }) => `${ob('OBJ')}.clone(${v('N')}, ${v('X')}, ${v('Y')}, ${v('Z')});\n`);
  def('looks', 'l_delete', 'delete {obj:OBJ}', 'stmt', ({ ob }) => `${ob('OBJ')}.remove();\n`);

  /* ---- Sound ---- */
  def('sound', 's_play', 'play sound {snd:S=coin}', 'stmt', ({ f, q }) => `sound(${q(f('S'))});\n`);
  def('sound', 's_tune', 'play chiptune {tune:T}', 'stmt', ({ f, q }) => `playTune(${q(f('T'))});\n`);
  def('sound', 's_tunestop', 'stop the chiptune', 'stmt', () => `stopTune();\n`);
  def('sound', 's_note', 'play note {num:N=60} for {num:T=0.5} secs', 'stmt', ({ v }) => `await note(${v('N')}, ${v('T')});\n`);

  /* ---- Control ---- */
  def('control', 'c_wait', 'wait {num:S=1} seconds', 'stmt', ({ v }) => `await wait(${v('S')});\n`);
  def('control', 'c_forever', 'forever {do:DO}', 'stmt', ({ s }) => `while (true) {\nawait frame();\n${s('DO')}}\n`);
  def('control', 'c_until', 'wait until {bool:C}', 'stmt', ({ v }) => `while (!(${v('C')})) await frame();\n`);
  def('control', 'c_stop', 'stop all scripts', 'stmt', () => `stopAll();\n`);

  /* ---- Sensing ---- */
  def('sensing', 'se_key', 'key {key:K} down?', 'value', ({ f, q }) => `keyDown(${q(f('K'))})`, { out: 'Boolean' });
  def('sensing', 'se_touch', '{obj:A} touching {objany:B}?', 'value', ({ f, q }) => `touching(${q(f('A'))}, ${q(f('B'))})`, { out: 'Boolean' });
  def('sensing', 'se_score', 'score', 'value', () => `getScore()`, { out: 'Number' });
  def('sensing', 'se_timer', 'timer', 'value', () => `getTimer()`, { out: 'Number' });
  def('sensing', 'se_rand', 'pick random {num:A=1} to {num:B=10}', 'value', ({ v }) => `random(${v('A')}, ${v('B')})`, { out: 'Number' });

  /* ---- Game ---- */
  def('game', 'g_score', 'change score by {num:N=1}', 'stmt', ({ v }) => `addScore(${v('N')});\n`);
  def('game', 'g_setscore', 'set score to {num:N=0}', 'stmt', ({ v }) => `setScore(${v('N')});\n`);
  def('game', 'g_msg', 'show message {text:T=Go!} for {num:S=2} secs', 'stmt', ({ v }) => `await message(${v('T')}, ${v('S')});\n`);
  def('game', 'g_win', 'you win! {text:T=Mission complete}', 'stmt', ({ v }) => `win(${v('T')});\n`);
  def('game', 'g_lose', 'game over {text:T=Try again}', 'stmt', ({ v }) => `lose(${v('T')});\n`);
  def('game', 'g_restart', 'restart game', 'stmt', () => `restart();\n`);
  /* Question decks: answer to act */
  def('quiz', 'q_onanswer', 'when player answers {deckany:D} {dd:W=correctly|wrongly} {do:DO}', 'hat', ({ f, q, s }) => `onAnswer(${q(f('D'))}, ${q(f('W') === 'wrongly' ? 'wrong' : 'right')}, async () => {\n${s('DO')}});\n`);
  def('quiz', 'q_ask', 'ask a question from {deck:D}', 'stmt', ({ f, q }) => `await askDeck(${q(f('D'))});\n`);
  def('quiz', 'q_askok', 'player answers a question from {deck:D} correctly', 'value', ({ f, q }) => `(await askDeck(${q(f('D'))}))`, { out: 'Boolean', order: O.ATOMIC });
  def('quiz', 'q_gate', 'answer from {deck:D} to open {obj:OBJ}', 'stmt', ({ f, q, ob }) => `if (await askDeck(${q(f('D'))})) ${ob('OBJ')}.hide();\n`);
  def('quiz', 'q_accuracy', 'player accuracy %', 'value', () => `getAccuracy()`, { out: 'Number' });
  def('quiz', 'q_streak', 'right answers in a row', 'value', () => `getStreak()`, { out: 'Number' });
  def('quiz', 'q_level', 'question level (1 to 3)', 'value', () => `getQuestionLevel()`, { out: 'Number' });
  def('quiz', 'q_count', 'questions answered', 'value', () => `getAnswered()`, { out: 'Number' });
  /* 2D levels */
  def('events', 'ev_stomp', 'when player stomps {obj:OBJ} {do:DO}', 'hat', ({ f, q, s }) => `onStomp(${q(f('OBJ'))}, async () => {\n${s('DO')}});\n`);
  def('events', 'ev_livesout', 'when lives run out {do:DO}', 'hat', ({ s }) => `onLivesOut(async () => {\n${s('DO')}});\n`);
  def('game', 'g_loselife', 'lose a life', 'stmt', () => `loseLife();\n`);
  def('game', 'g_addlife', 'add {num:N=1} lives', 'stmt', ({ v }) => `addLife(${v('N')});\n`);
  def('game', 'g_nextlevel', 'go to next level', 'stmt', () => `nextLevel();\n`);
  def('game', 'g_gotocard', 'go to Game Map card {text:CARD=Title}', 'stmt', ({ v }) => `gotoCard(${v('CARD')});\n`);
  /* game behaviours (gamebeh.js): the same rules as the Animate tab, added while playing */
  def('game', 'gb_follow', '{obj:OBJ} follows the player at speed {num:S=2} within {num:R=8}', 'stmt', ({ ob, v }) => `addBehaviour(${ob('OBJ')}, 'follow', { speed: ${v('S')}, range: ${v('R')} });\n`);
  def('game', 'gb_shoot', '{obj:OBJ} shoots {dd:A=player|facing|left|right} every {num:E=1.2} secs', 'stmt', ({ ob, v, f }) => `addBehaviour(${ob('OBJ')}, 'shoot', { aim: '${f('A')}', every: ${v('E')} });\n`);
  def('game', 'gb_shootkey', '{obj:OBJ} shoots when key {text:K=f} is held', 'stmt', ({ ob, v }) => `addBehaviour(${ob('OBJ')}, 'shoot', { fire: 'key', key: ${v('K')}, aim: 'facing' });\n`);
  def('game', 'gb_collect', '{obj:OBJ} can be collected for {num:P=1} points', 'stmt', ({ ob, v }) => `addBehaviour(${ob('OBJ')}, 'collect', { points: ${v('P')} });\n`);
  def('game', 'gb_health', 'give {obj:OBJ} {num:HP=3} health', 'stmt', ({ ob, v }) => `addBehaviour(${ob('OBJ')}, 'health', { hp: ${v('HP')} });\n`);
  def('game', 'gb_hurt', 'hurt {obj:OBJ} by {num:N=1}', 'stmt', ({ ob, v }) => `hurt(${ob('OBJ')}, ${v('N')});\n`);
  def('game', 'gb_heal', 'heal {obj:OBJ} by {num:N=1}', 'stmt', ({ ob, v }) => `heal(${ob('OBJ')}, ${v('N')});\n`);
  def('sensing', 'gb_gethealth', 'health of {obj:OBJ}', 'value', ({ ob }) => `getHealth(${ob('OBJ')})`, { out: 'Number' });
  def('game', 'g_restartlevel', 'restart level', 'stmt', () => `restartLevel();\n`);
  def('game', 'g_checkpoint', 'set checkpoint here', 'stmt', () => `setCheckpoint();\n`);
  def('game', 'g_effect', 'play effect {text:T=sparkle}', 'stmt', ({ v }) => `effect(${v('T')});\n`);
  def('sensing', 'se_lives', 'lives', 'value', () => `getLives()`, { out: 'Number' });
  def('sensing', 'se_level', 'level number', 'value', () => `getLevel()`, { out: 'Number' });
  def('game', 'g_timer', '{dd:W=start|reset} timer', 'stmt', ({ f }) => `startTimer(${f('W') === 'reset'});\n`);
  def('game', 'g_speed', 'set player speed to {num:N=5}', 'stmt', ({ v }) => `playerSpeed(${v('N')});\n`);
  def('game', 'g_tp', 'teleport player to x {num:X=0} y {num:Y=1} z {num:Z=0}', 'stmt', ({ v }) => `teleportPlayer(${v('X')}, ${v('Y')}, ${v('Z')});\n`);
  def('game', 'g_cammode', 'set camera to {dd:M=third person|first person|free orbit}', 'stmt', ({ f, q }) => `cameraMode(${q(f('M'))});\n`);
  def('game', 'g_camto', 'move camera to view {cam:V} in {num:T=1.5} secs', 'stmt', ({ f, q, v }) => `await cameraTo(${q(f('V'))}, ${v('T')});\n`);

  /* ---- Story ---- */
  def('story', 'st_start', 'start story at {beat:B}', 'stmt', ({ f, q }) => `startStory(${q(f('B'))});\n`);
  def('story', 'st_narrate', '{text:W=Narrator} says {text:T=Welcome!} (click to continue)', 'stmt', ({ v }) => `await narrate(${v('T')}, ${v('W')});\n`);
  def('story', 'st_ask', 'ask {text:Q=Which way?} choices {text:A=Left} {text:B=Right}', 'value', ({ v }) => `(await ask(${v('Q')}, [${v('A')}, ${v('B')}]))`, { out: 'String', order: O.ATOMIC });

  /* ---- toolbox ---- */
  const sh = (type, fields) => ({ shadow: { type, fields } });
  const num = n => sh('math_number', { NUM: n });
  const std = {
    ctl: [
      { kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: num(10) } }, { kind: 'block', type: 'controls_whileUntil' },
      { kind: 'block', type: 'controls_for', inputs: { FROM: num(1), TO: num(10), BY: num(1) } }, { kind: 'block', type: 'controls_forEach' },
      { kind: 'block', type: 'controls_if' }, { kind: 'block', type: 'controls_if', extraState: { hasElse: true } }, { kind: 'block', type: 'controls_flow_statements' },
    ],
    ops: [
      { kind: 'block', type: 'math_number' }, { kind: 'block', type: 'math_arithmetic', inputs: { A: num(1), B: num(1) } },
      { kind: 'block', type: 'math_modulo', inputs: { DIVIDEND: num(10), DIVISOR: num(3) } }, { kind: 'block', type: 'math_round', inputs: { NUM: num(3.6) } },
      { kind: 'block', type: 'math_single', inputs: { NUM: num(9) } }, { kind: 'block', type: 'math_trig', inputs: { NUM: num(45) } },
      { kind: 'block', type: 'logic_compare', inputs: { A: num(1), B: num(1) } }, { kind: 'block', type: 'logic_operation' }, { kind: 'block', type: 'logic_negate' },
      { kind: 'block', type: 'logic_boolean' }, { kind: 'block', type: 'text' }, { kind: 'block', type: 'text_join' }, { kind: 'block', type: 'text_length', inputs: { VALUE: sh('text', { TEXT: 'hello' }) } },
    ],
    lists: [
      { kind: 'block', type: 'lists_create_with', extraState: { itemCount: 3 } }, { kind: 'block', type: 'lists_length' }, { kind: 'block', type: 'lists_getIndex' },
      { kind: 'block', type: 'lists_setIndex' }, { kind: 'block', type: 'lists_repeat', inputs: { NUM: num(5) } },
    ],
  };
  function toolbox() {
    const cats = CATS.map(c => ({
      kind: 'category', name: c.name, colour: c.colour,
      contents: registry.filter(r => r.cat === c.id).map(r => ({ kind: 'block', type: r.type, inputs: Object.fromEntries(Object.entries(r.shadows).map(([k, s]) => [k, { shadow: s }])) })),
    }));
    // Control gets the standard loops/ifs
    cats.find(c => c.name === 'Control').contents.unshift(...std.ctl);
    cats.push({ kind: 'sep' },
      { kind: 'category', name: 'Operators', colour: '#59c059', contents: std.ops },
      { kind: 'category', name: 'Variables', colour: '#ff8c1a', custom: 'VARIABLE' },
      { kind: 'category', name: 'Lists', colour: '#ff661a', contents: std.lists });
    return { kind: 'categoryToolbox', contents: cats };
  }

  // JSON for programmatic block building (used by the demo)
  function blockJSON(type, fields = {}, inputs = {}, next = null) {
    const r = registry.find(x => x.type === type); const ins = {};
    if (r) for (const [k, s] of Object.entries(r.shadows)) ins[k] = { shadow: s };
    for (const [k, val] of Object.entries(inputs)) {
      if (val && val.type) ins[k] = { block: val };
      else if (typeof val === 'number') ins[k] = { shadow: { type: 'math_number', fields: { NUM: val } } };
      else if (typeof val === 'string') ins[k] = { shadow: { type: 'text', fields: { TEXT: val } } };
      else ins[k] = val;
    }
    const b = { type, fields, inputs: ins }; if (next) b.next = { block: next }; return b;
  }
  return { toolbox, blockJSON, gen, registry };
}
