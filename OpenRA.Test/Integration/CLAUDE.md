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

# Stop
./OpenRA.Test/Integration/scripts/kill.sh
```

## Typical Test Flow

```bash
make CONFIGURATION=Debug
./OpenRA.Test/Integration/scripts/launch.sh ra Launch.Map=<map>
sleep 10
SHOT=$(./OpenRA.Test/Integration/scripts/screenshot.sh)
# Read tool on $SHOT to view
./OpenRA.Test/Integration/scripts/kill.sh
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
| `kill.sh` | Stop the game process |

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
| `map.bin` | Binary terrain data (generate via Python — see existing test maps) |
| `map.png` | 1x1 px preview placeholder |
| `test.lua` | Lua test script |

Rule overrides in `map.yaml` modify game behavior **without touching mod files**:
```yaml
Rules:
    World:
        LuaScript:
            Scripts: test.lua
        -SpawnStartingUnits:
        -CrateSpawner:
        -MapStartingLocations:
    TMPL:
        NukePower:
            ChargeInterval: 75
            Prerequisites:
```

Superweapon test maps need enough power plants to avoid low-power pauses, and `Prerequisites:` (empty) to bypass lobby tech-level options.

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
│   ├── launch.sh
│   ├── command.sh
│   ├── screenshot.sh
│   └── kill.sh
└── maps/              # Template/reference maps (committed)
```

Test map instances go in `Support/maps/{mod}/{DEV_VERSION}/` (gitignored).

## Output Locations (all gitignored via Support/)
- Screenshots: `Support/Screenshots/{mod}/{DEV_VERSION}/`
- Game logs: `Support/Logs/`
- Test maps: `Support/maps/{mod}/{DEV_VERSION}/`
