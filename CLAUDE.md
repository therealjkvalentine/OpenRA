# OpenRA

Open-source RTS engine reimplementing classic Westwood games (C&C Tiberian Dawn, Red Alert, Dune 2000, Tiberian Sun). GPLv3. C# on .NET 8.

## macOS Setup (Apple Silicon)

### Prerequisites
```bash
/opt/homebrew/bin/brew install dotnet@8
```

### Environment (required for every shell session / build / run)
```bash
export DOTNET_ROOT="/opt/homebrew/opt/dotnet@8/libexec"
export PATH="$DOTNET_ROOT:$PATH"
```

### Build
```bash
make                              # Release build (default)
make CONFIGURATION=Debug          # Debug build with analyzers
make test                         # Validate YAML for all mods
make check                        # Code style + trait interface checks
make check-scripts                # Lua syntax validation
make tests                        # NUnit unit tests
dotnet test OpenRA.Test           # Run tests directly
```

Windows: `make.cmd all` or `.\make.ps1 all`

### Game Content (required before first run)
Content files (.mix archives) are NOT in the repo. Download from OpenRA mirrors into the gitignored `Support/` directory.

**C&C Tiberian Dawn:**
```bash
mkdir -p Support/Content/cnc
curl -L -o /tmp/cnc-packages.zip "https://openra.ppmsite.com/cnc-packages.zip"
unzip -o /tmp/cnc-packages.zip -d Support/Content/cnc/
rm /tmp/cnc-packages.zip
```

**Red Alert:**
```bash
mkdir -p Support/Content/ra/v2/expand Support/Content/ra/v2/cnc
curl -L -o /tmp/ra-quickinstall.zip "https://openra.ppmsite.com/ra-quickinstall.zip"
unzip -o /tmp/ra-quickinstall.zip -d /tmp/ra-extract
cp /tmp/ra-extract/*.mix Support/Content/ra/v2/
cp /tmp/ra-extract/cnc/* Support/Content/ra/v2/cnc/
cp /tmp/ra-extract/expand/* Support/Content/ra/v2/expand/
rm -rf /tmp/ra-quickinstall.zip /tmp/ra-extract
```

Mirror lists (if a mirror is down, fetch the list and pick another):
- C&C: `https://www.openra.net/packages/cnc-mirrors.txt`
- RA: `https://www.openra.net/packages/ra-quickinstall-mirrors.txt`
- D2k: `https://www.openra.net/packages/d2k-quickinstall-v3-mirrors.txt`

Download config per mod: `mods/*-content/installer/downloads.yaml`

The engine auto-detects `Support/` in the repo root as the local support dir (see `Platform.cs:199`). This directory is gitignored — never commit content files.

### Run
```bash
# Windowed mode (recommended for dev/testing — append Graphics args)
dotnet bin/OpenRA.dll Engine.EngineDir=".." Game.Mod=cnc Graphics.Mode=Windowed Graphics.WindowedSize=1280,800
dotnet bin/OpenRA.dll Engine.EngineDir=".." Game.Mod=ra  Graphics.Mode=Windowed Graphics.WindowedSize=1280,800

# Default (PseudoFullscreen)
dotnet bin/OpenRA.dll Engine.EngineDir=".." Game.Mod=cnc
dotnet bin/OpenRA.dll Engine.EngineDir=".." Game.Mod=ra
dotnet bin/OpenRA.dll Engine.EngineDir=".." Game.Mod=d2k
dotnet bin/OpenRA.dll Engine.EngineDir=".." Game.Mod=ts    # Experimental

./launch-dedicated.sh                                       # Multiplayer server
./utility.sh all --docs                                     # Generate documentation
```

**Graphics CLI overrides** (append any to dotnet command):
- `Graphics.Mode=Windowed|Fullscreen|PseudoFullscreen`
- `Graphics.WindowedSize=W,H` (e.g., `1280,800`)
- `Graphics.UIScale=1.0`

Logs written to `Support/Logs/`. Kill with `pkill -f "dotnet bin/OpenRA.dll"`.

**No headless rendering mode.** The engine requires an SDL2 window + OpenGL context for all rendering. For automated testing, run windowed and use external screenshot tools. The engine has a built-in `Game.TakeScreenshot()` (saves PNG to `Support/Screenshots/`) but it requires a running window.

### Dev Screenshot Workflow (background game + file-triggered capture)
A file-watcher in `Game.cs` RenderTick checks for `Support/.take-screenshot` sentinel file each frame.
```bash
# 1. Launch hidden + muted (macOS)
dotnet bin/OpenRA.dll Engine.EngineDir=".." Game.Mod=cnc \
  Graphics.Mode=Windowed Graphics.WindowedSize=1280,800 \
  Sound.MusicVolume=0 Sound.SoundVolume=0 &
sleep 4
osascript -e 'tell application "System Events" to set visible of process "dotnet" to false'

# 2. Take a screenshot (must briefly unhide — macOS suspends hidden render loops)
osascript -e 'tell application "System Events" to set visible of process "dotnet" to true'
touch Support/.take-screenshot
sleep 2
osascript -e 'tell application "System Events" to set visible of process "dotnet" to false'

# 3. Read the latest screenshot
ls -t Support/Screenshots/cnc/\{DEV_VERSION\}/*.png | head -1
# Then use Read tool on that path to view the PNG
```

### Debug & Dev Commands (in-game chat, auto-enabled in single player)
Prefix with `/` in chat. All cheats require DeveloperMode (auto-enabled in singleplayer).

| Command | Effect |
|---------|--------|
| `/all` | Toggle ALL cheats + give 20000 cash |
| `/visibility` | Toggle fog of war |
| `/give-cash [amt]` | Give cash (default 20000) |
| `/instant-build` | Instant construction |
| `/build-anywhere` | Ignore placement rules |
| `/enable-tech` | Unlock all tech trees |
| `/unlimited-power` | Infinite power |
| `/fast-charge` | Instant superweapons |
| `/kill [dmgtype]` | Kill selected actors |
| `/dispose` | Remove selected actors |
| `/levelup [n]` | Level up selected actors |
| `/combat-geometry` | Show hit shapes, fireports, muzzle offsets, damage numbers |
| `/actor-tags` | Show actor type/ID + current activity above actors |
| `/render-geometry` | Show sprite bounds |
| `/terrain-geometry` | Show terrain cells with heights |
| `/path-debug` | Show pathfinding search visualization |

### Auto-launching into a game
```bash
# Launch directly into a map (skips menus). Map identified by UID or filename.
dotnet bin/OpenRA.dll Engine.EngineDir=".." Game.Mod=cnc Launch.Map=<uid-or-filename>
```
See `Game.LoadMap()` in `Game.cs` — creates local server, sets gamespeed, marks ready.

### Lua Scripting (custom test maps)
Maps can include Lua scripts via `LuaScript` trait on the World actor. Key APIs:
- **Spawn**: `Actor.Create("e1", true, {Owner=player, Location=CPos.New(x,y)})`
- **Health**: `actor.Health`, `actor.MaxHealth`, `actor.IsDead`, `actor.Kill()`
- **Orders**: `actor.Move(cell)`, `actor.Attack(target)`, `actor.Hunt()`, `actor.Stop()`
- **Events**: `Trigger.OnDamaged(actor, fn)`, `Trigger.OnKilled(actor, fn)`, `Trigger.AfterDelay(ticks, fn)`
- **Queries**: `Map.ActorsInCircle(pos, range)`, `player.GetActors()`, `player.GetActorsByType("tank")`
- **Camera**: `Camera.Position = WPos.New(x,y,z)`
- **Debug**: `Media.DisplayMessage("text")`, `Media.Debug("text")`
- **Economy**: `player.Cash` (get/set)
- Sandbox: no file I/O, 50MB mem limit, 1M instructions/tick

## Solution Structure

| Project | Type | Purpose |
|---------|------|---------|
| `OpenRA.Game` | Library | Core engine: actors, traits, rendering, networking, maps, scripting |
| `OpenRA.Mods.Common` | Library | Shared mod framework: 1000+ files of traits, widgets, pathfinding, AI |
| `OpenRA.Mods.Cnc` | Library | C&C/TS-specific: file formats, infiltration, chronosphere, voxels |
| `OpenRA.Mods.D2k` | Library | Dune 2000-specific: sandworms, spice, buildable terrain |
| `OpenRA.Platforms.Default` | Library | Platform layer: SDL2 (window/input), OpenGL, OpenAL, FreeType |
| `OpenRA.Server` | Exe | Headless dedicated multiplayer server |
| `OpenRA.Utility` | Exe | CLI tools: docs generation, YAML validation, asset extraction |
| `OpenRA.Launcher` | Exe | Cross-platform game launcher |
| `OpenRA.WindowsLauncher` | WinExe | Windows launcher with native error dialogs |
| `OpenRA.Test` | Test | NUnit 4.3.2 unit tests |

## Architecture

### Trait System (core pattern)
Actors are composed of traits. Every trait has an Info class (YAML config) and a runtime class:
```csharp
public class HealthInfo : TraitInfo { ... }
public class Health : IHealth, ITick { ... }
```
Traits implement interfaces (`ITick`, `IRender`, `IResolveOrder`, etc.) to hook into engine systems. Queried via `actor.Trait<T>()` or `world.ActorsWithTrait<T>()`.

### Coordinate Systems
- `CPos` — cell position (grid tile). 12-bit X/Y, 8-bit layer
- `WPos` — world position (subpixel). 1/1024 cell resolution
- `WAngle` — rotation. 1024 = 360°
- `WDist` — world distance
- `MPos` / `PPos` — map/projected positions for isometric grids

### Key Systems
- **MiniYaml** — lightweight YAML dialect for all game data (rules, maps, UI, sequences)
- **FieldLoader** — reflection-based YAML→C# deserialization with 40+ type parsers
- **Activities** — state machine for actor behavior (Move→Turn→Attack)
- **Orders** — serializable commands synchronized across network
- **Scripting** — Lua integration via Eluant for campaigns/scenarios
- **Chrome** — YAML-defined UI widget system

### Data Flow
```
mod.yaml → Manifest → ModData → Ruleset (actors, weapons, terrain)
                                       ↓
YAML rules → FieldLoader → TraitInfo → Actor creation → Trait instances
                                       ↓
Player input → IOrderGenerator → Order → Network → IResolveOrder
```

## Code Style
- C# 12, .NET 8, tabs (4-col), LF line endings, 160 char max line width
- `var` preferred, block-scoped namespaces required
- StyleCop + Roslynator enforced in Debug builds
- No file-scoped namespaces, no top-level statements, no primary constructors

## Mod Data Layout (`mods/`)
Each mod (cnc, ra, d2k, ts) has: `rules/`, `sequences/`, `weapons/`, `chrome/`, `audio/`, `maps/`, `scripts/`, `tilesets/`, `fluent/`
Shared content in `mods/common/`. Content packages in `mods/*-content/`.

## CI/CD
- `.github/workflows/ci.yml` — Linux + Windows: style checks, YAML validation, unit tests
- `.github/workflows/packaging.yml` — Release builds: AppImage, .dmg, .exe installer
- `.github/workflows/documentation.yml` — Auto-generated API docs to wiki + docs site
