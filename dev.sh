#!/bin/zsh
# Punto on PICO, dev loop: emulator up, the app's coder port forwarded, the coder server running (Claude subscription).
#   ./dev.sh          start everything and install the latest APK
#   ./dev.sh --build  build the JS bundle and the APK first
set -e
source "$HOME/SpaceProgram/env.sh"
HERE="${0:A:h}"
if [[ "$1" == "--build" ]]; then
  (cd "$HERE/js" && npm run build)
  (cd "$HERE/android" && ./gradlew assembleDebug -q)
fi
pico-cli emulator status 2>/dev/null | grep -q SpaceProgram_Smoke || pico-cli emulator start --avd SpaceProgram_Smoke --yes
adbe reverse tcp:8797 tcp:8797
adbe install -r "$HERE/android/app/build/outputs/apk/debug/app-debug.apk" | tail -1
adbe shell am start -n top.profy.punto/.platform.LaunchActivity >/dev/null
lsof -nP -iTCP:8797 -sTCP:LISTEN >/dev/null || { echo "coder server → $HERE/logs/coder-server.log"; mkdir -p "$HERE/logs"; cd "$HERE/js" && exec node tools/server.mjs | tee -a "$HERE/logs/coder-server.log"; }
echo "coder server already running on :8797"
