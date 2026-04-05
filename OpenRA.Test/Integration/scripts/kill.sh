#!/bin/bash
# Kill any running OpenRA test instance.
pkill -f "dotnet bin/OpenRA.dll" 2>/dev/null && echo "Killed" || echo "No instance running"
