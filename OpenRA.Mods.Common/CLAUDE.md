# OpenRA.Mods.Common — Shared Mod Framework

The largest project (~1078 C# files). Provides all common gameplay mechanics, UI, rendering, AI, pathfinding, and tooling shared across game mods.

## Namespace: `OpenRA.Mods.Common`

## Directory Map

### Traits/ (~500 files — the core subsystem)
Every trait follows: `[Name]Info : TraitInfo` (YAML config) + `[Name] : ITrait` (runtime).

| Subdirectory | Files | Key Classes |
|-------------|-------|-------------|
| *(root)* | ~138 | `Mobile`, `Armament`, `Armor`, `Health`, `Building`, `Turreted`, `Cargo`, `Cloak`, `Harvester`, `Sellable` |
| `Render/` | ~83 | `RenderSprites`, `WithSpriteBody`, `WithAttackAnimation`, `SelectionDecorations`, `ProductionBar` |
| `Buildings/` | ~35 | `Building`, `BaseProvider`, `Bridge`, `Gate`, `Exit`, `LineBuild`, `Sellable` |
| `Player/` | ~28 | `PlayerResources`, `ProductionQueue`, `ClassicProductionQueue`, `TechTree`, `MissionObjectives`, `DeveloperMode` |
| `World/` | ~62 | `PathFinder`, `Locomotor`, `ActorMap`, `ResourceLayer`, `ShroudRenderer`, `TerrainRenderer`, `CrateSpawner` |
| `Conditions/` | ~34 | `ConditionalTrait<T>`, `GrantCondition`, `GrantConditionOnAttack/DamageState/Movement/PowerState` |
| `Multipliers/` | ~20 | `FirepowerMultiplier`, `SpeedMultiplier`, `DamageMultiplier`, `RangeMultiplier`, `ProductionCostMultiplier` |
| `Attack/` | 7 | `AttackBase`, `AttackOmni`, `AttackTurreted`, `AttackFrontal` |
| `BotModules/` | ~11 | `BaseBuilderBotModule`, `SquadManagerBotModule`, `HarvesterBotModule`, `UnitBuilderBotModule` |
| `SupportPowers/` | ~10 | `SupportPower`, `NukePower`, `GrantExternalConditionPower` |
| `Crates/` | ~13 | `Crate`, `GiveCashCrateAction`, `GiveUnitCrateAction`, `RevealMapCrateAction` |
| `Palettes/` | ~17 | `IndexedPalette`, `PaletteFromFile`, `PlayerColorPalette`, `FixedColorPalette` |
| `Sound/` | ~9 | `AnnounceOnSell`, `AnnounceOnDeath`, notification traits |
| `Air/` | ~4 | `Aircraft`, `AttackAircraft`, `FallsToEarth` |
| `PaletteEffects/` | ~5 | `DesaturateCheat`, `ColorBlindColorShift` |
| `Radar/` | ~3 | `RevealsShroud`, `CreatesShroud` |

### Activities/ (49 files)
Unit behavior sequences executed during orders.

| Subdirectory | Key Classes |
|-------------|-------------|
| `Move/` (22) | `Move`, `MoveAdjacentTo`, `DeployToLocation`, `EnterTransport`, `FollowUnit` |
| `Air/` (10) | `FlyAttack`, `Land`, `TakeOff`, `FlyIdle`, `ReturnToBase` |
| *(root)* | `Wait`, `Sell`, `Repair`, `Die`, `Transform`, `Drag`, `Turn` |

### Other Directories

| Directory | Files | Purpose |
|-----------|-------|---------|
| `Widgets/` | ~188 | UI framework: `ButtonWidget`, `LabelWidget`, `TextFieldWidget`, `MapPreviewWidget`, `DropDownButtonWidget` + `Logic/` (126 controller files) |
| `Scripting/` | ~55 | Lua API: `Global/` (ActorGlobal, TriggerGlobal, MapGlobal, CameraGlobal, ReinforcementsGlobal) + script triggers |
| `Pathfinder/` | 10 | A* with hierarchical optimization: `HierarchicalPathFinder`, `PathSearch`, `GridPathGraph` |
| `Projectiles/` | 8 | `Bullet`, `Missile`, `InstantHit`, `LaserZap`, `GravityBomb`, `AreaBeam`, `Railgun`, `NukeLaunch` |
| `Warheads/` | 15 | `DamageWarhead`, `SpreadDamageWarhead`, `ChangeOwnerWarhead`, `CreateEffectWarhead`, `LeaveSmudgeWarhead` |
| `Orders/` | 11 | `UnitOrderGenerator`, `PlaceBuildingOrderGenerator`, `GuardOrderGenerator` |
| `Lint/` | 39 | Mod validation: `CheckActors`, `CheckSequences`, `CheckTraitPrerequisites`, `CheckPalettes`, `CheckFluentReferences` |
| `Graphics/` | 20 | `BeamRenderable`, `ContrailRenderable`, `DefaultSpriteSequence`, `RangeCircleAnnotationRenderable`, `ActorPreview` |
| `Effects/` | 11 | `SpriteEffect`, `FloatingText`, `Beacon`, `RallyPointIndicator`, `ContrailFader` |
| `Commands/` | 5 | Chat/debug: `DevCommands`, `DebugVisualizationCommands`, `HelpCommand` |
| `UpdateRules/` | ~35 | Auto-migration for YAML schema changes (organized by date: `20230225/`, `20231010/`, `20250330/`) |
| `MapGenerator/` | 13 | Procedural generation: `MapGeneratorSettings`, `Terraformer`, `Symmetry`, `NoiseUtils` |
| `FileFormats/` | 9 | `WavReader`, `IniFile`, `Blast`, `MSCabCompression`, `InstallShieldCABCompression` |
| `HitShapes/` | 5 | Collision: `Circle`, `Rectangle`, `Polygon`, `Capsule` |
| `SpriteLoaders/` | 5 | `PngSheetLoader`, `TgaLoader`, `DdsLoader`, `ShpTSLoader` |
| `AudioLoaders/` | 3 | `WavLoader`, `OggLoader`, `Mp3Loader` |
| `Terrain/` | 3 | `DefaultTerrain`, `DefaultTileCache` |
| `Installer/` | 16 | Content installation from source media: `SourceActions/` (copy, extract), `SourceResolvers/` |
| `EditorBrushes/` | 8 | Map editor drawing tools |
| `LoadScreens/` | 4 | Loading screen implementations |
| `UtilityCommands/` | 42 | CLI tools and doc generators |
| `ServerTraits/` | 4 | Server-side game rules and sync |
| `FileSystem/` | 4 | VFS extensions |

## Dependencies
OpenRA.Game, OpenRA-FuzzyLogicLibrary (bot AI), DiscordRichPresence, MP3Sharp, NVorbis, TagLibSharp, Pfim, rix0rrr.BeaconLib
