#!/bin/sh
# Checks and builds the game and rolls it out to the k3s cluster behind memory-thief.alandev.io.vn. The code
# stays in this private repository. Only what every player downloads anyway, dist/, goes to the branch
# `play-memory-thief` of the public portfolio repository, where the cluster can fetch it.
# Needs the cluster's kubeconfig:
#   GAME_KUBECONFIG=/path/to/kubeconfig.yaml sh deploy/release.sh
# Go back: kubectl -n indie-game-libraries rollout undo deployment/memory-thief-rpg
set -e
cd "$(dirname "$0")/.."
HOST=memory-thief.alandev.io.vn
PUBLIC=https://github.com/nguyenbinhanltv/portfolio.git
BRANCH=play-memory-thief
fail() {
  echo "$1" >&2
  exit 1
}
# Never the kubectl default: other clusters live there.
[ -s "$GAME_KUBECONFIG" ] || fail "Say where the cluster's kubeconfig is in GAME_KUBECONFIG."
export KUBECONFIG="$GAME_KUBECONFIG"
kubectl get namespace indie-game-libraries --request-timeout=10s >/dev/null || fail "The cluster does not answer."
[ -z "$(git status --porcelain)" ] || fail "Commit your changes first, so the live game always matches a commit."

pnpm typecheck
pnpm test
pnpm build
[ -z "$(find dist -name '*.map')" ] || fail "A source map would publish the code."

# Commit dist by itself: its history holds earlier builds and nothing else.
parent=$(git ls-remote "$PUBLIC" "refs/heads/$BRANCH" | cut -f1)
[ -z "$parent" ] || git fetch -q --depth 1 "$PUBLIC" "$parent"
index=$(mktemp -d)
trap 'rm -rf "$index"' EXIT
git_dir=$(git rev-parse --absolute-git-dir)
(cd dist && GIT_INDEX_FILE="$index/index" git --git-dir="$git_dir" --work-tree=. add -A -f .)
tree=$(GIT_INDEX_FILE="$index/index" git write-tree)
if [ -n "$parent" ] && [ "$tree" = "$(git rev-parse "$parent^{tree}")" ]; then
  release=$parent
else
  release=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "Memory Thief, build of $(git log -1 --format=%as)")
  git push -q "$PUBLIC" "$release:refs/heads/$BRANCH"
fi

kubectl kustomize deploy | sed "s/RELEASE/$release/" | kubectl apply -f -
kubectl -n indie-game-libraries rollout status deployment/memory-thief-rpg --timeout=180s
curl -fsS --max-time 15 "https://$HOST/" | grep -q "$(basename dist/assets/index-*.js)" ||
  fail "The pod runs release $release, but https://$HOST does not show it yet. Is the name in the DNS?"
echo "Live: https://$HOST/ (release $release)"
