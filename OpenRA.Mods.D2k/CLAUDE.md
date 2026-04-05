# OpenRA.Mods.D2k — Dune 2000 Mod

Dune 2000-specific gameplay and formats. 23 C# files extending Mods.Common.

## Namespace: `OpenRA.Mods.D2k`

## Directory Map

| Directory | Files | Purpose |
|-----------|-------|---------|
| `Traits/` | 13 | Dune-specific mechanics |
| `Projectiles/` | 1 | `SonicBlast` weapon |
| `Graphics/` | 2 | `D2kSpriteSequence`, `SonicRenderable` |
| `Activities/` | 1 | `SwallowActor` (sandworm eating) |
| `Warheads/` | 1 | D2k-specific weapon impact |
| `Widgets/` | 1 | Custom UI |
| `UtilityCommands/` | 2 | CLI tools |
| `PackageLoaders/` | 1 | D2k sound resource format (`.RS`) |
| `SpriteLoaders/` | 1 | R8 paletted sprite format |

## Key Traits
- `Sandworm` — terrain-based worm movement and swallowing
- `SpiceBloom` — spice field growth and harvesting
- `AttractWorms` — unit trait triggering sandworm attention
- `AttackSwallow` — sandworm attack mechanic
- `D2kBuildable` — buildable terrain layer (rock/sand)
- `D2kResourceRenderer` — spice field rendering
- `Traits/World/` — map generation, buildable terrain, sonic/resource rendering
- `Traits/Buildings/` — D2k building placement and previews

## Dependencies
OpenRA.Game, OpenRA.Mods.Common (no external NuGet packages)
