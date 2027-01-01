// Scene templates and the Nexus Narratives sample worlds.
// A scene template swaps the whole backdrop (sky, ground, scenery) and leaves the student's own objects alone.
// A story world is a scene plus its character, X-Coins, a goal and the story beats from the Nexus Narratives.

const ring = (n, r, f, off = 0) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + off; f(Math.cos(a) * r, Math.sin(a) * r, i); } };
const each = (list, f) => list.forEach((p, i) => f(...p, i));

export const SCENES = [
  { id: 'studio', name: 'Empty Studio', sky: 'lab', swatch: ['#1a171d', '#ff7a3d'], make() { } },
  { id: 'stage2d', name: '2D Stage', sky: 'day', swatch: ['#8fd0ff', '#4fbf5a'], flat: true, make({ A }) {
    for (let x = -22; x <= 22; x += 4) A('sp_grass', x, -1, 0);
    A('sp_hill', -9, 0, -6); A('sp_hill', 8, 0, -8, { scale: [1.4, 1.3, 1] }); A('sp_tree', -14, 0, -3); A('sp_tree', 13, 0, -3); A('sp_cloud', -8, 7, -9); A('sp_cloud', 6, 9, -10); A('sp_sun', 15, 10, -12); } },
  { id: 'field', name: 'Open Field', sky: 'day', swatch: ['#8fd0ff', '#5fae5a'], make({ ground, A }) { ground(0x5fae5a, 10); each([[-12, -10], [11, -12], [14, 4], [-14, 6]], (x, z) => A('jungletree', x, 0, z)); each([[-6, -13], [5, -14], [-15, -2]], (x, z) => A('bush', x, 0, z)); } },
  { id: 'transit', name: 'Smart City', sky: 'day', swatch: ['#8fd0ff', '#cfc7b8'], make({ ground, A, T }) {
    ground(0xcfc7b8, 10); [-12, -4, 4, 12].forEach(x => A('road', x, 0, 0)); each([[-13, -11], [-5, -13], [6, -12], [14, -10], [-15, 9], [15, 10]], (x, z) => A('skyscraper', x, 0, z));
    A('tram', 0, 0, -4.5); A('hovercar', -6, 2.2, .5); A('hovercar', 7, 3, -.5, { rot: [0, .5, 0] }); T(A('bigscreen', 0, 0, -8), 'HUMAN MOVEMENT\nSHOULD BE A CHOICE'); A('palm', -10, 0, 5); A('palm', 10, 0, 5); } },
  { id: 'farm', name: 'Night Farm', sky: 'space', swatch: ['#02030a', '#3fbf5a'], make({ ground, A }) {
    ground(0x3a3f36, 10); A('vfarm', -8, 0, -7); A('vfarm', 8, 0, -7); [-6, -3, 0, 3, 6].forEach(x => A('cropbed', x, 0, 1)); A('solar', -11, 0, 4); A('solar', 11, 0, 4); A('biogas', 0, 0, -10);
    A('pylon', -13, 0, -2); A('pylon', 13, 0, -2); A('stall', 6, 0, 7, { rot: [0, Math.PI, 0] }); each([[0, 5, 0], [-8, 5, -4], [8, 5, -4]], (x, y, z) => A('pointlight', x, y, z)); } },
  { id: 'watercity', name: 'City of Water', sky: 'sunset', swatch: ['#ff9a6b', '#2b8cff'], make({ A }) {
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) A('water', i * 8, -.1, j * 8); for (let z = 10; z >= -6; z -= 4) A('floor', 0, .1, z); [-8, -4, 4, 8].forEach(x => A('floor', x, .1, -2));
    A('floathouse', -7, 0, 6); A('floathouse', 7, 0, 6, { rot: [0, -.4, 0] }); A('floathouse', -7, 0, -9); A('boat', 6, 0, -7, { rot: [0, .5, 0] }); A('boat', -5, 0, 2, { rot: [0, 1.4, 0] });
    [-6, -2, 2, 6].forEach(x => A('seawall', x, 0, -13)); A('siren', -2.6, 0, 11); } },
  { id: 'canal', name: 'Canal Town', sky: 'day', swatch: ['#8fd0ff', '#b5523b'], make({ ground, A, T }) {
    ground(0xb9b2a6, 10); [-12, -4, 4, 12].forEach(x => A('water', x, .17, -3, { scale: [1, 1, .45] }));   // water top (.25) sits clearly above the ground's top (.21) so the canal shows A('bridge', 0, 0, -3, { rot: [0, Math.PI / 2, 0] });
    for (let i = 0; i < 9; i++) A('canalhouse', -10.4 + i * 2.6, 0, -9); A('bicycle', 4, 0, 4); A('bicycle', -5, 0, 5, { rot: [0, 1, 0] }); A('cafe', -3, 0, 3); A('cafe', 7, 0, 2);
    T(A('hoload', -11, 0, 2, { rot: [0, Math.PI / 2, 0] }), 'EARN YOUR\nPLACE'); each([[9, 5], [10, 6], [-8, 7]], (x, z) => A('flower', x, 0, z)); } },
  { id: 'rainforest', name: 'Rainforest', sky: 'day', swatch: ['#8fd0ff', '#237a3c'], make({ ground, A, T }) {
    ground(0x355e3b, 10); ring(11, 13, (x, z) => A('jungletree', x, 0, z), .3); each([[-5, -4], [-8, 2], [3, 8], [-3, 9]], (x, z) => A('bush', x, 0, z));
    each([[8, -3], [10, -5], [11, -2], [9, -7]], (x, z) => A('stump', x, 0, z)); T(A('sign', 7, 0, 1, { rot: [0, -.6, 0] }), 'FUTURE\nEXPANSION'); } },
  { id: 'island', name: 'Last Island', sky: 'sunset', swatch: ['#ff9a6b', '#e7cf9a'], make({ A }) {
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) A('water', i * 8, -.1, j * 8); A('island', 0, 0, 0, { scale: [1.8, 1, 1.8] }); A('archive', 0, .2, -3);
    A('palm', -4, .15, 2); A('palm', 5, .1, 1); A('palm', 2, .1, 5); A('floathub', 13, 0, -7); } },
  { id: 'neoncity', name: 'Neon City', sky: 'neon', swatch: ['#12002a', '#ff3df0'], make({ ground, A, T }) {
    ground(0x1e1b26, 10); each([[-11, -10], [-3, -12], [5, -11], [13, -9], [-14, 0], [14, 1]], (x, z) => A('adtower', x, 0, z)); T(A('hoload', 0, 0, -7), 'PLUG BACK\nIN NOW');
    A('silencedome', 7, 0, 4); A('bench', 7, 0, 5.5, { rot: [0, Math.PI, 0] }); A('bench', -6, 0, 5); } },
  { id: 'recycle', name: 'Recycling Hub', sky: 'sunset', swatch: ['#ff9a6b', '#5d6b78'], make({ ground, A }) {
    ground(0x5a5148, 10); A('refinery', -9, 0, -9); A('refinery', 9, 0, -10); each([[-5, -1], [4, -3], [0, -6], [10, 1], [-11, 3]], (x, z, i) => A('ewaste', x, 0, z, { rot: [0, i, 0] }));
    A('conveyor', 0, 0, 2); [3, 4.2, 5.4].forEach(x => A('recyclebin', x, 0, 7)); } },
  { id: 'orbit', name: 'The Nexus', sky: 'space', swatch: ['#02030a', '#ffb22e'], make({ A }) {
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) A('floor', i * 4, 0, j * 4); A('ringstation', 0, 4, -16, { scale: [1.5, 1.5, 1.5] }); A('planet', -18, 3, -30, { scale: [2, 2, 2] }); A('holotable', 4, 0, -3); } },
];

const story = (id, scene, title, place, who, person, role, o) => ({ id, scene, title, place, who, person, role, ...o });
export const STORIES = [
  story('transit', 'transit', 'The Transit Paradox', 'Dubai, 2077', 'Aisha', 'planner', 'a young urban planner', {
    hook: 'A rogue AI has frozen a city that never had traffic.',
    intro: 'Dubai, 2077. A city without traffic. AI runs the trams and the self-driving highways, and people earn X-Coins for eco-friendly travel.',
    problem: 'A rogue AI called The Paradox has taken over the network. Hover cars are frozen in mid-air and the trams have powered down. Its message: "Human movement should be a choice, not a calculation."',
    ideas: 'Ideas to prototype: a transport system no single computer controls, transit hubs that switch between manual and automatic, or a ride-sharing network that rewards people with X-Coins.',
    question: 'Can a city remain smart while keeping humans in control?',
    coins: [[-6, 3], [6, 4], [-9, -2], [9, -2], [0, -1.5]], goal: [11, 3], hazards: [['hazard', -3, -2], ['hazard', 3, 1.5]] }),
  story('blackout', 'farm', 'Blackout Harvest', 'Lagos', 'Adebayo', 'farmer', 'an urban farmer and renewable energy activist', {
    hook: 'Someone is stealing the power that grows the food.',
    intro: 'Lagos. The night sky flickers between neon and darkness. Rich districts have huge solar farms. Across the river, urban farmers like me grow food on our own small power grids.',
    problem: 'A black-market cartel called The Harvesters has hijacked our grids and sells the power back at impossible prices. Crops are wilting. "Who controls the energy, controls the food."',
    ideas: 'Ideas to prototype: neighbours sharing energy with X-Coins, a reactor that turns food waste into fuel, or a farm that powers itself.',
    question: 'How could food production be freed from whoever controls the energy?',
    coins: [[-6, 3.5], [6, 3.5], [-10, -3], [10, -3], [0, -4]], goal: [0, -6.5], hazards: [['hazard', -3, -2.5], ['hazard', 3, -2.5]] }),
  story('submerged', 'watercity', 'Submerged Future', 'Bangkok, 2077', 'Rafi', 'activist', 'a young climate activist', {
    hook: 'The sea barriers are failing in the City of Water.',
    intro: 'Bangkok, 2077: the City of Water. The streets are canals, the markets float, and our homes are floating sanctuaries.',
    problem: 'A typhoon has changed course and is pushing seawater into the last dry districts. "Red Alert: Sea Barriers Failing." I do not only want to stop the flood. I want to turn it into a resource.',
    ideas: 'Ideas to prototype: smart sea walls that move, farms that make energy from flowing water, or floating neighbourhoods that ride out storms.',
    question: 'How can a city live with water, not against it?',
    start: [0, .2, 10], at: [1.2, .2, 6.5], coins: [[0, 4], [0, 0], [-4, -2], [4, -2], [8, -2]], coinY: .2, goal: [-8, -2], goalY: .2, hazards: [['wave', 0, -8]] }),
  story('vanishing', 'canal', 'The Vanishing City', 'Amsterdam, 2077', 'Elise', 'historian', 'a local activist and cultural historian', {
    hook: 'A city is turning into a theme park and its people are leaving.',
    intro: 'Amsterdam, 2077. My family runs one of the last local cafes. The city feels like a theme park now, with AI experiences in place of real people.',
    problem: 'Everything here runs on tourism. Rent and robots are pushing residents out. The billboard says: "Amsterdam is not a souvenir. Earn your place."',
    ideas: 'Ideas to prototype: X-Coins for visitors who join in real local culture, AI tools that help artisans, or history you can see through augmented reality.',
    question: 'Preserving the past is easy. But what about the future?',
    coins: [[-6, 2], [5, 5], [-4, -6], [6, -6], [9, 1]], goal: [0, -6.3], hazards: [] }),
  story('canopy', 'rainforest', 'Echoes of the Canopy', 'The Amazon, 2077', 'Tiago', 'guardian', 'a young Indigenous activist', {
    hook: 'Machines are burning the last rainforest to reach what lies beneath it.',
    intro: 'The Amazon, 2077. I watch over what is left of the jungle. This forest is my home and my family\'s home.',
    problem: 'A mining company is using deforestation bots to clear our land for the rare minerals underneath. Their sign in the sky reads "Future Expansion Project: 100,000 Acres for Development."',
    ideas: 'Ideas to prototype: drones that plant trees faster than they can be destroyed, a way for Indigenous communities to prove the land is theirs, or clean energy made from plants.',
    question: 'The jungle fights back. But will humans ever stop attacking?',
    coins: [[-6, 2], [5, 4], [-3, -6], [3, -3], [7, -5]], goal: [-8, -8], hazards: [['drone', 4, -1], ['drone', -3, -4], ['minebot', 9.5, -4]], extras: [['sapling', 7.5, -1.5], ['sapling', 8.5, -6]] }),
  story('exiled', 'island', 'Exiled by the Ocean', 'Tuvalu', 'Koa', 'islander', 'a young environmental scientist', {
    hook: 'When the last island sinks, where does a nation go?',
    intro: 'Tuvalu. This is the last patch of land we have. The solar-powered cultural archive behind me holds our stories, our songs and our maps.',
    problem: 'The sea has taken our islands, and my people have nowhere that counts as home. "A nation does not exist without land. But can it exist without borders?"',
    ideas: 'Ideas to prototype: a digital nation people can log in to, floating city hubs that link together, or a climate citizenship that every country accepts.',
    question: 'If nations no longer need land, will borders still matter?',
    start: [0, .3, 6.5], at: [1.8, .3, 3.5], coins: [[-5, 0], [5, -2], [-3, -5], [3.5, 4], [-6.5, 3]], coinY: .15, goal: [3.6, -5], goalY: .2, hazards: [['wave', 8.5, 5], ['wave', -8.5, -3]] }),
  story('silence', 'neoncity', 'The Sound of Silence', 'Los Angeles, 2077', 'Aiko', 'wellness', 'a digital wellness activist', {
    hook: 'In a city that pays you to keep watching, quiet has been made illegal.',
    intro: 'Los Angeles, 2077. Every building is covered in holographic ads, and people earn X-Coins just for paying attention to them.',
    problem: 'Nobody can switch off. Quiet places called Silence Zones have been banned. The billboard warns: "Disengagement detected. Loss of X-Coins imminent. Plug back in now."',
    ideas: 'Ideas to prototype: X-Coins for time spent unplugged, an app that notices when you are overloaded, or a calm space that helps people recover.',
    question: 'If silence has value, will they try to sell it?',
    coins: [[-6, 2], [4, -2], [-9, -4], [10, -3], [0, 1]], goal: [7, 3.6], hazards: [['drone', -3, -2], ['drone', 3, -5]] }),
  story('trash', 'recycle', 'Trash Titans', 'Mumbai, 2077', 'Priya', 'innovator', 'a waste innovator', {
    hook: 'Recycling stopped paying, and the city is disappearing under old machines.',
    intro: 'Mumbai, 2077. This is the recycling capital of the world, with giant AI waste refineries. I believe trash is wealth.',
    problem: 'Whole districts are buried under old tech and plastic. Then a rule change made recycling worthless: "Waste credits revoked. Circular economy no longer profitable."',
    ideas: 'Ideas to prototype: a waste-to-wealth X-Coin system run by the community, tiny organisms that eat waste, or gadgets made to be repaired.',
    question: 'If trash is wealth, who controls the supply?',
    coins: [[-7, 1], [7, -1], [-3, -4], [2, -8], [-9, -4]], goal: [0, -10], hazards: [['hazard', 2.5, -1]], extras: [['robot', -4, 4]] }),
  story('unwritten', 'orbit', 'The Unwritten Future', 'The Nexus, 2077', 'Tessera', 'tessera', 'the Nexus AI', {
    hook: 'A blank world, and one instruction: write the future.',
    intro: 'Welcome to The Nexus, the ring station above Earth. I am Tessera. Below us some cities flourish and others are in chaos.',
    problem: 'This is a blank world, a simulated Earth untouched by history. "The Future is Unwritten. Write it."',
    ideas: 'Choose your own mission. Artists and storytellers make media. Coders and engineers build AI and robots. Planners and scientists design resilient cities. Game designers build simulations. Activists and educators start movements.',
    question: 'If every past attempt has failed, what will make yours different?',
    at: [0, 0, -2], coins: [], goal: null, hazards: [], blank: true }),
];

export function initStories(ctx) {
  const { $, bus } = ctx;
  const tools = scene => {
    const A = (id, x, y, z, o = {}) => { const ob = ctx.addAsset(id, { pos: [x, y, z], silent: true, ...o }); if (ob && scene) { ob.userData.scene = true; ob.userData.locked = true; } return ob; };
    const T = (o, text) => { if (o) { o.userData.text = text; ctx.applyText(o); } return o; };
    const ground = (color, size) => { const g = A('floor', 0, -.02, 0, { scale: [size, 1, size], name: 'Ground' }); if (g) ctx.matsOf(g).forEach(m => { if (m.color) m.color.set(color); if (m.emissive) m.emissive.set(0); m.roughness = .95; m.metalness = 0; }); return g; };
    return { A, T, ground };
  };
  // scenery remembers that it is scenery, so a different template can replace it later
  const ser = ctx.serializeObject, app = ctx.applyObjectData;
  ctx.serializeObject = o => { const d = ser(o); if (o.userData.scene) d.scene = true; return d; };
  ctx.applyObjectData = (o, d) => { app(o, d); if (d.scene) o.userData.scene = true; };

  ctx.applyScene = (id, { quiet = false } = {}) => {
    const sc = SCENES.find(s => s.id === id); if (!sc) return;
    ctx.stopPlay(); ctx.select(null);
    ctx.things().filter(o => o.userData.scene).forEach(o => ctx.removeObject(o, { silent: true }));
    ctx.settings.mode2d = !!sc.flat; ctx.applySettings(sc.sky); sc.make(tools(true)); ctx.settings.scene = id; ctx.clearHistory(); bus.emit('changed'); bus.emit('project-loaded');
    if (!quiet) ctx.toast('Scene changed to ' + sc.name + '. Everything you built is still here.');
  };

  // a ready-to-play side-scroller: the fastest way into 2D
  ctx.start2d = () => {
    ctx.newProject(); $('proj-name').value = 'My 2D Game'; ctx.settings.mode2d = true; ctx.applySettings('day'); ctx.settings.scene = 'studio';
    // built with the 2D level editor: tiles on a grid, a walker to stomp, a checkpoint, lives and a second level to reach
    const g = ctx.game2d;
    if (g && g.starter) { const r = g.starter(0); g.starter(2); g.goLevel(r.level || 0); ctx.clearHistory(); bus.emit('changed'); bus.emit('project-loaded'); ctx.toast('2D game ready. Press Run: A and D to move, Space to jump. Stomp the walker, touch the checkpoint, reach the flag for level 2.', { ms: 8000 }); return; }
    ctx.applyScene('stage2d', { quiet: true }); const A = tools(false).A;
    A('sp_hero', -12, 0, 0); [[-8, 0], [-4, 2], [0, 0], [4, 3.2], [9, 0]].forEach(([x, y]) => A('sp_coin', x, y + .5, 0));
    A('sp_brick', -4, 1, 0); A('sp_cloudstep', 4, 2.4, 0); A('sp_spike', 6.5, 0, 0); A('sp_flag', 14, 0, 0);
    ctx.clearHistory(); bus.emit('changed'); bus.emit('project-loaded');
    ctx.toast('2D game ready. Press Run, then use A and D to move and Space to jump.');
  };
  ctx.openStory = id => {
    const s = STORIES.find(x => x.id === id); if (!s) return;
    ctx.clearWorld(); $('proj-name').value = s.title; ctx.applyScene(s.scene, { quiet: true });
    const { A } = tools(false), y = s.coinY || 0;
    const start = s.start || [0, 0, 9], at = s.at || [2, 0, 5.5];
    A('player', ...start, { rot: [0, Math.PI, 0] }); A(s.person, ...at, { name: s.who, rot: [0, 0, 0] });
    s.coins.forEach(([x, z]) => A('xcoin', x, y, z)); if (s.goal) A('flag', s.goal[0], s.goalY || 0, s.goal[1], { name: 'Goal Flag' });
    (s.hazards || []).forEach(([id2, x, z]) => A(id2, x, 0, z)); (s.extras || []).forEach(([id2, x, z]) => A(id2, x, 0, z));
    const B = ctx.blockApi.blockJSON;
    ctx.blocks.load({ blocks: { languageVersion: 0, blocks: s.blank
      ? [{ ...B('ev_start', {}, { DO: B('g_msg', {}, { T: 'The Future is Unwritten. Press Stop and start building it.', S: 5 }) }), x: 30, y: 30 }]
      : [{ ...B('ev_start', {}, { DO: B('g_msg', {}, { T: 'Collect the X-Coins, then reach the green flag.', S: 4 }, B('g_timer', { W: 'start' })) }), x: 30, y: 30 },
        { ...B('ev_msg', { MSG: 'all-collected' }, { DO: B('g_msg', {}, { T: 'All X-Coins collected. Now reach the flag.', S: 3 }) }), x: 420, y: 30 }] } });
    $('js-code').value = '// Your JavaScript goes here. It runs together with the blocks and Vibe when you press Run.\n';
    if (ctx.vibe) ctx.vibe.source = `# ${s.title}: ${s.place}\n# Click ${s.who} while playing to hear the big question.\nwhen ${s.who} is clicked\n  play sound blip\n  ${s.who} says "${s.question.replace(/"/g, "'")}" for 4s\n`;
    ctx.project.cameras = [{ id: 'cam1', name: 'Overview', pos: [12, 10, 16], target: [0, 1, 0] }, { id: 'cam2', name: 'Meet ' + s.who, pos: [at[0] + 2.2, at[1] + 2, at[2] + 3.4], target: [at[0], at[1] + 1.3, at[2]] }];
    ctx.project.story = { auto: true, start: 'b1', beats: [
      { id: 'b1', title: s.place, speaker: s.who, text: `${s.intro} I am ${s.who === 'Tessera' ? 'Tessera, ' + s.role : s.who + ', ' + s.role}.`, cam: 'cam2', next: 'b2', choices: [] },
      { id: 'b2', title: 'The problem', speaker: s.who, text: s.problem, cam: '', next: 'b3', choices: [] },
      { id: 'b3', title: 'The question', speaker: s.who, text: s.question, cam: 'cam1', next: '', choices: [{ label: s.blank ? 'I am ready to build' : 'I am ready', goto: 'b5' }, { label: 'What could I build?', goto: 'b4' }] },
      { id: 'b4', title: 'Prototype ideas', speaker: s.who, text: s.ideas, cam: '', next: 'b3', choices: [] },
      { id: 'b5', title: 'Your mission', speaker: s.who, text: s.blank ? 'Press Stop, then build your answer here. Add a scene, characters and code, and get it ready for the Nexus Design Expo.' : 'Explore with W, A, S, D and Space to jump. Collect the X-Coins and reach the flag. Then press Stop and build your own solution into this world.', cam: '', next: '', choices: [] },
    ] };
    ctx.camera.position.set(12, 10, 16); ctx.controls.target.set(0, 1, 0); ctx.clearHistory(); bus.emit('project-loaded'); bus.emit('changed');
    ctx.toast(s.title + ' is ready. Press Run to meet ' + s.who + '.', { ms: 6000 });
  };
}
