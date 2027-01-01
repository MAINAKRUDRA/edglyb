#!/bin/bash
# flow.sh APPDIR RUNS LABEL=BROWSER...: the reporter's flow (bench.mjs of scarabcoder/blood-browser-repo at 33db830, after
# `npm ci`), in G user instructions and cycles of the whole process tree. One warm-up run more than asked for. List a
# browser twice for an A/A control: instructions repeat to 0.1%, cycles to about 10%.
#   bench/js/regexp/flow.sh ~/reactapp 3 main=/tmp/main/bin/blood-browser new=/tmp/new/bin/blood-browser
app=$1 runs=$2; shift 2
dir=$(mktemp -d); list=()
for x in "$@"; do
  l=${x%%=*}
  printf '#!/bin/bash\nexec perf stat -x, -e instructions:u,cycles:u -o %s/%s.$$ -- %s "$@"\n' "$dir" "$l" "${x#*=}" > "$dir/$l.sh"
  chmod +x "$dir/$l.sh"; list+=(--browser "$l=$dir/$l.sh")
done
(cd "$app" && node bench.mjs "${list[@]}" --runs "$runs" 2>/dev/null)
for x in "$@"; do
  l=${x%%=*}; echo "$l: $(for f in "$dir/$l".[0-9]*; do awk -F, '/instructions/{i=$1/1e9} /cycles/{printf "%.2f/%.2f ", i, $1/1e9}' "$f"; done)"
done
