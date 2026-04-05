#!/bin/bash
# Launch OpenRA for integration testing (hidden, muted, Debug build).
# Usage: ./launch.sh [mod] [extra args...]
#   mod defaults to "cnc"
# Requires: DOTNET_ROOT set, Debug build (make CONFIGURATION=Debug)

set -euo pipefail
REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$REPO_ROOT"

MOD="${1:-ra}"
shift 2>/dev/null || true

export DOTNET_ROOT="${DOTNET_ROOT:-/opt/homebrew/opt/dotnet@8/libexec}"
export PATH="$DOTNET_ROOT:$PATH"

# Kill any existing instance
pkill -f "dotnet bin/OpenRA.dll" 2>/dev/null || true
sleep 0.5

# Launch windowed, muted, in background
dotnet bin/OpenRA.dll Engine.EngineDir=".." \
  Game.Mod="$MOD" \
  Graphics.Mode=Windowed \
  Graphics.WindowedSize=1280,800 \
  Sound.MusicVolume=0 \
  Sound.SoundVolume=0 \
  Game.ViewportEdgeScroll=False \
  "$@" &

echo "Waiting for game to load..."
sleep 4

# Hide window on macOS
if [[ "$(uname)" == "Darwin" ]]; then
  osascript -e 'tell application "System Events" to set visible of process "dotnet" to false' 2>/dev/null || true
fi

echo "Game running (mod=$MOD, pid=$(pgrep -f 'dotnet bin/OpenRA.dll'))"
