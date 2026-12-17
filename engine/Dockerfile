# ─────────────────────────────────────────────────────────────────────
#  Engine image — document extraction + conversation search.
#
#  TWO STAGES, and the reason is the binary. A cargo build needs the full
#  toolchain (~1.5GB) while the artifact is a single static-ish binary
#  (~15MB). Shipping the builder would be a 100× oversized image for no
#  reason, so the runtime stage copies just the executable.
#
#  NO SECRETS IN ANY BUILD ARG OR ENV. ENGINE_TOKEN is read at runtime
#  from the environment (src/server.rs fails closed without it), so a
#  rebuilt image is safe to publish even though this repo is public.
#
#  LTO IS ENABLED HERE AND ONLY HERE. `lto = "thin"` + `codegen-units = 1`
#  in the workspace profile makes a local release build eat several GB of
#  temp space; in Docker that is the container's own layer, so the cost is
#  contained and the shipped binary is meaningfully smaller.
# ─────────────────────────────────────────────────────────────────────

# ── builder ──────────────────────────────────────────────────────────
# TRIXIE, NOT BOOKWORM — because of the C++ runtime the link needs.
#
# `ort` ships a prebuilt onnxruntime compiled against a modern libstdc++. Its
# objects reference symbols such as
#   std::__cxx11::basic_string<wchar_t>::_M_replace_cold
# that do not exist before GCC 13. Bookworm has GCC 12, so linking fails with
# "undefined symbol" even after `g++` is installed. Trixie has GCC 14, and
# both stages move together so the link-time and run-time C++ libraries match.
#
# The Rust version is unchanged; only the Debian release moves. The cargo
# cache mounts below need BuildKit, so this image builds with `docker compose
# build` / `docker buildx` — not the legacy `docker build` builder.
FROM rust:1.99-slim-trixie AS builder

# `pkg-config` and `libssl-dev` are needed by the TLS stack that tantivy's
# and axum's dependency trees pull in. Omitting them fails deep inside a
# transitive build with an unhelpful error.
#
# `libgomp1` is the OpenMP runtime onnxruntime (through `ort`) links. Without
# it the binary builds fine and dies at boot with "libgomp.so.1: cannot open
# shared object object file" — a failure that only appears on a machine other
# than the builder.
# `g++` IS REQUIRED TO LINK, NOT TO COMPILE. `ort`'s prebuilt onnxruntime is
# C++ and the final link asks for `-lstdc++`; without the C++ runtime the build
# dies with "rust-lld: error: unable to find library -lstdc++" AFTER a
# two-minute compile. It is invisible on macOS, where clang links libc++ and
# the flag resolves on its own, so a local build cannot catch it.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      pkg-config libssl-dev libgomp1 g++ \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /build

# Dependency layer first. Copying only the manifests means editing our own
# source does not invalidate the (slow) dependency compile.
#
# CACHE MOUNTS ARE LOAD-BEARING, NOT AN OPTIMISATION. A layer cache is keyed
# on its parents' digests, so the day Docker Hub re-pushes the
# `rust:1.99-slim-bookworm` tag with a new digest, every layer below it —
# including this three-to-eight-minute tantivy/axum/pdf-extract compile —
# is invalidated and rebuilt from zero. That happened on the 2026-11-06
# deploy: 492s of a 11m28s run, against 3m37s two days earlier with every
# stage CACHED. A cache mount is keyed by mount id, not by layer ancestry,
# so it survives the base image moving underneath it, and cargo's own
# fingerprints skip every crate whose inputs did not change.
#
# `sharing=locked` serialises concurrent builds on the same target dir
# rather than letting two cargo processes corrupt each other's locks — the
# runner deploys one at a time, but a manual `docker compose build` on the
# box runs beside it and must not race.
COPY Cargo.toml Cargo.lock ./
COPY engine/Cargo.toml engine/Cargo.toml
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/build/target,sharing=locked \
    mkdir -p engine/src \
 && echo 'fn main() {}' > engine/src/main.rs \
 && echo '' > engine/src/lib.rs \
 && cargo build --release -p zaino-engine \
 && rm -rf engine/src

# Now the real source. Only this layer is rebuilt on a code change.
COPY engine/src engine/src
COPY engine/tests engine/tests
# Same mounts, so the dependency artifacts above are reused and only this
# crate is recompiled. `touch` defeats a stale-mtime cache hit that would
# otherwise reuse the stub binary from the dependency layer.
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/usr/local/cargo/git,sharing=locked \
    --mount=type=cache,target=/build/target,sharing=locked \
    touch engine/src/main.rs engine/src/lib.rs \
 && CARGO_PROFILE_RELEASE_LTO=thin cargo build --release -p zaino-engine \
 && cp /build/target/release/zaino-engine /build/zaino-engine

# `target/` is a cache mount, whose contents are never committed to a layer,
# so the binary has to be lifted out above before the runtime stage can see
# it. Copying from `/build/zaino-engine` rather than `/build/target/...` is
# what makes this file work with the mounts — the old path silently resolves
# inside the mount during the build and is gone in the next stage.

# ── model weights ────────────────────────────────────────────────────
# BAKED AT BUILD, NOT DOWNLOADED AT BOOT. Two failures this prevents:
#   * a deploy needs Hugging Face to be up, which we cannot promise and the
#     customer cannot diagnose;
#   * the first embedding request after a restart pays a 30–90 s download,
#     which looks like a hang on the one endpoint a retrieval pipeline calls
#     in a loop.
# `--download-models` runs BEFORE env parsing (main.rs), so the builder needs
# no token and the resulting layer carries only public model files.
#
# The cache mount is separate from the cargo ones: the weights are ~600 MB and
# must not be re-fetched on every source change. The final RUN copies them out
# of the mount into the build context, because a mount's contents are never
# committed to a layer.
# WHICH MODELS TO BAKE is a build arg, defaulting to what a deploy actually
# serves: embeddings on, reranker off (a 4 GB box cannot hold it; see
# docker-compose.yml). `docker build --build-arg ENGINE_RERANK_ENABLED=1`
# bakes the reranker for an 8 GB box. The same values are passed to the RUN,
# because they decide what `--download-models` fetches.
# BOTH DEFAULT OFF since 0071 — the retrieval aliases are retired and no
# gateway model group references them. Baking weights the runtime never loads
# is 465 MB of image for nothing. Pass 1 to bake retrieval back in.
ARG ENGINE_EMBED_ENABLED=0
ARG ENGINE_RERANK_ENABLED=0
RUN --mount=type=cache,target=/root/.cache/zaino-models,sharing=locked \
    ENGINE_MODEL_DIR=/root/.cache/zaino-models \
    ENGINE_EMBED_ENABLED=${ENGINE_EMBED_ENABLED} \
    ENGINE_RERANK_ENABLED=${ENGINE_RERANK_ENABLED} \
    /build/zaino-engine --download-models \
 && mkdir -p /build/models \
 && cp -a /root/.cache/zaino-models/. /build/models/
# The downloader writes the Hugging Face cache layout (models--org--name/…).
# `ENGINE_MODEL_DIR` at runtime points at the SAME directory, and fastembed's
# loader reads it from there.

# ── runtime ──────────────────────────────────────────────────────────
# Same Debian release as the builder: `libstdc++6` from trixie is the one the
# binary was linked against. A bookworm runtime would load an older libstdc++
# and fail at startup with "version `GLIBCXX_3.4.32' not found".
FROM debian:trixie-slim AS runner

# `ca-certificates`: TLS to the chat upstream.
# `libgomp1`: the OpenMP runtime onnxruntime uses at load time.
# `libstdc++6`: the C++ runtime onnxruntime calls at load time. Needed at
# RUNTIME as well as link time — the builder's `g++` satisfies the link, but
# the shipped binary still resolves libstdc++ when it loads the ORT code.
# debian:bookworm-slim carries it transitively today; naming it means a base
# image change cannot turn the engine into a boot-time "error while loading
# shared libraries" on a box already under deployment.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates libgomp1 libstdc++6 \
 && rm -rf /var/lib/apt/lists/*

# Unprivileged: this service parses untrusted documents, so it is the last
# process that should run as root.
RUN useradd --system --uid 10001 --create-home --home-dir /home/engine engine

COPY --from=builder /build/zaino-engine /usr/local/bin/zaino-engine
# The ONNX weights, read-only at runtime. ROOT-OWNED and 0555 so a compromised
# process cannot rewrite its own model files and change what every tenant's
# embeddings mean.
COPY --from=builder /build/models /var/lib/zaino-engine/models

# Owned by the service user so the tantivy index can be created on first
# boot; a read-only mount here would fail the writer every request.
RUN mkdir -p /var/lib/zaino-engine/index \
 && chown -R engine:engine /var/lib/zaino-engine \
 && chmod -R a+rX /var/lib/zaino-engine/models

USER engine
WORKDIR /home/engine

ENV ENGINE_PORT=8099 \
    ENGINE_INDEX_DIR=/var/lib/zaino-engine/index \
    ENGINE_MODEL_DIR=/var/lib/zaino-engine/models \
    RUST_LOG=zaino_engine=info,tower_http=warn

EXPOSE 8099

# No `HEALTHCHECK` instruction on purpose: the health route needs no auth,
# but baking a curl dependency into a slim image just to self-report is
# weight. Compose declares the check instead (docker-compose.yml).
ENTRYPOINT ["/usr/local/bin/zaino-engine"]
