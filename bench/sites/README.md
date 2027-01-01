# Page load of recorded sites

Measures loading public pages without the network: a page is recorded once with
Playwright's Chromium and then served to every browser out of that recording, so
all runs see the same bytes. The pages are in `sites.json`, chosen by kind.

Recordings are other people's pages. Keep them outside the repository.

```sh
# From the repository root with Node 22+. The load profiler needs Linux perf.
mkdir -p /tmp/pw
(cd /tmp/pw && npm init -y && npm i playwright && npx playwright install chromium-headless-shell)
export PLAYWRIGHT=/tmp/pw      # where the scripts find it
sudo sysctl kernel.perf_event_paranoid=1

node bench/sites/record.mjs --out /tmp/rec
node bench/sites/run.mjs --rec /tmp/rec --runs 5 --out /tmp/base.json \
  --browser main=/path/blood-browser --browser again=/path/blood-browser --browser chromium=chromium
```

`run.mjs` takes the browsers by turns, each run in a new process, after one
round that doesn't count. It prints medians: milliseconds to the load event and
to network idle; CPU time, instructions and cycles in user mode of the browser
with all its processes, from the navigation to network idle (`perf stat`); what
`Performance.getMetrics` says about script, layout and style; visible text and
elements; and the first error. Give one binary twice: wall-clock time differs by
10 percent and more between equal programs on a shared host, instructions by
less than one on most pages. Requests that aren't in the recording fail.

## Where the cycles go

```sh
blood build app.main --symbols -o /tmp/named      # release builds have no names
node bench/sites/run.mjs --rec /tmp/rec --browser main=/tmp/named --profile /tmp/prof
node bench/sites/split.mjs /tmp/prof/*.data
```

## Is everything still laid out where it was?

```sh
node bench/sites/geometry.mjs --rec /tmp/rec --before /path/old --after /path/new
```

compares every rectangle of every element and line of text, and all scroll and
client sizes, after loading and after each of 40 seeded edits. It loads the
document that the page's scripts had made, without those scripts and animations, so
that both builds lay out the same tree. Nothing may differ.

## What one small change costs

```sh
node bench/sites/edits.mjs --rec /tmp/rec --browser main=/path/old --browser new=/path/new --browser chromium=chromium
```

changes one element at a time in the same documents (both tools create missing
snapshots), reads the height of the page after each and prints the median
in microseconds, beside a layout of everything. Both tools replay resources from
the HAR at the snapshot's final document URL (`still.url`). They regenerate
older snapshots lacking this address with Playwright's Chromium.

Pages that animate make another number of frames each time before they are idle:
the instructions of one binary on cloudflare.com vary by a factor of two. Compare
runs with equal numbers of layouts, which `--out` has for each run.
