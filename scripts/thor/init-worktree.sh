#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage: $(basename "$0") <branch-name> [base-ref] [worktree-name]" >&2
}

if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
  usage
  exit 0
fi

if [ "$#" -lt 1 ] || [ "$#" -gt 3 ]; then
  usage
  exit 1
fi

branch="$1"
base_ref="${2:-origin/main}"

if [ -z "$branch" ] || [[ "$branch" == /* ]] || [[ "$branch" == *..* ]]; then
  echo "Error: invalid branch name '$branch' (must not be empty, absolute, or contain '..')." >&2
  exit 1
fi

git_common_dir="$(git rev-parse --git-common-dir 2>/dev/null)" || {
  echo "Error: must be run inside a git repository." >&2
  exit 1
}
git_common_dir="$(cd "$git_common_dir" && pwd -P)"
if [ "$(basename "$git_common_dir")" != ".git" ]; then
  echo "Error: unsupported git repository layout ('$git_common_dir')." >&2
  exit 1
fi
main_root="$(dirname "$git_common_dir")"

if ! git -C "$main_root" check-ref-format --branch "$branch" >/dev/null 2>&1; then
  echo "Error: '$branch' is not a valid git branch name." >&2
  exit 1
fi

if [ "$#" -eq 3 ]; then
  wt_name="$3"
  if [ -z "$wt_name" ] || [[ "$wt_name" == /* ]] || [[ "$wt_name" == */* ]] || [[ "$wt_name" == *..* ]] || [ "$wt_name" = "." ]; then
    echo "Error: invalid worktree directory name '$wt_name' (must be a single name under .thor-tmp/ without '/', '..', or leading '/')." >&2
    exit 1
  fi
else
  wt_name="${branch//\//-}"
  wt_name="$(printf '%s' "$wt_name" | LC_ALL=C sed 's/[^A-Za-z0-9._-]/-/g')"
  if [ -z "$wt_name" ] || [ "$wt_name" = "." ] || [[ "$wt_name" == *..* ]]; then
    echo "Error: could not derive a safe worktree directory name from '$branch'." >&2
    exit 1
  fi
fi

if [ -d "$HOME/.local/share/mise/shims" ]; then
  export PATH="$HOME/.local/share/mise/shims:$PATH"
fi

# Resolve mise versions from the main checkout's .tool-versions.
cd "$main_root"

if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm not found on PATH. Install the versions pinned in .tool-versions (e.g. via 'mise install')." >&2
  exit 1
fi

npm_version="$(npm -v)"
npm_major="${npm_version%%.*}"
if ! [[ "$npm_major" =~ ^[0-9]+$ ]] || (( npm_major < 10 )); then
  echo "Error: npm >= 10 is required, found $npm_version ($(command -v npm))." >&2
  echo "Ensure \$HOME/.local/share/mise/shims is on PATH and run 'mise install' to match .tool-versions." >&2
  exit 1
fi

main_lefthook="$main_root/node_modules/.bin/lefthook"
if [ ! -x "$main_lefthook" ]; then
  echo "Error: '$main_lefthook' not found. Run 'npm ci' in '$main_root' first." >&2
  exit 1
fi

if git show-ref --verify --quiet "refs/heads/$branch"; then
  echo "Error: local branch '$branch' already exists. Use a different branch name or delete the existing branch first." >&2
  exit 1
fi

if ! git rev-parse --verify --quiet "${base_ref}^{commit}" >/dev/null; then
  echo "Error: base ref '$base_ref' does not resolve to a commit. Run 'git fetch origin' or pass a valid ref." >&2
  exit 1
fi

wt_dir="$main_root/.thor-tmp/$wt_name"
if [ -e "$wt_dir" ]; then
  echo "Error: worktree directory '$wt_dir' already exists." >&2
  exit 1
fi

mkdir -p "$main_root/.thor-tmp"
git worktree add "$wt_dir" -b "$branch" "$base_ref"

setup_status=0
(
  cd "$wt_dir"
  ONNXRUNTIME_NODE_INSTALL=skip npm ci
  npm run build:app-deps
) || setup_status=$?

# npm ci runs `prepare` (`lefthook install --force`) inside the temporary worktree;
# re-point shared .git/hooks/* back to the permanent main checkout immediately.
(
  cd "$main_root"
  "$main_lefthook" install --force
)

if (( setup_status != 0 )); then
  exit "$setup_status"
fi

echo "Worktree ready: $wt_dir (branch: $branch, base: $base_ref)"
