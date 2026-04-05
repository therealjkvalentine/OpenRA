#!/bin/bash
# Take a screenshot of the running OpenRA instance via sentinel file.
# Usage: ./screenshot.sh [mod]
#   mod defaults to "cnc" (used to find the output directory)
# Prints the path to the saved PNG on success.
# Requires: Debug build (sentinel watcher is #if DEBUG).

set -euo pipefail
REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$REPO_ROOT"

MOD="${1:-ra}"

if ! pgrep -f "dotnet bin/OpenRA.dll" > /dev/null; then
  echo "ERROR: No running OpenRA instance found" >&2
  exit 1
fi

# Find the screenshot output directory (version may vary)
SCREENSHOT_BASE="Support/Screenshots/$MOD"
mkdir -p "$SCREENSHOT_BASE"
BEFORE=$(find "$SCREENSHOT_BASE" -name "*.png" 2>/dev/null | wc -l | tr -d ' ')

# macOS: must unhide briefly so the render loop runs
if [[ "$(uname)" == "Darwin" ]]; then
  osascript -e 'tell application "System Events" to set visible of process "dotnet" to true' 2>/dev/null || true
fi

# Trigger screenshot
touch Support/.take-screenshot

# Wait for it to appear (up to 5 seconds)
for i in $(seq 1 50); do
  AFTER=$(find "$SCREENSHOT_BASE" -name "*.png" 2>/dev/null | wc -l | tr -d ' ')
  if [[ "$AFTER" -gt "$BEFORE" ]]; then
    break
  fi
  sleep 0.1
done

# Re-hide on macOS
if [[ "$(uname)" == "Darwin" ]]; then
  osascript -e 'tell application "System Events" to set visible of process "dotnet" to false' 2>/dev/null || true
fi

# Print the newest screenshot path
LATEST=$(find "$SCREENSHOT_BASE" -name "*.png" 2>/dev/null | sort | tail -1)
if [[ -n "$LATEST" ]]; then
  echo "$LATEST"
else
  echo "ERROR: Screenshot not captured" >&2
  exit 1
fi
