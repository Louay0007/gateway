#!/usr/bin/env bash
# Build the engine in release, on a machine that is not the deploy box.
#
# WHY THIS SCRIPT EXISTS. `ort`'s prebuilt onnxruntime for macOS ships a
# CoreML execution provider that references `___isPlatformVersionAtLeast`,
# a symbol the macOS SDK exports only when the deployment target is recent.
# A plain `cargo build --release` on macOS therefore fails at LINK time with
# "Undefined symbols for architecture arm64" — after a two-minute compile, in
# the profile only the deploy uses, which is the profile a developer is least
# likely to have built locally.
#
# The fix is a linker flag that marks the symbol as allowed-to-be-undefined
# at link time; the runtime resolves it, because the framework is only touched
# when CoreML is actually used — which we never enable (the engine pins CPU).
# The flag is macOS-only: passing it to GNU ld is an error.
#
# Linux (including the Docker image) needs none of this. So:
#   * Docker / CI / the VPS  → plain `cargo build --release -p zaino-engine`
#   * macOS developer        → ./engine/build-release.sh
set -euo pipefail

FLAGS="${RUSTFLAGS:-}"
if [[ "$(uname -s)" == "Darwin" ]]; then
  if [[ "$FLAGS" != *"isPlatformVersionAtLeast"* ]]; then
    FLAGS="${FLAGS:+$FLAGS }-Clink-arg=-Wl,-U,___isPlatformVersionAtLeast"
  fi
fi

RUSTFLAGS="$FLAGS" cargo build --release -p zaino-engine "$@"
