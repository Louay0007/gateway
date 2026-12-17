//! Config, boot, and graceful shutdown.

use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use crate::api::AppState;
use crate::embed::{Embedder, Inference, Reranker};
use crate::search::SearchIndex;

pub const DEFAULT_PORT: u16 = 8099;
pub const DEFAULT_MAX_UPLOAD: usize = 25 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct Config {
    pub port: u16,
    pub token: String,
    pub index_dir: PathBuf,
    pub max_upload_bytes: usize,
    /// Where the ONNX weights live. Baked into the image at build time so a
    /// deploy never depends on Hugging Face being reachable.
    pub model_dir: PathBuf,
    /// Feature switches. Both default ON: an engine built and sized for them
    /// should serve them. A box too small for the reranker sets
    /// `ENGINE_RERANK_ENABLED=0` and keeps embeddings.
    pub embed_enabled: bool,
    pub rerank_enabled: bool,
}

impl Config {
    /// Read the environment once, at boot.
    ///
    /// `ENGINE_TOKEN` is deliberately *not* defaulted: an engine with no
    /// token would accept every request from anything that can reach the
    /// port, and "it worked in dev" is how that ships. Fail closed.
    pub fn from_env() -> Result<Self, String> {
        let token = std::env::var("ENGINE_TOKEN").unwrap_or_default();
        if token.trim().is_empty() {
            return Err(
                "ENGINE_TOKEN is required — the engine parses untrusted documents and must \
                 not run unauthenticated"
                    .to_string(),
            );
        }

        let port = match std::env::var("ENGINE_PORT") {
            Ok(v) => v
                .parse::<u16>()
                .map_err(|_| format!("ENGINE_PORT must be a port number, got {v:?}"))?,
            Err(_) => DEFAULT_PORT,
        };

        let max_upload_bytes = match std::env::var("ENGINE_MAX_UPLOAD_BYTES") {
            Ok(v) => v
                .parse::<usize>()
                .map_err(|_| format!("ENGINE_MAX_UPLOAD_BYTES must be bytes, got {v:?}"))?,
            Err(_) => DEFAULT_MAX_UPLOAD,
        };

        let index_dir = PathBuf::from(
            std::env::var("ENGINE_INDEX_DIR").unwrap_or_else(|_| "/var/lib/zaino-engine/index".into()),
        );

        let model_dir = PathBuf::from(
            std::env::var("ENGINE_MODEL_DIR").unwrap_or_else(|_| "/var/lib/zaino-engine/models".into()),
        );

        // Absent means DISABLED (since 0071). The retrieval aliases are
        // retired, so a missing variable must not pull 465 MB of weights
        // into a box that will never serve them. Only an explicit truthy
        // value enables it.
        let flag = |name: &str| {
            matches!(
                std::env::var(name).unwrap_or_default().trim().to_ascii_lowercase().as_str(),
                "1" | "true" | "yes" | "on"
            )
        };

        Ok(Self {
            port,
            token,
            index_dir,
            max_upload_bytes,
            model_dir,
            embed_enabled: flag("ENGINE_EMBED_ENABLED"),
            rerank_enabled: flag("ENGINE_RERANK_ENABLED"),
        })
    }
}

pub async fn run(config: Config) -> anyhow::Result<()> {
    let index = SearchIndex::open(&config.index_dir)
        .map_err(|e| anyhow::anyhow!("cannot open search index at {}: {e}", config.index_dir.display()))?;

    let inference = load_inference(&config);

    let state = AppState {
        index: Arc::new(index),
        token: config.token.clone(),
        max_upload_bytes: config.max_upload_bytes,
        inference,
    };

    let app = crate::api::router(state).layer(
        // Conservative on purpose: an extraction is CPU-bound and a long
        // timeout lets one pathological file hold a blocking slot. The
        // portal retries rather than waiting past this.
        tower_http::timeout::TimeoutLayer::with_status_code(
            axum::http::StatusCode::REQUEST_TIMEOUT,
            Duration::from_secs(60),
        ),
    );

    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .map_err(|e| anyhow::anyhow!("cannot bind {addr}: {e}"))?;

    tracing::info!(
        %addr,
        index = %config.index_dir.display(),
        models = %config.model_dir.display(),
        max_upload_bytes = config.max_upload_bytes,
        embeddings = config.embed_enabled,
        rerank = config.rerank_enabled,
        "zaino-engine listening"
    );

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}

/// Load whatever the config asks for, and degrade rather than refuse to boot.
///
/// A missing model is not a reason to stop serving document extraction and
/// conversation search — those are the engine's original job. But it IS a
/// reason to say so at startup, loudly, and to answer 503 on that route
/// instead of 500 later.
fn load_inference(config: &Config) -> Option<Arc<Inference>> {
    if !config.embed_enabled && !config.rerank_enabled {
        tracing::info!("inference disabled by configuration");
        return None;
    }

    let embedder = if config.embed_enabled {
        match Embedder::load(&config.model_dir) {
            Ok(e) => {
                tracing::info!(model = e.model_code(), dim = e.dim(), "embeddings ready");
                Some(e)
            }
            Err(e) => {
                tracing::error!(error = %e, "embeddings requested but unavailable");
                None
            }
        }
    } else {
        None
    };

    let reranker = if config.rerank_enabled {
        match Reranker::load(&config.model_dir) {
            Ok(r) => {
                tracing::info!(model = r.model_code(), "rerank ready");
                Some(r)
            }
            Err(e) => {
                tracing::error!(error = %e, "rerank requested but unavailable");
                None
            }
        }
    } else {
        None
    };

    if embedder.is_none() && reranker.is_none() {
        return None;
    }
    Some(Arc::new(Inference::new(embedder, reranker)))
}

/// `--download-models`: fetch the weights into `ENGINE_MODEL_DIR` and exit.
///
/// Run at IMAGE BUILD time. Booting without a network path to Hugging Face is
/// a hard requirement — a deploy must not depend on a third party being up,
/// and a 30–90 s download on first request would be a cold-start latency
/// spike nobody could attribute.
pub fn download_models(model_dir: &std::path::Path, embed: bool, rerank: bool) -> anyhow::Result<()> {
    std::fs::create_dir_all(model_dir)?;
    if !embed && !rerank {
        tracing::warn!("--download-models with both features disabled: nothing to fetch");
        return Ok(());
    }
    if embed {
        tracing::info!(dir = %model_dir.display(), "downloading embedding weights");
        // `try_new` downloads into the cache dir on first use and loads from it
        // afterwards; constructing the model is therefore the download.
        Embedder::load(model_dir).map_err(|e| anyhow::anyhow!("embedding model: {e}"))?;
    }
    if rerank {
        // Skipped when the box will run with ENGINE_RERANK_ENABLED=0: baking a
        // ~1.1 GB model the runtime never loads is disk and build time spent
        // for nothing, and on a 4 GB box disk is the scarce resource.
        tracing::info!("downloading rerank weights");
        Reranker::load(model_dir).map_err(|e| anyhow::anyhow!("rerank model: {e}"))?;
    }
    tracing::info!("model weights ready");
    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async {
        tokio::signal::ctrl_c().await.ok();
    };
    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut sig) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            sig.recv().await;
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("shutting down");
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Env is process-global, so these run serialised through one lock
    /// rather than fighting each other.
    fn with_env<F: FnOnce()>(vars: &[(&str, Option<&str>)], f: F) {
        use std::sync::Mutex;
        static LOCK: Mutex<()> = Mutex::new(());
        let _guard = LOCK.lock().unwrap_or_else(|p| p.into_inner());
        let saved: Vec<(&str, Option<String>)> = vars
            .iter()
            .map(|(k, _)| (*k, std::env::var(k).ok()))
            .collect();
        for (k, v) in vars {
            match v {
                Some(val) => std::env::set_var(k, val),
                None => std::env::remove_var(k),
            }
        }
        f();
        for (k, v) in saved {
            match v {
                Some(val) => std::env::set_var(k, val),
                None => std::env::remove_var(k),
            }
        }
    }

    #[test]
    fn missing_token_fails_closed() {
        with_env(&[("ENGINE_TOKEN", None)], || {
            let err = Config::from_env().unwrap_err();
            assert!(err.contains("ENGINE_TOKEN"));
        });
    }

    #[test]
    fn blank_token_is_rejected() {
        // Whitespace must not pass as a token, or `ENGINE_TOKEN=" "` would
        // authenticate whoever guesses it.
        with_env(&[("ENGINE_TOKEN", Some("   "))], || {
            assert!(Config::from_env().is_err());
        });
    }

    #[test]
    fn defaults_apply_when_optional_vars_are_absent() {
        with_env(
            &[
                ("ENGINE_TOKEN", Some("secret")),
                ("ENGINE_PORT", None),
                ("ENGINE_MAX_UPLOAD_BYTES", None),
            ],
            || {
                let c = Config::from_env().unwrap();
                assert_eq!(c.port, DEFAULT_PORT);
                assert_eq!(c.max_upload_bytes, DEFAULT_MAX_UPLOAD);
            },
        );
    }

    #[test]
    fn bad_port_is_a_clear_error_not_a_panic() {
        with_env(
            &[("ENGINE_TOKEN", Some("secret")), ("ENGINE_PORT", Some("not-a-port"))],
            || {
                let err = Config::from_env().unwrap_err();
                assert!(err.contains("ENGINE_PORT"));
            },
        );
    }
}
