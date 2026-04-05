# OpenRA.Launcher — Cross-Platform Game Launcher

Minimal launcher wrapping `Game.InitializeAndRun()` with exception handling.

## Entry Point
`Program.cs` — STA thread, catches `AppDomain.UnhandledException`, routes to `ExceptionHandler.HandleFatalError()`. Debug mode (`--just-die`) propagates exceptions directly.

## Dependencies
OpenRA.Game
