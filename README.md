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
| R | Fire the selected missile type at the target (range 600, cooldown, uses stock) |
| T | Cycle missile type (Rocket / Seeker / Warhead) |
| Click on minimap | Fly to that position |
| Space | Select nearest enemy |
| J | Jump through a nearby portal |
| H | Open/close hangar |
| 1 / 2 / 3 | Ammo: Standard (free), Heavy (x2 damage, 2 cr/shot), Elite (x3 damage, 5 cr/shot) |
| Q | Repair: restore 40% hull (30 s cooldown) |
| E | Overcharge: double laser damage for 6 s (25 s cooldown) |
| Esc | Clear target and stop attacking / close hangar |
| M | Mute / unmute sound |

## Features

- Three maps (Alpha → Beta → Gamma) connected by portals, with tougher NPCs deeper in; Sector Gamma is guarded by the Overlord boss (30000 hull, big rewards, respawns after 60 s).
- NPC behaviors: Stingers (Beta/Gamma) are fast kamikaze rammers that explode on contact; Snipers keep their distance and fire slow, hard-hitting shots from long range.
- Missions: a "hunt N of a type" mission is always active (shown under the HUD); completing it pays credits + XP and issues the next one. Progress is saved.
- Demilitarized zones: the repair station and every portal sit inside a marked "DEMILITARIZED ZONE" ring. Inside it your weapons (and drone) are offline, NPCs lose interest and are kept out, and enemy shots/rams can't hurt you. A HUD banner shows when you're inside.
- Big maps: every sector is 8000x6000 with proportionally more NPCs; the minimap scales to the whole sector.
- Levels unlock content: Lv2 Overcharge (E), Lv3 Sector Beta + Seeker missiles + companion drone, Lv4 Striker ship, Lv6 Sector Gamma + Warhead missiles, Lv8 Dreadnought ship. The HUD shows your level, XP bar and the next unlock, and a banner lists what each level-up unlocked. Portals refuse jumps below the required level.
- Companion drone: from level 3 a small drone orbits your ship and adds support fire at your target.
- Credits and XP from kills; destroyed NPCs sometimes drop cargo boxes (fly over them to collect bonus credits before they vanish). levels boost hull and damage (+5% each).
- Hangar: buy/equip ships (Scout, Striker, Dreadnought) and upgrade lasers, hull and engines.
- Minimap, shields that regenerate out of combat, a repair station on Sector Alpha (hull and shield refill inside the dashed ring), respawn on death (10% credit penalty).
- Clicking empty space only moves the ship; the selected target stays selected until you pick another enemy, it dies, or you press Esc. Attacking is toggled with Ctrl.
- Missiles: you start with 5 Rocket missiles; buy more (Rocket, Seeker, Warhead - increasing price and damage) and the Missile Reload upgrade in the hangar. Missiles are offline inside demilitarized zones and are saved with your progress.
- Progress is saved in `localStorage`. Use **Export save** / **Import save** in the hangar (H) to back it up to a JSON file or restore it.
