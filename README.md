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
| 5 / 6 / 7 / 8 | Select missile type: Dart, Rocket, Seeker, Warhead (fired automatically every cooldown while attacking) |
| Click on minimap | Fly to that position |
| Space | Select nearest enemy |
| J | Jump through a nearby portal |
| G | World map: sector graph with portal arrows, your current sector, level locks and boss-tier sectors (also the Map button; G / Esc / click closes) |
| H | Open/close hangar |
| 1 / 2 / 3 / 4 | Laser ammo: Pulse (x0.5 damage, free), Standard (x1, 1 cr/shot), Heavy (x1.5, 2 cr/shot), Elite (x2, 4 cr/shot); costs scale with ship tier |
| Q | Repair: timed regeneration, 8 s at 5% hull/s (30 s cooldown); the "Repair Rate" hangar upgrade adds +25% HP/s per level (per ship) |
| E | Overcharge: double laser damage for 6 s (25 s cooldown) |
| Esc | Clear target and stop attacking / close hangar |
| M | Mute / unmute sound |

## Features

- Eight sectors (Alpha â†’ Beta â†’ Gamma â†’ Delta â†’ Epsilon â†’ Zeta â†’ Eta â†’ Theta) chained by portals. NPCs come in three classes generated from one table (`NPC_CLASSES` in `game.js`): common (sectors 1-4), boss (sectors 5-6: 9x hull, 2.5x damage, 6x credits and 5x XP, gold ring and [BOSS] tag) and uber (sectors 7-8: 40x hull, 5x damage, 15x credits and 25x XP, pulsing pink aura, particle trail, [UBER] tag, thicker health bar). Every NPC type has its own silhouette. Each sector also has a power multiplier (pw in SECTORS, 1 to 22) applied to NPC hull, damage and rewards. Sector Delta also hosts the unique Overlord (largest sprite, spiked purple triple aura, [OVERLORD] tag, respawns after 60 s). Boss, uber and Overlord NPCs show as bigger colored diamonds on the minimap (uber blink). Sectors are table-driven (`SECTORS`), so adding a map is one row. Missions can target boss and uber variants.
- NPC behaviors: Stingers (Beta/Gamma) are fast shooters that hold a medium distance, circle you and fire quick, weak shots (no ramming); Snipers keep their distance and fire slow, hard-hitting shots from long range.
- Missions: a "hunt N of a type" mission is always active (shown under the HUD); completing it pays credits + XP and issues the next one. Progress is saved.
- Demilitarized zones: the repair station and every portal sit inside a marked "DEMILITARIZED ZONE" ring. Inside it your weapons (and drone) are offline, NPCs lose interest and are kept out, and enemy shots/rams can't hurt you. Inside any of them your hull and shield repair continuously over time (15%/s, scaled by Repair Rate). A HUD banner shows when you're inside.
- Big maps: every sector is 8000x6000 with proportionally more NPCs; the minimap scales to the whole sector.
- Levels: levels unlock maps: Beta needs level 3, Gamma 5, Delta 7, Epsilon 9, Zeta 11, Eta 13, Theta 15. Level 2 needs 4000 XP and every following level needs 1.7x the previous one (xpFor in game.js), so reaching level 15 takes hours. Saves keep their level; leftover XP is clamped to the new curve. The HUD shows your level, XP bar and the next map to unlock; portals show a LOCKED label and refuse jumps below the required level, and the level-up banner names any newly unlocked map. Levels also give +5% hull/damage each, and the companion drone joins at level 3.
- Companion drone: from level 3 a small drone orbits your ship and adds support fire at your target.
- Credits and XP from kills (rewards are modest; ammo and missile prices grow with your ship tier); destroyed NPCs sometimes drop cargo boxes (fly over them to collect bonus credits before they vanish). levels boost hull and damage (+5% each).
- Hangar: buy/equip six ships (Scout 0, Striker 4k, Dreadnought 30k, Corsair 150k, Warlord 700k, Titan 3M credits). Each ship has its own silhouette, engine layout/colors and size (Scout smallest, Titan largest), previewed in the hangar. Upgrades (laser +15%, hull and shield +15%, engines +6%, missile reload -8%, repair rate +25% per level, max level 12) are stored per ship, start at 0 on a new ship, cost scales with ship tier and level (Scout laser level 1 costs 48, Titan 216,000), and the hangar shows a stats panel plus current -> next values. A fully upgraded ship is roughly a match for the next ship's base stats. Old saves move their upgrades onto the equipped ship. Holding the left mouse button on the minimap also keeps steering the ship.
- Minimap, shields that regenerate out of combat, a repair station on Sector Alpha (hull and shield refill inside the dashed ring), respawn on death (10% credit penalty).
- Clicking empty space only moves the ship; the selected target stays selected until you pick another enemy, it dies, or you press Esc. Attacking is toggled with Ctrl.
- Missiles: four types (Dart 150 damage, Rocket 300, Seeker 450, Warhead 600 - x1, x2, x3, x4 - for 5, 12, 24 and 40 credits per launch; both damage and price scale with ship tier) chosen with 5/6/7/8. Old saves map their selected missile to the next tier up (old Rocket = new Rocket). Like ammo, there is no stock: each launch charges its price in credits automatically (if you can't afford it, no missile fires and a hint appears). They launch every cooldown at your target (only while attacking, in range 600, never inside demilitarized zones); the Missile Reload upgrade in the hangar shortens the cooldown.
- Progress is saved in `localStorage`. Use **Export save** / **Import save** in the hangar (H) to back it up to a JSON file or restore it.
