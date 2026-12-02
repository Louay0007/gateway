//! HTTP surface for the engine.
//!
//! Authentication is a shared token, not a JWT: the only caller is the
//! portal on the compose network, and a token that never leaves the private
//! network is the smallest thing that prevents a misconfigured port from
//! becoming an open document parser. The portal still enforces tenancy —
//! this service has no user context and must never be reachable publicly.

use std::sync::Arc;

use axum::{
    extract::{DefaultBodyLimit, Multipart, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{delete, get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::embed::{
    self, EmbeddingRequest, EmbeddingResponseBody, EmbeddingResult, EncodingFormat,
    Inference, InferenceError, InputType, RerankRequest, RerankResponseBody, RerankResultBody,
    EMBED_BARE, EMBED_MODEL_CODE, EMBED_QUERY_BARE, EMBED_QUERY_MODEL_CODE, MAX_DOCUMENTS,
    MAX_INPUTS, MAX_REQUEST_TOKENS,
};
use crate::extract::{self, ExtractError};
use crate::search::{SearchError, SearchIndex};

#[derive(Clone)]
pub struct AppState {
    pub index: Arc<SearchIndex>,
    pub token: String,
    pub max_upload_bytes: usize,
    /// Embeddings/reranking. `None` when the build or the box cannot load a
    /// model; `/health` reports which halves are live and the routes answer
    /// 503 rather than pretending.
    pub inference: Option<Arc<Inference>>,
}

#[derive(Debug, Serialize)]
struct ErrorBody {
    error: &'static str,
    message: String,
}

fn fail(status: StatusCode, code: &'static str, message: impl Into<String>) -> Response {
    (
        status,
        Json(ErrorBody {
            error: code,
            message: message.into(),
        }),
    )
        .into_response()
}

/// Map a typed extraction failure onto the status the portal branches on.
/// `422` for "we read it and there was nothing", `415` for "wrong format",
/// `413` for "too big" — the portal shows a different message for each.
impl IntoResponse for ExtractError {
    fn into_response(self) -> Response {
        let (status, code) = match &self {
            ExtractError::UnsupportedType(_) => (StatusCode::UNSUPPORTED_MEDIA_TYPE, "unsupported_type"),
            ExtractError::Encrypted => (StatusCode::UNPROCESSABLE_ENTITY, "encrypted"),
            ExtractError::Malformed(_) => (StatusCode::UNPROCESSABLE_ENTITY, "malformed"),
            ExtractError::TooLarge { .. } => (StatusCode::PAYLOAD_TOO_LARGE, "too_large"),
            ExtractError::Empty => (StatusCode::UNPROCESSABLE_ENTITY, "empty"),
            ExtractError::Failed(_) => (StatusCode::INTERNAL_SERVER_ERROR, "failed"),
        };
        fail(status, code, self.to_string())
    }
}

impl IntoResponse for SearchError {
    fn into_response(self) -> Response {
        let status = match &self {
            SearchError::BadQuery(_) => StatusCode::BAD_REQUEST,
            _ => StatusCode::SERVICE_UNAVAILABLE,
        };
        fail(status, "search_unavailable", self.to_string())
    }
}

pub fn router(state: AppState) -> Router {
    let max = state.max_upload_bytes;
    Router::new()
        .route("/health", get(health))
        .route("/extract", post(extract_handler))
        .route("/search", post(search_handler))
        // Inference. Under /v1/ because the wire shape is OpenAI/Cohere and
        // LiteLLM's `infinity` adapter is the caller — not the portal.
        .route("/v1/embeddings", post(embeddings_handler))
        .route("/v1/rerank", post(rerank_handler))
        .route("/index", post(index_handler))
        .route("/index/{id}", delete(delete_handler))
        // The body limit must be set explicitly: axum's 2MB default would
        // reject a legitimate PDF before our own, better error fires.
        .layer(DefaultBodyLimit::max(max + 1024 * 1024))
        .with_state(state)
}

async fn health(State(s): State<AppState>) -> Json<serde_json::Value> {
    let (embeddings, rerank) = match s.inference.as_ref() {
        Some(i) => (i.embedder.is_some(), i.reranker.is_some()),
        None => (false, false),
    };
    Json(json!({
        "ok": true,
        "service": "zaino-engine",
        "version": env!("CARGO_PKG_VERSION"),
        "maxUploadBytes": s.max_upload_bytes,
        "embeddings": embeddings,
        "rerank": rerank,
        "embeddingDimensions": if embeddings { Some(crate::embed::EMBED_DIM) } else { None },
    }))
}

/// Bearer-token check. Constant comparison is not needed at this scale, but
/// an empty configured token must never mean "allow all".
fn authorized(header: Option<&axum::http::HeaderValue>, token: &str) -> bool {
    if token.is_empty() {
        return false;
    }
    header
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .map(|v| v == token)
        .unwrap_or(false)
}

#[derive(Debug, Serialize)]
struct ExtractResponse {
    kind: &'static str,
    text: String,
    truncated: bool,
    pages: Option<usize>,
    chars: usize,
    filename: Option<String>,
}

/// `POST /extract` — multipart with one `file` part.
///
/// Extraction runs on the blocking pool: parsing a 200-page PDF is
/// CPU-bound, and doing it on a runtime worker would stall every other
/// request in the process. `spawn_blocking` is the whole reason this
/// service exists instead of a Node route.
async fn extract_handler(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
    mut multipart: Multipart,
) -> Response {
    if !authorized(headers.get(axum::http::header::AUTHORIZATION), &state.token) {
        return fail(StatusCode::UNAUTHORIZED, "unauthorized", "missing or invalid bearer token");
    }

    let mut file_bytes: Option<Vec<u8>> = None;
    let mut filename: Option<String> = None;

    loop {
        let field = match multipart.next_field().await {
            Ok(Some(f)) => f,
            Ok(None) => break,
            Err(e) => {
                return fail(StatusCode::BAD_REQUEST, "bad_multipart", e.to_string());
            }
        };
        if field.name() != Some("file") {
            continue;
        }
        filename = field.file_name().map(|s| s.to_string());
        match field.bytes().await {
            Ok(b) => file_bytes = Some(b.to_vec()),
            Err(e) => return fail(StatusCode::BAD_REQUEST, "bad_multipart", e.to_string()),
        }
    }

    let Some(bytes) = file_bytes else {
        return fail(StatusCode::BAD_REQUEST, "no_file", "multipart body had no `file` part");
    };

    let max = state.max_upload_bytes;
    let name = filename.clone();
    // A panic inside a third-party parser must not kill the server; it
    // surfaces as a 500 on this request only.
    let parsed = tokio::task::spawn_blocking(move || extract::extract(&bytes, name.as_deref(), max))
        .await
        .map_err(|e| fail(StatusCode::INTERNAL_SERVER_ERROR, "panic", e.to_string()));

    let parsed = match parsed {
        Ok(result) => result,
        Err(resp) => return resp,
    };

    match parsed {
        Ok(out) => {
            let chars = out.text.chars().count();
            Json(ExtractResponse {
                kind: out.kind.as_str(),
                text: out.text,
                truncated: out.truncated,
                pages: out.pages,
                chars,
                filename,
            })
            .into_response()
        }
        Err(e) => e.into_response(),
    }
}

#[derive(Debug, Deserialize)]
struct SearchRequest {
    query: String,
    org_id: String,
    user_id: String,
    limit: Option<usize>,
}

/// `POST /search` — tenancy is required on every call.
async fn search_handler(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
    Json(req): Json<SearchRequest>,
) -> Response {
    if !authorized(headers.get(axum::http::header::AUTHORIZATION), &state.token) {
        return fail(StatusCode::UNAUTHORIZED, "unauthorized", "missing or invalid bearer token");
    }
    if req.org_id.trim().is_empty() || req.user_id.trim().is_empty() {
        // Refusing here, rather than defaulting, is what keeps a missing
        // filter from silently becoming a cross-tenant search.
        return fail(StatusCode::BAD_REQUEST, "no_tenant", "org_id and user_id are required");
    }

    let index = state.index.clone();
    let limit = req.limit.unwrap_or(20);
    let result = tokio::task::spawn_blocking(move || {
        index.search(&req.query, &req.org_id, &req.user_id, limit)
    })
    .await;

    match result {
        Ok(Ok(res)) => Json(res).into_response(),
        Ok(Err(e)) => e.into_response(),
        Err(e) => fail(StatusCode::INTERNAL_SERVER_ERROR, "panic", e.to_string()),
    }
}

#[derive(Debug, Deserialize)]
struct IndexRequest {
    conversation_id: String,
    org_id: String,
    user_id: String,
    title: String,
    body: String,
    created_at: String,
}

async fn index_handler(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
    Json(req): Json<IndexRequest>,
) -> Response {
    if !authorized(headers.get(axum::http::header::AUTHORIZATION), &state.token) {
        return fail(StatusCode::UNAUTHORIZED, "unauthorized", "missing or invalid bearer token");
    }
    let index = state.index.clone();
    let result = tokio::task::spawn_blocking(move || {
        index.index_conversation(
            &req.conversation_id,
            &req.org_id,
            &req.user_id,
            &req.title,
            &req.body,
            &req.created_at,
        )
    })
    .await;

    match result {
        Ok(Ok(())) => StatusCode::NO_CONTENT.into_response(),
        Ok(Err(e)) => e.into_response(),
        Err(e) => fail(StatusCode::INTERNAL_SERVER_ERROR, "panic", e.to_string()),
    }
}

async fn delete_handler(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
    axum::extract::Path(id): axum::extract::Path<String>,
) -> Response {
    if !authorized(headers.get(axum::http::header::AUTHORIZATION), &state.token) {
        return fail(StatusCode::UNAUTHORIZED, "unauthorized", "missing or invalid bearer token");
    }
    let index = state.index.clone();
    let result = tokio::task::spawn_blocking(move || index.delete_conversation(&id)).await;
    match result {
        Ok(Ok(())) => StatusCode::NO_CONTENT.into_response(),
        Ok(Err(e)) => e.into_response(),
        Err(e) => fail(StatusCode::INTERNAL_SERVER_ERROR, "panic", e.to_string()),
    }
}

/// Map an inference failure onto a status the caller can act on.
impl IntoResponse for InferenceError {
    fn into_response(self) -> Response {
        let (status, code) = match &self {
            InferenceError::Unavailable(_) => (StatusCode::SERVICE_UNAVAILABLE, "engine_busy"),
            InferenceError::Invalid(_) => (StatusCode::BAD_REQUEST, "invalid_request"),
            InferenceError::Failed(_) => (StatusCode::INTERNAL_SERVER_ERROR, "inference_failed"),
        };
        fail(status, code, self.to_string())
    }
}

/// Both inference routes share the same admission rule: the box runs one
/// inference at a time, and a request that cannot get a slot promptly is told
/// so instead of queueing until the client times out.
async fn admit(
    queue: &tokio::sync::Semaphore,
    wait: std::time::Duration,
) -> Option<tokio::sync::SemaphorePermit<'_>> {
    tokio::time::timeout(wait, queue.acquire()).await.ok()?.ok()
}

/// `POST /v1/embeddings` — OpenAI-shaped, served locally.
async fn embeddings_handler(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
    Json(req): Json<EmbeddingRequest>,
) -> Response {
    if !authorized(headers.get(axum::http::header::AUTHORIZATION), &state.token) {
        return fail(StatusCode::UNAUTHORIZED, "unauthorized", "missing or invalid bearer token");
    }
    let Some(inference) = state.inference.clone() else {
        return fail(StatusCode::SERVICE_UNAVAILABLE, "engine_busy", "embeddings are not enabled on this engine");
    };
    let Some(embedder) = inference.embedder.as_ref() else {
        return fail(StatusCode::SERVICE_UNAVAILABLE, "engine_busy", "embeddings are not enabled on this engine");
    };
    // The model name selects the E5 prefix. `embed` is a passage; `embed-query`
    // is the text you search with. Without the query prefix, E5's asymmetric
    // retrieval loses several points of recall and looks like bad embeddings.
    // A direct `input_type` still wins when present, for callers that reach
    // this service without the gateway in front.
    let mut input_type = req.input_type;
    if let Some(model) = req.model.as_deref() {
        // Accept the alias, the bare model name, and the repository path. See
        // `EMBED_BARE` for why the middle form is the one that actually
        // arrives on the public path.
        let is_embed = matches!(model, "embed") || model == EMBED_MODEL_CODE || model == EMBED_BARE;
        let is_query = matches!(model, "embed-query")
            || model == EMBED_QUERY_MODEL_CODE
            || model == EMBED_QUERY_BARE;
        match (is_embed, is_query) {
            (true, _) => {}
            (_, true) => input_type = InputType::Query,
            _ => {
                let other = model;
                return fail(
                    StatusCode::BAD_REQUEST,
                    "unknown_model",
                    format!("Unknown model '{other}'. Use embed or embed-query."),
                )
            }
        }
    }
    if let Some(dim) = req.dimensions {
        if dim != embedder.dim() {
            return fail(
                StatusCode::BAD_REQUEST,
                "unsupported_dimensions",
                format!(
                    "embed produces {} dimensions and cannot truncate; requested {dim}",
                    embedder.dim()
                ),
            );
        }
    }
    let parts = req.input.parts();
    if parts.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "invalid_request", "input must contain at least one string");
    }
    // An empty or whitespace-only string embeds to a meaningless vector while
    // still billing tokens — the same footgun rerank refuses for its query.
    // Byte positions are reported so a batch of 50 finds the bad one.
    if let Some(i) = parts.iter().position(|p| p.trim().is_empty()) {
        return fail(
            StatusCode::BAD_REQUEST,
            "invalid_request",
            format!("input[{i}] is empty; every input must contain text"),
        );
    }
    if parts.len() > MAX_INPUTS {
        return fail(
            StatusCode::PAYLOAD_TOO_LARGE,
            "batch_too_large",
            format!("at most {MAX_INPUTS} inputs per request, got {}", parts.len()),
        );
    }

    // Prefix + count. The model's own tokenizer truncates at 512, so the
    // unbounded count is what feeds the ledger and the `truncated` flag.
    let mut prefixed: Vec<String> = Vec::with_capacity(parts.len());
    let mut truncated_flags: Vec<bool> = Vec::with_capacity(parts.len());
    let mut tokens_per_item: Vec<usize> = Vec::with_capacity(parts.len());
    let mut total_tokens = 0usize;
    for part in &parts {
        let raw = embedder.count_tokens(part);
        let processed = embed::processed_tokens(raw);
        total_tokens += processed;
        truncated_flags.push(raw > processed);
        tokens_per_item.push(processed);
        prefixed.push(format!("{}{}", input_type.prefix(), part));
    }
    if total_tokens > MAX_REQUEST_TOKENS {
        return fail(
            StatusCode::PAYLOAD_TOO_LARGE,
            "batch_too_large",
            format!(
                "at most {MAX_REQUEST_TOKENS} tokens per request after truncation, got {total_tokens}"
            ),
        );
    }

    let Some(_permit) = admit(&inference.embed_queue, embed::DEFAULT_QUEUE_WAIT).await else {
        return fail(StatusCode::SERVICE_UNAVAILABLE, "engine_busy", "the embedding queue is full; retry shortly");
    };
    // Move the Arc, not the borrowed session: the blocking task outlives this
    // stack frame, and ONNX work must not run on a runtime worker.
    let background = inference.clone();
    let result = tokio::task::spawn_blocking(move || {
        let embedder = background
            .embedder
            .as_ref()
            .ok_or_else(|| InferenceError::Unavailable("embeddings went away".into()))?;
        embedder.embed_prefixed(&prefixed)
    })
    .await;
    let vectors = match result {
        Ok(Ok(v)) => v,
        Ok(Err(e)) => return e.into_response(),
        Err(e) => return fail(StatusCode::INTERNAL_SERVER_ERROR, "panic", e.to_string()),
    };

    let data = vectors
        .into_iter()
        .enumerate()
        .map(|(index, vector)| {
            let mut vector = vector;
            embed::normalize(&mut vector);
            let (embedding, embedding_base64) = match req.encoding_format {
                EncodingFormat::Float => (Some(vector), None),
                EncodingFormat::Base64 => (None, Some(embed::encode_base64(&vector))),
            };
            EmbeddingResult {
                index,
                embedding,
                embedding_base64,
                truncated: truncated_flags[index],
                tokens: tokens_per_item[index],
            }
        })
        .collect();

    // Echo the alias the caller asked for, so a `embed-query` call is not
    // reported back as `embed` and a client caching by model name cannot
    // mix the two.
    let echoed_model = match req.model.as_deref() {
        Some(m) if m == "embed-query" || m == EMBED_QUERY_MODEL_CODE || m == EMBED_QUERY_BARE => {
            "embed-query"
        }
        _ => "embed",
    };

    Json(EmbeddingResponseBody {
        object: "list",
        data,
        model: echoed_model,
        dimensions: embedder.dim(),
        normalized: true,
        usage: embed::EmbeddingUsage {
            prompt_tokens: total_tokens,
            total_tokens,
        },
    })
    .into_response()
}

/// `POST /v1/rerank` — Cohere-shaped, served locally.
async fn rerank_handler(
    State(state): State<AppState>,
    headers: axum::http::HeaderMap,
    Json(req): Json<RerankRequest>,
) -> Response {
    if !authorized(headers.get(axum::http::header::AUTHORIZATION), &state.token) {
        return fail(StatusCode::UNAUTHORIZED, "unauthorized", "missing or invalid bearer token");
    }
    let Some(inference) = state.inference.clone() else {
        return fail(StatusCode::SERVICE_UNAVAILABLE, "rerank_disabled", "rerank is not enabled on this engine");
    };
    let Some(reranker) = inference.reranker.as_ref() else {
        return fail(StatusCode::SERVICE_UNAVAILABLE, "rerank_disabled", "rerank is not enabled on this engine");
    };

    if let Some(model) = req.model.as_deref() {
        if model != "rerank" && model != reranker.model_code() {
            return fail(
                StatusCode::BAD_REQUEST,
                "unknown_model",
                format!("Unknown model '{model}'. Use rerank."),
            );
        }
    }
    if req.query.trim().is_empty() {
        return fail(StatusCode::BAD_REQUEST, "invalid_request", "query must not be empty");
    }
    if req.documents.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "invalid_request", "documents must not be empty");
    }
    if req.documents.len() > MAX_DOCUMENTS {
        return fail(
            StatusCode::PAYLOAD_TOO_LARGE,
            "batch_too_large",
            format!("at most {MAX_DOCUMENTS} documents per request, got {}", req.documents.len()),
        );
    }

    // Query tokens count once; each document counts once per comparison, which
    // is how a cross-encoder is billed.
    // The query is compared against every document, so its tokens count once
    // per comparison — which is how the model is billed and sized. A document
    // past the 512-token training length is truncated by the tokenizer before
    // the model sees it, so the count is clamped the same way.
    let query_tokens = embed::processed_tokens(reranker.count_tokens(&req.query));
    let mut total_tokens = 0usize;
    for doc in &req.documents {
        total_tokens += query_tokens + embed::processed_tokens(reranker.count_tokens(doc));
    }
    if total_tokens > MAX_REQUEST_TOKENS {
        return fail(
            StatusCode::PAYLOAD_TOO_LARGE,
            "batch_too_large",
            format!(
                "at most {MAX_REQUEST_TOKENS} tokens per request (query + documents), got {total_tokens}"
            ),
        );
    }

    let Some(_permit) = admit(&inference.rerank_queue, std::time::Duration::from_secs(15)).await else {
        return fail(StatusCode::SERVICE_UNAVAILABLE, "engine_busy", "the rerank queue is full; retry shortly");
    };
    let document_count = req.documents.len();
    let background = inference.clone();
    let query = req.query.clone();
    let documents = req.documents.clone();
    let return_documents = req.return_documents.unwrap_or(false);
    let result = tokio::task::spawn_blocking(move || {
        let reranker = background
            .reranker
            .as_ref()
            .ok_or_else(|| InferenceError::Unavailable("rerank went away".into()))?;
        reranker.rerank(&query, &documents, return_documents)
    })
    .await;
    let mut hits = match result {
        Ok(Ok(h)) => h,
        Ok(Err(e)) => return e.into_response(),
        Err(e) => return fail(StatusCode::INTERNAL_SERVER_ERROR, "panic", e.to_string()),
    };
    if let Some(top_n) = req.top_n {
        hits.truncate(top_n);
    }

    let results = hits
        .into_iter()
        .map(|h| RerankResultBody {
            index: h.index,
            relevance_score: h.relevance_score,
            document: h.document.map(|text| embed::RerankDocument { text }),
        })
        .collect();

    // Deterministic, request-shaped; see `embed::rerank_id` for why.
    let id = embed::rerank_id(query_tokens, total_tokens, document_count);

    Json(RerankResponseBody {
        id,
        results,
        usage: embed::RerankUsage {
            prompt_tokens: total_tokens,
            completion_tokens: 0,
            total_tokens,
        },
        meta: embed::RerankMeta {
            api_version: embed::RerankApiVersion { version: "2" },
            billed_units: embed::RerankBilledUnits { input_tokens: total_tokens },
            tokens: embed::RerankTokens { input_tokens: total_tokens, output_tokens: 0 },
        },
    })
    .into_response()
}

/// Unused-import guard: `Query` is kept for future filter params.
#[allow(dead_code)]
fn _assert_query_type(_: Query<()>) {}
