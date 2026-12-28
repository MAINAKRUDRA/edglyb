#!/bin/sh
# Starts Blood Browser in a container.
#   no arguments          browser control on port 9222: CDP, WebDriver and WebDriver BiDi
#   api [OPTIONS]         the HTTP rendering API on port 9222
#   anything else         that command: screenshot, markdown, doctor, mcp ...
set -eu
case "${1:-cdp}" in
  cdp|api) mode=${1:-cdp}; [ $# -eq 0 ] || shift;;
  --version|-V) exec blood-browser "$@";;
  -*) mode=cdp;;
  *) exec blood-browser "$@";;
esac
if [ -n "${BLOOD_BROWSER_TOKEN_FILE:-}" ]; then BLOOD_BROWSER_TOKEN=$(cat "$BLOOD_BROWSER_TOKEN_FILE"); fi
if [ -z "${BLOOD_BROWSER_TOKEN:-}" ]; then
  # A port that others can reach needs a token. Make one up rather than refuse to start.
  # Keep it out of the log, which is often shipped to central logging: write it to a file
  # that only this user can read, and say how to get it.
  BLOOD_BROWSER_TOKEN=$(tr -d - < /proc/sys/kernel/random/uuid)
  token_file=${TMPDIR:-/tmp}/blood-browser-token
  if (umask 077 && printf '%s\n' "$BLOOD_BROWSER_TOKEN" > "$token_file") 2>/dev/null; then
    echo "No BLOOD_BROWSER_TOKEN given. Made one up and wrote it to $token_file." >&2
    echo "Read it with: docker exec CONTAINER cat $token_file" >&2
  else
    # A read-only root with no writable /tmp: the log is the only place left to say it.
    echo "No BLOOD_BROWSER_TOKEN given and $token_file can't be written. Token for this run: $BLOOD_BROWSER_TOKEN" >&2
  fi
  if [ "$mode" = cdp ]; then echo "Send it as Authorization: Bearer TOKEN, or connect to ws://127.0.0.1:9222/?token=TOKEN (with the port you published)" >&2; fi
fi
export BLOOD_BROWSER_TOKEN
if [ "$mode" = api ]; then exec blood-browser serve --host 0.0.0.0 --port 9222 "$@"; fi
exec blood-browser serve --cdp --webdriver --host=0.0.0.0 --port=9222 "$@"
