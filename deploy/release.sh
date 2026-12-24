#!/bin/sh
# Checks and builds the game and lets Argo CD roll it out to the k3s cluster behind memory-thief.alandev.io.vn.
# The build, dist/, goes to the branch `play-memory-thief` of the portfolio repository, where the pod fetches it.
# The manifest that names this build goes to the branch `deploy` of this repository, which Argo CD follows.
# Needs the cluster's kubeconfig, and argocd.yaml applied once:
#   GAME_KUBECONFIG=/path/to/kubeconfig.yaml sh deploy/release.sh
# Go back: git revert the last commit on the branch `deploy` and push. Argo CD undoes a kubectl rollback.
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
kubectl -n argocd get application memory-thief-rpg --request-timeout=10s >/dev/null ||
  fail "The cluster does not answer, or deploy/argocd.yaml has not been applied."
[ -z "$(git status --porcelain)" ] || fail "Commit your changes first, so the live game always matches a commit."

pnpm typecheck
pnpm test
pnpm build
[ -z "$(find dist -name '*.map')" ] || fail "Source maps do not belong in the build."

# publish <remote> <branch> <tree> <message>: puts the tree on the branch unless it is there already, and leaves
# the commit in $commit. The branch holds earlier versions of the same thing and nothing else.
publish() {
  parent=$(git ls-remote "$1" "refs/heads/$2" | cut -f1)
  [ -z "$parent" ] || git fetch -q --depth 1 "$1" "$parent"
  if [ -n "$parent" ] && [ "$3" = "$(git rev-parse "$parent^{tree}")" ]; then
    commit=$parent
  else
    commit=$(git commit-tree "$3" ${parent:+-p "$parent"} -m "$4")
    git push -q "$1" "$commit:refs/heads/$2"
  fi
}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

git_dir=$(git rev-parse --absolute-git-dir)
(cd dist && GIT_INDEX_FILE="$tmp/index" git --git-dir="$git_dir" --work-tree=. add -A -f .)
publish "$PUBLIC" "$BRANCH" "$(GIT_INDEX_FILE="$tmp/index" git write-tree)" "Memory Thief, build of $(git log -1 --format=%as)"
release=$commit

kubectl kustomize deploy | sed "s/RELEASE/$release/" >"$tmp/app.yaml"
grep -q "tar.gz/$release" "$tmp/app.yaml" || fail "The manifest does not name release $release."
blob=$(git hash-object -w "$tmp/app.yaml")
tree=$(printf '100644 blob %s\tmemory-thief-rpg.yaml\n' "$blob" | git mktree)
publish origin deploy "$tree" "Deploy $release"

# Argo CD looks every few minutes. Ask it to look now, then wait until the cluster runs this manifest.
kubectl -n argocd annotate application memory-thief-rpg argocd.argoproj.io/refresh=normal --overwrite >/dev/null
tries=0
until [ "$(kubectl -n argocd get application memory-thief-rpg -o jsonpath='{.status.sync.status} {.status.sync.revision}')" = "Synced $commit" ]; do
  tries=$((tries + 1))
  [ "$tries" -lt 36 ] || fail "Argo CD has not picked up release $release. Look at the memory-thief-rpg application."
  sleep 5
done
kubectl -n indie-game-libraries rollout status deployment/memory-thief-rpg --timeout=180s
curl -fsS --max-time 15 "https://$HOST/" | grep -q "$(basename dist/assets/index-*.js)" ||
  fail "The pod runs release $release, but https://$HOST does not show it yet. Is the name in the DNS?"
echo "Live: https://$HOST/ (release $release)"
