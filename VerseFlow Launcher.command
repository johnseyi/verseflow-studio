#!/bin/bash
# VerseFlow 3 studio, REHEARSAL. Uses port 8733. Never touches the service on 8731 or the version 2 rehearsal on 8732.
cd "$(dirname "$0")" || exit 1
port=8733; url="http://127.0.0.1:$port"
chrome(){ /usr/bin/open -a 'Google Chrome' "$1" 2>/dev/null || /usr/bin/open "$1"; }
health=$(/usr/bin/curl -fs -m 2 "$url/health" 2>/dev/null)
case "$health" in
 *'"app":"VerseFlow"'*'"instance":"rehearsal"'*) echo 'The rehearsal is already running. Opening it.'; chrome "$url/"; exit 0;;
esac
if /usr/sbin/lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Something else is using port $port, so nothing was opened."; read -r -p 'Press Return to close.'; exit 1
fi
echo 'VerseFlow 3 studio, rehearsal. Leave this window open. Press Control-C to stop.'
/usr/bin/perl server.pl --port $port --open
status=$?
if [ $status -ne 0 ] && [ $status -ne 130 ]; then read -r -p 'Press Return to close.'; fi
