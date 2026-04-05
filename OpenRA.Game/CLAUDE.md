# OpenRA.Game — Core Engine

The foundation library. Defines the actor/trait architecture, rendering pipeline, networking, map system, and all core abstractions.

## Namespace: `OpenRA`

## Key Entry Points
- `Game.cs` — static singleton orchestrating the game loop, renderer, sound, connections
- `World.cs` — game world instance: actor collection, effects, players, RNG
- `Actor.cs` — entity with trait composition, activity queue, condition tokens

## Directory Map

| Directory | Purpose |
|-----------|---------|
| `Activities/` | Base `Activity` state machine (Queued→Active→Canceling→Done), `CallFunc` |
| `Effects/` | `IEffect` interface for world-space visuals: `DelayedAction`, `DelayedImpact` |
| `FileFormats/` | `ReplayMetadata`, `CRC32`, `Png` |
| `FileSystem/` | Virtual FS: `FileSystem` (mount packages), `IPackage`, `Folder`, `ZipFile` |
| `GameRules/` | `ActorInfo` (trait templates), `Ruleset`, `WeaponInfo`, `SoundInfo`, `MusicInfo` |
| `Graphics/` | Rendering: `Renderer`, `WorldRenderer`, `Viewport`, sprites, palettes, animations, models, video, fonts, cursors |
| `Input/` | `InputHandler`, `Hotkey`, `Keycode` enum |
| `Map/` | `Map`, `MapPreview`, `MapCache`, `CellLayer<T>`, `MapGrid`, `TerrainInfo` |
| `Network/` | `OrderManager`, `Order`, `Connection`, `Session`, `ReplayRecorder`, `GameSave`, `GeoIP` |
| `Orders/` | `IOrderGenerator` — cursor→order pipeline interface |
| `Primitives/` | Data structures: `Cache`, `TypeDictionary`, `SpatiallyPartitioned`, `Color`, `int2`/`float2`/`float3`, `PriorityQueue` |
| `Scripting/` | Lua integration: `ScriptContext`, type marshaling, actor/player bindings |
| `Server/` | Server-side: `Server`, connections, `OrderBuffer`, vote kick, player messages |
| `Sound/` | `Sound` manager, `SoundDevice` abstraction |
| `Support/` | `Log`, `MersenneTwister` (deterministic RNG), `PerfTimer`, `AssemblyLoader`, CLI parsing |
| `Traits/` | `TraitsInterfaces.cs` (150+ interfaces), `World/` traits (factions, screen map), `Player/` traits (shroud, frozen actors) |
| `Widgets/` | `Widget` base, `WidgetLoader` (YAML→widgets), `ChromeMetrics` |

## Core Root Files

| File | Purpose |
|------|---------|
| `MiniYaml.cs` | YAML parser with includes, inheritance, comments |
| `FieldLoader.cs` | Reflection-based YAML→C# deserialization (40+ type parsers) |
| `FieldSaver.cs` | C#→YAML serialization |
| `Manifest.cs` | Mod definition: file lists, loaders, metadata |
| `ModData.cs` | Runtime mod instance: ObjectCreator, MapCache, Ruleset |
| `Settings.cs` | Persistent config: ServerSettings, GraphicsSettings, SoundSettings, etc. |
| `Sync.cs` | Deterministic state hashing for desync detection |
| `ObjectCreator.cs` | Reflection-based type instantiation with assembly loading |
| `Exts.cs` | Extension methods (geometry, formatting, collections) |
| `TraitDictionary.cs` | O(log N) trait lookups by interface across all actors |
| `Platform.cs` | OS detection, support directory paths |
| `GameInformation.cs` | Replay metadata (players, map, duration) |

## Coordinate Types (root level)
- `CPos.cs` — cell position (packed 32-bit: 12-bit X/Y, 8-bit layer)
- `WPos.cs` — world position (32-bit X, Y, Z at 1/1024 cell resolution)
- `WVec.cs` / `CVec.cs` — displacement vectors
- `WDist.cs` — world distance
- `WAngle.cs` — rotation (1024 = 360°)
- `WRot.cs` — 3D rotation (pitch, yaw, roll)
- `MPos.cs` / `PPos.cs` — map/projected positions for isometric grids

## Key Interfaces (TraitsInterfaces.cs)
- `ITick` — per-frame logic
- `IRender` — visual output (returns `IRenderable` list)
- `IIssueOrder` / `IResolveOrder` — order generation and execution
- `IHealth` — damage system (HP, MaxHP, InflictDamage)
- `ISync` — deterministic state for sync checks
- `IEffect` — temporary world effects
- `IOrderGenerator` — UI command pipeline

## Dependencies
Microsoft.Extensions.DependencyModel, Linguini.Bundle (i18n), OpenRA-Eluant (Lua), Mono.NAT (UPnP), SharpZipLib, System.Threading.Channels
