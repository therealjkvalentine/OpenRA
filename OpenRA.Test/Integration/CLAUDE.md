# Integration Testing

Visual and behavioral testing of the running game engine. Requires a Debug build (`make CONFIGURATION=Debug`) — the sentinel watchers are `#if DEBUG` gated in `Game.cs`.

Default mod is Red Alert (`ra`).

## Quick Reference

```bash
make CONFIGURATION=Debug

# Launch (defaults to ra, hidden + muted, edge scroll disabled)
./OpenRA.Test/Integration/scripts/launch.sh
./OpenRA.Test/Integration/scripts/launch.sh ra Launch.Map=<map-filename>

# Send commands (requires active World — use Launch.Map to skip menus)
./OpenRA.Test/Integration/scripts/command.sh "/all" "/combat-geometry"

# Screenshot (prints path to PNG — use Read tool to view)
./OpenRA.Test/Integration/scripts/screenshot.sh

# Interactive user testing (visible window, sound on, blocks until closed)
./OpenRA.Test/Integration/scripts/play.sh ra-jv Launch.Map=expo-test

# Stop
./OpenRA.Test/Integration/scripts/kill.sh
```

## Typical Test Flow

```bash
make CONFIGURATION=Debug

# 1. Automated: launch hidden, screenshot, verify, kill
./OpenRA.Test/Integration/scripts/launch.sh ra Launch.Map=<map> Graphics.ViewportDistance=Close
sleep 10
./OpenRA.Test/Integration/scripts/command.sh "/all" "/actor-tags"
sleep 3
SHOT=$(./OpenRA.Test/Integration/scripts/screenshot.sh)
# Read tool on $SHOT to view
./OpenRA.Test/Integration/scripts/kill.sh

# 2. Interactive: let the user click around and verify visually
./OpenRA.Test/Integration/scripts/play.sh ra Launch.Map=<map>
```

## How It Works

Two `#if DEBUG` sentinel file watchers in `Game.cs`:

1. **Screenshot** (RenderTick): `Support/.take-screenshot` → deletes file, saves PNG to `Support/Screenshots/{mod}/{version}/`.
2. **Command** (LogicTick): `Support/.run-command` → reads each line as a `Order.Chat()`, deletes file. Processed by ChatCommands trait like typing in chat.

On macOS, the launch script hides the game window via `osascript`. Hidden windows suspend their render/logic loops, so the screenshot and command scripts briefly unhide the window (~1-2s), perform the action, then re-hide it.

## Scripts

| Script | Purpose |
|--------|---------|
| `launch.sh [mod] [args...]` | Start game hidden, muted, no edge scroll. Extra args forwarded (e.g. `Launch.Map=<id>`) |
| `command.sh <cmd> [cmd...]` | Send chat commands (e.g. `"/all"`, `"/give-cash 50000"`) |
| `screenshot.sh [mod]` | Trigger screenshot, print path to saved PNG |
| `play.sh [mod] [args...]` | Start game **visible with sound** for interactive user testing. Blocks until closed. |
| `kill.sh` | Stop the game process |

## Graphics CLI Overrides

Append to launch.sh or play.sh as extra args:

| Arg | Values | Effect |
|-----|--------|--------|
| `Graphics.ViewportDistance=Close` | `Native`, `Close`, `Medium`, `Far` | Camera zoom level. `Close` = zoomed in (best for sprite screenshots). Default: `Medium` |
| `Graphics.WindowedSize=W,H` | e.g. `1280,800` | Window dimensions |
| `Graphics.UIScale=N` | e.g. `1.0`, `1.5` | UI element scaling |
| `Graphics.Mode=X` | `Windowed`, `Fullscreen`, `PseudoFullscreen` | Display mode |

Example — close-up screenshot of a test map:
```bash
./OpenRA.Test/Integration/scripts/launch.sh ra-jv Launch.Map=expo-test Graphics.ViewportDistance=Close
```

## In-Game Debug Commands

Chat commands (prefix `/`). Dev cheats auto-enabled in single player.

| Command | Effect |
|---------|--------|
| `/all` | Enable all cheats + 20000 cash |
| `/combat-geometry` | Show hit shapes, damage numbers, muzzle offsets |
| `/actor-tags` | Show actor type/ID + current activity above units |
| `/render-geometry` | Show sprite bounds |
| `/terrain-geometry` | Show terrain cells with heights |
| `/path-debug` | Show pathfinding search visualization |
| `/visibility` | Toggle fog of war |
| `/instant-build` | Instant construction |
| `/build-anywhere` | Ignore placement rules |
| `/enable-tech` | Unlock all tech trees |
| `/unlimited-power` | Infinite power |
| `/fast-charge` | Instant superweapons |
| `/give-cash [n]` | Give cash (default 20000) |
| `/kill [dmgtype]` | Kill selected actors |
| `/dispose` | Remove selected actors |
| `/levelup [n]` | Level up selected actors |

## Test Maps

Test maps live in `Support/maps/{mod}/{DEV_VERSION}/` (gitignored). Each is a directory with:

| File | Purpose |
|------|---------|
| `map.yaml` | Metadata, players, actor placement, rule overrides |
| `map.bin` | Binary terrain data (copy from existing map or generate) |
| `map.png` | 1x1 px preview placeholder |
| `test.lua` | Lua test script |

See `maps/TEMPLATE.md` for a complete copy-paste template with all required rule overrides.

### Critical Rule Overrides for Test Maps

```yaml
Rules:
    World:
        LuaScript:
            Scripts: test.lua
        -SpawnStartingUnits:
        -CrateSpawner:
        -MapStartingLocations:
    Player:
        Shroud:
            ExploredMapCheckboxEnabled: true
            ExploredMapCheckboxLocked: true
            FogCheckboxEnabled: false
            FogCheckboxLocked: true
```

- `Shroud` settings — reveal the full map and disable fog of war so all spawned units are visible.
- `-SpawnStartingUnits:` / `-CrateSpawner:` / `-MapStartingLocations:` — disable default game mechanics that interfere with test scenarios.

**Preventing instant game-over:** ConquestVictoryConditions checks for actors with the `MustBeDestroyed` trait (buildings). If a player has no such actors, they immediately lose and the objectives/pause menu covers the view. Fix: add an `Enemy` PlayerReference to `map.yaml` and give **both** players a building in the `Actors` section (e.g. `fact` for player, `tent` for enemy). Also place idle enemy units for engagement. This keeps the game running normally — the user can select units, move them to fight, etc.

Superweapon test maps also need enough power plants to avoid low-power pauses, and `Prerequisites:` (empty) to bypass lobby tech-level options.

## Custom Mod Setup

When testing a **custom mod** (not base ra/cnc/d2k), three things must be configured:

### 1. Content Symlink

The local `Support/` directory overrides the global support dir (`~/Library/Application Support/OpenRA/`) when it exists (see `Platform.cs:199`). If your mod reuses base game assets, symlink them:

```bash
mkdir -p Support/Content
ln -sf ~/Library/Application\ Support/OpenRA/Content/ra Support/Content/ra
# For C&C:
ln -sf ~/Library/Application\ Support/OpenRA/Content/cnc Support/Content/cnc
```

Without this, the content installer screen appears and blocks map loading.

### 2. MapFolders in mod.yaml

Your mod must declare where to find test maps:

```yaml
MapFolders:
    ra|maps: System
    ~^SupportDir|maps/ra/{DEV_VERSION}: User
    ~^SupportDir|maps/your-mod/{DEV_VERSION}: User   # <-- add this
```

The `{DEV_VERSION}` is the literal directory name (with curly braces) matching `Version: {DEV_VERSION}`.

### 3. ContentPackages in mod.yaml

Custom asset directories must be listed after base content packages so they can override:

```yaml
ContentPackages:
    ...
    ra|bits
    ra|bits/desert
    your-mod|bits    # <-- loaded last to override base assets
```

## Lua Test APIs

- **Spawn**: `Actor.Create("e1", true, {Owner=p, Location=CPos.New(x,y)})`
- **Health**: `actor.Health`, `actor.MaxHealth`, `actor.IsDead`, `actor.Kill()`
- **Orders**: `actor.Move(cell)`, `actor.Attack(target)`, `actor.Hunt()`, `actor.Stop()`
- **Events**: `Trigger.OnDamaged(actor, fn)`, `Trigger.OnKilled(actor, fn)`, `Trigger.AfterDelay(ticks, fn)`
- **Queries**: `Map.ActorsInCircle(pos, range)`, `player.GetActors()`, `player.GetActorsByType("tank")`
- **Camera**: `Camera.Position = WPos.New(x,y,z)`
- **Debug output**: `Media.DisplayMessage("text")` — visible in screenshots
- **Economy**: `player.Cash` (get/set)
- **Superweapons**: `building.ActivateNukePower(CPos.New(x,y))`
- 25 ticks = 1 second. Use `DateTime.Seconds(n)` in Lua.

## Directory Layout

```
Integration/
├── CLAUDE.md
├── scripts/
│   ├── launch.sh        # Headless automated testing
│   ├── play.sh          # Interactive user testing
│   ├── command.sh
│   ├── screenshot.sh
│   └── kill.sh
└── maps/
    └── TEMPLATE.md      # Copy-paste map template with all required overrides
```

Test map instances go in `Support/maps/{mod}/{DEV_VERSION}/` (gitignored).

## Output Locations (all gitignored via Support/)
- Screenshots: `Support/Screenshots/{mod}/{DEV_VERSION}/`
- Game logs: `Support/Logs/`
- Test maps: `Support/maps/{mod}/{DEV_VERSION}/`
