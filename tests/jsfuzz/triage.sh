#!/bin/sh
# triage.sh DIR [SHARDS] [SECONDS]: reduce what a run found, several at once.
here=$(dirname "$0"); n=${2:-3}; i=0
while [ $i -lt "$n" ]; do
  SHARD=$i SHARDS=$n timeout "${3:-55}" node --experimental-shadow-realm --no-warnings "$here/browser.mjs" triage "$1" &
  i=$((i+1))
done
wait
