# Test Map Template

Copy and adapt these files into `Support/maps/{mod}/{DEV_VERSION}/{test-name}/`.

The `{DEV_VERSION}` directory name must include the curly braces — it matches the mod's `Version: {DEV_VERSION}` string literally.

## Required Files

### map.yaml

```yaml
MapFormat: 12

RequiresMod: ra

Title: My Test Map

Author: Claude

Tileset: TEMPERAT

MapSize: 112,54

Bounds: 2,2,108,50

Visibility: Lobby

Categories: Conquest

Players:
	PlayerReference@Neutral:
		Name: Neutral
		OwnsWorld: True
		NonCombatant: True
		Faction: allies
	PlayerReference@Multi0:
		Name: Multi0
		Playable: True
		Required: True
		Faction: allies
		Color: C88C20
	PlayerReference@Enemy:
		Name: Enemy
		Playable: False
		Faction: soviet
		Color: E81717
		Enemies: Multi0

Actors:
	Actor0: mpspawn
		Owner: Neutral
		Location: 20,20
	Actor1: fact
		Owner: Multi0
		Location: 15,25
	Actor2: tent
		Owner: Enemy
		Location: 35,20
	Actor3: e1
		Owner: Enemy
		Location: 32,20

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

Key rule overrides:
- `-SpawnStartingUnits:` — don't spawn default MCV
- `-CrateSpawner:` — no random crates
- `-MapStartingLocations:` — don't enforce spawn points
- `Shroud` settings — reveal the full map and disable fog of war

**Preventing instant game-over:** ConquestVictoryConditions checks for actors with `MustBeDestroyed` (buildings like `fact`, `tent`). If a player has none, they immediately lose and the objectives screen blocks the view. Fix: give **both** players a building in the `Actors` section, and add idle enemy units for engagement. This keeps the game running normally.

### test.lua

```lua
WorldLoaded = function()
	player = Player.GetPlayer("Multi0")

	-- Spawn player units (buildings are pre-placed in map.yaml Actors section)
	Actor.Create("e1", true, {
		Owner = player,
		Location = CPos.New(20, 20)
	})

	-- Center camera
	Camera.Position = WPos.New(20 * 1024, 20 * 1024, 0)

	Media.DisplayMessage("Test loaded")
end

Tick = function()
end
```

### map.bin

Binary terrain data. Copy from an existing test map or generate via Python.

### map.png

A 1x1 pixel PNG placeholder for the map preview.

## Mod Setup Checklist

For custom mods (not base ra/cnc/d2k), ensure:

1. **MapFolders** in `mod.yaml` includes your mod's test map path:
   ```yaml
   MapFolders:
       ra|maps: System
       ~^SupportDir|maps/ra/{DEV_VERSION}: User
       ~^SupportDir|maps/your-mod/{DEV_VERSION}: User
   ```

2. **Content symlink** if your mod reuses base game assets:
   ```bash
   mkdir -p Support/Content
   ln -sf ~/Library/Application\ Support/OpenRA/Content/ra Support/Content/ra
   ```
   The local `Support/` directory overrides the global support dir when it exists
   (see `Platform.cs:199`). Without this symlink, the content installer screen
   blocks map loading.

3. **ContentPackages** in `mod.yaml` includes your mod's asset directories:
   ```yaml
   ContentPackages:
       ...
       your-mod|bits
   ```
