# OpenRA.Server — Dedicated Multiplayer Server

Headless console application running multiplayer game sessions.

## Entry Point
`Program.cs` — parses args, initializes mod/logging, runs server loop. Auto-shuts down when empty.

## Key Config (environment variables)
`Name`, `Mod`, `Map`, `ListenPort`, `AdvertiseOnline`, `Password`, `RequireAuthentication`, `EnableSingleplayer`, `EnableGeoIP`

## Launch
```bash
./launch-dedicated.sh                    # Default settings
Mod=d2k ListenPort=1234 ./launch-dedicated.sh
```

## Dependencies
OpenRA.Game (Server class, ModData, logging)
