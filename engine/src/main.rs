//! Command entry point. Logging is set up here, before anything can fail,
//! so a boot error is reported through the same channel as a runtime one.

use zaino_engine::server::{self, Config};

fn main() -> anyhow::Result<()> {
    // `--version` is the container healthcheck. It must work WITHOUT the
    // environment being configured, so it is handled before env parsing —
    // otherwise a check against an engine that is up but has, say, no
    // index yet would report the process as unhealthy for the wrong reason.
    if std::env::args().any(|a| a == "--version" || a == "-V") {
        println!("zaino-engine {}", env!("CARGO_PKG_VERSION"));
        return Ok(());
    }

    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "zaino_engine=info,tower_http=warn".into()),
        )
        .json()
        .init();

    // `--download-models` is the image-build step: fetch the ONNX weights into
    // ENGINE_MODEL_DIR so the runtime container never needs the network. It
    // runs before `Config::from_env` because it needs no token — a builder
    // stage has no secret and must not be given one.
    if std::env::args().any(|a| a == "--download-models") {
        let dir = std::env::var("ENGINE_MODEL_DIR")
            .unwrap_or_else(|_| "/var/lib/zaino-engine/models".into());
        // SAME FLAGS THE RUNTIME READS. Baking a model the box will not load
        // costs ~1.1 GB of disk and download time for nothing, so the build
        // fetches only what `ENGINE_*_ENABLED` will actually serve. Absent
        // means enabled for embed and — matching compose's safe default —
        // disabled for rerank is applied by the Dockerfile's ARG default, not
        // here; this function obeys whatever is set.
        let flag = |name: &str, default_on: bool| {
            match std::env::var(name) {
                Ok(v) => !matches!(
                    v.trim().to_ascii_lowercase().as_str(),
                    "0" | "false" | "no" | "off"
                ),
                Err(_) => default_on,
            }
        };
        let embed = flag("ENGINE_EMBED_ENABLED", true);
        let rerank = flag("ENGINE_RERANK_ENABLED", false);
        if let Err(e) = server::download_models(std::path::Path::new(&dir), embed, rerank) {
            tracing::error!("{e:#}");
            std::process::exit(2);
        }
        return Ok(());
    }

    let config = match Config::from_env() {
        Ok(c) => c,
        Err(e) => {
            tracing::error!("{e}");
            std::process::exit(2);
        }
    };

    let runtime = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()?;
    runtime.block_on(server::run(config))
}
