#!/bin/bash
# usage: rec.sh start|end <scenario> [PASS|FAIL]
line="$(date -u +%Y-%m-%dT%H:%M:%SZ) $1 $2${3:+ $3}"
echo "$line" >> /c/hk/rec/runs.txt
echo "$line"
