# mods/ — Game Data (YAML, Maps, Scripts, Assets)

All game content defined in MiniYaml format. Each mod is a directory with a `mod.yaml` manifest.

## Mod Directories

| Directory | Description |
|-----------|-------------|
| `cnc/` | Tiberian Dawn — 651 files: rules, sequences, weapons, chrome, maps (343), scripts, tilesets |
| `ra/` | Red Alert — 1020 files: the largest mod with extensive campaigns and maps |
| `d2k/` | Dune 2000 — 472 files: Arrakis-themed rules, spice mechanics, maps (271) |
| `ts/` | Tiberian Sun — 179 files (experimental) |
| `common/` | Shared content — 68 files: base chrome, hotkeys, fonts, metrics, scripting |
| `all/` | Multi-mod shared files |
| `*-content/` | Content package definitions for asset installation from original games |

## Standard Subdirectories (per mod)

| Subdirectory | Content |
|-------------|---------|
| `rules/` | Actor definitions: structures, infantry, vehicles, aircraft, weapons, AI, defaults |
| `sequences/` | Sprite animation frame definitions |
| `weapons/` | Weapon properties: damage, projectiles, targeting, effects |
| `chrome/` | UI layouts: HUD, menus, lobbies, settings dialogs |
| `audio/` | Voice, notification, and music definitions |
| `maps/` | Playable maps (`.oramap` archives) |
| `scripts/` | Lua campaign/scenario scripts |
| `tilesets/` | Terrain type definitions |
| `fluent/` | Localization strings (Fluent format) |
| `bits/` | Sprite asset packages |
| `uibits/` | UI graphics (chrome.png at multiple DPI scales) |

## YAML Pattern
```yaml
ActorName:
  Inherits: ^BaseTemplate
  TraitName:
    Property: value
```

Inheritance via `Inherits:`, removal via `-TraitName:`, override by redefining.

## Sprite Frame Ordering (vehicles with facings)

Vehicle sequences use `Facings: 32` + `UseClassicFacings: True`. The 32 frames follow a **non-linear** counter-clockwise layout (N, NW, W, SW, S, SE, E, NE) with uneven distribution per direction. See `OpenRA.Mods.Cnc/CLAUDE.md` for the exact frame mapping and `Util.cs` for the lookup table. This is critical when generating new vehicle sprites — uniform groups-of-4 will produce wrong facings for diagonals.

## Key Files
- `mod.yaml` — mod manifest: metadata, filesystem mounts, package formats, content lists
- `rules/defaults.yaml` — base actor templates (^Infantry, ^Vehicle, ^Building, etc.)
- `chrome/ingame.yaml` — in-game HUD layout
