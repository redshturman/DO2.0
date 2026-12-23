(() => {
'use strict';
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 4000, H = 3000;
const SAVE_KEY = 'starfall-drift-save-v1';

// ---------- data ----------
const SHIPS = [
  { name: 'Scout',      hp: 1000, speed: 220, dmg: 40,  price: 0,     color: '#4da3ff' },
  { name: 'Striker',    hp: 2500, speed: 260, dmg: 80,  price: 5000,  color: '#58e08a' },
  { name: 'Dreadnought',hp: 6000, speed: 240, dmg: 160, price: 25000, color: '#ff7a4d' },
];
const UPGRADES = [
  { key: 'laser',  name: 'Laser Damage', desc: '+10% damage / level', base: 300 },
  { key: 'hull',   name: 'Hull Plating', desc: '+10% hull & shield / level', base: 300 },
  { key: 'engine', name: 'Engines',      desc: '+5% speed / level',  base: 250 },
];
const MAX_UP = 10;
const STATION = { x: 400, y: 1500, r: 220 };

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
  { name: 'Standard', mult: 1, cost: 0, color: '#ffee55' },
  { name: 'Heavy',    mult: 2, cost: 2, color: '#ff9a3c' },
  { name: 'Elite',    mult: 3, cost: 5, color: '#ff4dd2' },
];
const ENEMY_TYPES = {
  drone:  { name: 'Drone',  hp: 400,   dmg: 18,  speed: 120, cr: 60,   xp: 30,  r: 14, color: '#9be07a' },
  raider: { name: 'Raider', hp: 1500,  dmg: 55,  speed: 150, cr: 220,  xp: 110, r: 18, color: '#ffb347' },
  stinger: { name: 'Stinger', hp: 600, dmg: 120, speed: 330, cr: 180, xp: 90, r: 12, color: '#5ad7ff', ai: 'ram' },
  sniper: { name: 'Sniper', hp: 1800, dmg: 160, speed: 110, cr: 420, xp: 200, r: 18, color: '#e0e0ff', ai: 'sniper' },
  warden: { name: 'Warden', hp: 5000,  dmg: 140, speed: 130, cr: 900,  xp: 450, r: 26, color: '#ff5a7a' },
  overlord: { name: 'Overlord', hp: 30000, dmg: 320, speed: 100, cr: 8000, xp: 3000, r: 44, color: '#c14dff', respawn: 60000 },
};
const MAPS = [
  { name: 'Sector Alpha', color: '#0a1230', spawns: { drone: 16 }, portals: [{ x: 3700, y: 1500, to: 1, tx: 300, ty: 1500 }] },
  { name: 'Sector Beta',  color: '#1a0f2e', spawns: { drone: 6, raider: 10, stinger: 6, sniper: 3 },
    portals: [{ x: 300, y: 1500, to: 0, tx: 3600, ty: 1500 }, { x: 3700, y: 1500, to: 2, tx: 300, ty: 1500 }] },
  { name: 'Sector Gamma', color: '#2a0d12', spawns: { raider: 6, warden: 8, sniper: 4, stinger: 6, overlord: 1 }, portals: [{ x: 300, y: 1500, to: 1, tx: 3600, ty: 1500 }] },
];

// ---------- state ----------
const defaultSave = { credits: 500, xp: 0, level: 1, ship: 0, owned: [0], up: { laser: 0, hull: 0, engine: 0 }, map: 0, quest: null, questsDone: 0 };
let save;
try { save = Object.assign({}, defaultSave, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { save = { ...defaultSave }; }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };

const player = { x: 400, y: 1500, tx: 400, ty: 1500, angle: 0, hp: 0, sh: 0, target: null, cool: 0, lastHit: 0, dead: 0, ammo: 0, cdQ: 0, cdE: 0, boost: 0 };
let enemies = [], bullets = [], effects = [], texts = [], boxes = [];
const drone = { a: 0, x: 0, y: 0, cool: 0 };
let stars = [];
for (let i = 0; i < 400; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, z: 0.2 + Math.random() * 0.8 });
let hangarOpen = false, msg = '', msgT = 0;
const cam = { x: 0, y: 0 };
const mouse = { x: 0, y: 0 };

const stat = {
  maxHp: () => SHIPS[save.ship].hp * (1 + 0.1 * save.up.hull) * (1 + 0.05 * (save.level - 1)),
  maxSh: () => stat.maxHp() * 0.5,
  speed: () => SHIPS[save.ship].speed * (1 + 0.05 * save.up.engine),
  dmg: () => SHIPS[save.ship].dmg * (1 + 0.1 * save.up.laser) * (1 + 0.05 * (save.level - 1)),
  xpNeed: () => Math.floor(100 * Math.pow(1.5, save.level - 1)),
};
const say = (t) => { msg = t; msgT = 3; };
// Missions: hunt N of a type; reward scales with the target's value. Next one is issued on completion.
function newQuest() {
  const pool = Object.keys(ENEMY_TYPES).filter(k => k !== 'overlord' && MAPS.some((m, i) => m.spawns[k] && i <= Math.floor((save.level - 1) / 3)));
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
  enemies.push({ type, x, y, hp: t.hp, maxHp: t.hp, angle: 0, wx: x, wy: y, wt: 0, cool: 0, aggro: false });
}
function respawn() {
  save.credits = Math.floor(save.credits * 0.9);
  loadMap(0, 400, 1500);
  player.hp = stat.maxHp(); player.sh = stat.maxSh(); player.dead = 0;
  say('Ship destroyed. Lost 10% credits.');
}
loadMap(save.map, save.map === 0 ? 400 : 400, 1500);
player.hp = stat.maxHp(); player.sh = stat.maxSh();

// ---------- input ----------
function resize() { cv.width = innerWidth; cv.height = innerHeight; }
addEventListener('resize', resize); resize();
const toWorld = (sx, sy) => ({ x: sx + cam.x, y: sy + cam.y });
cv.addEventListener('mousemove', e => { mouse.x = e.offsetX; mouse.y = e.offsetY; });
cv.addEventListener('mousedown', e => {
  initAudio();
  if (hangarOpen || player.dead) return;
  const p = toWorld(e.offsetX, e.offsetY);
  const en = enemies.find(o => Math.hypot(o.x - p.x, o.y - p.y) < ENEMY_TYPES[o.type].r + 14);
  if (en) { player.target = en; player.manual = false; return; }
  // minimap click
  const mm = miniRect();
  if (e.offsetX >= mm.x && e.offsetX <= mm.x + mm.w && e.offsetY >= mm.y && e.offsetY <= mm.y + mm.h) {
    player.tx = (e.offsetX - mm.x) / mm.w * W; player.ty = (e.offsetY - mm.y) / mm.h * H; player.manual = true; return;
  }
  player.manual = true;
  player.tx = Math.max(0, Math.min(W, p.x)); player.ty = Math.max(0, Math.min(H, p.y));
  effects.push({ x: player.tx, y: player.ty, t: 0.5, kind: 'ping' });
});
addEventListener('keydown', e => {
  initAudio();
  const k = e.key.toLowerCase();
  if (k === 'm') { muted = !muted; say(muted ? 'Sound off' : 'Sound on'); }
  else if (k === 'h') toggleHangar();
  else if (k === 'j' && !hangarOpen) usePortal();
  else if (k === 'escape') { player.target = null; if (hangarOpen) toggleHangar(); }
  else if (k === 'q' && !hangarOpen && !player.dead) {
    if (player.cdQ > 0) say(`Repair ready in ${Math.ceil(player.cdQ)}s`);
    else { player.cdQ = 30; player.hp = Math.min(stat.maxHp(), player.hp + stat.maxHp() * 0.4); addText(player.x, player.y - 40, 'REPAIR', '#4dff88'); sfx('ability'); burst(player.x, player.y, 16, '#4dff88', 120); }
  }
  else if (k === 'e' && !hangarOpen && !player.dead) {
    if (player.cdE > 0) say(`Overcharge ready in ${Math.ceil(player.cdE)}s`);
    else { player.cdE = 25; player.boost = 6; addText(player.x, player.y - 40, 'OVERCHARGE', '#ff9a3c'); sfx('ability'); burst(player.x, player.y, 16, '#ff9a3c', 120); }
  }
  else if (k >= '1' && k <= '3') { player.ammo = +k - 1; say('Ammo: ' + AMMO[player.ammo].name + (AMMO[player.ammo].cost ? ` (${AMMO[player.ammo].cost} cr/shot)` : '')); }
  else if (k === ' ') { e.preventDefault(); const n = nearestEnemy(); if (n) player.target = n; }
});
function nearestEnemy() {
  let b = null, bd = 1e9;
  for (const e of enemies) { const d = Math.hypot(e.x - player.x, e.y - player.y); if (d < bd) { bd = d; b = e; } }
  return b;
}
function usePortal() {
  for (const p of map().portals) {
    if (Math.hypot(p.x - player.x, p.y - player.y) < 120) {
      loadMap(p.to, p.tx, p.ty); sfx('portal'); say('Entered ' + map().name); return;
    }
  }
  say('No portal in range (get closer and press J)');
}

// ---------- hangar ----------
const hEl = document.getElementById('hangar');
document.getElementById('hclose').onclick = () => toggleHangar();
function toggleHangar() {
  hangarOpen = !hangarOpen;
  hEl.classList.toggle('hidden', !hangarOpen);
  if (hangarOpen) renderHangar();
}
const upCost = (u) => Math.floor(u.base * Math.pow(1.6, save.up[u.key]));
function renderHangar() {
  document.getElementById('hcredits').textContent = 'Credits: ' + save.credits;
  const sh = document.getElementById('ships'); sh.innerHTML = '';
  SHIPS.forEach((s, i) => {
    const owned = save.owned.includes(i), cur = save.ship === i;
    const d = document.createElement('div'); d.className = 'card';
    d.innerHTML = `<b style="color:${s.color}">${s.name}</b>Hull ${s.hp} · Speed ${s.speed} · Laser ${s.dmg}<br>`;
    const b = document.createElement('button');
    b.textContent = cur ? 'Equipped' : owned ? 'Equip' : 'Buy ' + s.price;
    b.disabled = cur || (!owned && save.credits < s.price);
    b.onclick = () => {
      if (!owned) { save.credits -= s.price; save.owned.push(i); }
      save.ship = i; player.hp = stat.maxHp(); player.sh = stat.maxSh(); persist(); renderHangar();
    };
    d.appendChild(b); sh.appendChild(d);
  });
  const up = document.getElementById('upgrades'); up.innerHTML = '';
  UPGRADES.forEach(u => {
    const lv = save.up[u.key], cost = upCost(u);
    const d = document.createElement('div'); d.className = 'card';
    d.innerHTML = `<b>${u.name} (Lv ${lv}/${MAX_UP})</b>${u.desc}<br>`;
    const b = document.createElement('button');
    b.textContent = lv >= MAX_UP ? 'Maxed' : 'Upgrade ' + cost;
    b.disabled = lv >= MAX_UP || save.credits < cost;
    b.onclick = () => { save.credits -= cost; save.up[u.key]++; persist(); renderHangar(); };
    d.appendChild(b); up.appendChild(d);
  });
}

// ---------- update ----------
function addText(x, y, s, c) { texts.push({ x, y, s, c, t: 1 }); }
function damagePlayer(d) {
  player.lastHit = 0;
  const s = Math.min(player.sh, d * 0.7); player.sh -= s; player.hp -= d - s;
  addText(player.x, player.y - 30, Math.round(d), '#ff6a6a');
  if (player.hp <= 0 && !player.dead) {
    player.dead = 3; effects.push({ x: player.x, y: player.y, t: 0.8, kind: 'boom' }); burst(player.x, player.y, 40, '#ffa040', 260); sfx('boom');
  }
}
function update(dt) {
  msgT -= dt;
  player.cdQ = Math.max(0, player.cdQ - dt); player.cdE = Math.max(0, player.cdE - dt); player.boost = Math.max(0, player.boost - dt);
  if (player.dead) { player.dead -= dt; if (player.dead <= 0) respawn(); return; }
  // movement
  const dx = player.tx - player.x, dy = player.ty - player.y, dist = Math.hypot(dx, dy);
  let tgt = player.target && enemies.includes(player.target) ? player.target : (player.target = null);
  if (tgt) {
    const d = Math.hypot(tgt.x - player.x, tgt.y - player.y);
    if (player.manual && dist <= 4) player.manual = false;
    if (!player.manual) {
      if (d > 320) { player.tx = tgt.x; player.ty = tgt.y; }
      else { player.tx = player.x; player.ty = player.y; }
    }
    player.angle = Math.atan2(tgt.y - player.y, tgt.x - player.x);
  }
  if (dist > 4) {
    const s = Math.min(stat.speed() * dt, dist);
    player.x += dx / dist * s; player.y += dy / dist * s;
    if (!tgt) player.angle = Math.atan2(dy, dx);
  }
  // regen
  player.lastHit += dt;
  if (save.map === 0 && Math.hypot(player.x - STATION.x, player.y - STATION.y) < STATION.r) {
    player.hp = Math.min(stat.maxHp(), player.hp + stat.maxHp() * 0.15 * dt);
    player.sh = Math.min(stat.maxSh(), player.sh + stat.maxSh() * 0.15 * dt);
  }
  if (player.lastHit > 4) player.sh = Math.min(stat.maxSh(), player.sh + stat.maxSh() * 0.08 * dt);
  // fire
  player.cool -= dt;
  if (tgt && Math.hypot(tgt.x - player.x, tgt.y - player.y) <= 400 && player.cool <= 0) {
    player.cool = 0.5;
    let mult = 1, ammo = AMMO[player.ammo];
    if (ammo.cost && save.credits >= ammo.cost) { save.credits -= ammo.cost; mult = ammo.mult; }
    else if (ammo.cost) { player.ammo = 0; say('Out of credits for ammo - switched to Standard'); }
    const dmg = stat.dmg() * mult * (player.boost > 0 ? 2 : 1) * (0.9 + Math.random() * 0.2);
    bullets.push({ x: player.x, y: player.y, tx: tgt, dmg, from: 'p', speed: 900, color: AMMO[player.ammo].color }); sfx('laser');
    tgt.aggro = true;
  }
  // companion drone: unlocked at level 3, orbits the ship and adds support fire
  if (save.level >= 3 && !player.dead) {
    drone.a += dt * 1.8;
    drone.x = player.x + Math.cos(drone.a) * 46; drone.y = player.y + Math.sin(drone.a) * 46;
    drone.cool -= dt;
    if (tgt && drone.cool <= 0 && Math.hypot(tgt.x - player.x, tgt.y - player.y) <= 400) {
      drone.cool = 0.8;
      bullets.push({ x: drone.x, y: drone.y, tx: tgt, dmg: stat.dmg() * 0.3 * (0.9 + Math.random() * 0.2), from: 'p', speed: 800, color: '#7dffb0' });
      tgt.aggro = true;
    }
  }
  // enemies
  for (const e of enemies) {
    const t = ENEMY_TYPES[e.type];
    const d = Math.hypot(player.x - e.x, player.y - e.y);
    if (!e.aggro && d < 350) e.aggro = true;
    if (e.aggro && d > 1200) e.aggro = false;
    if (e.aggro) {
      e.angle = Math.atan2(player.y - e.y, player.x - e.x);
      if (t.ai === 'ram') {
        e.x += Math.cos(e.angle) * t.speed * dt; e.y += Math.sin(e.angle) * t.speed * dt;
        if (d < 30 && !player.dead) { damagePlayer(t.dmg); e.hp = 0; e.rammed = true; }
      } else if (t.ai === 'sniper') {
        // keeps its distance: backs off when too close, shoots from long range
        const dir = d < 450 ? -1 : d > 520 ? 1 : 0;
        e.x += Math.cos(e.angle) * t.speed * dt * dir; e.y += Math.sin(e.angle) * t.speed * dt * dir;
        e.cool -= dt;
        if (d < 600 && e.cool <= 0) { e.cool = 2.5; bullets.push({ x: e.x, y: e.y, tx: player, dmg: t.dmg, from: 'e', speed: 900 }); }
      } else {
        if (d > 260) { e.x += Math.cos(e.angle) * t.speed * dt; e.y += Math.sin(e.angle) * t.speed * dt; }
        e.cool -= dt;
        if (d < 380 && e.cool <= 0) {
          e.cool = 1.0;
          bullets.push({ x: e.x, y: e.y, tx: player, dmg: t.dmg, from: 'e', speed: 600 });
        }
      }
    } else {
      e.wt -= dt;
      if (e.wt <= 0) { e.wt = 2 + Math.random() * 3; e.wx = e.x + (Math.random() - 0.5) * 400; e.wy = e.y + (Math.random() - 0.5) * 400; }
      const wd = Math.hypot(e.wx - e.x, e.wy - e.y);
      if (wd > 4) { e.angle = Math.atan2(e.wy - e.y, e.wx - e.x); e.x += Math.cos(e.angle) * 40 * dt; e.y += Math.sin(e.angle) * 40 * dt; }
    }
    e.x = Math.max(50, Math.min(W - 50, e.x)); e.y = Math.max(50, Math.min(H - 50, e.y));
  }
  // bullets
  for (const b of bullets) {
    const tx = b.tx.x, ty = b.tx.y, d = Math.hypot(tx - b.x, ty - b.y), s = b.speed * dt;
    if (d <= s + 8 || (b.from === 'p' && !enemies.includes(b.tx))) {
      b.done = true;
      if (b.from === 'p') {
        if (enemies.includes(b.tx)) { b.tx.hp -= b.dmg; b.tx.aggro = true; addText(b.tx.x, b.tx.y - 25, Math.round(b.dmg), '#ffe066'); burst(b.tx.x, b.tx.y, 5, b.color || '#ffee55', 120); sfx('hit'); }
      } else if (!player.dead) damagePlayer(b.dmg);
    } else { b.x += (tx - b.x) / d * s; b.y += (ty - b.y) / d * s; }
  }
  bullets = bullets.filter(b => !b.done);
  // deaths
  for (const e of enemies) if (e.hp <= 0 && e.rammed) { effects.push({ x: e.x, y: e.y, t: 0.6, kind: 'boom' }); burst(e.x, e.y, 20, '#5ad7ff', 200); sfx('boom'); if (player.target === e) player.target = null; }
  for (const e of enemies) if (e.hp <= 0 && e.rammed) { const mp = save.map, ty = e.type; setTimeout(() => { if (enemies.length < 60 && save.map === mp) spawn(ty); }, 5000); }
  enemies = enemies.filter(e => !(e.hp <= 0 && e.rammed));
  for (const e of enemies) if (e.hp <= 0) {
    const t = ENEMY_TYPES[e.type];
    save.credits += t.cr; save.xp += t.xp;
    if (Math.random() < 0.4) boxes.push({ x: e.x, y: e.y, v: Math.round(t.cr * (0.5 + Math.random())), t: 30 });
    addText(e.x, e.y - 40, `+${t.cr}cr +${t.xp}xp`, '#7dffb0');
    questKill(e.type);
    effects.push({ x: e.x, y: e.y, t: 0.6, kind: 'boom' }); burst(e.x, e.y, 24 + (ENEMY_TYPES[e.type].r | 0), ENEMY_TYPES[e.type].color, 220); sfx('boom');
    while (save.xp >= stat.xpNeed()) {
      save.xp -= stat.xpNeed(); save.level++;
      player.hp = stat.maxHp(); player.sh = stat.maxSh(); say('Level up! Now level ' + save.level); sfx('level');
    }
    const typ = e.type, mapAtKill = save.map;
    setTimeout(() => { if (enemies.length < 60 && save.map === mapAtKill) spawn(typ); }, t.respawn || 5000);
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
function miniRect() { const w = 180, h = 135; return { x: cv.width - w - 12, y: cv.height - h - 12, w, h }; }
function ship(x, y, a, r, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.lineTo(-r, r * 0.9); ctx.lineTo(-r * 0.5, 0); ctx.lineTo(-r, -r * 0.9); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
}
function bar(x, y, w, f, c) {
  ctx.fillStyle = '#0008'; ctx.fillRect(x, y, w, 5);
  ctx.fillStyle = c; ctx.fillRect(x, y, w * Math.max(0, Math.min(1, f)), 5);
}
function render() {
  ctx.fillStyle = map().color; ctx.fillRect(0, 0, cv.width, cv.height);
  for (const s of stars) {
    const x = ((s.x - cam.x * s.z) % W + W) % W, y = ((s.y - cam.y * s.z) % H + H) % H;
    if (x < cv.width && y < cv.height) { ctx.fillStyle = `rgba(255,255,255,${s.z})`; ctx.fillRect(x, y, s.z * 2, s.z * 2); }
  }
  ctx.save(); ctx.translate(-cam.x, -cam.y);
  ctx.strokeStyle = '#ff4d4d55'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, W, H);
  const t = performance.now() / 1000;
  if (save.map === 0) {
    ctx.strokeStyle = '#4dffb0'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.arc(STATION.x, STATION.y, STATION.r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#4dffb0'; ctx.font = '14px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Repair station', STATION.x, STATION.y - STATION.r - 10);
  }
  for (const p of map().portals) {
    ctx.strokeStyle = '#b06bff'; ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(p.x, p.y, 40 + i * 12 + Math.sin(t * 3 + i) * 4, 0, 7); ctx.globalAlpha = 1 - i * 0.3; ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.fillStyle = '#d9b8ff'; ctx.textAlign = 'center'; ctx.font = '14px system-ui';
    ctx.fillText('→ ' + MAPS[p.to].name, p.x, p.y - 80);
  }
  for (const f of effects) {
    if (f.kind === 'ping') { ctx.strokeStyle = '#6fa8ff'; ctx.beginPath(); ctx.arc(f.x, f.y, 25 * (1 - f.t * 2 + 0.3), 0, 7); ctx.stroke(); }
    else { ctx.fillStyle = `rgba(255,160,60,${f.t})`; ctx.beginPath(); ctx.arc(f.x, f.y, 70 * (1 - f.t), 0, 7); ctx.fill(); }
  }
  for (const b of boxes) {
    ctx.fillStyle = '#ffd24a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    const s = 9 + Math.sin(t * 5) * 1.5; ctx.fillRect(b.x - s, b.y - s, s * 2, s * 2); ctx.strokeRect(b.x - s, b.y - s, s * 2, s * 2);
  }
  if (save.level >= 3 && !player.dead) {
    ctx.fillStyle = '#7dffb0'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(drone.x, drone.y, 6, 0, 7); ctx.fill(); ctx.stroke();
  }
  for (const e of enemies) {
    const et = ENEMY_TYPES[e.type];
    ship(e.x, e.y, e.angle, et.r, et.color);
    bar(e.x - 20, e.y - et.r - 14, 40, e.hp / e.maxHp, '#ff5a5a');
    ctx.fillStyle = '#ccd'; ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(et.name, e.x, e.y - et.r - 18);
    if (e === player.target) { ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, et.r + 12, 0, 7); ctx.stroke(); }
  }
  if (!player.dead) {
    if (player.target && Math.hypot(player.target.x - player.x, player.target.y - player.y) <= 400) {
      ctx.strokeStyle = '#ffe06655'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(player.x, player.y, 400, 0, 7); ctx.stroke();
    }
    ship(player.x, player.y, player.angle, 18, SHIPS[save.ship].color);
    bar(player.x - 25, player.y + 28, 50, player.hp / stat.maxHp(), '#4dff88');
    bar(player.x - 25, player.y + 35, 50, player.sh / stat.maxSh(), '#4da3ff');
  }
  for (const b of bullets) {
    ctx.strokeStyle = b.from === 'p' ? (b.color || '#ffee55') : '#ff5555'; ctx.lineWidth = 3;
    const d = Math.hypot(b.tx.x - b.x, b.tx.y - b.y) || 1;
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + (b.tx.x - b.x) / d * 14, b.y + (b.tx.y - b.y) / d * 14); ctx.stroke();
  }
  for (const p of parts) { ctx.globalAlpha = Math.min(1, p.t * 2); ctx.fillStyle = p.c; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
  ctx.globalAlpha = 1;
  for (const f of texts) { ctx.globalAlpha = f.t; ctx.fillStyle = f.c; ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center'; ctx.fillText(f.s, f.x, f.y); }
  ctx.globalAlpha = 1;
  ctx.restore();
  hud();
}
function hud() {
  ctx.textAlign = 'left'; ctx.font = '14px system-ui';
  ctx.fillStyle = '#0009'; ctx.fillRect(10, 10, 250, 112);
  ctx.fillStyle = '#fff';
  ctx.fillText(`${map().name} · ${SHIPS[save.ship].name}`, 20, 30);
  ctx.fillText(`Level ${save.level}   Credits ${save.credits}   Ammo [${player.ammo + 1}] ${AMMO[player.ammo].name}`, 20, 50);
  bar(20, 60, 230, player.hp / stat.maxHp(), '#4dff88'); ctx.fillText('Hull', 20, 82);
  bar(20, 88, 230, player.sh / stat.maxSh(), '#4da3ff'); ctx.fillText('Shield', 20, 110);
  ctx.fillStyle = '#0009'; ctx.fillRect(10, 126, 250, 20);
  ctx.fillStyle = '#b06bff'; ctx.fillRect(10, 126, 250 * save.xp / stat.xpNeed(), 20);
  ctx.fillStyle = '#fff'; ctx.fillText(`XP ${save.xp}/${stat.xpNeed()}`, 20, 141);
  ctx.fillStyle = '#0009'; ctx.fillRect(10, 150, 250, 20);
  ctx.fillStyle = '#fff'; ctx.font = '13px system-ui';
  ctx.fillText(`[Q] Repair ${player.cdQ > 0 ? Math.ceil(player.cdQ) + 's' : 'ready'}   [E] Overcharge ${player.boost > 0 ? 'ACTIVE' : player.cdE > 0 ? Math.ceil(player.cdE) + 's' : 'ready'}`, 18, 165);
  ctx.fillStyle = '#9ab'; ctx.font = '12px system-ui';
  if (save.quest) {
    const q = save.quest;
    ctx.fillStyle = '#0009'; ctx.fillRect(10, 174, 250, 38);
    ctx.fillStyle = '#ffd24a'; ctx.font = '13px system-ui';
    ctx.fillText(`Mission: hunt ${q.goal} ${ENEMY_TYPES[q.type].name}s  ${q.n}/${q.goal}`, 18, 190);
    ctx.fillStyle = '#9ab'; ctx.font = '12px system-ui';
    ctx.fillText(`Reward ${q.cr}cr +${q.xp}xp`, 18, 206);
  }
  ctx.fillStyle = '#9ab'; ctx.font = '12px system-ui';
  ctx.fillText('Click: move/target · Space: nearest · 1-3: ammo · J: portal · H: hangar', 12, cv.height - 12);
  if (player.target && enemies.includes(player.target)) {
    const e = player.target, et = ENEMY_TYPES[e.type];
    ctx.fillStyle = '#0009'; ctx.fillRect(cv.width / 2 - 100, 10, 200, 36);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(`${et.name} ${Math.max(0, Math.ceil(e.hp))}/${e.maxHp}`, cv.width / 2, 26);
    bar(cv.width / 2 - 90, 32, 180, e.hp / e.maxHp, '#ff5a5a');
  }
  if (msgT > 0) { ctx.fillStyle = '#ffd24a'; ctx.font = 'bold 18px system-ui'; ctx.textAlign = 'center'; ctx.fillText(msg, cv.width / 2, 90); }
  if (player.dead) { ctx.fillStyle = '#ff6a6a'; ctx.font = 'bold 32px system-ui'; ctx.textAlign = 'center'; ctx.fillText('SHIP DESTROYED', cv.width / 2, cv.height / 2); }
  // portal prompt
  for (const p of map().portals) if (Math.hypot(p.x - player.x, p.y - player.y) < 120) {
    ctx.fillStyle = '#d9b8ff'; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center'; ctx.fillText('Press J to jump to ' + MAPS[p.to].name, cv.width / 2, cv.height - 50);
  }
  // minimap
  const m = miniRect();
  ctx.fillStyle = '#000b'; ctx.fillRect(m.x, m.y, m.w, m.h); ctx.strokeStyle = '#4da3ff'; ctx.lineWidth = 1; ctx.strokeRect(m.x, m.y, m.w, m.h);
  const mx = x => m.x + x / W * m.w, my = y => m.y + y / H * m.h;
  ctx.fillStyle = '#b06bff'; for (const p of map().portals) ctx.fillRect(mx(p.x) - 3, my(p.y) - 3, 6, 6);
  for (const e of enemies) { ctx.fillStyle = ENEMY_TYPES[e.type].color; ctx.fillRect(mx(e.x) - 1, my(e.y) - 1, 3, 3); }
  ctx.fillStyle = '#ffd24a'; for (const b of boxes) ctx.fillRect(mx(b.x) - 1, my(b.y) - 1, 3, 3);
  ctx.fillStyle = '#fff'; ctx.fillRect(mx(player.x) - 2, my(player.y) - 2, 5, 5);
  ctx.strokeStyle = '#fff6'; ctx.strokeRect(mx(cam.x), my(cam.y), cv.width / W * m.w, cv.height / H * m.h);
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!hangarOpen) update(dt); else msgT -= dt;
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
window.__game = { save, player, enemies: () => enemies, boxes: () => boxes, parts: () => parts, audio: () => ({ ctx: actx, muted }), stat };
})();
