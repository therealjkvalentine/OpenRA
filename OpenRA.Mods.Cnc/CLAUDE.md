# OpenRA.Mods.Cnc — Command & Conquer / Tiberian Sun Mod

C&C-specific gameplay, file formats, and assets. 139 C# files extending Mods.Common.

## Namespace: `OpenRA.Mods.Cnc`

## Directory Map

| Directory | Files | Purpose |
|-----------|-------|---------|
| `Traits/` | ~70 | Game-specific actor behaviors (see below) |
| `FileFormats/` | 14 | Legacy Westwood format parsers: VXL (voxels), HVA (models), LCW/LZO compression, Blowfish encryption |
| `Graphics/` | 9 | Voxel rendering, C&C sprite sequences (`ClassicSpriteSequence`), tilesets |
| `SpriteLoaders/` | 6 | `.shp`, `.tmp` format loaders (TD and TS variants) |
| `UtilityCommands/` | 11 | Asset import/export tools |
| `FileSystem/` | 5 | Archive formats: `.mix` (Westwood), `.meg`, `.big`, `.pak` |
| `Scripting/` | 4 | Lua properties: Chronosphere, Ion Cannon, Infiltrate, Disguise |
| `Effects/` | 4 | Visual effects (ionCannon beam, etc.) |
| `Activities/` | 4 | `Infiltrate`, `Leap`, `LeapAttack`, `Teleport` |
| `VideoLoaders/` | 2 | VQA and WSA video decoders |
| `AudioLoaders/` | 2 | AUD audio format |
| `Widgets/` | 2 | Custom UI widgets |
| `Installer/` | 1 | Content installer |

## Key Traits

| Subdirectory | Key Classes |
|-------------|-------------|
| `Attack/` (4) | `AttackLeap`, `AttackPopupTurreted`, `AttackTDGunboat`, `AttackTesla` |
| `Render/` (16) | Voxel rendering, cargo sprites, building bibs, turret rotations |
| `World/` (14) | JumpJet locomotion, resource/vein rendering, chronovortex |
| `SupportPowers/` (6) | `Chronosphere`, `IonCannon`, `GPS`, `Airstrike` |
| `Infiltration/` (8) | Spy infiltration with various effects (steal cash, tech, reset timers) |
| *(root)* (18) | `Disguise`, `Chronoshift`, `Cloneable`, `EnergyWall`, `TDGunboat` |
| `PaletteEffects/` (2) | Palette-based visual effects |
| `Conditions/` (1) | C&C condition definitions |

## Classic Sprite Facings (UseClassicFacings)

TD and RA use a **non-linear** mapping between sprite frame indices and unit facing angles. This is critical for generating vehicle sprites.

**Key file:** `Util.cs` — `SpriteRanges[]` and `SpriteFacings[]` arrays, `ClassicIndexFacing()` method.

With `UseClassicFacings: True` and `Facings: 32`, frames are NOT evenly distributed. Diagonal directions (NW, SW, SE, NE) use frames 3, 13, 19, 29 — not 4, 12, 20, 28. The SHP direction order is counter-clockwise: N, NW, W, SW, S, SE, E, NE.

When building a 32-frame SHP from 8 source images (indexed 0=E, 1=SE, 2=S, 3=SW, 4=W, 5=NW, 6=N, 7=NE):
```
frame_map = [6,6, 5,5,5,5, 4,4,4,4,4, 3,3,3,3, 2,2,2, 1,1,1,1, 0,0,0,0,0, 7,7,7,7, 6]
```

The OpenRA WAngle system: 0=N, counter-clockwise (128=NW, 256=W, 384=SW, 512=S, 640=SE, 768=E, 896=NE).

## Dependencies
OpenRA.Game, OpenRA.Mods.Common (no external NuGet packages)
