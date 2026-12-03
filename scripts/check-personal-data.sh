#!/usr/bin/env bash
# Fails when a tracked file looks like it holds personal data: an email
# address (other than @example.com or @example.org), a phone number (other
# than a made-up 555 number), or a path on somebody's computer. The patterns
# are generic on purpose, so this file contains nothing personal. Names and
# other personal details can't be found by a pattern and still need a look
# at the diff. Run it locally with: scripts/check-personal-data.sh
set -u
cd "$(git rev-parse --show-toplevel)"

# The vendored library and this script itself are not checked.
EXCLUDE=(':!src/vendor' ':!scripts/check-personal-data.sh')
failed=0

report() {
  # $1 = what was found, $2 = matching lines (empty = nothing found)
  if [ -n "$2" ]; then
    echo "::error::Possible personal data: $1"
    echo "$2"
    failed=1
  fi
}

emails=$(git grep -nIE '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}' -- . "${EXCLUDE[@]}" \
  | grep -vE '@example\.(com|org)' || true)
report "email address (use @example.com for examples)" "$emails"

phones=$(git grep -nIE '\+[0-9]{1,3}[ .-]?[0-9]{2,3}[ .-]?[0-9]{3}[ .-]?[0-9]{2,4}|\(?[0-9]{3}\)?[ .-][0-9]{3}[ .-][0-9]{4}' -- . "${EXCLUDE[@]}" \
  | grep -v '555' || true)
report "phone number (use a made-up 555 number for examples)" "$phones"

paths=$(git grep -nIE '/Users/[A-Za-z0-9._-]+|/home/[A-Za-z0-9._-]+/|[A-Za-z]:\\Users\\|CloudStorage' -- . "${EXCLUDE[@]}" || true)
report "path on a personal computer" "$paths"

if [ "$failed" -eq 0 ]; then
  echo "No personal data patterns found."
fi
exit "$failed"
