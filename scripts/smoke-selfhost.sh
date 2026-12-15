#!/bin/sh
set -eu
origin="${1:-http://127.0.0.1:18753}"
home=$(curl -fsS --retry 5 --retry-connrefused "$origin/")
printf '%s' "$home" | grep -q 'VectorTrace Surveillance'
case "${2:-demo}" in
 demo) printf '%s' "$home" | grep -q 'Demo · Sample data' ;;
 configured) printf '%s' "$home" | grep -q 'Corridor snapshot' ;;
 *) exit 2 ;;
esac
curl -fsS "$origin/predictions?disease=mpox" | grep -q 'Experimental forecast'
asset=$(printf '%s' "$home" | grep -Eo '/assets/[A-Za-z0-9_-]+\.css' | head -1)
test -n "$asset"
curl -fsS -o /dev/null -w '%{content_type}' "$origin$asset" | grep -q 'text/css'
