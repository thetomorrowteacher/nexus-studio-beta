// Nexus Studio — sound packs: more loops, starter songs and instruments for the Sound Studio, and a shelf of sound effects for
// Sound and Video. Everything here is original and made from numbers: notes written on the scale and sounds built from
// oscillators and noise. There are no recordings or samples.
import { h } from './ui.js';

/* ---------- instruments: the same settings as PRESETS in sound.js ---------- */
export const MORE_PRESETS = {
  glass: { name: 'Glass', wave: 'sine', cut: 9000, res: .5, att: .002, dec: 1.2, sus: 0, rel: .8, harm: 4, hmix: .22 },
  organ: { name: 'Organ', wave: 'sine', cut: 5000, res: .5, att: .01, dec: .1, sus: .95, rel: .08, harm: 3, hmix: .4 },
  epiano: { name: 'Electric piano', wave: 'triangle', cut: 2200, res: .8, att: .004, dec: .9, sus: .25, rel: .3, harm: 2, hmix: .25 },
  kalimba: { name: 'Thumb piano', wave: 'sine', cut: 4200, res: 1, att: .002, dec: .45, sus: 0, rel: .2, harm: 5, hmix: .12 },
  strings: { name: 'Strings', wave: 'sawtooth', cut: 2400, res: .6, att: .18, dec: .4, sus: .85, rel: .5, detune: 7 },
  choir: { name: 'Choir', wave: 'triangle', cut: 1600, res: 2.5, att: .3, dec: .5, sus: .9, rel: .9, detune: 11, harm: 2, hmix: .15 },
  brass: { name: 'Brass', wave: 'sawtooth', cut: 2000, res: 1.5, att: .05, dec: .25, sus: .75, rel: .12, detune: 4 },
  flute: { name: 'Flute', wave: 'sine', cut: 3200, res: .6, att: .07, dec: .2, sus: .85, rel: .15, harm: 2, hmix: .08, lfoR: 5, lfoD: .2 },
  superlead: { name: 'Big lead', wave: 'sawtooth', cut: 5200, res: 1.2, att: .008, dec: .3, sus: .75, rel: .15, detune: 16 },
  sub: { name: 'Sub bass', wave: 'sine', cut: 400, res: .7, att: .01, dec: .3, sus: .95, rel: .1 },
  acid: { name: 'Acid bass', wave: 'sawtooth', cut: 900, res: 12, att: .003, dec: .18, sus: .35, rel: .05 },
  pickbass: { name: 'Picked bass', wave: 'triangle', cut: 1100, res: 1.4, att: .003, dec: .35, sus: .3, rel: .08, harm: 2, hmix: .2 },
  alien: { name: 'Alien', wave: 'square', cut: 1500, res: 7, att: .04, dec: .4, sus: .6, rel: .5, lfoR: 7, lfoD: .7 },
  frost: { name: 'Frozen pad', wave: 'triangle', cut: 5200, res: .6, att: .5, dec: .8, sus: .8, rel: 1.4, detune: 13, harm: 3, hmix: .12 },
};

/* ---------- loops: [name, kind, parts]. Notes are [step, place on the scale, length], so they follow the song's key ---------- */
const on = s => [...s.replace(/ /g, '')].flatMap((c, i) => c === '.' ? [] : [i]);
const D = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, on(v)]));
export const MORE_LOOPS = [
  ['Late Bus', 'Drums', D({ kick: 'x..x ..x. .... x...', snare: '.... x... .... x..x', hat: 'x.x. x.x. x.x. x.x.' })],
  ['Sneaker Squeak', 'Drums', D({ kick: 'x... ..x. x... ..x.', clap: '.... x... .... x...', hat: '..x. ..x. ..x. ..xx', rim: '...x .... ...x ....' })],
  ['Warehouse', 'Drums', D({ kick: 'x... x... x... x...', ohat: '..x. ..x. ..x. ..x.', clap: '.... x... .... x...', hat: 'xxxx xxxx xxxx xxxx' })],
  ['Half Speed', 'Drums', D({ kick: 'x... .... ..x. ....', snare: '.... .... x... ....', hat: 'x.x. x.x. x.xx x.x.' })],
  ['Jungle Chase', 'Drums', D({ kick: 'x.x. .... ..x. ....', snare: '.... x..x .x.. x..x', hat: 'x.x. x.x. x.x. x.x.' })],
  ['Tin Robot', 'Drums', D({ kick: 'x... ..x. ..x. ....', cow: '..x. x... ..x. x...', rim: 'x.xx .x.x x.xx .x.x' })],
  ['Parade', 'Drums', D({ kick: 'x... x... x... x...', snare: 'x.xx x.xx x.xx xxxx' })],
  ['Campfire', 'Drums', D({ kick: 'x... .... x... ....', rim: '.... x... .... x.x.', hat: '..x. ..x. ..x. ..x.' })],
  ['Sunset Bounce', 'Drums', D({ kick: 'x..x ..x. x..x ..x.', clap: '.... x... .... x...', tom: '.... .... .... ..xx' })],
  ['Tom Canyon', 'Drums', D({ kick: 'x... .... x... ....', tom: '..x. .xx. ..x. .xxx', clap: '.... .... .... x...' })],
  ['Trap Stairs', 'Drums', D({ kick: 'x... ..x. .x.. ....', snare: '.... .... x... ....', hat: 'x.xx x.x. xxxx x.xx', ohat: '.... .... .... ..x.' })],
  ['Clap Circle', 'Drums', D({ clap: 'x..x ..x. x..x x.x.', kick: 'x... x... x... x...' })],
  ['Big Fill', 'Drums', D({ kick: 'x... x... x... x...', snare: 'x.x. xx.. xxxx xxxx', tom: '.... ..xx .... ....' })],
  ['Quiet Clock', 'Drums', D({ hat: 'x... x... x... x...', rim: '..x. .... ..x. ....' })],
  ['Deep Steps', 'Bass', { bass: [[0, 0, 3], [3, 0, 3], [6, 0, 2], [8, 3, 3], [11, 3, 3], [14, 2, 2]] }],
  ['Rubber', 'Bass', { bass: [[0, 0, 1], [3, 0, 1], [4, 2, 1], [6, 0, 1], [7, 3, 1], [10, 0, 1], [12, 4, 1], [14, 2, 1]] }],
  ['Off the Beat', 'Bass', { bass: [[2, 0, 2], [6, 0, 2], [10, 2, 2], [14, 3, 2]] }],
  ['Long Shadow', 'Bass', { bass: [[0, 0, 12], [12, 1, 4]] }],
  ['Engine', 'Bass', { bass: Array.from({ length: 16 }, (_, i) => [i, i % 8 === 7 ? 2 : 0, 1]) }],
  ['Climb', 'Bass', { bass: [[0, 0, 2], [2, 1, 2], [4, 2, 2], [6, 3, 2], [8, 4, 4], [12, 3, 2], [14, 1, 2]] }],
  ['Two Floors', 'Bass', { bass: [[0, 0, 2], [3, 5, 1], [4, 0, 2], [7, 5, 1], [8, 3, 2], [11, 8, 1], [12, 2, 2], [15, 7, 1]] }],
  ['Paper Plane', 'Melody', { lead: [[0, 2, 1], [1, 4, 1], [2, 5, 2], [6, 4, 2], [8, 2, 1], [9, 4, 1], [10, 6, 2], [14, 5, 2]] }],
  ['Night Signal', 'Melody', { lead: [[0, 5, 1], [4, 5, 1], [6, 4, 1], [8, 5, 1], [12, 2, 1], [14, 4, 1]] }],
  ['Arp Down', 'Melody', { lead: [[0, 6, 2], [2, 4, 2], [4, 2, 2], [6, 0, 2], [8, 5, 2], [10, 4, 2], [12, 2, 2], [14, 0, 2]] }],
  ['Fast Arp', 'Melody', { lead: Array.from({ length: 16 }, (_, i) => [i, [0, 2, 4, 6][i % 4], 1]) }],
  ['Skipping Stone', 'Melody', { lead: [[0, 0, 1], [3, 2, 1], [6, 4, 1], [8, 5, 1], [11, 4, 1], [14, 2, 1]] }],
  ['Little Victory', 'Melody', { lead: [[0, 0, 1], [1, 2, 1], [2, 4, 1], [4, 6, 3], [8, 4, 1], [10, 6, 6]] }],
  ['Lullaby', 'Melody', { lead: [[0, 4, 4], [4, 2, 4], [8, 3, 2], [10, 2, 2], [12, 0, 4]] }],
  ['Question', 'Melody', { lead: [[0, 2, 2], [2, 3, 2], [4, 2, 2], [6, 5, 6]] }],
  ['Answer', 'Melody', { lead: [[0, 5, 2], [2, 4, 2], [4, 2, 2], [6, 0, 6]] }],
  ['Detective', 'Melody', { lead: [[0, 0, 1], [2, 1, 1], [4, 2, 3], [8, 1, 1], [10, 0, 1], [12, 1, 4]] }],
  ['Music Box', 'Melody', { lead: [[0, 4, 1], [2, 6, 1], [4, 5, 1], [6, 4, 1], [8, 2, 1], [10, 4, 1], [12, 0, 2]] }],
  ['Siren Hook', 'Melody', { lead: [[0, 4, 3], [3, 5, 3], [6, 4, 2], [8, 4, 3], [11, 6, 3], [14, 5, 2]] }],
  ['Open Sky', 'Chords', { chords: [[0, 0, 16]] }],
  ['Four Corners', 'Chords', { chords: [[0, 0, 4], [4, 3, 4], [8, 1, 4], [12, 2, 4]] }],
  ['Push', 'Chords', { chords: [[0, 0, 3], [3, 0, 3], [6, 0, 2], [8, 2, 3], [11, 2, 3], [14, 2, 2]] }],
  ['Skank', 'Chords', { chords: [[2, 0, 1], [6, 0, 1], [10, 3, 1], [14, 3, 1]] }],
  ['Heartstrings', 'Chords', { chords: [[0, 2, 8], [8, 1, 8]] }],
  ['House Stab', 'Chords', { chords: [[0, 0, 1], [3, 0, 1], [6, 0, 1], [9, 1, 1], [12, 1, 1]] }],
  ['Slow Turn', 'Chords', { chords: [[0, 0, 6], [6, 1, 2], [8, 3, 6], [14, 2, 2]] }],
];

/* ---------- starter songs ---------- */
// a part: drums as 16 marks, then lead, bass and chords as [step, place on the scale, length]. plan: which part plays in each bar.
const SONGS = {
  'Study beat': { bpm: 78, root: 'D', scale: 'minor', lead: 'epiano', bass: 'sub', chord: 'epiano', swing: .15, parts: [
    { kick: 'x..x ..x. ..x. ....', snare: '.... x... .... x...', hat: 'x.x. x.x. x.x. x.xx', chords: [[0, 0, 7], [8, 3, 7]], bass: [[0, 0, 3], [3, 0, 2], [8, 3, 4], [14, 2, 2]] },
    { kick: 'x..x ..x. ..x. ....', snare: '.... x... .... x...', hat: 'x.x. x.x. x.x. x.xx', chords: [[0, 2, 7], [8, 1, 7]], bass: [[0, 2, 3], [3, 2, 2], [8, 1, 4]], lead: [[2, 4, 2], [5, 5, 1], [6, 4, 2], [10, 2, 2], [13, 1, 3]] }], plan: [0, 0, 1, 1, 0, 1, 1, 0] },
  'Boss fight': { bpm: 148, root: 'E', scale: 'minor', lead: 'superlead', bass: 'acid', chord: 'brass', kit: 'electro', parts: [
    { kick: 'x.x. x.x. x.x. x.x.', snare: '.... x... .... x.xx', hat: 'xxxx xxxx xxxx xxxx', bass: [[0, 0, 1], [1, 0, 1], [2, 0, 1], [4, 0, 1], [6, 2, 1], [8, 0, 1], [9, 0, 1], [10, 0, 1], [12, 3, 2], [14, 2, 2]] },
    { kick: 'x.x. x.x. x.x. x.x.', snare: '.... x... .... x.xx', hat: 'xxxx xxxx xxxx xxxx', chords: [[0, 0, 2], [6, 0, 2], [12, 1, 2]], bass: [[0, 0, 1], [2, 0, 1], [4, 0, 1], [6, 2, 1], [8, 0, 1], [10, 0, 1], [12, 3, 2], [14, 2, 2]], lead: [[0, 4, 2], [2, 5, 2], [4, 7, 4], [8, 6, 2], [10, 5, 2], [12, 4, 4]] }], plan: [0, 0, 1, 1, 0, 1, 1, 1] },
  'Space drift': { bpm: 70, root: 'A', scale: 'minor', lead: 'glass', bass: 'sub', chord: 'frost', parts: [
    { chords: [[0, 0, 16]], bass: [[0, 0, 16]] }, { chords: [[0, 2, 16]], bass: [[0, 2, 16]], lead: [[0, 4, 3], [6, 6, 3], [12, 5, 4]] }, { chords: [[0, 1, 16]], bass: [[0, 1, 16]], lead: [[2, 2, 3], [8, 4, 6]], rim: '.... .... x... ....' }], plan: [0, 1, 2, 1, 0, 1, 2, 0] },
  'House party': { bpm: 124, root: 'F', scale: 'minor', lead: 'organ', bass: 'pickbass', chord: 'organ', parts: [
    { kick: 'x... x... x... x...', ohat: '..x. ..x. ..x. ..x.', bass: [[2, 0, 1], [3, 0, 1], [6, 0, 2], [10, 2, 1], [11, 2, 1], [14, 3, 2]] },
    { kick: 'x... x... x... x...', clap: '.... x... .... x...', ohat: '..x. ..x. ..x. ..x.', hat: 'xxxx xxxx xxxx xxxx', bass: [[2, 0, 1], [3, 0, 1], [6, 0, 2], [10, 2, 1], [11, 2, 1], [14, 3, 2]], chords: [[0, 0, 1], [3, 0, 1], [6, 0, 1], [9, 1, 1], [12, 1, 1]] }], plan: [0, 0, 1, 1, 1, 1, 0, 1] },
  'Trap night': { bpm: 140, root: 'C', scale: 'minor', lead: 'bell', bass: 'sub', chord: 'pad', kit: 'electro', parts: [
    { kick: 'x... ..x. .... ....', snare: '.... .... x... ....', hat: 'x.x. x.xx x.x. xxxx', bass: [[0, 0, 5], [6, 0, 6]], lead: [[0, 4, 2], [3, 2, 2], [6, 4, 2], [8, 5, 2], [11, 4, 2], [14, 2, 2]] },
    { kick: 'x... ..x. ..x. ....', snare: '.... .... x... ....', hat: 'x.xx x.x. xxxx x.x.', bass: [[0, 2, 5], [6, 1, 8]], lead: [[0, 4, 2], [3, 2, 2], [6, 1, 2], [8, 2, 6]], chords: [[0, 2, 8], [8, 1, 8]] }], plan: [0, 1, 0, 1, 0, 1, 0, 1] },
  'Sunny pop': { bpm: 112, root: 'G', scale: 'major', lead: 'pluck', bass: 'bass', chord: 'keys', parts: [
    { kick: 'x... ..x. x... ....', clap: '.... x... .... x...', hat: 'x.x. x.x. x.x. x.x.', chords: [[0, 0, 7], [8, 4, 7]], bass: [[0, 0, 2], [3, 0, 2], [6, 0, 2], [8, 4, 2], [11, 4, 2], [14, 4, 2]], lead: [[0, 4, 2], [2, 4, 2], [4, 2, 2], [6, 4, 2], [8, 6, 4], [12, 4, 4]] },
    { kick: 'x... ..x. x... ....', clap: '.... x... .... x...', hat: 'x.x. x.x. x.x. x.xx', chords: [[0, 5, 7], [8, 3, 7]], bass: [[0, 5, 2], [3, 5, 2], [6, 5, 2], [8, 3, 2], [11, 3, 2], [14, 3, 2]], lead: [[0, 5, 2], [2, 5, 2], [4, 4, 2], [6, 2, 2], [8, 1, 4], [12, 2, 4]] }], plan: [0, 1, 0, 1, 0, 1, 0, 1] },
  'Spooky hallway': { bpm: 84, root: 'B', scale: 'minor', lead: 'kalimba', bass: 'sub', chord: 'choir', parts: [
    { lead: [[0, 4, 1], [3, 5, 1], [6, 4, 1], [10, 1, 2]], chords: [[0, 0, 16]] }, { lead: [[0, 4, 1], [3, 5, 1], [6, 6, 1], [10, 5, 2]], chords: [[0, 1, 16]], rim: '.... x... .... ..x.', bass: [[0, 0, 4], [8, 1, 4]] }], plan: [0, 0, 1, 0, 1, 1, 0, 0] },
  'Pixel run': { bpm: 160, root: 'C', scale: 'major', lead: 'bit', bass: 'bit', chord: 'bit', kit: 'bit', parts: [
    { kick: 'x... x... x... x...', snare: '.... x... .... x...', hat: '..x. ..x. ..x. ..x.', lead: [[0, 0, 1], [2, 2, 1], [4, 4, 1], [6, 7, 2], [8, 4, 1], [10, 7, 4]], bass: [[0, 0, 2], [4, 4, 2], [8, 0, 2], [12, 4, 2]] },
    { kick: 'x... x... x... x...', snare: '.... x... .... x.xx', hat: '..x. ..x. ..x. ..x.', lead: [[0, 5, 1], [2, 4, 1], [4, 3, 1], [6, 2, 2], [8, 1, 1], [10, 3, 1], [12, 1, 3]], bass: [[0, 3, 2], [4, 5, 2], [8, 4, 2], [12, 4, 2]] }], plan: [0, 0, 1, 0, 1, 1, 0, 0] },
  'Hero rises': { bpm: 92, root: 'D', scale: 'minor', lead: 'brass', bass: 'strings', chord: 'strings', parts: [
    { tom: 'x... ..x. x... ..xx', chords: [[0, 0, 16]], bass: [[0, 0, 8], [8, 0, 8]] },
    { kick: 'x... .... x... ....', tom: 'x..x ..x. x..x .xxx', chords: [[0, 3, 8], [8, 2, 8]], bass: [[0, 3, 8], [8, 2, 8]], lead: [[0, 0, 4], [4, 4, 4], [8, 3, 2], [10, 4, 6]] },
    { kick: 'x... x... x... x...', snare: 'x.xx x.xx x.xx xxxx', tom: 'x..x ..x. x..x .xxx', chords: [[0, 0, 8], [8, 2, 8]], bass: [[0, 0, 8], [8, 2, 8]], lead: [[0, 4, 3], [3, 5, 1], [4, 7, 4], [8, 6, 2], [10, 5, 2], [12, 4, 4]] }], plan: [0, 0, 1, 1, 2, 2, 2, 0] },
  'Funk walk': { bpm: 104, root: 'E', scale: 'blues', lead: 'superlead', bass: 'pickbass', chord: 'organ', parts: [
    { kick: 'x..x ..x. .x.. ....', snare: '.... x..x .... x...', hat: 'xxxx xxxx xxxx xxxx', bass: [[0, 0, 1], [3, 0, 1], [4, 1, 1], [6, 2, 1], [7, 0, 1], [10, 5, 1], [12, 4, 1], [14, 2, 1]] },
    { kick: 'x..x ..x. .x.. ....', snare: '.... x..x .... x...', hat: 'xxxx xxxx xxxx xxxx', bass: [[0, 0, 1], [3, 0, 1], [4, 1, 1], [6, 2, 1], [7, 0, 1], [10, 5, 1], [12, 4, 1], [14, 2, 1]], lead: [[2, 5, 1], [4, 4, 1], [6, 2, 2], [10, 1, 1], [12, 0, 3]] }], plan: [0, 0, 1, 0, 1, 1, 0, 1] },
  'Beach evening': { bpm: 94, root: 'A', scale: 'minor', lead: 'flute', bass: 'bass', chord: 'pluck', parts: [
    { kick: 'x... x... x... x...', snare: '...x ..x. ...x ..x.', hat: 'x.x. x.x. x.x. x.x.', chords: [[2, 0, 1], [6, 0, 1], [10, 3, 1], [14, 3, 1]], bass: [[0, 0, 3], [6, 0, 2], [8, 3, 3], [14, 3, 2]] },
    { kick: 'x... x... x... x...', snare: '...x ..x. ...x ..x.', hat: 'x.x. x.x. x.x. x.x.', chords: [[2, 2, 1], [6, 2, 1], [10, 1, 1], [14, 1, 1]], bass: [[0, 2, 3], [6, 2, 2], [8, 1, 3], [14, 1, 2]], lead: [[0, 4, 3], [4, 5, 2], [6, 4, 2], [8, 2, 3], [12, 1, 4]] }], plan: [0, 1, 0, 1, 1, 0, 1, 0] },
  'City chase': { bpm: 172, root: 'F', scale: 'minor', lead: 'alien', bass: 'wobble', chord: 'pad', kit: 'electro', parts: [
    { kick: 'x.x. .... ..x. ....', snare: '.... x..x .x.. x..x', hat: 'x.x. x.x. x.x. x.x.', bass: [[0, 0, 6], [8, 2, 6]] },
    { kick: 'x.x. .... ..x. ....', snare: '.... x..x .x.. x..x', hat: 'x.x. x.x. x.x. x.x.', bass: [[0, 0, 6], [8, 3, 6]], chords: [[0, 0, 8], [8, 1, 8]], lead: [[0, 4, 1], [3, 4, 1], [6, 5, 1], [8, 4, 1], [11, 2, 1], [14, 1, 1]] }], plan: [0, 0, 1, 1, 0, 1, 1, 0] },
  'Story time': { bpm: 88, root: 'C', scale: 'major', lead: 'kalimba', bass: 'pickbass', chord: 'keys', parts: [
    { chords: [[0, 0, 8], [8, 3, 8]], lead: [[0, 4, 2], [2, 2, 2], [4, 4, 2], [6, 5, 2], [8, 7, 4], [12, 5, 4]], bass: [[0, 0, 4], [8, 3, 4]] },
    { chords: [[0, 1, 8], [8, 4, 8]], lead: [[0, 3, 2], [2, 1, 2], [4, 3, 2], [6, 4, 2], [8, 2, 4], [12, 1, 4]], bass: [[0, 1, 4], [8, 4, 4]], rim: '.... x... .... x...' }], plan: [0, 1, 0, 1, 1, 0, 1, 0] },
  'News desk': { bpm: 126, root: 'D', scale: 'minor', lead: 'brass', bass: 'bass', chord: 'strings', parts: [
    { hat: 'x.xx x.xx x.xx x.xx', kick: 'x... x... x... x...', bass: [[0, 0, 1], [2, 0, 1], [4, 0, 1], [6, 0, 1], [8, 0, 1], [10, 0, 1], [12, 2, 2], [14, 3, 2]], chords: [[0, 0, 16]] },
    { hat: 'x.xx x.xx x.xx x.xx', kick: 'x... x... x... x...', snare: '.... x... .... x.xx', bass: [[0, 0, 1], [2, 0, 1], [4, 0, 1], [6, 0, 1], [8, 3, 1], [10, 3, 1], [12, 2, 2], [14, 2, 2]], chords: [[0, 0, 8], [8, 2, 8]], lead: [[0, 0, 1], [2, 0, 1], [3, 2, 1], [4, 4, 4], [10, 3, 2], [12, 4, 4]] }], plan: [0, 1, 0, 1] },
};
// k: the builders from sound.js. Each song becomes an ordinary song, so every note stays editable.
export const moreStarters = k => Object.fromEntries(Object.entries(SONGS).map(([name, o]) => [name, () => {
  const s = k.fresh(); s.bpm = o.bpm; s.root = o.root; s.scale = o.scale; s.kit = o.kit || 'studio'; s.swing = o.swing || 0;
  const drum = id => s.channels.find(c => c.drum === id) || (c => (s.channels.push(c), c))(k.drumCh(id, .6)), preset = (ch, p) => { ch.preset = p; ch.synth = { ...k.PRESETS[p] }; };
  preset(s.channels.find(c => c.role === 'lead'), o.lead); preset(s.channels.find(c => c.role === 'bass'), o.bass); s.channels.push(k.synthCh('chords', 'Chords', o.chord, .38));
  const sc = k.SCALES[o.scale], midi = (row, base) => base + k.ROOT_SEMI[o.root] + sc[row % sc.length] + 12 * Math.floor(row / sc.length), low = k.ROOT_SEMI[o.root] > 6 ? 12 : 0;
  s.patterns = o.parts.map((p, i) => { const q = k.blankPat('ABCDEFGH'[i]); Object.keys(k.DRUMS).forEach(d => { if (p[d]) q.steps[drum(d).id] = [...p[d].replace(/ /g, '')].map((c, j) => c === '.' ? 0 : d === 'hat' ? (j % 4 ? .55 : .75) : .85); });
    if (p.lead) q.notes.lead = p.lead.map(([a, r, l]) => [a, midi(r, 60), l, .8]); if (p.bass) q.notes.bass = p.bass.map(([a, r, l]) => [a, midi(r, 36), l, .85]);
    if (p.chords) q.notes.chords = p.chords.flatMap(([a, r, l]) => [0, 2, 4].map(x => [a, midi(r + x, 60 - low), l, .65])); return q; });
  while (s.patterns.length < 4) s.patterns.push(k.blankPat('ABCD'[s.patterns.length]));
  s.clips = []; o.plan.forEach((ref, bar) => { const l = s.clips.at(-1); if (l && l.ref === ref) l.len++; else s.clips.push({ id: k.uid(), track: 0, start: bar, len: 1, type: 'pat', ref }); }); return s;
}]));

/* ---------- sound effects ---------- */
// one layer: [source, from Hz, to Hz, start, length, loudness, options]. Sources: sine, square, sawtooth, triangle, or noise
// through a filter: lp, hp or bp. a = fade in, q = filter width, hold = stays loud, trem = [speed, depth], vib = [speed, Hz]
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const S2 = (notes, gap, d, w = 'triangle', v = .5) => notes.map((n, i) => [w, 440 * 2 ** ((n - 69) / 12), 0, i * gap, d, v]);
const scatter = (seed, n, span, f) => { const r = rnd(seed); return many(n, i => f(r() * span, r, i)); };
export const SFX = {
  click: ['Click', 'Buttons', .12, [['square', 1400, 900, 0, .03, .25], ['hp', 5000, 0, 0, .015, .3]]],
  pop: ['Pop', 'Buttons', .2, [['sine', 320, 900, 0, .08, .8]]],
  tick: ['Tick', 'Buttons', .1, [['hp', 7000, 0, 0, .02, .5], ['sine', 2200, 0, 0, .02, .25]]],
  yes: ['Yes', 'Buttons', .6, S2([72, 79], .1, .35)],
  no: ['No', 'Buttons', .6, [['square', 220, 0, 0, .14, .25], ['square', 155, 0, .17, .28, .28]]],
  ding: ['Ding', 'Buttons', 1.4, [['sine', 1318, 0, 0, 1.2, .5], ['sine', 2637, 0, 0, .7, .2], ['sine', 3951, 0, 0, .35, .1]]],
  message: ['Message', 'Buttons', .7, S2([76, 83, 81], .08, .3, 'sine', .5)],
  swipe: ['Swipe', 'Buttons', .3, [['bp', 800, 4200, 0, .22, .6, { a: .08, q: 1.5 }]]],
  camera: ['Camera', 'Buttons', .4, [['hp', 3500, 0, 0, .035, .7], ['bp', 1800, 0, .11, .06, .8], ['sine', 180, 90, .11, .05, .3]]],
  typing: ['Typing', 'Buttons', 1.5, scatter(7, 13, 1.35, (t, r) => ['bp', 1700 + r() * 1500, 0, t, .03, .35 + r() * .4, { q: 2 }])],
  jump: ['Jump', 'Games', .35, [['square', 240, 720, 0, .22, .3]]],
  coin: ['Coin', 'Games', .6, [['square', 988, 0, 0, .07, .28], ['square', 1319, 0, .07, .42, .28]]],
  powerup: ['Power up', 'Games', .9, S2([60, 64, 67, 72, 76, 79], .08, .25, 'square', .24)],
  hurt: ['Hurt', 'Games', .4, [['sawtooth', 440, 110, 0, .28, .4], ['lp', 1800, 400, 0, .15, .4]]],
  laser: ['Laser', 'Games', .45, [['sawtooth', 1900, 130, 0, .3, .35], ['square', 2400, 200, 0, .18, .15]]],
  boom: ['Explosion', 'Games', 1.8, [['lp', 2200, 90, 0, 1.5, 1.1, { q: .8 }], ['sine', 120, 32, 0, .7, .9]]],
  levelup: ['Level up', 'Games', 1.4, [...S2([67, 71, 74, 79], .11, .28, 'square', .22), ...S2([79, 83, 86], .0, .8, 'triangle', .25).map(l => [l[0], l[1], l[2], .46, l[4], l[5]])]],
  gameover: ['Game over', 'Games', 1.7, S2([67, 64, 60, 55], .26, .42, 'square', .25)],
  checkpoint: ['Checkpoint', 'Games', .9, S2([74, 78, 81], .1, .5, 'sine', .45)],
  door: ['Door', 'Games', 1.1, [['sawtooth', 95, 150, 0, .7, .22, { a: .2, vib: [19, 14] }], ['lp', 700, 120, .72, .25, 1.1], ['sine', 90, 45, .72, .2, .8]]],
  whoosh: ['Whoosh', 'Film', .9, [['bp', 300, 2600, 0, .75, .9, { a: .35, q: 1.2 }]]],
  fastwhoosh: ['Fast whoosh', 'Film', .45, [['bp', 700, 5200, 0, .32, .9, { a: .12, q: 1.1 }]]],
  riser: ['Riser', 'Film', 3.1, [['bp', 300, 6500, 0, 3, .6, { a: 2.8, q: 1.5 }], ['sawtooth', 110, 880, 0, 3, .16, { a: 2.8 }]]],
  impact: ['Impact', 'Film', 2, [['sine', 95, 28, 0, 1.6, 1.1], ['lp', 1400, 80, 0, .9, .8]]],
  drumroll: ['Drum roll', 'Film', 2.3, [...many(46, i => ['bp', 1500, 0, i * .042, .05, .2 + i * .009, { q: .8 }]), ['hp', 4500, 0, 1.95, .35, .6], ['sine', 150, 45, 1.95, .3, .9]]],
  tada: ['Ta-da', 'Film', 1.7, [...[60, 64, 67].map(n => S2([n], 0, .14, 'sawtooth', .16)[0]), ...[60, 67, 72, 76].map(n => { const l = S2([n], 0, 1.2, 'sawtooth', .16)[0]; l[3] = .19; return l; })]],
  heartbeat: ['Heartbeat', 'Film', 1.9, [0, .95].flatMap(t => [['sine', 75, 38, t, .16, 1.1], ['sine', 65, 34, t + .25, .2, .85]])],
  glitch: ['Glitch', 'Film', .8, scatter(31, 16, .65, (t, r) => [r() > .5 ? 'square' : 'bp', 200 + r() * 3600, 200 + r() * 2000, t, .02 + r() * .05, .35])],
  rewind: ['Rewind', 'Film', 1.1, [['sawtooth', 180, 1700, 0, .95, .2, { a: .3, vib: [26, 90] }], ['bp', 900, 5000, 0, .95, .4, { a: .4, q: 2 }]]],
  clock: ['Clock', 'Film', 4, many(8, i => ['bp', i % 2 ? 2100 : 2900, 0, i * .5, .035, .9, { q: 6 }])],
  rain: ['Rain', 'Places', 6, [['hp', 2600, 0, 0, 6, .16, { a: .4, hold: 1 }], ...scatter(11, 90, 5.7, (t, r) => ['bp', 2500 + r() * 4500, 0, t, .02, .3 * r(), { q: 5 }])]],
  wind: ['Wind', 'Places', 6, [['bp', 380, 620, 0, 6, .9, { a: 1, hold: 1, q: 3, trem: [.35, .6] }], ['bp', 900, 700, 0, 6, .22, { a: 1.5, hold: 1, q: 8, trem: [.22, .8] }]]],
  sea: ['Waves', 'Places', 7, [0, 3.4].map(t => ['lp', 500, 2200, t, 3.5, .6, { a: 1.5 }])],
  thunder: ['Thunder', 'Places', 4, [['hp', 1800, 300, 0, .18, .5], ['lp', 420, 60, .1, 3.7, 1.5, { trem: [5, .55] }]]],
  birds: ['Birds', 'Places', 3, scatter(5, 11, 2.6, (t, r) => ['sine', 2400 + r() * 1400, 3200 + r() * 1500, t, .09 + r() * .08, .3, { a: .02, vib: [30, 160] }])],
  drip: ['Water drop', 'Places', .5, [['sine', 520, 1500, 0, .09, .7], ['sine', 900, 1900, .1, .06, .25]]],
  fire: ['Fire', 'Places', 5, [['lp', 420, 380, 0, 5, .5, { a: .3, hold: 1, trem: [3, .4] }], ...scatter(23, 60, 4.7, (t, r) => ['hp', 2000 + r() * 3000, 0, t, .012, .6 * r()])]],
  steps: ['Footsteps', 'Places', 2.6, many(5, i => [['lp', i % 2 ? 620 : 780, 160, i * .5, .09, 1], ['bp', 2400, 0, i * .5 + .05, .04, .22]]).flat()],
  shiphum: ['Spaceship', 'Places', 6, [['sawtooth', 55, 0, 0, 6, .14, { a: .8, hold: 1 }], ['sawtooth', 55.6, 0, 0, 6, .14, { a: .8, hold: 1 }], ['lp', 300, 0, 0, 6, .35, { a: .8, hold: 1 }]]],
  robot: ['Robot talk', 'Places', 1.5, scatter(17, 10, .01, (t, r, i) => ['square', 260 + Math.round(r() * 7) * 110, 0, i * .13, .1, .22, { vib: [45, 40] }])],
  clapping: ['Applause', 'Places', 4, scatter(3, 420, 3.7, (t, r) => ['bp', 900 + r() * 1600, 0, t, .018 + r() * .02, .42 * Math.min(1, t * 2, (3.9 - t)) * (.4 + r()), { q: 1.4 }])],
  bell: ['School bell', 'Places', 2.4, many(28, i => ['square', i % 2 ? 1480 : 1240, 0, i * .07, .09, .16])],
};
const wavOf = b => { const d = b.getChannelData(0), n = d.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true); return new Blob([buf], { type: 'audio/wav' }); };
const done = new Map();
export async function sfxBuffer(id) { const s = SFX[id], OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!s || !OC) return null; if (done.has(id)) return done.get(id);
  const c = new OC(1, Math.ceil(s[2] * 32000), 32000), ns = c.createBuffer(1, 64000, 32000), nd = ns.getChannelData(0), r = rnd(99); for (let i = 0; i < nd.length; i++) nd[i] = r() * 2 - 1;
  s[3].forEach(([src, f0, f1, t, d, v, o = {}]) => { const g = c.createGain(), a = Math.min(o.a || .003, d * .95); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + a); if (o.hold) g.gain.setValueAtTime(Math.max(.0002, v), t + Math.max(a, d - .5)); g.gain.exponentialRampToValueAtTime(.0001, t + d); let out = g, freq, n;
    if (o.trem) { const tg = c.createGain(), l = c.createOscillator(), lg = c.createGain(); tg.gain.value = 1 - o.trem[1] / 2; lg.gain.value = o.trem[1] / 2; l.frequency.value = o.trem[0]; l.connect(lg).connect(tg.gain); l.start(t); l.stop(t + d); g.connect(tg); out = tg; }
    if (/^(lp|hp|bp)$/.test(src)) { n = c.createBufferSource(); n.buffer = ns; n.loop = true; const f = c.createBiquadFilter(); f.type = { lp: 'lowpass', hp: 'highpass', bp: 'bandpass' }[src]; f.Q.value = o.q || .7; freq = f.frequency; n.connect(f).connect(g); } else { n = c.createOscillator(); n.type = src; freq = n.frequency; n.connect(g); }
    freq.setValueAtTime(f0, t); if (f1) freq.exponentialRampToValueAtTime(f1, t + d); if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg).connect(freq); l.start(t); l.stop(t + d); }
    out.connect(c.destination); if (n.buffer) n.start(t, (t * 1.37) % 1.5); else n.start(t); n.stop(t + d + .02); });
  const b = await c.startRendering(), x = b.getChannelData(0); let pk = 0; for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i])); if (pk) { const k = .85 / pk; for (let i = 0; i < x.length; i++) x[i] *= k; }   /* every effect comes out at the same peak */
  done.set(id, b); return b; }
export const sfxWav = async id => { const b = await sfxBuffer(id); return b ? wavOf(b) : null; };

/* ---------- the shelf, shown in Sound > Browsers and Video > Audio ---------- */
export function initSoundPacks(ctx) {
  let ac = null, now = null, cat = 'All', q = '';
  const hear = async id => { if (now) { try { now.stop(); } catch (e) { /* already over */ } const was = now.id; now = null; if (was === id) return; } const b = await sfxBuffer(id); if (!b) return ctx.toast('This browser cannot make that sound.'); ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume && ac.resume(); const s = ac.createBufferSource(); s.id = id; s.buffer = b; s.connect(ac.destination); s.onended = () => { if (now === s) now = null; }; s.start(); now = s; };
  async function add(id, where) { const s = SFX[id], blob = await sfxWav(id); if (!blob) return ctx.toast('This browser cannot make that sound.');
    if (where === 'sound') { const x = ctx.sound.x, a = await x.addAudio(blob, s[0]); if (!a) return; x.placeAt('audio', a.id); x.save(); x.draw(); return ctx.toast(s[0] + ' is on the tracks at the playhead. Drag it to move it.'); }
    const v = ctx.video, V = v.state, at = v.t, free = k => !((V.tk || {})[k] || {}).lock && !v.byTrack(k).some(c => c.start < at + s[2] && c.start + c.dur > at); let m = V.media.find(x => x.sfx === id && v.hasFile(x));
    if (!m) { m = { id: v.uid(), name: s[0], kind: 'audio', dur: s[2], sfx: id }; await v.attachBlob(m, blob); V.media.push(m); }
    const track = free('audio') ? 'audio' : free('voice') ? 'voice' : null, c = v.place(m, track ? at : undefined); if (track) c.track = track; v.commit(); ctx.toast(track ? s[0] + ' added at the playhead.' : 'Both sound tracks are busy here, so ' + s[0] + ' went at the end of the Music track.'); }
  const cats = ['All', ...new Set(Object.values(SFX).map(s => s[1]))];
  function shelf(where) { const list = h('div', { class: 'ps-list' }), fill = () => { const l = Object.entries(SFX).filter(([, s]) => (cat === 'All' || s[1] === cat) && s[0].toLowerCase().includes(q)); list.replaceChildren(...(l.length ? l.map(([id, s]) => h('div', { class: 'ps-row' }, h('button', { type: 'button', 'aria-label': 'Hear ' + s[0], title: 'Hear ' + s[0], onclick: () => hear(id) }, '▶'), h('span', null, s[0]), h('button', { type: 'button', 'aria-label': 'Add ' + s[0], title: 'Add ' + s[0] + ' at the playhead', onclick: () => add(id, where) }, '+'))) : [h('p', { class: 'hint' }, 'No sound has that name.')])); };
    const chips = h('div', { class: 'ps-chips', role: 'group', 'aria-label': 'Kind of sound' }), drawChips = () => chips.replaceChildren(...cats.map(c => h('button', { type: 'button', class: c === cat ? 'on' : '', 'aria-pressed': String(c === cat), onclick: () => { cat = c; drawChips(); fill(); } }, c))); drawChips(); fill();
    return [h(where === 'sound' ? 'h5' : 'h4', null, 'Sound effects'), h('input', { type: 'search', class: 'ps-search', placeholder: 'Search sound effects', 'aria-label': 'Search sound effects', value: q, oninput: e => { q = e.target.value.toLowerCase(); fill(); } }), chips, list]; }
  document.head.append(h('style', null, '.ps-list{display:grid;gap:4px}.lx-panel .ps-list{max-height:264px;overflow-y:auto}.ps-row{display:grid;grid-template-columns:36px minmax(0,1fr) 36px;gap:8px;align-items:center}.ps-row button{min-width:36px;min-height:36px;padding:0}.ps-search{width:100%;min-height:36px;box-sizing:border-box}.ps-chips{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0}.ps-chips button{min-height:30px;padding:2px 10px}.ps-chips button.on{background:var(--ac);color:var(--ac-ink);border-color:transparent}'));
  ctx.sfx = { shelf, hear, add, list: () => Object.entries(SFX).map(([id, s]) => ({ id, name: s[0], kind: s[1], dur: s[2] })), wav: sfxWav };
}
