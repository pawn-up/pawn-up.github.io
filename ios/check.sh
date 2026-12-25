#!/bin/sh
# Startet die App im iPhone-Simulator, prüft sie von innen (check.js) und macht Bildschirmfotos nach ios/build/check.
set -e
cd "$(dirname "$0")"; ID=de.pawnup.app; OUT=build/check; rm -rf $OUT; mkdir -p $OUT
DEV=$(xcrun simctl list devices available -j | python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([x['udid'] for k in sorted(d) if 'iOS' in k for x in d[k] if x['name'].startswith('iPhone')][-1])")
xcrun simctl bootstatus "$DEV" -b >/dev/null; xcrun simctl ui "$DEV" appearance dark; xcrun simctl install "$DEV" build/simulator/PawnUp.app
FILE=$(xcrun simctl get_app_container "$DEV" $ID data)/Documents/check.txt
for run in 1 2; do
  rm -f "$FILE"; SIMCTL_CHILD_PAWNUP_CHECK="$(cat check.js)" xcrun simctl launch "$DEV" $ID
  if [ $run = 1 ]; then sleep 1.5; xcrun simctl io "$DEV" screenshot $OUT/start.png; fi
  for i in $(seq 90); do [ -f "$FILE" ] && break; sleep 1; done
  xcrun simctl io "$DEV" screenshot $OUT/run$run.png; cat "$FILE" | tee -a $OUT/check.txt; echo; xcrun simctl terminate "$DEV" $ID; sleep 1
done
! grep -q FAIL $OUT/check.txt
