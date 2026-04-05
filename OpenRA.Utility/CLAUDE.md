# OpenRA.Utility — CLI Tool Suite

Command-line utility for mod development, documentation, and asset management.

## Entry Point
`Program.cs` — reflection-based `IUtilityCommand` discovery and dispatch. Loads mod, finds commands across all assemblies, matches by name.

## Usage
```bash
./utility.sh <modid> <command> [args]
./utility.sh all --docs                  # Generate trait documentation
./utility.sh all --lua-docs              # Lua API docs
./utility.sh all --check-yaml            # Validate YAML
./utility.sh all --check-explicit-interfaces  # Code style
./utility.sh all --man-page              # Unix man page
```

## Command Sources
Commands implement `IUtilityCommand` and are discovered from:
- `OpenRA.Game/UtilityCommands/`
- `OpenRA.Mods.Common/UtilityCommands/`
- `OpenRA.Mods.Cnc/UtilityCommands/`
- `OpenRA.Mods.D2k/UtilityCommands/`

## Dependencies
OpenRA.Game
