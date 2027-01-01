#!/bin/sh
# regress.sh BROWSER [JSPROBE]
#
# Every recorded case of tests/jsfuzz/cases with the tier off, at defaults, with
# exit=0 and with heat=1 exit=0. Each answer has to be the one with the tier off,
# and where cases/answers.json has an answer of node or Chrome, that one. A trap,
# a signal or a timeout fails. JSPROBE (blood build jsprobe.main) adds
# cases/direct, where functions pass directly between realms.
#
# EXTRA="poison=1 heat=1 exit=0" adds a setting, several with ; between them.
#
# What is known to fail is in cases/known.txt, with the reason. It isn't counted,
# unless it fails in another way than the list says. Exit 0: nothing else failed.
exec node --no-warnings "$(dirname "$0")/regress.mjs" "$@"
