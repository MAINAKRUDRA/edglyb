#!/bin/sh
# accept.sh CANDIDATE BASE [MINUTES]: may CANDIDATE become the trunk?
#
#   interpreter  generated programs, CANDIDATE with the tier off against BASE with the tier off
#   tier         the same kind of programs, CANDIDATE at defaults against CANDIDATE with the tier off
#   collector    graphs of weak maps, WeakRefs, registries and DOM trees against a model of what has to live;
#                half with the tier off, half at defaults. What BASE collects has to be collected too
#   worlds       detached trees with the wrappers of two worlds, through playwright
#   depth        the 165 ways of calling in ways.mjs: how deep each goes before the RangeError, the first time,
#                warm and in a listener, tier off and at defaults. Less than BASE's by over 5% and 8 calls fails
#
# CANDIDATE and BASE are ordinary browser binaries; BASE is main or the last trunk. MINUTES (5) says how many
# programs, not how long: the same number gives the same programs, and 8 cores need about that time for them.
# Prints one line a group and the shortest program for each difference; exits 1 if one isn't in accept-known.txt.
#
# Needs node 22 or later, and tests/cdp installed (npm ci there, for playwright-core); WORLDS=0 does without the
# latter. Neither Chrome nor perf nor a testing build. SEED moves all programs, JOBS is the number of processes,
# ONLY=interpreter,depth runs some groups, OUT is where the programs that differed go, SECONDS (60) is the time for shortening;
# HASH=1 prints only a hash of the programs.
exec node --no-warnings "$(dirname "$0")/accept.mjs" "$@"
