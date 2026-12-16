#!/bin/sh
set -eu

if [ "$#" -eq 0 ]; then
  set -- aarch64-apple-darwin x86_64-apple-darwin
fi
for target in "$@"; do
  case "$target" in
    aarch64-apple-darwin|x86_64-apple-darwin) ;;
    *) echo "Usage: $0 [aarch64-apple-darwin] [x86_64-apple-darwin]" >&2; exit 1 ;;
  esac
done

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
source_dir=$(mktemp -d -t chaoticreview-codex-oauth.XXXXXX)
trap 'rm -rf "$source_dir"' EXIT INT TERM

git clone --quiet --depth 1 --branch rust-v0.178.0 https://github.com/openai/codex.git "$source_dir"
test "$(git -C "$source_dir" rev-parse HEAD)" = 1009efd55b938f3e7c7e04d2ca19e4e54b2d389d
git -C "$source_dir" apply "$root/scripts/patches/codex-oauth-env-v0.178.0.patch"

(cd "$source_dir/codex-rs" && rustup target add "$@")
export CARGO_NET_GIT_FETCH_WITH_CLI="${CARGO_NET_GIT_FETCH_WITH_CLI:-true}"
(cd "$source_dir/codex-rs" && cargo update --workspace)
for target in "$@"; do
  (cd "$source_dir/codex-rs" && cargo build --release --locked -p codex-app-server --target "$target")
  install -m 755 "$source_dir/codex-rs/target/$target/release/codex-app-server" \
    "$root/src-tauri/binaries/codex-runtime-$target/bin/codex-app-server"
done
