#!/usr/bin/env bash
# Copies the named files from evals/fixtures/ into the run's empty workspace (the current folder).
# A case's scaffold script calls it with the files that case needs.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for f in "$@"; do cp "$here/fixtures/$f" .; done
