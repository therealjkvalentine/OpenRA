#!/bin/bash
# Send chat commands to the running OpenRA instance via sentinel file.
# Usage: ./command.sh <command> [command2] [command3] ...
# Commands are chat strings, e.g.:
#   ./command.sh "/all"                          # Enable all cheats
#   ./command.sh "/visibility" "/combat-geometry" # Toggle multiple overlays
#   ./command.sh "/give-cash 50000"              # Give cash
#   ./command.sh "/instant-build" "/enable-tech"  # Multiple cheats
# Requires: Debug build, running game instance with an active World.

set -euo pipefail
REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$REPO_ROOT"

if [[ $# -eq 0 ]]; then
  echo "Usage: $0 <command> [command2] ..."
  echo "Example: $0 '/all' '/combat-geometry'"
  exit 1
fi

if ! pgrep -f "dotnet bin/OpenRA.dll" > /dev/null; then
  echo "ERROR: No running OpenRA instance found" >&2
  exit 1
fi

# Write commands to sentinel file (one per line)
printf '%s\n' "$@" > Support/.run-command

# Brief unhide on macOS so the logic tick processes the file
if [[ "$(uname)" == "Darwin" ]]; then
  osascript -e 'tell application "System Events" to set visible of process "dotnet" to true' 2>/dev/null || true
  sleep 1
  osascript -e 'tell application "System Events" to set visible of process "dotnet" to false' 2>/dev/null || true
fi

echo "Sent: $*"
