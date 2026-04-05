# OpenRA.WindowsLauncher — Windows-Specific Launcher

Two-stage process launcher with native SDL error dialogs and P/Invoke window management.

## Architecture
1. Outer process spawns game, monitors exit code
2. Inner process runs `Game.InitializeAndRun()`
3. On crash: SDL message box with Quit / View FAQ / View Logs buttons

## Key APIs
- `SetForegroundWindow` / `AllowSetForegroundWindow` (P/Invoke)
- SDL2 message boxes for error dialogs
- Assembly attributes for mod branding (`ModID`, `DisplayName`, `FaqUrl`)

## Build Properties
`-p:ModID=cnc -p:DisplayName="Tiberian Dawn" -p:FaqUrl=...`

## Dependencies
OpenRA.Game, OpenRA-SDL2-CS
