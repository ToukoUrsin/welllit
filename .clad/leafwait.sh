#!/bin/bash
# usage: leafwait.sh <scenarioId> [maxSeconds]
F="C:/Users/fusion/AppData/Local/Snap/Lens Studio/logs/LensStudioLog-2026-12-01-21-14-21-919-4ffaf.txt"
ID=$1; MAX=${2:-200}
START=$(grep -naE "RUNS: $ID " "$F" | tail -1 | cut -d: -f1)
[ -z "$START" ] && { echo "no RUNS line for $ID"; exit 1; }
n=0
while [ $n -lt $MAX ]; do
  R=$(tail -n +$START "$F" | grep -aE "(PASSED|FAILED): $ID" | tail -1)
  [ -n "$R" ] && break
  ping -n 3 127.0.0.1 >/dev/null; n=$((n+2))
done
tail -n +$START "$F" | grep -aE "DefaultLeafScenarioManager.*(PASSED|FAILED|RUNS)|WLTEST" | sed -E 's/.*(Logger.ts:[0-9]+\]|WellLitTestKit.ts:[0-9]+\]) //' | cut -c1-420
[ -z "$R" ] && echo "STILL RUNNING after ${MAX}s"
