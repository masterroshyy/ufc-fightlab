#!/usr/bin/env bash
# Default to validation. Only a clean GitHub checkout may push a release.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != "--push" ) ]]; then
  echo 'Usage: bash scripts/push-release.sh [--push]' >&2
  exit 2
fi
check_source() {
  if [[ -n "$(git status --porcelain)" || -e .openai/fightlab-source.json ]]; then
    echo 'Push from a clean GitHub checkout.' >&2
    exit 1
  fi
  case "$(git remote get-url --push origin)" in
    https://github.com/masterroshyy/ufc-fightlab|https://github.com/masterroshyy/ufc-fightlab.git|git@github.com:masterroshyy/ufc-fightlab.git) ;;
    *) echo 'Expected masterroshyy/ufc-fightlab as origin.' >&2; exit 1 ;;
  esac
}
if [[ $# -eq 1 ]]; then
  check_source
  release=$(git rev-parse HEAD)
fi
for brand in BetLab FightLab; do
  echo "Checking $brand"
  export LAB_BRAND=$brand
  bash scripts/build.sh
  node scripts/validate-artifact.mjs
  for suite in brand-motion gate session-confirmation profile-home packaged-assets engine-worker; do
    node "scripts/test-$suite.mjs"
  done
done
if [[ $# -eq 1 ]]; then
  check_source
  [[ "$(git rev-parse HEAD)" == "$release" ]]
  git push --atomic origin "$release:refs/heads/betlab" "$release:refs/heads/main"
  for branch in betlab main; do
    [[ "$(git ls-remote --exit-code origin "refs/heads/$branch" | cut -f1)" == "$release" ]]
  done
  echo "Both branches verified at $release"
fi
