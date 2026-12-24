(() => {
'use strict';
const cv = document.getElementById('game');
let ctx = cv.getContext('2d');
const W = 8000, H = 6000;
const SAVE_KEY = 'starfall-drift-save-v1';

// ---------- data ----------
const SHIPS = [
  { name: 'Scout',       hp: 1000,  speed: 220, dmg: 40,   price: 0,       size: 1.0, upBase: 40,     color: '#4da3ff', engines: [0],                     flame: '90,190,255' },
  { name: 'Striker',     hp: 2500,  speed: 250, dmg: 100,  price: 4000,    size: 1.2, upBase: 250,    color: '#58e08a', engines: [-.3, .3],               flame: '110,255,160' },
  { name: 'Dreadnought', hp: 6000,  speed: 240, dmg: 250,  price: 30000,   size: 1.45, upBase: 1800,  color: '#ff7a4d', engines: [-.55, 0, .55],          flame: '255,150,80' },
  { name: 'Corsair',     hp: 14000, speed: 270, dmg: 600,  price: 150000,  size: 1.7, upBase: 9000,   color: '#c58bff', engines: [-.8, .8],               flame: '200,140,255' },
  { name: 'Warlord',     hp: 32000, speed: 250, dmg: 1400, price: 700000,  size: 2.0, upBase: 40000,  color: '#ffd24a', engines: [-.7, -.25, .25, .7],    flame: '255,215,90' },
  { name: 'Titan',       hp: 75000, speed: 260, dmg: 3200, price: 3000000, size: 2.4, upBase: 180000, color: '#ff4d6a', engines: [-.8, -.4, 0, .4, .8],   flame: '255,90,110' },
];
const UPGRADES = [
  { key: 'laser',   name: 'Laser Damage',   desc: '+15% damage / level',        w: 1.2 },
  { key: 'hull',    name: 'Hull Plating',   desc: '+15% hull & shield / level', w: 1 },
  { key: 'engine',  name: 'Engines',        desc: '+6% speed / level',          w: 0.6 },
  { key: 'mreload', name: 'Missile Reload', desc: '-8% missile cooldown / level', w: 0.8 },
  { key: 'repair',  name: 'Repair Rate',    desc: '+25% repair HP/s (Q and DMZ) / level', w: 0.8 },
];
const MISSILES = [
  { name: 'Dart',    dmg: 150, price: 5,  color: '#ffd9a8' },
  { name: 'Rocket',  dmg: 300, price: 12, color: '#ffb36b' },
  { name: 'Seeker',  dmg: 450, price: 24, color: '#7fe4ff' },
  { name: 'Warhead', dmg: 600, price: 40, color: '#ff5ad2' },
];
const MISSILE_RANGE = 600;
const MAX_UP = 12;
const UP0 = { laser: 0, hull: 0, engine: 0, mreload: 0, repair: 0 };
const STATION = { x: 400, y: 3000, r: 220 };

// ---------- audio & particles ----------
let actx = null, muted = false;
const parts = [];
function initAudio() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (actx && actx.state === 'suspended') actx.resume(); }
function tone(type, f0, f1, dur, vol) {
  if (!actx || muted) return;
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur);
}
function noise(dur, vol) {
  if (!actx || muted) return;
  const n = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(actx.destination); s.start();
}
function sfx(kind) {
  switch (kind) {
    case 'laser': tone('square', 900, 350, 0.09, 0.04); break;
    case 'hit': tone('sawtooth', 220, 80, 0.08, 0.05); break;
    case 'boom': noise(0.5, 0.25); tone('sine', 120, 30, 0.4, 0.2); break;
    case 'pickup': tone('sine', 660, 1100, 0.12, 0.08); break;
    case 'level': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone('triangle', f, f, 0.18, 0.1), i * 110)); break;
    case 'portal': tone('sine', 200, 1200, 0.5, 0.1); break;
    case 'ability': tone('triangle', 300, 900, 0.25, 0.1); break;
  }
}
function burst(x, y, n, color, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, s = speed * (0.3 + Math.random() * 0.7);
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0.4 + Math.random() * 0.5, m: 0.9, c: color });
  }
}
const AMMO = [
  { name: 'Pulse',    mult: 0.5, cost: 0, color: '#c8e8ff' },
  { name: 'Standard', mult: 1,   cost: 1, color: '#ffee55' },
  { name: 'Heavy',    mult: 1.5, cost: 2, color: '#ff9a3c' },
  { name: 'Elite',    mult: 2,   cost: 4, color: '#ff4dd2' },
];
const ENEMY_TYPES = {
  drone:  { name: 'Drone',  hp: 400,   dmg: 18,  speed: 120, cr: 15,   xp: 150,  r: 14, color: '#9be07a' },
  raider: { name: 'Raider', hp: 1500,  dmg: 55,  speed: 150, cr: 50,   xp: 400, r: 18, color: '#ffb347' },
  stinger: { name: 'Stinger', hp: 700, dmg: 25, speed: 190, cr: 40, xp: 300, r: 12, color: '#5ad7ff', ai: 'strafe' },
  sniper: { name: 'Sniper', hp: 1800, dmg: 160, speed: 110, cr: 100, xp: 700, r: 18, color: '#e0e0ff', ai: 'sniper' },
  warden: { name: 'Warden', hp: 5000,  dmg: 140, speed: 130, cr: 220,  xp: 1500, r: 26, color: '#ff5a7a' },
  overlord: { name: 'Overlord', hp: 30000, dmg: 320, speed: 100, cr: 4000, xp: 40000, r: 44, color: '#c14dff', respawn: 60000 },
};
// NPC classes: common (base table), boss and uber variants are generated from it with the same behavior, bigger, tougher, far richer.
const NPC_CLASSES = [
  null,
  { id: 'boss', prefix: 'boss_', label: 'Boss', hp: 9, dmg: 2.5, reward: 6, xpr: 5, size: 1.35, respawn: 12000 },
  { id: 'uber', prefix: 'uber_', label: 'Uber', hp: 40, dmg: 5, reward: 15, xpr: 25, size: 1.7, respawn: 20000 },
];
for (const k of Object.keys(ENEMY_TYPES)) {
  if (k === 'overlord') continue;
  const b = ENEMY_TYPES[k];
  NPC_CLASSES.forEach((c, tier) => {
    if (!c) return;
    ENEMY_TYPES[c.prefix + k] = { ...b, base: k, boss: true, tier, name: c.label + ' ' + b.name, hp: b.hp * c.hp, dmg: b.dmg * c.dmg,
      cr: b.cr * c.reward, xp: b.xp * c.xpr, r: Math.round(b.r * c.size), respawn: c.respawn };
  });
}
const typeKey = (k, tier) => tier ? NPC_CLASSES[tier].prefix + k : k;
// Sector table: tier 0 = common NPCs, 1 = boss variants, 2 = uber variants of the same NPCs. Add a row to add a map.
const SECTORS = [
  { name: 'Sector Alpha',   color: '#0a1230', minLevel: 1,  pw: 1, tier: 0, spawns: { drone: 48 } },
  { name: 'Sector Beta',    color: '#1a0f2e', minLevel: 3,  pw: 1.5, tier: 0, spawns: { drone: 18, raider: 30, stinger: 18, sniper: 9 } },
  { name: 'Sector Gamma',   color: '#2a0d12', minLevel: 5,  pw: 2.5, tier: 0, spawns: { raider: 18, warden: 24, sniper: 12, stinger: 18 } },
  { name: 'Sector Delta',   color: '#0d2a24', minLevel: 7,  pw: 4, tier: 0, spawns: { drone: 12, raider: 20, stinger: 18, sniper: 12, warden: 24, overlord: 1 } },
  { name: 'Sector Epsilon', color: '#2a1f0a', minLevel: 9,  pw: 6, tier: 1, spawns: { drone: 18, raider: 30, stinger: 18, sniper: 9 } },
  { name: 'Sector Zeta',    color: '#101a3a', minLevel: 11, pw: 9, tier: 1, spawns: { raider: 18, warden: 24, sniper: 12, stinger: 18 } },
  { name: 'Sector Eta',     color: '#2a0a28', minLevel: 13, pw: 14, tier: 2, spawns: { drone: 12, raider: 20, stinger: 18, sniper: 12, warden: 24 } },
  { name: 'Sector Theta',   color: '#300a0a', minLevel: 15, pw: 22, tier: 2, spawns: { raider: 18, warden: 24, sniper: 12, stinger: 18 } },
];
const MAPS = SECTORS.map((s, i) => {
  const spawns = {};
  for (const [k, n] of Object.entries(s.spawns)) spawns[k === 'overlord' ? k : typeKey(k, s.tier)] = n;
  const portals = [];
  if (i > 0) portals.push({ x: 300, y: 3000, to: i - 1, tx: 7600, ty: 3000 });
  if (i < SECTORS.length - 1) portals.push({ x: 7700, y: 3000, to: i + 1, tx: 300, ty: 3000 });
  return { name: s.name, color: s.color, minLevel: s.minLevel, tier: s.tier, pw: s.pw, spawns, portals };
});
const START = { x: 400, y: 3000 };
// Levels gate map access; the level-up banner and HUD list the next map to unlock.
const UNLOCKS = MAPS.filter(m => m.minLevel > 1).map(m => ({ lv: m.minLevel, text: m.name }));
let lvlBanner = { t: 0, lines: [] };

// ---------- state ----------
const xpFor = (lv) => Math.floor(4000 * Math.pow(1.7, lv - 1));
const defaultSave = { credits: 500, xp: 0, level: 1, ship: 0, owned: [0], up: { 0: { ...UP0 } }, map: 0, quest: null, questsDone: 0, missileType: 0 };
// Fills in fields missing from older or imported saves; always returns copies so defaultSave is never mutated.
function normSave(s) {
  // Upgrades are stored per ship id; old saves had one flat set, which moves to the equipped ship.
  let up = s.up && typeof s.up === 'object' ? s.up : {};
  if (Object.keys(UP0).some(k => k in up)) up = { [s.ship || 0]: up };
  s.owned = Array.isArray(s.owned) && s.owned.length ? s.owned : [0];
  if (!s.owned.includes(s.ship)) s.owned.push(s.ship);
  const fixed = {};
  for (const id of s.owned) {
    fixed[id] = Object.assign({}, UP0, up[id]);
    for (const k of Object.keys(UP0)) fixed[id][k] = Math.max(0, Math.min(MAX_UP, Math.floor(+fixed[id][k] || 0)));
  }
  s.up = fixed;
  s.xp = Math.max(0, Math.min(+s.xp || 0, xpFor(s.level || 1) - 1));
  delete s.missiles;
  // Saves from before the four-tier weapons had 3 missile types; the old Rocket is now the second tier.
  if (s.ver !== 2) { s.missileType = (+s.missileType || 0) + 1; s.ver = 2; }
  if (!MISSILES[s.missileType]) s.missileType = 1;
  return s;
}
let save;
try { save = normSave(Object.assign({}, defaultSave, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'))); } catch (e) { save = normSave({ ...defaultSave }); }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };

const player = { x: 400, y: 3000, tx: 400, ty: 3000, angle: 0, hp: 0, sh: 0, target: null, cool: 0, mcool: 0, lastHit: 0, dead: 0, ammo: 1, cdQ: 0, regen: 0, cdE: 0, boost: 0 };
let enemies = [], bullets = [], effects = [], texts = [], boxes = [];
const drone = { a: 0, x: 0, y: 0, cool: 0 };
let stars = [];
for (let i = 0; i < 4000; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, z: 0.2 + Math.random() * 0.8 });
let hangarOpen = false, msg = '', msgT = 0;
const cam = { x: 0, y: 0 };
const mouse = { x: 0, y: 0 };

// Every derived stat of a ship given its own upgrade levels (used by the game and by the hangar before/after view).
function calc(ship, up, level) {
  const s = SHIPS[ship], lv = 1 + 0.05 * (level - 1), hp = s.hp * (1 + 0.15 * up.hull) * lv, rep = 0.05 * (1 + 0.25 * up.repair);
  return { hp, sh: hp * 0.5, speed: s.speed * (1 + 0.06 * up.engine), dmg: s.dmg * (1 + 0.15 * up.laser) * lv,
    mcool: 8 * Math.pow(0.92, up.mreload), repair: hp * rep };
}
const ups = () => save.up[save.ship];
const curCalc = () => calc(save.ship, ups(), save.level);
const costMult = () => 1 + 1.5 * save.ship;
const mprice = (m) => Math.round(m.price * costMult());
const acost = (a) => Math.round(a.cost * costMult());
const stat = {
  maxHp: () => curCalc().hp,
  maxSh: () => curCalc().sh,
  speed: () => curCalc().speed,
  dmg: () => curCalc().dmg,
  xpNeed: () => xpFor(save.level),
  mcool: () => curCalc().mcool,
  repairMult: () => 1 + 0.25 * ups().repair,
  radius: () => 18 * SHIPS[save.ship].size,
};
const say = (t) => { msg = t; msgT = 3; };
let attacking = false;
// Missions: hunt N of a type; reward scales with the target's value. Next one is issued on completion.
function newQuest() {
  const pool = Object.keys(ENEMY_TYPES).filter(k => k !== 'overlord' && MAPS.some((m, i) => m.spawns[k] && save.level >= m.minLevel));
  const type = pool[Math.floor(Math.random() * pool.length)] || 'drone';
  const t = ENEMY_TYPES[type], goal = 5 + Math.floor(Math.random() * 6);
  save.quest = { type, goal, n: 0, cr: Math.round(t.cr * goal * 1.5), xp: Math.round(t.xp * goal) };
}
function questKill(type) {
  const q = save.quest;
  if (!q) return;
  if (q.type === type && ++q.n >= q.goal) {
    save.credits += q.cr; save.xp += q.xp; save.questsDone++;
    say(`Mission complete! +${q.cr}cr +${q.xp}xp`); sfx('level');
    newQuest();
  }
}
if (!save.quest) newQuest();
const map = () => MAPS[save.map];

function loadMap(i, x, y) {
  save.map = i;
  player.x = player.tx = x; player.y = player.ty = y;
  player.target = null; bullets = [];
  enemies = [];
  for (const [type, n] of Object.entries(map().spawns)) for (let k = 0; k < n; k++) spawn(type);
  persist();
}
function spawn(type) {
  const t = ENEMY_TYPES[type];
  let x, y;
  do { x = 300 + Math.random() * (W - 600); y = 200 + Math.random() * (H - 400); } while (Math.hypot(x - player.x, y - player.y) < 500);
  const pw = map().pw;
  enemies.push({ type, pw, x, y, hp: t.hp * pw, maxHp: t.hp * pw, angle: 0, wx: x, wy: y, wt: 0, cool: 0, aggro: false });
}
function respawn() {
  save.credits = Math.floor(save.credits * 0.9);
  loadMap(0, START.x, START.y);
  player.hp = stat.maxHp(); player.sh = stat.maxSh(); player.dead = 0; player.regen = 0;
  say('Ship destroyed. Lost 10% credits.');
}
if (save.level < MAPS[save.map].minLevel) save.map = 0;
loadMap(save.map, START.x, START.y);
player.hp = stat.maxHp(); player.sh = stat.maxSh();

// ---------- input ----------
function resize() { cv.width = innerWidth; cv.height = innerHeight; }
addEventListener('resize', resize); resize();
const toWorld = (sx, sy) => ({ x: sx + cam.x, y: sy + cam.y });
let holding = false, mapOpen = false;
cv.addEventListener('mousemove', e => { mouse.x = e.offsetX; mouse.y = e.offsetY; });
cv.addEventListener('mousedown', e => {
  mouse.x = e.offsetX; mouse.y = e.offsetY;
  initAudio();
  if (hangarOpen || player.dead) return;
  // hotbar click
  const hit = SLOTS.findIndex((_, i) => { const r = slotRect(i); return e.offsetX >= r.x && e.offsetX <= r.x + r.w && e.offsetY >= r.y && e.offsetY <= r.y + r.h; });
  if (hit >= 0) { dispatchEvent(new KeyboardEvent('keydown', { key: SLOTS[hit].key })); return; }
  if (mapOpen) { mapOpen = false; return; }
  const p = toWorld(e.offsetX, e.offsetY);
  const en = enemies.find(o => Math.hypot(o.x - p.x, o.y - p.y) < ENEMY_TYPES[o.type].r + 14);
  if (en) { if (player.target !== en) attacking = false; player.target = en; return; }
  // minimap click
  const mm = miniRect();
  if (e.offsetX >= mm.x && e.offsetX <= mm.x + mm.w && e.offsetY >= mm.y && e.offsetY <= mm.y + mm.h) {
    player.tx = (e.offsetX - mm.x) / mm.w * W; player.ty = (e.offsetY - mm.y) / mm.h * H; player.manual = true; holding = 'mini'; return;
  }
  player.manual = true; holding = 'view';
  player.tx = Math.max(0, Math.min(W, p.x)); player.ty = Math.max(0, Math.min(H, p.y));
});
addEventListener('mouseup', () => { holding = false; });
addEventListener('blur', () => { holding = false; });
addEventListener('keydown', e => {
  initAudio();
  const k = e.key.toLowerCase();
  if (k === 'm') { muted = !muted; say(muted ? 'Sound off' : 'Sound on'); }
  else if (k === 'h') toggleHangar();
  else if (k === 'g') { mapOpen = !mapOpen; }
  else if (k === 'j' && !hangarOpen) usePortal();
  else if (k === 'escape') { if (mapOpen) { mapOpen = false; return; } player.target = null; attacking = false; if (hangarOpen) toggleHangar(); }
  else if (k === 'control' && !e.repeat && !hangarOpen && !player.dead) toggleAttack();
  else if (k >= '5' && k <= '8') {
    const i = +k - 5, mt = MISSILES[i];
    save.missileType = i; persist(); say(`Missile: ${mt.name} (${mprice(mt)} cr/launch)`);
  }
  else if (k === 'q' && !hangarOpen && !player.dead) {
    if (player.cdQ > 0) say(`Repair ready in ${Math.ceil(player.cdQ)}s`);
    else { player.cdQ = 30; player.regen = 8; addText(player.x, player.y - 40, 'REPAIRING', '#4dff88'); sfx('ability'); burst(player.x, player.y, 16, '#4dff88', 120); }
  }
  else if (k === 'e' && !hangarOpen && !player.dead) {
    if (player.cdE > 0) say(`Overcharge ready in ${Math.ceil(player.cdE)}s`);
    else { player.cdE = 25; player.boost = 6; addText(player.x, player.y - 40, 'OVERCHARGE', '#ff9a3c'); sfx('ability'); burst(player.x, player.y, 16, '#ff9a3c', 120); }
  }
  else if (k >= '1' && k <= '4') { player.ammo = +k - 1; say('Ammo: ' + AMMO[player.ammo].name + (AMMO[player.ammo].cost ? ` (${acost(AMMO[player.ammo])} cr/shot)` : '')); }
  else if (k === ' ') { e.preventDefault(); const n = nearestEnemy(); if (n) { if (player.target !== n) attacking = false; player.target = n; } }
});
function toggleAttack() {
  if (!player.target) { say('Select a target first'); return; }
  attacking = !attacking;
  say(attacking ? 'Attacking' : 'Attack stopped');
}
// Fires the selected missile type automatically while attacking; same gating as lasers (target, range, not in a DMZ).
// Each launch is charged in credits like ammo; if the credits are not enough, no missile is fired and a hint is shown.
let noMissileHint = 0;
function autoMissile(tgt) {
  const i = save.missileType, mt = MISSILES[i];
  if (player.mcool > 0) return;
  if (Math.hypot(tgt.x - player.x, tgt.y - player.y) > MISSILE_RANGE) return;
  if (save.credits < mprice(mt)) {
    if (performance.now() - noMissileHint > 4000) { noMissileHint = performance.now(); say(`Not enough credits for ${mt.name} missiles (${mprice(mt)} cr)`); }
    return;
  }
  save.credits -= mprice(mt); player.mcool = stat.mcool(); persist();
  bullets.push({ x: player.x, y: player.y, tx: tgt, dmg: mt.dmg * costMult() * (0.95 + Math.random() * 0.1), from: 'p', speed: 650, color: mt.color, missile: true });
  tgt.aggro = true; sfx('ability'); burst(player.x, player.y, 8, mt.color, 90);
}
function nearestEnemy() {
  let b = null, bd = 1e9;
  for (const e of enemies) { const d = Math.hypot(e.x - player.x, e.y - player.y); if (d < bd) { bd = d; b = e; } }
  return b;
}
function usePortal() {
  for (const p of map().portals) {
    if (Math.hypot(p.x - player.x, p.y - player.y) < 120) {
      const need = MAPS[p.to].minLevel;
      if (save.level < need) { say(`${MAPS[p.to].name} requires level ${need}`); return; }
      loadMap(p.to, p.tx, p.ty); sfx('portal'); say('Entered ' + map().name); return;
    }
  }
  say('No portal in range (get closer and press J)');
}

// ---------- hangar ----------
const hEl = document.getElementById('hangar');
document.getElementById('hclose').onclick = () => toggleHangar();
document.getElementById('hexport').onclick = () => {
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'starfall-drift-save.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  say('Save exported');
};
const hfile = document.getElementById('hfile');
document.getElementById('himport').onclick = () => hfile.click();
hfile.onchange = () => {
  const f = hfile.files[0]; hfile.value = '';
  if (!f) return;
  f.text().then(txt => importSave(JSON.parse(txt))).catch(() => say('Import failed: not a valid save file'));
};
function importSave(d) {
  if (!d || typeof d !== 'object' || typeof d.credits !== 'number' || !SHIPS[d.ship] || !MAPS[d.map]) throw new Error('bad save');
  const next = normSave(Object.assign({}, defaultSave, d));
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, next);
  if (!save.quest || !ENEMY_TYPES[save.quest.type]) newQuest();
  loadMap(save.map, START.x, START.y);
  player.hp = stat.maxHp(); player.sh = stat.maxSh();
  persist(); renderHangar(); say('Save imported');
}
function toggleHangar() {
  hangarOpen = !hangarOpen;
  hEl.classList.toggle('hidden', !hangarOpen);
  if (hangarOpen) renderHangar();
}
const upCost = (u, ship = save.ship, lv = save.up[ship][u.key]) => Math.floor(SHIPS[ship].upBase * u.w * Math.pow(1.3, lv));
const fmtStat = { laser: (c) => Math.round(c.dmg).toLocaleString(), hull: (c) => Math.round(c.hp).toLocaleString(), engine: (c) => Math.round(c.speed), mreload: (c) => c.mcool.toFixed(2) + 's', repair: (c) => Math.round(c.repair) + '/s' };
function previewShip(i, w, h) {
  const cvp = document.createElement('canvas'); cvp.width = w; cvp.height = h; cvp.className = 'prev';
  const keep = ctx; ctx = cvp.getContext('2d');
  const s = SHIPS[i];
  ctx.save(); ctx.fillStyle = '#070d1c'; ctx.fillRect(0, 0, w, h);
  const A = SHIP_ART[i], pts = A.parts.flatMap(p => p[0]), maxY = Math.max(...pts.map(p => Math.abs(p[1]))), maxX = Math.max(...pts.map(p => p[0])), minX = -A.tail * 1.4 - .8;
  const pr = Math.min((h - 12) / (2 * maxY), (w - 14) / (maxX - minX)) * (.82 + .18 * s.size / 2.4), ox = w / 2 - (maxX + minX) / 2 * pr;  engine({ x: ox, y: h / 2, angle: 0 }, pr, s.flame, 0, s.engines, true, SHIP_ART[i].tail);
  drawHull(ox, h / 2, 0, pr, s.name, s.color, 0);
  ctx.restore(); ctx = keep;
  return cvp;
}
function renderHangar() {
  document.getElementById('hcredits').textContent = 'Credits: ' + Math.floor(save.credits).toLocaleString();
  const sh = document.getElementById('ships'); sh.innerHTML = '';
  SHIPS.forEach((s, i) => {
    const owned = save.owned.includes(i), cur = save.ship === i;
    const d = document.createElement('div'); d.className = 'card';
    d.appendChild(previewShip(i, 220, 120));
    const tot = owned ? Object.values(save.up[i]).reduce((a, b) => a + b, 0) : 0;
    d.insertAdjacentHTML('beforeend', `<b style="color:${s.color}">${s.name}</b>Hull ${s.hp.toLocaleString()} · Shield ${(s.hp / 2).toLocaleString()}<br>Speed ${s.speed} · Laser ${s.dmg}<br>` + (owned ? `Upgrades ${tot}/${MAX_UP * UPGRADES.length}<br>` : ''));
    const b = document.createElement('button');
    b.textContent = cur ? 'Equipped' : owned ? 'Equip' : 'Buy ' + s.price.toLocaleString();
    b.disabled = cur || (!owned && save.credits < s.price);
    b.onclick = () => {
      if (!owned) { save.credits -= s.price; save.owned.push(i); save.up[i] = { ...UP0 }; }
      save.ship = i; player.hp = stat.maxHp(); player.sh = stat.maxSh(); persist(); renderHangar();
    };
    d.appendChild(b); sh.appendChild(d);
  });
  const up = document.getElementById('upgrades'); up.innerHTML = '';
  const cc = curCalc(), sd = document.createElement('div'); sd.className = 'card wide';
  sd.innerHTML = `<b style="color:${SHIPS[save.ship].color}">${SHIPS[save.ship].name} - current stats (level ${save.level})</b>` +
    `Hull ${Math.round(cc.hp).toLocaleString()} · Shield ${Math.round(cc.sh).toLocaleString()} · Damage ${Math.round(cc.dmg).toLocaleString()} · Speed ${Math.round(cc.speed)} · Missile cooldown ${cc.mcool.toFixed(2)}s · Repair ${Math.round(cc.repair)} HP/s<br>Upgrades apply to this ship only.`;
  up.appendChild(sd);
  UPGRADES.forEach(u => {
    const lv = save.up[save.ship][u.key], cost = upCost(u);
    const nc = calc(save.ship, { ...save.up[save.ship], [u.key]: lv + 1 }, save.level);
    const d = document.createElement('div'); d.className = 'card';
    d.innerHTML = `<b>${u.name} (Lv ${lv}/${MAX_UP})</b>${u.desc}<br>` + (lv >= MAX_UP ? `Now ${fmtStat[u.key](cc)}<br>` : `${fmtStat[u.key](cc)} &rarr; <span style="color:#7dffb0">${fmtStat[u.key](nc)}</span><br>`);
    const b = document.createElement('button');
    b.textContent = lv >= MAX_UP ? 'Maxed' : 'Upgrade ' + cost.toLocaleString();
    b.disabled = lv >= MAX_UP || save.credits < cost;
    b.onclick = () => { const f = player.hp / stat.maxHp(), g = player.sh / stat.maxSh(); save.credits -= cost; save.up[save.ship][u.key]++; persist(); player.hp = stat.maxHp() * f; player.sh = stat.maxSh() * g; renderHangar(); };
    d.appendChild(b); up.appendChild(d);
  });
}
// ---------- update ----------
function addText(x, y, s, c) { texts.push({ x, y, s, c, t: 1 }); }
// Demilitarized zones: around portals and the repair station. No weapons fire in or into them.
const DMZ_PORTAL_R = 150;
function dmzZones() {
  const z = map().portals.map(p => ({ x: p.x, y: p.y, r: DMZ_PORTAL_R }));
  if (save.map === 0) z.push(STATION);
  return z;
}
const inDMZ = (x, y, pad = 0) => dmzZones().some(z => Math.hypot(x - z.x, y - z.y) < z.r + pad);
function damagePlayer(d) {
  player.lastHit = 0;
  const s = Math.min(player.sh, d * 0.7); player.sh -= s; player.hp -= d - s;
  addText(player.x, player.y - 30, Math.round(d), '#ff6a6a');
  if (player.hp <= 0 && !player.dead) {
    player.dead = 3; effects.push({ x: player.x, y: player.y, t: 0.8, kind: 'boom' }); burst(player.x, player.y, 40, '#ffa040', 260); sfx('boom');
  }
}
function update(dt) {
  msgT -= dt; lvlBanner.t -= dt;
  player.cdQ = Math.max(0, player.cdQ - dt); player.cdE = Math.max(0, player.cdE - dt); player.boost = Math.max(0, player.boost - dt);
  if (player.dead) { player.dead -= dt; if (player.dead <= 0) respawn(); return; }
  // movement
  if (holding && !hangarOpen) {
    player.manual = true;
    if (holding === 'mini') {
      const mm = miniRect(), cl = (v) => Math.max(0, Math.min(1, v));
      player.tx = cl((mouse.x - mm.x) / mm.w) * W; player.ty = cl((mouse.y - mm.y) / mm.h) * H;
    } else {
      const hp = toWorld(mouse.x, mouse.y);
      player.tx = Math.max(0, Math.min(W, hp.x)); player.ty = Math.max(0, Math.min(H, hp.y));
    }
  }
  const dx = player.tx - player.x, dy = player.ty - player.y, dist = Math.hypot(dx, dy);
  let tgt = player.target && enemies.includes(player.target) ? player.target : (player.target = null);
  if (tgt) {
    const d = Math.hypot(tgt.x - player.x, tgt.y - player.y);
    if (player.manual && dist <= 4) player.manual = false;
    player.angle = Math.atan2(tgt.y - player.y, tgt.x - player.x);
  } else attacking = false;
  if (dist > 4) {
    const s = Math.min(stat.speed() * dt, dist);
    player.x += dx / dist * s; player.y += dy / dist * s;
    if (!tgt) player.angle = Math.atan2(dy, dx);
  }
  // regen (fast auto-repair inside any demilitarized zone)
  player.lastHit += dt;
  if (inDMZ(player.x, player.y)) {
    player.hp = Math.min(stat.maxHp(), player.hp + stat.maxHp() * 0.15 * stat.repairMult() * dt);
    player.sh = Math.min(stat.maxSh(), player.sh + stat.maxSh() * 0.15 * stat.repairMult() * dt);
  }
  if (player.regen > 0) {
    player.regen = Math.max(0, player.regen - dt);
    player.hp = Math.min(stat.maxHp(), player.hp + stat.maxHp() * 0.05 * stat.repairMult() * dt);
    if (Math.random() < dt * 6) burst(player.x, player.y, 1, '#4dff88', 60);
  }
  if (player.lastHit > 4) player.sh = Math.min(stat.maxSh(), player.sh + stat.maxSh() * 0.08 * dt);
  // fire (weapons are offline inside a demilitarized zone)
  player.cool -= dt; player.mcool = Math.max(0, player.mcool - dt);
  const safe = inDMZ(player.x, player.y);
  if (attacking && !safe && tgt) autoMissile(tgt);
  if (safe && attacking && tgt && player.cool <= 0 && msgT <= 0 && Math.hypot(tgt.x - player.x, tgt.y - player.y) <= 400) say('Demilitarized zone: weapons offline');
  if (attacking && !safe && tgt && Math.hypot(tgt.x - player.x, tgt.y - player.y) <= 400 && player.cool <= 0) {
    player.cool = 0.5;
    let mult = 1, ammo = AMMO[player.ammo];
    if (ammo.cost && save.credits >= acost(ammo)) { save.credits -= acost(ammo); mult = ammo.mult; }
    else if (ammo.cost) { player.ammo = 0; say('Out of credits for ammo - switched to Pulse'); }
    const dmg = stat.dmg() * mult * (player.boost > 0 ? 2 : 1) * (0.9 + Math.random() * 0.2);
    bullets.push({ x: player.x, y: player.y, tx: tgt, dmg, from: 'p', speed: 900, color: AMMO[player.ammo].color }); sfx('laser');
    tgt.aggro = true;
  }
  // companion drone: unlocked at level 3, orbits the ship and adds support fire
  if (save.level >= 3 && !player.dead) {
    drone.a += dt * 1.8;
    drone.x = player.x + Math.cos(drone.a) * 46; drone.y = player.y + Math.sin(drone.a) * 46;
    drone.cool -= dt;
    if (attacking && tgt && drone.cool <= 0 && !safe && Math.hypot(tgt.x - player.x, tgt.y - player.y) <= 400) {
      drone.cool = 0.8;
      bullets.push({ x: drone.x, y: drone.y, tx: tgt, dmg: stat.dmg() * 0.3 * (0.9 + Math.random() * 0.2), from: 'p', speed: 800, color: '#7dffb0' });
      tgt.aggro = true;
    }
  }
  // enemies
  for (const e of enemies) {
    const t = ENEMY_TYPES[e.type];
    const d = Math.hypot(player.x - e.x, player.y - e.y);
    if (!e.aggro && d < 350 && !safe) e.aggro = true;
    if (e.aggro && (d > 1200 || safe)) e.aggro = false;
    if (e.aggro) {
      e.angle = Math.atan2(player.y - e.y, player.x - e.x);
      if (t.ai === 'strafe') {
        // medium range: holds ~300 units, circles the player and fires quick, weak shots
        const dir = d < 250 ? -1 : d > 340 ? 1 : 0;
        if (!e.sdir) e.sdir = Math.random() < .5 ? 1 : -1;
        if (Math.random() < dt * .3) e.sdir = -e.sdir;
        const sx = -Math.sin(e.angle) * e.sdir, sy = Math.cos(e.angle) * e.sdir;
        e.x += (Math.cos(e.angle) * dir * .8 + sx) * t.speed * dt; e.y += (Math.sin(e.angle) * dir * .8 + sy) * t.speed * dt;
        e.cool -= dt;
        if (d < 450 && e.cool <= 0) { e.cool = .45; bullets.push({ x: e.x, y: e.y, tx: player, dmg: t.dmg * e.pw, from: 'e', speed: 800 }); }
      } else if (t.ai === 'ram') {
        e.x += Math.cos(e.angle) * t.speed * dt; e.y += Math.sin(e.angle) * t.speed * dt;
        if (d < 12 + stat.radius() && !player.dead) { damagePlayer(t.dmg * e.pw); e.hp = 0; e.rammed = true; }
      } else if (t.ai === 'sniper') {
        // keeps its distance: backs off when too close, shoots from long range
        const dir = d < 450 ? -1 : d > 520 ? 1 : 0;
        e.x += Math.cos(e.angle) * t.speed * dt * dir; e.y += Math.sin(e.angle) * t.speed * dt * dir;
        e.cool -= dt;
        if (d < 600 && e.cool <= 0) { e.cool = 2.5; bullets.push({ x: e.x, y: e.y, tx: player, dmg: t.dmg * e.pw, from: 'e', speed: 900 }); }
      } else {
        if (d > 260) { e.x += Math.cos(e.angle) * t.speed * dt; e.y += Math.sin(e.angle) * t.speed * dt; }
        e.cool -= dt;
        if (d < 380 && e.cool <= 0) {
          e.cool = 1.0;
          bullets.push({ x: e.x, y: e.y, tx: player, dmg: t.dmg * e.pw, from: 'e', speed: 600 });
        }
      }
    } else {
      e.wt -= dt;
      if (e.wt <= 0) { e.wt = 2 + Math.random() * 3; e.wx = e.x + (Math.random() - 0.5) * 400; e.wy = e.y + (Math.random() - 0.5) * 400; }
      const wd = Math.hypot(e.wx - e.x, e.wy - e.y);
      if (wd > 4) { e.angle = Math.atan2(e.wy - e.y, e.wx - e.x); e.x += Math.cos(e.angle) * 40 * dt; e.y += Math.sin(e.angle) * 40 * dt; }
    }
    e.x = Math.max(50, Math.min(W - 50, e.x)); e.y = Math.max(50, Math.min(H - 50, e.y));
    for (const z of dmzZones()) {
      const zd = Math.hypot(e.x - z.x, e.y - z.y);
      if (zd < z.r) { const a = zd > 0.01 ? Math.atan2(e.y - z.y, e.x - z.x) : 0; e.x = z.x + Math.cos(a) * (z.r + 1); e.y = z.y + Math.sin(a) * (z.r + 1); }
    }
  }
  // bullets
  for (const b of bullets) {
    const tx = b.tx.x, ty = b.tx.y, d = Math.hypot(tx - b.x, ty - b.y), s = b.speed * dt;
    if (d <= s + 8 || (b.from === 'p' && !enemies.includes(b.tx))) {
      b.done = true;
      if (b.from === 'p') {
        if (enemies.includes(b.tx)) { b.tx.hp -= b.dmg; b.tx.aggro = true; addText(b.tx.x, b.tx.y - 25, Math.round(b.dmg), '#ffe066'); burst(b.tx.x, b.tx.y, 5, b.color || '#ffee55', 120); sfx('hit'); }
      } else if (!player.dead && !inDMZ(player.x, player.y)) damagePlayer(b.dmg);
    } else { b.x += (tx - b.x) / d * s; b.y += (ty - b.y) / d * s; }
  }
  bullets = bullets.filter(b => !b.done);
  // deaths
  for (const e of enemies) if (e.hp <= 0 && e.rammed) { effects.push({ x: e.x, y: e.y, t: 0.6, kind: 'boom' }); burst(e.x, e.y, 20, '#5ad7ff', 200); sfx('boom'); if (player.target === e) player.target = null; }
  for (const e of enemies) if (e.hp <= 0 && e.rammed) { const mp = save.map, ty = e.type; setTimeout(() => { if (enemies.length < 100 && save.map === mp) spawn(ty); }, 5000); }
  enemies = enemies.filter(e => !(e.hp <= 0 && e.rammed));
  for (const e of enemies) if (e.hp <= 0) {
    const t = ENEMY_TYPES[e.type];
    const cr = Math.round(t.cr * e.pw), xp = Math.round(t.xp * Math.pow(e.pw, 0.6));
    save.credits += cr; save.xp += xp;
    if (Math.random() < (t.boss ? 0.8 : 0.4)) boxes.push({ x: e.x, y: e.y, v: Math.round(cr * (0.5 + Math.random())), t: 30 });
    addText(e.x, e.y - 40, `+${cr}cr +${xp}xp`, '#7dffb0');
    questKill(e.type);
    effects.push({ x: e.x, y: e.y, t: 0.6, kind: 'boom' }); burst(e.x, e.y, 24 + (ENEMY_TYPES[e.type].r | 0), ENEMY_TYPES[e.type].color, 220); sfx('boom');
    while (save.xp >= stat.xpNeed()) {
      save.xp -= stat.xpNeed(); save.level++;
      player.hp = stat.maxHp(); player.sh = stat.maxSh(); sfx('level');
      const got = UNLOCKS.filter(u => u.lv === save.level).map(u => 'Map unlocked: ' + u.text + '!');
      if (save.level === 3) got.push('Companion drone joined you');
      lvlBanner = { t: 5, lines: ['LEVEL UP! Level ' + save.level, '+5% hull and damage', ...got] };
    }
    const typ = e.type, mapAtKill = save.map;
        setTimeout(() => { if (enemies.length < 100 && save.map === mapAtKill) spawn(typ); }, t.respawn || 5000);
    e.dead = true; persist();
  }
  enemies = enemies.filter(e => !e.dead);
  for (const b of boxes) {
    b.t -= dt;
    if (Math.hypot(b.x - player.x, b.y - player.y) < 70) { save.credits += b.v; addText(b.x, b.y - 20, `+${b.v}cr`, '#ffd24a'); sfx('pickup'); b.t = 0; persist(); }
  }
  boxes = boxes.filter(b => b.t > 0);
  for (const f of effects) f.t -= dt; effects = effects.filter(f => f.t > 0);
  for (const p of parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; }
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t <= 0) parts.splice(i, 1);
  if (parts.length > 600) parts.splice(0, parts.length - 600);
  for (const f of texts) { f.t -= dt; f.y -= 30 * dt; } texts = texts.filter(f => f.t > 0);
  cam.x = player.x - cv.width / 2;
  cam.y = player.y - cv.height / 2;
}

// ---------- render ----------
function miniRect() { const w = 220, h = 165; return { x: cv.width - w - 14, y: cv.height - h - 14, w, h }; }

const rnd = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const off = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

// Backdrop per sector: tileable nebula + one distant planet, generated once.
const LOOKS = [
  { base: '#040916', neb: ['40,90,200', '30,150,170'], planet: ['#6fb6d8', '#0b2038'] },
  { base: '#0b0616', neb: ['120,50,180', '60,60,170'], planet: ['#b48ad0', '#1c0d2e'] },
  { base: '#120508', neb: ['180,45,45', '170,90,30'], planet: ['#d98a5c', '#2a0b08'] },
  { base: '#04120f', neb: ['30,170,130', '40,110,160'], planet: ['#7fe0b8', '#0a2a22'] },
  { base: '#120d04', neb: ['190,140,40', '150,70,30'], planet: ['#e8c76a', '#2a1d08'] },
  { base: '#060a1c', neb: ['60,80,220', '120,60,200'], planet: ['#8aa0ff', '#0d1233'] },
  { base: '#12051a', neb: ['200,60,170', '110,40,160'], planet: ['#e08ad8', '#2a0b2c'] },
  { base: '#140404', neb: ['220,60,40', '200,120,30'], planet: ['#ff7a5a', '#300808'] },
];
const nebulae = LOOKS.map((look, i) => {
  const S = 1024, [c, g] = off(S, S), r = rnd(97 + i * 31);
  for (let k = 0; k < 70; k++) {
    const x = r() * S, y = r() * S, rad = 60 + r() * 190, col = look.neb[k % 2];
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, `rgba(${col},0.07)`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  return c;
});

// Hull silhouettes: half outline (nose -> tail) in units of the radius, mirrored.
const HULLS = {
  Scout:       [[1.6, 0], [.3, .35], [-.5, 1.1], [-.9, 1], [-.6, .35], [-1, .25]],
  Striker:     [[1.5, .1], [.8, .3], [.5, .9], [1, 1.15], [-.4, 1.1], [-1.1, .6], [-.8, .2]],
  Dreadnought: [[1.7, .2], [1, .5], [.2, .5], [0, 1], [-1, 1.05], [-1.3, .65], [-1.1, .3]],
  Corsair:     [[1.9, 0], [1, .22], [.5, .55], [1.1, 1.55], [.2, 1.45], [-.5, .85], [-1.2, 1], [-1.15, .3]],
  Warlord:     [[1.5, .3], [1.3, .85], [.4, .9], [.3, 1.7], [-.6, 1.6], [-1.2, 1.1], [-1.5, .5]],
  Titan:       [[1.7, .4], [1.4, .75], [.7, .85], [.6, 1.5], [-.2, 1.8], [-1, 1.6], [-1.5, 1.15], [-1.7, .45]],
  drone:       [[.8, 0], [.5, .7], [-.3, .9], [-.9, .4], [-.7, .15]],
  raider:      [[1.4, .45], [.2, .25], [.1, .8], [-.7, 1.2], [-1, .5], [-.6, .15]],
  stinger:     [[1.9, 0], [0, .25], [-.6, .9], [-1.2, 1], [-.7, .15]],
  sniper:      [[2, .08], [.4, .15], [.2, .5], [-.5, .9], [-1.1, .5], [-.9, .2]],
  warden:      [[1.1, .4], [.9, .95], [0, .75], [-.3, 1.25], [-1.1, .9], [-.9, .3]],
  overlord:    [[1.2, .2], [1.5, .75], [.4, .6], [.3, 1.3], [-.4, .95], [-1.1, 1.35], [-1, .5], [-1.4, .2]],
};
// Player ships: original angular designs, one distinct silhouette per tier (units of r, nose toward +x).
// Each part is a half outline (y >= 0) mirrored across the x axis: [points, shade 0..1, kind]. kind 'a' = accent colour, 'd' = dark recess.
const SHIP_ART = [
  { tail: 1, cx: .95, parts: [ // Scout: needle fighter
    [[[2.1, 0], [.5, .14], [-.9, .2], [-1, 0]], .62],
    [[[.1, .14], [-.55, .95], [-.95, .95], [-.8, .2]], .45],
    [[[-.35, .55], [-.65, .95], [-.9, .95], [-.75, .55]], .5, 'a'],
    [[[1, .1], [.7, .42], [.55, .1]], .4]] },
  { tail: 1.05, cx: .75, parts: [ // Striker: arrowhead with forward-swept wings
    [[[-.2, .28], [.85, 1.3], [.55, 1.3], [-.95, .75], [-.95, .28]], .42],
    [[[.35, .6], [.85, 1.3], [.62, 1.3], [.15, .6]], .5, 'a'],
    [[[1.8, 0], [.45, .3], [-.8, .32], [-1.05, 0]], .6],
    [[[-.7, .3], [-1.0, .62], [-1.1, .3]], .38]] },
  { tail: 1.2, cx: .55, parts: [ // Dreadnought: heavy delta wing
    [[[1.25, 0], [-1.15, 1.6], [-1.25, 1.1], [-1.25, 0]], .4],
    [[[.55, .28], [-.9, 1.25], [-1.05, .9], [-.4, .3]], .5, 'a'],
    [[[-.7, .8], [-1.05, 1.2], [-1.2, .9], [-1.2, .65]], .22, 'd'],
    [[[1.75, 0], [.3, .3], [-1.15, .38], [-1.25, 0]], .62]] },
  { tail: 1.2, cx: 1.0, parts: [ // Corsair: twin-boom split hull
    [[[.2, .25], [.2, .7], [-.7, .7], [-.7, .25]], .38],
    [[[2.0, .78], [1.5, .55], [-1.1, .55], [-1.25, .8], [-1.1, 1.05], [1.0, 1.05]], .5],
    [[[1.5, .75], [.1, .8], [.1, .9], [1.4, .92]], .6, 'a'],
    [[[1.25, 0], [.3, .4], [-.9, .45], [-1.15, 0]], .62],
    [[[-.2, 1.05], [-.5, 1.65], [-1.0, 1.65], [-.9, 1.05]], .32]] },
  { tail: 1.25, cx: .75, parts: [ // Warlord: crescent winged cruiser
    [[[.2, .45], [.5, 1.2], [1.35, 2.15], [.8, 2.1], [-.3, 1.5], [-1.0, .9], [-.8, .45]], .38],
    [[[.5, .7], [.75, 1.3], [1.2, 1.95], [.9, 1.9], [.3, 1.35]], .5, 'a'],
    [[[-.5, 1.0], [-1.0, 1.0], [-1.2, 1.4], [-.8, 1.4]], .24, 'd'],
    [[[1.6, 0], [.9, .4], [-1, .55], [-1.45, .3], [-1.45, 0]], .62],
    [[[-1.0, .55], [-1.6, .85], [-1.5, .4]], .36]] },
  { tail: 1.75, cx: .95, parts: [ // Titan: capital carrier
    [[[1.1, 1.05], [-.9, 1.15], [-1.4, 1.05], [-1.35, 1.95], [-.4, 2.05], [.9, 1.8]], .34],
    [[[.8, 1.15], [-.7, 1.2], [-.7, 1.8], [.7, 1.65]], .22, 'd'],
    [[[-.9, 1.15], [-1.25, 1.15], [-1.25, 1.9], [-.9, 1.95]], .48, 'a'],
    [[[2.1, 0], [1.8, .45], [.8, .95], [-1.2, 1.05], [-1.75, .7], [-1.75, 0]], .55],
    [[[.9, .5], [-.5, .6], [-.5, .3], [.9, .3]], .3, 'd'],
    [[[.2, .28], [-.6, .3], [-.6, 0], [.2, 0]], .72]] },
];
function shipArt(r, tier, color) {
  const A = SHIP_ART[tier];
  const trace = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * r, y * r)); ctx.closePath(); };
  const metal = (s, k) => { const v = Math.round(Math.min(1, s * k) * 150 + 22); return `rgb(${v},${v + 6},${v + 16})`; };
  const lw = Math.max(1, r * .06);
  for (const [half, shade, kind] of A.parts) {
    const mirrored = half.map(([x, y]) => [x, -y]);
    // Light from the upper left: the y<0 half is lit, the y>0 half is shaded.
    for (const [pts, k] of [[half, .72], [mirrored, 1.2]]) {
      trace(pts);
      ctx.fillStyle = kind === 'a' ? color : metal(shade, k); ctx.globalAlpha = kind === 'a' ? .55 + .3 * (k > 1) : 1; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#05080e'; ctx.lineWidth = lw; ctx.stroke();
      if (k > 1) { ctx.strokeStyle = 'rgba(210,228,255,.55)'; ctx.lineWidth = Math.max(.8, r * .035); ctx.beginPath(); pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * r, y * r)); ctx.stroke(); }
    }
  }
  // panel lines
  ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i < 3 + tier; i++) { const px = -r * A.tail * .9 + i * r * .42; ctx.moveTo(px, -r * .22); ctx.lineTo(px, r * .22); }
  ctx.stroke();
  // nozzles
  ctx.fillStyle = '#0a0d14';
  const nz = SHIPS[tier].engines; for (const oy of nz) ctx.fillRect(-r * A.tail * 1.02, oy * r * .9 - r * .08, r * .14, r * .16);
  // cockpit slit
  const cx = A.cx * r, s = r * (.5 + tier * .04);
  ctx.fillStyle = '#071722'; ctx.beginPath(); ctx.moveTo(cx + s * .5, 0); ctx.lineTo(cx, -r * .09); ctx.lineTo(cx - s * .5, 0); ctx.lineTo(cx, r * .09); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#6fd2ff'; ctx.lineWidth = Math.max(.8, r * .04); ctx.beginPath(); ctx.moveTo(cx + s * .5, 0); ctx.lineTo(cx, -r * .09); ctx.lineTo(cx - s * .5, 0); ctx.stroke();
  // faint accent engine glow
  glow(-r * A.tail * .95, 0, r * .5, '120,190,255', .18);
}function drawHull(x, y, a, r, key, color) {
  const half = HULLS[key] || HULLS.drone;
  const sTier = SHIPS.findIndex(s => s.name === key);
  if (sTier >= 0) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); shipArt(r, sTier, color); ctx.restore(); return; }
  const pts = half.concat(half.slice().reverse().map(([px, py]) => [px, -py]));
  const path = (k) => { ctx.beginPath(); pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * r * k, py * r * k)); ctx.closePath(); };
  const tier = SHIPS.findIndex(s => s.name === key);
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  if (tier >= 2) { // wing cannons
    const wy = Math.max(...half.map(p => p[1])) * .7;
    ctx.fillStyle = '#2a3144';
    for (const sy of [-1, 1]) ctx.fillRect(r * .1, sy * wy * r - r * .06, r * (.7 + tier * .1), r * .12);
  }
  const metal = ctx.createLinearGradient(0, -r, 0, r);
  metal.addColorStop(0, '#c9d3e4'); metal.addColorStop(.45, '#5b667c'); metal.addColorStop(1, '#232a3a');
  path(1); ctx.fillStyle = metal; ctx.fill(); ctx.strokeStyle = '#0b0f18'; ctx.lineWidth = 2; ctx.stroke();
  path(.55); ctx.fillStyle = color; ctx.globalAlpha = .75; ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-r * .8, 0); ctx.lineTo(r, 0); ctx.stroke();
  if (tier >= 1) { // armor stripes, one more per tier
    ctx.strokeStyle = '#00000088'; ctx.lineWidth = Math.max(1, r * .06); ctx.beginPath();
    for (let i = 0; i < tier; i++) { const px = -r * .7 + i * r * .22; ctx.moveTo(px, -r * .4); ctx.lineTo(px, r * .4); }
    ctx.stroke();
  }
  ctx.fillStyle = '#bff3ff'; ctx.beginPath(); ctx.ellipse(r * .35, 0, r * .28, r * .13, 0, 0, 7); ctx.fill();
  if (tier >= 0) { // blinking wingtip lights
    const tip = half.reduce((b, p) => p[1] > b[1] ? p : b), on = Math.sin(performance.now() / 180 + tier) > 0;
    for (const sy of [-1, 1]) { ctx.fillStyle = on ? (sy > 0 ? '#ff4d4d' : '#4dff7a') : '#333'; ctx.beginPath(); ctx.arc(tip[0] * r, sy * tip[1] * r, Math.max(1.5, r * .08), 0, 7); ctx.fill(); }
  }
  ctx.restore();
}function glow(x, y, r, rgb, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`); g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
}
// Engine flame, only while the ship is actually moving (tracked per object, render-only).
const lastPos = new WeakMap();
function engine(o, r, rgb, t, offs = [0], force = false, tail = 1) {
  const p = lastPos.get(o);
  lastPos.set(o, { x: o.x, y: o.y });
  if (!force && (!p || Math.hypot(o.x - p.x, o.y - p.y) < .2)) return;
  const len = r * (1.5 + Math.sin(t * 30) * .25), many = offs.length > 2, fw = r * (many ? .17 : .3);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.translate(o.x, o.y); ctx.rotate(o.angle);
  const g = ctx.createLinearGradient(-r * tail, 0, -r * tail - len, 0);
  g.addColorStop(0, `rgba(${rgb},.9)`); g.addColorStop(1, `rgba(${rgb},0)`);
  for (const oy of offs) {
    const yy = oy * r * .9;
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-r * tail * .9, yy + fw); ctx.lineTo(-r * tail - len, yy); ctx.lineTo(-r * tail * .9, yy - fw); ctx.fill();
    glow(-r * tail, yy, r * (many ? .3 : .45), rgb, .45);
  }
  ctx.restore();
  if (o === player && !force && Math.random() < .6) {
    const oy = offs[Math.floor(Math.random() * offs.length)] * r * .9, ca = Math.cos(o.angle), sa = Math.sin(o.angle);
    parts.push({ x: o.x - ca * r * tail - sa * oy, y: o.y - sa * r * tail + ca * oy, vx: -ca * 80 + (Math.random() - .5) * 30, vy: -sa * 80 + (Math.random() - .5) * 30, t: .35, m: .9, c: `rgb(${rgb})` });
  }
}function bar(x, y, w, f, c, h = 4) {
  ctx.fillStyle = '#000b'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = c; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, f)), h);
  ctx.fillStyle = '#fff3'; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, f)), h / 2);
}
function label(s, x, y, color, font = '11px system-ui', align = 'center') {
  ctx.font = font; ctx.textAlign = align; ctx.fillStyle = '#000c'; ctx.fillText(s, x + 1, y + 1); ctx.fillStyle = color; ctx.fillText(s, x, y);
}

function background(t) {
  const look = LOOKS[save.map];
  ctx.fillStyle = look.base; ctx.fillRect(0, 0, cv.width, cv.height);
  const S = 1024, ox = ((-cam.x * .15) % S + S) % S, oy = ((-cam.y * .15) % S + S) % S;
  for (let x = ox - S; x < cv.width; x += S) for (let y = oy - S; y < cv.height; y += S) ctx.drawImage(nebulae[save.map], x, y);
  const px = 2200 - cam.x * .3, py = 900 - cam.y * .3;
  glow(px, py, 230, '120,170,255', .18);
  const pg = ctx.createRadialGradient(px - 60, py - 60, 10, px, py, 150);
  pg.addColorStop(0, look.planet[0]); pg.addColorStop(1, look.planet[1]);
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, 150, 0, 7); ctx.fill();
  for (const s of stars) {
    const x = ((s.x - cam.x * s.z) % W + W) % W, y = ((s.y - cam.y * s.z) % H + H) % H;
    if (x > cv.width || y > cv.height) continue;
    ctx.globalAlpha = s.z * (.75 + .25 * Math.sin(t * 2 + s.x)); ctx.fillStyle = s.x % 7 < 1 ? '#ffd9a8' : '#d8e6ff';
    ctx.fillRect(x, y, s.z * 2, s.z * 2);
  }
  ctx.globalAlpha = 1;
}

function render() {
  const t = performance.now() / 1000;
  background(t);
  ctx.save(); ctx.translate(-cam.x, -cam.y);
  ctx.strokeStyle = '#ff4d4d44'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, W, H);
  if (save.map === 0) {
    const { x, y, r } = STATION;
    glow(x, y, r, '60,255,180', .08);
    ctx.strokeStyle = '#4dffb055'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * .15);
    ctx.strokeStyle = '#66748c'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(0, 0, 70, 0, 7); ctx.stroke();
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillStyle = '#4a566e'; ctx.fillRect(20, -6, 85, 12); ctx.fillStyle = '#4dffb0'; ctx.fillRect(100, -9, 10, 18); }
    ctx.fillStyle = '#2b3448'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.fill();
    ctx.restore(); glow(x, y, 26, '90,255,200', .9);
    label('REPAIR STATION', x, y - r - 10, '#4dffb0', 'bold 13px system-ui');
    label('DEMILITARIZED ZONE', x, y - r + 8, '#7dffd0', 'bold 11px system-ui');
  }
  for (const p of map().portals) {
    glow(p.x, p.y, DMZ_PORTAL_R, '90,200,255', .07);
    ctx.strokeStyle = '#7fe4ff77'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.arc(p.x, p.y, DMZ_PORTAL_R, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    label('DEMILITARIZED ZONE', p.x, p.y + DMZ_PORTAL_R + 16, '#7fe4ff', 'bold 11px system-ui');
  }
  for (const p of map().portals) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    glow(p.x, p.y, 110, '150,90,255', .55);
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = t * (i % 2 ? -1.6 : 1.1) + i;
      ctx.strokeStyle = i % 2 ? '#7fe4ff' : '#b98bff'; ctx.beginPath(); ctx.arc(p.x, p.y, 30 + i * 13, a, a + 4.2); ctx.stroke();
    }
    ctx.restore();
    label('â†’ ' + MAPS[p.to].name + (save.level < MAPS[p.to].minLevel ? ` (LOCKED: level ${MAPS[p.to].minLevel})` : ''), p.x, p.y - 92, save.level < MAPS[p.to].minLevel ? '#ff9c9c' : '#e3ccff', 'bold 13px system-ui');
  }
  for (const b of boxes) {
    glow(b.x, b.y, 24, '255,200,70', .5);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(t);
    ctx.fillStyle = '#8a6a24'; ctx.fillRect(-9, -9, 18, 18); ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = 2; ctx.strokeRect(-9, -9, 18, 18);
    ctx.beginPath(); ctx.moveTo(-9, -9); ctx.lineTo(9, 9); ctx.moveTo(9, -9); ctx.lineTo(-9, 9); ctx.stroke(); ctx.restore();
  }
  if (save.level >= 3 && !player.dead) { glow(drone.x, drone.y, 14, '125,255,176', .7); drawHull(drone.x, drone.y, player.angle, 7, 'drone', '#7dffb0'); }
  for (const e of enemies) {
    const et = ENEMY_TYPES[e.type];
    engine(e, et.r, '255,110,70', t);
    if (e === player.target) {
      const k = et.r + 16;
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(t); ctx.strokeStyle = '#ff4545'; ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.arc(0, 0, k, -.4, .4); ctx.stroke(); }
      ctx.restore();
    }
    const cls = e.type === 'overlord' ? 3 : et.tier || 0, R = et.r * 1.3, pulse = .5 + .5 * Math.sin(t * 4 + e.x);
    if (cls === 1) { ctx.strokeStyle = '#ffd24acc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, R * 1.35, 0, 7); ctx.stroke(); glow(e.x, e.y, R * 2, '255,200,60', .22); }
    if (cls >= 2) {
      const rgb = cls === 3 ? '190,80,255' : '255,60,170', col = cls === 3 ? '#c14dff' : '#ff4dc4';
      glow(e.x, e.y, R * (2.4 + pulse * .6), rgb, .3 + pulse * .2);
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      for (const k of cls === 3 ? [1.3, 1.65, 2] : [1.35, 1.7]) { ctx.beginPath(); ctx.arc(e.x, e.y, R * (k + pulse * .08), 0, 7); ctx.stroke(); }
      if (Math.random() < .5) parts.push({ x: e.x + (Math.random() - .5) * R, y: e.y + (Math.random() - .5) * R, vx: (Math.random() - .5) * 40, vy: (Math.random() - .5) * 40, t: .6, m: .9, c: col });
    }
    drawHull(e.x, e.y, e.angle, R, e.type === 'overlord' ? 'overlord' : et.base || e.type, et.color);
    if (cls === 3) { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(t * .5); ctx.fillStyle = '#c14dff'; for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(R * 1.15, -R * .1); ctx.lineTo(R * 1.6, 0); ctx.lineTo(R * 1.15, R * .1); ctx.fill(); } ctx.restore(); }
    const bw = 44 + cls * 14, tag = ['', 'BOSS', 'UBER', 'OVERLORD'][cls], tc = ['#ff9c9c', '#ffd24a', '#ff4dc4', '#d48bff'][cls];
    bar(e.x - bw / 2, e.y + R + 10, bw, e.hp / e.maxHp, cls >= 2 ? '#ff4dc4' : '#ff5252', 4 + cls * 2);
    label(et.name, e.x, e.y + R + 30 + cls, tc, cls ? 'bold 12px system-ui' : '11px system-ui');
    if (tag) label('[' + tag + ']', e.x, e.y + R + 44 + cls, tc, 'bold 11px system-ui');
  }  if (!player.dead) {
    const PS = SHIPS[save.ship], PR = stat.radius() , PW = PR * 1.6 + 16;
    engine(player, PR, PS.flame, t, PS.engines, false, SHIP_ART[SHIPS.indexOf(PS)].tail);
    if (player.boost > 0) glow(player.x, player.y, PR * 2.6, '255,150,50', .5);
    if (player.lastHit < .25 && player.sh > 0) {
      glow(player.x, player.y, PR * 2.2, '80,170,255', .45);
      ctx.strokeStyle = '#9fdcff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(player.x, player.y, PR * 1.9, 0, 7); ctx.stroke();
    }
    drawHull(player.x, player.y, player.angle, PR, PS.name, PS.color);
    bar(player.x - PW / 2, player.y + PR + 14, PW, player.hp / stat.maxHp(), '#4dff88');
    bar(player.x - PW / 2, player.y + PR + 21, PW, player.sh / stat.maxSh(), '#4da3ff');
    label(`[${save.level}] ${SHIPS[save.ship].name}`, player.x, player.y + PR + 39, '#bfe6ff');
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const b of bullets) {
    const d = Math.hypot(b.tx.x - b.x, b.tx.y - b.y) || 1, ux = (b.tx.x - b.x) / d, uy = (b.tx.y - b.y) / d;
    const len = Math.min(28, d), col = b.from === 'p' ? (b.color || '#ffee55') : '#ff4444';
    for (const side of (b.missile ? [0] : [-5, 5])) {
      const x = b.x - uy * side, y = b.y + ux * side;
      for (const [w, c] of [[6, col + '55'], [3, col], [1, '#fff']]) {
        ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ux * len, y + uy * len); ctx.stroke();
      }
    }
  }
  for (const f of effects) if (f.kind === 'boom') {
    const a = Math.max(0, f.t), grow = Math.max(0, .8 - a);
    glow(f.x, f.y, 30 + grow * 110, '255,140,50', Math.min(1, a * 1.6));
    glow(f.x, f.y, 14 + grow * 40, '255,245,200', Math.min(1, a * 2));
    ctx.strokeStyle = `rgba(255,190,110,${Math.min(1, a)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, 20 + grow * 150, 0, 7); ctx.stroke();
  }
  for (const p of parts) { ctx.globalAlpha = Math.min(1, p.t * 2); ctx.fillStyle = p.c; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
  ctx.restore();
  for (const f of texts) { ctx.globalAlpha = Math.min(1, f.t * 1.5); label(f.s, f.x, f.y, f.c, 'bold 15px system-ui'); }
  ctx.globalAlpha = 1;
  ctx.restore();
  hud();
}

// ---------- HUD ----------
function panel(x, y, w, h, title) {
  ctx.fillStyle = 'rgba(8,16,30,.78)'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#3d6f9e88'; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
  if (!title) return;
  const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#1d4a6e'); g.addColorStop(1, '#10233a');
  ctx.fillStyle = g; ctx.fillRect(x + 1, y + 1, w - 2, 20);
  label(title.toUpperCase(), x + 9, y + 15, '#bfe6ff', 'bold 11px system-ui', 'left');
}
function meter(y, name, v, max, color) {
  bar(84, y, 176, v / max, color, 13);
  label(name, 22, y + 11, '#9fc4e0', '12px system-ui', 'left');
  label(`${Math.max(0, Math.ceil(v))} / ${Math.ceil(max)}`, 172, y + 11, '#fff', 'bold 11px system-ui');
}
const SLOTS = [
  { key: '1', name: 'Pulse' }, { key: '2', name: 'Standard' }, { key: '3', name: 'Heavy' }, { key: '4', name: 'Elite' },
  { key: '5', name: MISSILES[0].name, m: 0 }, { key: '6', name: MISSILES[1].name, m: 1 }, { key: '7', name: MISSILES[2].name, m: 2 }, { key: '8', name: MISSILES[3].name, m: 3 },
  { key: 'q', name: 'Repair', cd: () => player.cdQ, max: 30 }, { key: 'e', name: 'Boost', cd: () => player.cdE, max: 25 },
  { key: 'j', name: 'Jump' }, { key: 'g', name: 'Map' }, { key: 'h', name: 'Hangar' },
];
// Centred; slides left to clear the minimap, or sits above it when there is no room beside it.
function slotRect(i) {
  const g = 3, s = Math.max(32, Math.min(46, Math.floor((cv.width - 16) / SLOTS.length) - g)), total = SLOTS.length * (s + g) - g, m = miniRect();
  const centred = Math.round((cv.width - total) / 2), beside = m.x - 9 - total, fits = beside >= 8;
  return { x: (fits ? Math.min(centred, beside) : centred) + i * (s + g), y: fits ? cv.height - s - 14 : m.y - 30 - s, w: s, h: s };
}
function hotbar() {
  SLOTS.forEach((sl, i) => {
    const r = slotRect(i), isM = sl.m !== undefined;
    const on = i < 4 ? player.ammo === i : isM ? save.missileType === sl.m : sl.key === 'e' ? player.boost > 0 : sl.key === 'q' && player.regen > 0;
    panel(r.x, r.y, r.w, r.h);
    if (on) { ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2; ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2); }
    if (i < 4) { ctx.fillStyle = AMMO[i].color; for (const dx of [-7, 5]) ctx.fillRect(r.x + r.w / 2 + dx, r.y + 14, 3, 20); }
    else if (isM) {
      ctx.fillStyle = MISSILES[sl.m].color; ctx.fillRect(r.x + r.w / 2 - 2, r.y + 12, 4, 18);
      label(mprice(MISSILES[sl.m]) + 'cr', r.x + r.w - 4, r.y + 13, '#ffd24a', 'bold 10px system-ui', 'right');
    }
    else label({ q: '\u271a', e: '\u26a1', j: '\u25ce', g: '\u25c8', h: '\u2302' }[sl.key], r.x + r.w / 2, r.y + 31, '#9fe0ff', '20px system-ui');
    label(sl.key.toUpperCase(), r.x + 5, r.y + 13, '#fff', 'bold 11px system-ui', 'left');
    label(sl.name, r.x + r.w / 2, r.y + r.h - 5, isM ? MISSILES[sl.m].color : '#9fc4e0', '9px system-ui');
    const cd = isM ? (on ? player.mcool : 0) : sl.cd ? sl.cd() : 0;
    if (cd > 0) { const mx = isM ? stat.mcool() : sl.max; ctx.fillStyle = '#000a'; ctx.fillRect(r.x, r.y, r.w, r.h * Math.min(1, cd / mx)); label(Math.ceil(cd) + 's', r.x + r.w / 2, r.y + 32, '#fff', 'bold 15px system-ui'); }
      });
}
// World map overlay (key G): node graph built from MAPS/portal config. Arrows run from the sector holding a portal to the sector it leads to.
function worldMap() {
  const cols = 4, rows = Math.ceil(MAPS.length / cols);
  const pw = Math.min(cv.width - 24, 760), ph = Math.min(cv.height - 24, 150 + rows * 150);
  const px = (cv.width - pw) / 2, py = Math.max(12, (cv.height - ph) / 2 - 20);
  ctx.fillStyle = '#050a14ee'; ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = '#4d8fc0'; ctx.lineWidth = 1.5; ctx.strokeRect(px, py, pw, ph);
  label('WORLD MAP  (G / Esc / click to close)', cv.width / 2, py + 24, '#9fe0ff', 'bold 15px system-ui');
  const nw = Math.min(150, pw / cols - 24), nh = 64, gx = (pw - 40) / cols, gy = 140;
  const pos = MAPS.map((_, i) => ({ x: px + 20 + gx * (i % cols) + gx / 2, y: py + 80 + gy * Math.floor(i / cols) }));
  // arrows first so nodes are drawn on top; opposite directions are offset sideways so both stay visible
  for (let i = 0; i < MAPS.length; i++) for (const p of MAPS[i].portals) {
    const a = pos[i], b = pos[p.to], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, nx = -uy * 7, ny = ux * 7;
    const unlocked = save.level >= MAPS[p.to].minLevel, col = unlocked ? '#b98bff' : '#6a5a80';
    const horiz = Math.abs(dy) < 1;
    let x1 = a.x + nx, y1 = a.y + ny, x2 = b.x + nx, y2 = b.y + ny;
    if (horiz) { x1 += ux * nw / 2; x2 -= ux * nw / 2; } else { y1 += uy * nh / 2; y2 -= uy * nh / 2; }
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    const ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - 10 * Math.cos(ang - .4), y2 - 10 * Math.sin(ang - .4)); ctx.lineTo(x2 - 10 * Math.cos(ang + .4), y2 - 10 * Math.sin(ang + .4)); ctx.closePath(); ctx.fill();
  }
  MAPS.forEach((m, i) => {
    const c = pos[i], here = i === save.map, locked = save.level < m.minLevel, x = c.x - nw / 2, y = c.y - nh / 2;
    ctx.globalAlpha = locked ? .5 : 1;
    ctx.fillStyle = m.color; ctx.fillRect(x, y, nw, nh);
    ctx.strokeStyle = here ? '#4dff88' : m.tier ? '#ffd24a' : '#7fa8d0'; ctx.lineWidth = here ? 3.5 : 2; ctx.strokeRect(x, y, nw, nh);
    if (m.tier) { ctx.strokeStyle = '#ffd24a66'; ctx.lineWidth = 1; ctx.strokeRect(x + 4, y + 4, nw - 8, nh - 8); }
    label(`${i + 1}. ${m.name.replace('Sector ', '')}`, c.x, y + 22, '#fff', 'bold 14px system-ui');
    label(m.tier === 2 ? 'UBER tier' : m.tier ? 'BOSS tier' : 'Common NPCs', c.x, y + 38, m.tier === 2 ? '#ff7aa8' : m.tier ? '#ffd24a' : '#9fc4e0', '11px system-ui');
    label(locked ? `LOCKED - level ${m.minLevel}` : `Level ${m.minLevel}+`, c.x, y + 54, locked ? '#ff9c9c' : '#bff0ff', '11px system-ui');
    ctx.globalAlpha = 1;
    if (here) label('YOU ARE HERE', c.x, y - 8, '#4dff88', 'bold 12px system-ui');
  });
  label('Arrows: a portal in one sector leads to the sector it points at', cv.width / 2, py + ph - 14, '#8fb0d0', '11px system-ui');
}
function hud() {
  panel(12, 12, 260, 138, `${SHIPS[save.ship].name} Â· level ${save.level}`);
  meter(42, 'Hull', player.hp, stat.maxHp(), '#2fbf6a');
  meter(63, 'Shield', player.sh, stat.maxSh(), '#2f86d6');
  meter(84, `XP Lv${save.level}`, save.xp, stat.xpNeed(), '#8a55d6');
  label('Credits', 22, 122, '#9fc4e0', '12px system-ui', 'left');
  label(save.credits.toLocaleString('en-US'), 260, 122, '#ffd24a', 'bold 14px system-ui', 'right');
  const nu = UNLOCKS.find(u => u.lv > save.level);
  if (nu) label(`Lv ${nu.lv}: ${nu.text}`, 22, 142, '#c8a8ff', '10px system-ui', 'left');
  if (save.quest) {
    const q = save.quest;
    panel(12, 158, 260, 72, 'Mission');
    label(`Hunt ${q.goal} ${ENEMY_TYPES[q.type].name}s`, 22, 196, '#fff', '12px system-ui', 'left');
    label(`${q.n}/${q.goal}`, 260, 196, '#ffd24a', 'bold 12px system-ui', 'right');
    bar(22, 203, 238, q.n / q.goal, '#d9a52a');
    label(`Reward: ${q.cr} cr Â· ${q.xp} xp`, 22, 223, '#9fc4e0', '11px system-ui', 'left');
  }
  if (player.target && enemies.includes(player.target)) {
    const e = player.target, et = ENEMY_TYPES[e.type];
    panel(cv.width / 2 - 130, 12, 260, 52, (e.type === 'overlord' ? '[OVERLORD] ' : et.tier ? '[' + NPC_CLASSES[et.tier].label.toUpperCase() + '] ' : '') + et.name);
    bar(cv.width / 2 - 120, 42, 240, e.hp / e.maxHp, '#d63c3c', 13);
    label(`${Math.max(0, Math.ceil(e.hp))} / ${e.maxHp}`, cv.width / 2, 53, '#fff', 'bold 11px system-ui');
  }
  if (!player.dead && player.target && enemies.includes(player.target)) label(attacking ? 'ATTACKING (Ctrl to stop)' : 'Press Ctrl to attack', cv.width / 2, 80, attacking ? '#ff7a6a' : '#9fc4e0', 'bold 12px system-ui');
  if (!player.dead && player.regen > 0) label(`REPAIRING +${Math.round(stat.maxHp() * 0.05 * stat.repairMult())} HP/s (${player.regen.toFixed(1)}s)`, cv.width / 2, 86, '#4dff88', 'bold 13px system-ui');
  if (!player.dead && inDMZ(player.x, player.y)) label('DEMILITARIZED ZONE - weapons offline, auto-repair active' + (player.hp < stat.maxHp() || player.sh < stat.maxSh() ? ' +' : ''), cv.width / 2, 66, '#7fe4ff', 'bold 14px system-ui');
  if (msgT > 0) label(msg, cv.width / 2, 100, '#ffd24a', 'bold 17px system-ui');
  if (lvlBanner.t > 0) {
    const a = Math.min(1, lvlBanner.t), y0 = cv.height / 2 - 120;
    ctx.globalAlpha = a;
    lvlBanner.lines.forEach((l, i) => label(l, cv.width / 2, y0 + i * 26, i === 0 ? '#ffd24a' : '#bff0ff', i === 0 ? 'bold 30px system-ui' : 'bold 15px system-ui'));
    ctx.globalAlpha = 1;
  }
  if (player.dead) label('SHIP DESTROYED', cv.width / 2, cv.height / 2, '#ff6a6a', 'bold 34px system-ui');
  for (const p of map().portals) if (Math.hypot(p.x - player.x, p.y - player.y) < 120) {
    const need = MAPS[p.to].minLevel, locked = save.level < need;
    label(locked ? `${MAPS[p.to].name} LOCKED - requires level ${need}` : 'Press J to jump to ' + MAPS[p.to].name, cv.width / 2, slotRect(0).y - 18, locked ? '#ff9c9c' : '#e3ccff', 'bold 16px system-ui');
  }
  hotbar();
  if (mapOpen) worldMap();
  const m = miniRect();
  panel(m.x - 1, m.y - 22, m.w + 2, m.h + 23, `${map().name}  ${Math.round(player.x / 100)}/${Math.round(player.y / 100)}`);
  const mx = x => m.x + x / W * m.w, my = y => m.y + y / H * m.h;
  ctx.strokeStyle = '#4d8fc022'; ctx.beginPath();
  for (let i = 1; i < 4; i++) { ctx.moveTo(m.x + m.w * i / 4, m.y); ctx.lineTo(m.x + m.w * i / 4, m.y + m.h); ctx.moveTo(m.x, m.y + m.h * i / 4); ctx.lineTo(m.x + m.w, m.y + m.h * i / 4); }
  ctx.stroke();
  ctx.strokeStyle = '#b98bff'; ctx.lineWidth = 2; for (const p of map().portals) { ctx.beginPath(); ctx.arc(mx(p.x), my(p.y), 4, 0, 7); ctx.stroke(); }
  if (save.map === 0) { ctx.fillStyle = '#4dffb0'; ctx.fillRect(mx(STATION.x) - 3, my(STATION.y) - 3, 6, 6); }
  for (const e of enemies) {
    const cl = e.type === 'overlord' ? 3 : ENEMY_TYPES[e.type].tier || 0, X = mx(e.x), Y = my(e.y);
    if (!cl) { ctx.fillStyle = '#ff5252'; ctx.fillRect(X - 1.5, Y - 1.5, 3, 3); continue; }
    const s = [0, 4, 6.5, 9][cl];
    ctx.fillStyle = ['', '#ffd24a', '#ff4dc4', '#c14dff'][cl]; ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X, Y - s); ctx.lineTo(X + s, Y); ctx.lineTo(X, Y + s); ctx.lineTo(X - s, Y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd24a'; for (const b of boxes) ctx.fillRect(mx(b.x) - 1.5, my(b.y) - 1.5, 3, 3);
  if (player.manual) { ctx.strokeStyle = '#fff5'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mx(player.x), my(player.y)); ctx.lineTo(mx(player.tx), my(player.ty)); ctx.stroke(); }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx(player.x), my(player.y), 3, 0, 7); ctx.fill();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  try { if (!hangarOpen) update(dt); else msgT -= dt; render(); } catch (err) { window.__lerr = String(err.stack || err); }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.__game = { save, player, enemies: () => enemies, boxes: () => boxes, parts: () => parts, audio: () => ({ ctx: actx, muted }), stat };
})();
