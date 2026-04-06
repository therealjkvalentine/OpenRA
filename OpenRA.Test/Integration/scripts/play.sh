#!/bin/bash
# Launch OpenRA for interactive user testing (visible, with sound).
# Usage: ./play.sh [mod] [extra args...]
#   mod defaults to "ra"
# Unlike launch.sh, the window stays visible and sound is enabled
# so the user can click around and interact with the game.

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

echo "Launching $MOD for interactive testing..."
echo "  Close the game window or run kill.sh to stop."

# Launch windowed, visible, with sound — user can interact
dotnet bin/OpenRA.dll Engine.EngineDir=".." \
  Game.Mod="$MOD" \
  Graphics.Mode=Windowed \
  Graphics.WindowedSize=1280,800 \
  "$@"
