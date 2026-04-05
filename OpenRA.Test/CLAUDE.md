# OpenRA.Test — Unit Tests

NUnit 4.3.2 test suite for core engine and mods.

## Run
```bash
make tests           # Via Makefile
dotnet test          # Direct
```

## Test Organization

| Directory | Tests | Coverage |
|-----------|-------|----------|
| `OpenRA.Game/` | 18 files | ActionQueue, ActorInfo, Coordinates (CPos), FieldLoader/Saver, Fluent (i18n), MiniYaml parser, Orders, Platform, Png, PriorityQueue, SHA1, SpatiallyPartitioned, Streams, VariableExpression |
| `OpenRA.Mods.Common/` | 2 files | PerfGraphWidget, HitShapes |

## Dependencies
NUnit 4.3.2, Microsoft.NET.Test.Sdk, NUnit3TestAdapter, OpenRA.Game, OpenRA.Mods.Common
