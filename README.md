# Starfall Drift

An original offline, single-player 2D top-down space combat game for the browser (HTML Canvas, plain JavaScript, no dependencies).

## Run

Open `index.html` in a browser, or serve the folder:

```
npx serve .        # or: python -m http.server 8000
```

## Deploy (Cloudflare Workers)

The game is a static site, deployed with Workers Static Assets. `wrangler.jsonc` serves the repo root and `.assetsignore` keeps everything except `index.html`, `game.js` and `style.css` out of the upload.

```
npx wrangler login     # once
npx wrangler deploy
```

Live: https://starfall-drift.jovefernandez.workers.dev

## Controls

| Input | Action |
|---|---|
| Left click on space | Fly there |
| Hold left mouse button | Keep flying toward the cursor (follows it while held; release to stop updating) |
| Left click on enemy | Select it as target (no auto-fire, no auto-chase) |
| Ctrl | Start/stop auto-attack with lasers on the selected target (range 400); stops when the target dies/changes, or on Esc |
| 4 / 5 / 6 | Select missile type: Rocket, Seeker, Warhead (fired automatically every cooldown while attacking) |
| Click on minimap | Fly to that position |
| Space | Select nearest enemy |
| J | Jump through a nearby portal |
| G | World map: sector graph with portal arrows, your current sector, level locks and boss-tier sectors (also the Map button; G / Esc / click closes) |
| H | Open/close hangar |
| 1 / 2 / 3 | Ammo: Standard (free), Heavy (x2 damage, 2 cr/shot), Elite (x3 damage, 5 cr/shot) |
| Q | Repair: timed regeneration, 8 s at 5% hull/s (30 s cooldown); the "Repair Rate" hangar upgrade adds +20% HP/s per level |
| E | Overcharge: double laser damage for 6 s (25 s cooldown) |
| Esc | Clear target and stop attacking / close hangar |
| M | Mute / unmute sound |

## Features

- Eight sectors (Alpha → Beta → Gamma → Delta → Epsilon → Zeta → Eta → Theta) chained by portals. NPCs come in three classes generated from one table (`NPC_CLASSES` in `game.js`): common (sectors 1-4), boss (sectors 5-6: 2x hull, 2x damage, 6x credits/XP, gold ring) and uber (sectors 7-8: 4x hull, 3x damage, 20x credits/XP, double pink ring). Sector Delta also hosts the unique Overlord (30000 hull, big rewards, respawns after 60 s). Sectors are table-driven (`SECTORS`), so adding a map is one row. Missions can target boss and uber variants.
- NPC behaviors: Stingers (Beta/Gamma) are fast kamikaze rammers that explode on contact; Snipers keep their distance and fire slow, hard-hitting shots from long range.
- Missions: a "hunt N of a type" mission is always active (shown under the HUD); completing it pays credits + XP and issues the next one. Progress is saved.
- Demilitarized zones: the repair station and every portal sit inside a marked "DEMILITARIZED ZONE" ring. Inside it your weapons (and drone) are offline, NPCs lose interest and are kept out, and enemy shots/rams can't hurt you. Inside any of them your hull and shield repair continuously over time (15%/s, scaled by Repair Rate). A HUD banner shows when you're inside.
- Big maps: every sector is 8000x6000 with proportionally more NPCs; the minimap scales to the whole sector.
- Levels: levels unlock maps: Beta needs level 3, Gamma 5, Delta 7, Epsilon 9, Zeta 11, Eta 13, Theta 15. Each level needs 50% more XP than the previous one (100 XP for level 2, then x1.5). The HUD shows your level, XP bar and the next map to unlock; portals show a LOCKED label and refuse jumps below the required level, and the level-up banner names any newly unlocked map. Levels also give +5% hull/damage each, and the companion drone joins at level 3.
- Companion drone: from level 3 a small drone orbits your ship and adds support fire at your target.
- Credits and XP from kills; destroyed NPCs sometimes drop cargo boxes (fly over them to collect bonus credits before they vanish). levels boost hull and damage (+5% each).
- Hangar: buy/equip six ships (Scout, Striker, Dreadnought, Corsair, Warlord, Titan; prices and stats scale up each tier) and upgrade lasers, hull and engines. Holding the left mouse button on the minimap also keeps steering the ship.
- Minimap, shields that regenerate out of combat, a repair station on Sector Alpha (hull and shield refill inside the dashed ring), respawn on death (10% credit penalty).
- Clicking empty space only moves the ship; the selected target stays selected until you pick another enemy, it dies, or you press Esc. Attacking is toggled with Ctrl.
- Missiles: three types (Rocket, Seeker, Warhead - increasing price and damage) chosen with 4/5/6. Like ammo, there is no stock: each launch charges its price in credits automatically (if you can't afford it, no missile fires and a hint appears). They launch every cooldown at your target (only while attacking, in range 600, never inside demilitarized zones); the Missile Reload upgrade in the hangar shortens the cooldown.
- Progress is saved in `localStorage`. Use **Export save** / **Import save** in the hangar (H) to back it up to a JSON file or restore it.
