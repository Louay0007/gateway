//! Embeddings and reranking, served locally.
//!
//! WHY THIS LIVES IN THE ENGINE AND NOT IN THE GATEWAY. The upstream we resell
//! (`aipilot-api`) serves chat only: `POST /v1/embeddings` answers 404 and
//! `/v1/models` lists no embedding model. So there is nothing to forward to.
//! The two options were to buy a second vendor (a vendor dependency, a second
//! invoice, and a second data processor) or to run the model on the box we
//! already operate. This file is the second option: small ONNX models on the
//! CPU, behind the same HTTP surface the rest of the engine already exposes.
//!
//! WHY INFINITY'S WIRE SHAPE. LiteLLM fronts self-hosted inference through its
//! `infinity` adapter, which POSTs `{api_base}/embeddings` and
//! `{api_base}/rerank` and reads `usage.prompt_tokens` from the reply. Speaking
//! that shape means auth, key allowlists, spend logs and the token pool keep
//! exactly one owner — LiteLLM — and this file only computes vectors.
//!
//! WHY THE DIMENSION IS A CONSTANT. 384 is a published API contract: a
//! customer stores these vectors in their own database and compares them
//! later. Changing it silently would corrupt every index built against us, so
//! `dimensions` must match exactly or the request is refused.
//!
//! WHY NOTHING IS LOGGED. The inputs are customer documents. Logs carry counts
//! and lengths, never text, matching the edge's "never log a credential" rule.

use std::sync::{Mutex, MutexGuard};

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine as _;
use fastembed::{
    EmbeddingModel, RerankInitOptions, RerankerModel, TextEmbedding, TextInitOptions, TextRerank,
};
use ort::session::builder::AutoDevicePolicy;
use serde::{Deserialize, Serialize};
use tokenizers::Tokenizer;

/// The published vector size for `embed`. Permanent: see the module note.
pub const EMBED_DIM: usize = 384;

/// The model behind `embed`. Multilingual (FR/AR/EN), 384d, ~0.5 GB resident.
pub const EMBED_MODEL_CODE: &str = "intfloat/multilingual-e5-small";

/// A query-spelled call, so the E5 `query: ` prefix is applied without a
/// request field LiteLLM would drop.
///
/// WHY THIS EXISTS AND NOT AN `input_type` FIELD. LiteLLM fronting a
/// self-hosted embedding server filters request params to its OpenAI
/// whitelist (`drop_params: true` is already set globally, so an unknown key
/// vanishes silently rather than erroring). A custom `input_type` therefore
/// never reaches this service through the gateway, no matter what the docs
/// say. The model NAME always reaches it — LiteLLM forwards `model` verbatim
/// — so the distinction is expressed there: `embed` embeds passages,
/// `embed-query` embeds the text you search WITH.
pub const EMBED_QUERY_MODEL_CODE: &str = "intfloat/multilingual-e5-small-query";

/// The bare names the gateway forwards.
///
/// WHY BOTH FORMS. LiteLLM is configured with `model: infinity/<name>` and
/// hands this service the part after the provider prefix. A caller reaching
/// the engine directly uses the repository path. Accepting both means the
/// prefix decision works on either path, and a LiteLLM upgrade that changes
/// which half it forwards does not silently switch every query to a passage.
pub const EMBED_BARE: &str = "multilingual-e5-small";
pub const EMBED_QUERY_BARE: &str = "multilingual-e5-small-query";
/// The model behind `rerank`.
pub const RERANK_MODEL_CODE: &str = "jinaai/jina-reranker-v2-base-multilingual";

/// Per-text truncation. The models were trained at 512; anything past it is
/// dropped by the tokenizer rather than fed to a model that would mis-score it.
pub const MAX_TOKENS_PER_TEXT: usize = 512;

/// Inputs per embedding request. A batch larger than this is a bulk job, and
/// the box serves interactive traffic too.
pub const MAX_INPUTS: usize = 64;

/// Documents per rerank request.
pub const MAX_DOCUMENTS: usize = 50;

/// Tokens (query + documents, or all embedding inputs) per request.
pub const MAX_REQUEST_TOKENS: usize = 32_768;

/// How long a request waits for the single inference slot before giving up.
pub const DEFAULT_QUEUE_WAIT: std::time::Duration = std::time::Duration::from_secs(5);

/// E5 is trained with these prefixes, and the model card is explicit that they
/// are required. Omitting them costs several points of recall, which the
/// customer would read as "the embeddings are bad".
pub const QUERY_PREFIX: &str = "query: ";
pub const DOCUMENT_PREFIX: &str = "passage: ";

#[derive(Debug, thiserror::Error)]
pub enum InferenceError {
    #[error("model unavailable: {0}")]
    Unavailable(String),
    #[error("model inference failed: {0}")]
    Failed(String),
    #[error("invalid request: {0}")]
    Invalid(String),
}

pub type Result<T> = std::result::Result<T, InferenceError>;

/// Lock without letting one poisoned call take the service down. A panic in a
/// previous inference must not make every later request fail forever; the
/// session state is rebuilt from disk on restart if it is truly broken.
fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Which E5 prefix to apply.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum InputType {
    /// The text you search WITH. Applied by `embed-query`, or by an explicit
    /// `input_type: "query"` for callers that reach the engine directly.
    Query,
    /// A passage in the corpus. The default: a caller embedding documents
    /// and never saying which kind it is means passages.
    #[default]
    Document,
}

impl InputType {
    pub fn prefix(self) -> &'static str {
        match self {
            Self::Query => QUERY_PREFIX,
            Self::Document => DOCUMENT_PREFIX,
        }
    }
}

/// One embedding result.
#[derive(Debug, Clone, Serialize)]
pub struct EmbeddingResult {
    pub index: usize,
    /// Raw vector when `encoding_format` is `float`; base64 otherwise.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub embedding: Option<Vec<f32>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub embedding_base64: Option<String>,
    /// True when more than `MAX_TOKENS_PER_TEXT` tokens were supplied and the
    /// tail was dropped before inference.
    pub truncated: bool,
    /// Tokens actually processed for this item, i.e. `min(raw, 512)`.
    pub tokens: usize,
}

/// The embedder. One session, serialised by `Mutex` — ONNX Runtime sessions are
/// not safely run concurrently, and a single-threaded session is what fits the
/// box. Requests queue in the handler, not here.
pub struct Embedder {
    model: Mutex<TextEmbedding>,
    /// Untruncated clone, used only to COUNT tokens. The model's own tokenizer
    /// truncates at 512, so counting with it could never report `truncated`.
    counter: Mutex<Tokenizer>,
    dim: usize,
    code: &'static str,
}

impl Embedder {
    pub fn load(cache_dir: &std::path::Path) -> Result<Self> {
        let model = TextEmbedding::try_new(
            TextInitOptions::new(EmbeddingModel::MultilingualE5Small)
                .with_cache_dir(cache_dir.to_path_buf())
                .with_max_length(MAX_TOKENS_PER_TEXT)
                // One thread: the handler already admits one inference at a
                // time, so extra intra-op threads would only thrash a 2-vCPU
                // box and steal cycles from chat.
                .with_intra_threads(1)
                // CPU ONLY. `AutoDevicePolicy::MaxEfficiency` (the default)
                // registers CoreML on macOS, and onnxruntime's CoreML provider
                // links against a macOS-15+ symbol that is absent from the
                // runtime we ship — a release build then segfaults the moment
                // it touches the session. Production is a Linux container and
                // would not hit it, but a developer's macOS build would, and
                // the fix is also the correct policy: this service is sized
                // and costed for the CPU it is given.
                .with_auto_device(AutoDevicePolicy::PreferCPU),
        )
        .map_err(|e| InferenceError::Unavailable(e.to_string()))?;

        // The session's tokenizer truncates at MAX_TOKENS_PER_TEXT, which is
        // correct for the model and useless for counting. This clone has
        // truncation switched off so `count_tokens` can see the real length.
        let mut counter = model.tokenizer.clone();
        counter
            .with_truncation(None)
            .map_err(|e| InferenceError::Unavailable(e.to_string()))?;

        let info = TextEmbedding::get_model_info(&EmbeddingModel::MultilingualE5Small)
            .map_err(|e| InferenceError::Unavailable(e.to_string()))?;
        Ok(Self {
            model: Mutex::new(model),
            counter: Mutex::new(counter),
            dim: info.dim,
            code: EMBED_MODEL_CODE,
        })
    }

    pub fn dim(&self) -> usize {
        self.dim
    }

    pub fn model_code(&self) -> &'static str {
        self.code
    }

    /// Count tokens WITHOUT truncation. Cheap (a few hundred microseconds) and
    /// exact, which is what the ledger and the `truncated` flag need.
    pub fn count_tokens(&self, text: &str) -> usize {
        let tokenizer = lock(&self.counter);
        match tokenizer.encode(text, true) {
            Ok(encoding) => encoding.len(),
            // A tokenizer failure is not worth failing the request over: the
            // model will still embed the text, and the count is only used for
            // billing and the truncation flag.
            Err(_) => 0,
        }
    }

    /// Embed already-truncated texts. `texts` must be prefixed by the caller.
    pub fn embed_prefixed(&self, texts: &[String]) -> Result<Vec<Vec<f32>>> {
        if texts.is_empty() {
            return Ok(Vec::new());
        }
        let mut model = lock(&self.model);
        let vectors = model
            .embed(texts, Some(texts.len()))
            .map_err(|e| InferenceError::Failed(e.to_string()))?;
        if vectors.len() != texts.len() {
            return Err(InferenceError::Failed(format!(
                "model returned {} vectors for {} inputs",
                vectors.len(),
                texts.len()
            )));
        }
        Ok(vectors)
    }
}

/// One rerank hit, in the caller's original document positions.
#[derive(Debug, Clone, Serialize)]
pub struct RerankHit {
    pub index: usize,
    pub relevance_score: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub document: Option<String>,
}

/// The reranker. Same serialisation rule as `Embedder`.
pub struct Reranker {
    model: Mutex<TextRerank>,
    counter: Mutex<Tokenizer>,
    code: &'static str,
}

impl Reranker {
    pub fn load(cache_dir: &std::path::Path) -> Result<Self> {
        let model = TextRerank::try_new(
            RerankInitOptions::new(RerankerModel::JINARerankerV2BaseMultilingual)
                .with_cache_dir(cache_dir.to_path_buf())
                .with_max_length(MAX_TOKENS_PER_TEXT)
                .with_intra_threads(1)
                // CPU only, for the reason stated on the embedder.
                .with_auto_device(AutoDevicePolicy::PreferCPU),
        )
        .map_err(|e| InferenceError::Unavailable(e.to_string()))?;

        let mut counter = model.tokenizer.clone();
        counter
            .with_truncation(None)
            .map_err(|e| InferenceError::Unavailable(e.to_string()))?;

        Ok(Self {
            model: Mutex::new(model),
            counter: Mutex::new(counter),
            code: RERANK_MODEL_CODE,
        })
    }

    pub fn model_code(&self) -> &'static str {
        self.code
    }

    pub fn count_tokens(&self, text: &str) -> usize {
        let tokenizer = lock(&self.counter);
        match tokenizer.encode(text, true) {
            Ok(encoding) => encoding.len(),
            Err(_) => 0,
        }
    }

    /// Score `documents` against `query`. Returns one hit per document, sorted
    /// best-first, with ties broken by the original index so the answer is
    /// deterministic across identical requests.
    pub fn rerank(&self, query: &str, documents: &[String], return_documents: bool) -> Result<Vec<RerankHit>> {
        if documents.is_empty() {
            return Ok(Vec::new());
        }
        let borrowed: Vec<&str> = documents.iter().map(String::as_str).collect();
        let mut model = lock(&self.model);
        let scored = model
            .rerank(query, borrowed.as_slice(), return_documents, Some(borrowed.len()))
            .map_err(|e| InferenceError::Failed(e.to_string()))?;

        let mut hits: Vec<RerankHit> = scored
            .into_iter()
            .map(|r| RerankHit {
                index: r.index,
                // Cohere/Infinity callers expect 0..1 relevance. These models
                // emit raw logits, so a sigmoid is the documented conversion;
                // rounding at 6dp keeps responses byte-stable for tests.
                relevance_score: round6(sigmoid(f64::from(r.score))),
                document: r.document,
            })
            .collect();
        hits.sort_by(|a, b| {
            b.relevance_score
                .partial_cmp(&a.relevance_score)
                .unwrap_or(std::cmp::Ordering::Equal)
                .then(a.index.cmp(&b.index))
        });
        Ok(hits)
    }
}

/// Everything the engine knows about inference, in one place the router can
/// hold. Each feature is independently optional: a box that cannot hold the
/// reranker still serves embeddings, and `/health` says which is live.
pub struct Inference {
    pub embedder: Option<Embedder>,
    pub reranker: Option<Reranker>,
    pub embed_queue: tokio::sync::Semaphore,
    pub rerank_queue: tokio::sync::Semaphore,
}

impl Inference {
    pub fn new(embedder: Option<Embedder>, reranker: Option<Reranker>) -> Self {
        Self {
            embedder,
            reranker,
            // One inference at a time per model. ONNX sessions are not
            // reentrant and the box has two cores total.
            embed_queue: tokio::sync::Semaphore::new(1),
            rerank_queue: tokio::sync::Semaphore::new(1),
        }
    }
}

/// The OpenAI `encoding_format` values we accept. `base64` is little-endian
/// float32, which is what the OpenAI SDK decodes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EncodingFormat {
    /// What the OpenAI SDK expects unless it asks otherwise.
    #[default]
    Float,
    Base64,
}

/// Base64-encode a vector as little-endian f32, per OpenAI's `encoding_format`.
pub fn encode_base64(vector: &[f32]) -> String {
    let mut bytes = Vec::with_capacity(vector.len() * 4);
    for value in vector {
        bytes.extend_from_slice(&value.to_le_bytes());
    }
    BASE64.encode(bytes)
}

/// L2-normalise in place. E5's cosine similarity assumes unit vectors, and a
/// caller who forgets to normalise would see ranking drift on long texts.
pub fn normalize(vector: &mut [f32]) -> f32 {
    let norm = vector
        .iter()
        .map(|v| f64::from(*v) * f64::from(*v))
        .sum::<f64>()
        .sqrt();
    if norm > 0.0 {
        let scale = (1.0 / norm) as f32;
        for v in vector.iter_mut() {
            *v *= scale;
        }
    }
    norm as f32
}

/// Standard logistic function, clamped so an extreme logit cannot produce
/// infinity or NaN in a JSON body.
pub fn sigmoid(logit: f64) -> f64 {
    if logit >= 0.0 {
        let z = (-logit).exp();
        1.0 / (1.0 + z)
    } else {
        let z = logit.exp();
        z / (1.0 + z)
    }
}

pub fn round6(value: f64) -> f64 {
    (value * 1_000_000.0).round() / 1_000_000.0
}

/// The opaque handle a rerank response carries.
///
/// A FUNCTION OF THE REQUEST ONLY — token counts and document count. No
/// counter, no clock, no RNG, so two identical requests return the same id and
/// a caller (or a test) can treat the whole response as reproducible. Cohere
/// documents `id` as opaque, so determinism is permitted and is the more
/// useful property here.
pub fn rerank_id(query_tokens: usize, total_tokens: usize, document_count: usize) -> String {
    format!(
        "rr_{:016x}",
        (query_tokens as u64) << 32 ^ total_tokens as u64 ^ document_count as u64
    )
}

/// Tokens that will actually be processed for one text.
pub fn processed_tokens(raw: usize) -> usize {
    raw.min(MAX_TOKENS_PER_TEXT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_is_little_endian_float32() {
        let encoded = encode_base64(&[1.0, -2.0]);
        let bytes = BASE64.decode(encoded).unwrap();
        assert_eq!(bytes.len(), 8);
        assert_eq!(f32::from_le_bytes(bytes[0..4].try_into().unwrap()), 1.0);
        assert_eq!(f32::from_le_bytes(bytes[4..8].try_into().unwrap()), -2.0);
    }

    #[test]
    fn normalize_gives_unit_length() {
        let mut v = vec![3.0f32, 4.0];
        let n = normalize(&mut v);
        assert!((n - 5.0).abs() < 1e-5);
        let length = v.iter().map(|x| x * x).sum::<f32>().sqrt();
        assert!((length - 1.0).abs() < 1e-6);
    }

    #[test]
    fn normalize_leaves_a_zero_vector_alone() {
        let mut v = vec![0.0f32; 384];
        normalize(&mut v);
        assert!(v.iter().all(|x| *x == 0.0));
    }

    #[test]
    fn sigmoid_is_stable_at_the_extremes() {
        assert!(sigmoid(-1e9).is_finite());
        assert!(sigmoid(1e9).is_finite());
        assert!((sigmoid(0.0) - 0.5).abs() < 1e-12);
        assert!((sigmoid(1e9) - 1.0).abs() < 1e-12);
    }

    #[test]
    fn processed_tokens_clamps_at_the_training_length() {
        assert_eq!(processed_tokens(10), 10);
        assert_eq!(processed_tokens(512), 512);
        assert_eq!(processed_tokens(513), 512);
        assert_eq!(processed_tokens(1_000_000), 512);
    }

    #[test]
    fn input_type_defaults_to_document() {
        assert_eq!(InputType::default(), InputType::Document);
        assert_eq!(InputType::Query.prefix(), "query: ");
        assert_eq!(InputType::Document.prefix(), "passage: ");
    }

    #[test]
    fn round6_is_six_places() {
        assert_eq!(round6(0.12345678), 0.123457);
        assert_eq!(round6(1.0), 1.0);
    }

    #[test]
    fn rerank_id_is_deterministic_and_request_shaped() {
        let a = rerank_id(12, 340, 5);
        let b = rerank_id(12, 340, 5);
        assert_eq!(a, b, "identical inputs must yield the same id");
        assert!(a.starts_with("rr_"));
        // A different request gets a different id — the property a counter
        // would also give, but without making identical calls differ.
        assert_ne!(a, rerank_id(12, 341, 5));
        assert_ne!(a, rerank_id(13, 340, 5));
        assert_ne!(a, rerank_id(12, 340, 6));
    }
}

// ─────────────────────────────────────────────────────────────────────────
// Wire types. These are the request/response shapes LiteLLM's `infinity`
// adapter and OpenAI/Cohere clients expect; the handlers in `api.rs` only
// validate and marshal.
// ─────────────────────────────────────────────────────────────────────────

/// `POST /v1/embeddings`. `input` may be one string or an array of them.
#[derive(Debug, Deserialize)]
#[serde(untagged)]
pub enum EmbeddingInput {
    One(String),
    Many(Vec<String>),
}

impl EmbeddingInput {
    pub fn parts(&self) -> Vec<&str> {
        match self {
            Self::One(s) => vec![s.as_str()],
            Self::Many(v) => v.iter().map(String::as_str).collect(),
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct EmbeddingRequest {
    #[serde(default)]
    pub model: Option<String>,
    pub input: EmbeddingInput,
    #[serde(default)]
    pub input_type: InputType,
    #[serde(default)]
    pub encoding_format: EncodingFormat,
    #[serde(default)]
    pub dimensions: Option<usize>,
}

#[derive(Debug, Serialize)]
pub struct EmbeddingUsage {
    pub prompt_tokens: usize,
    pub total_tokens: usize,
}

#[derive(Debug, Serialize)]
pub struct EmbeddingResponseBody {
    pub object: &'static str,
    pub data: Vec<EmbeddingResult>,
    pub model: &'static str,
    pub dimensions: usize,
    /// True: every vector is L2-normalised before it leaves this service.
    pub normalized: bool,
    pub usage: EmbeddingUsage,
}

/// `POST /v1/rerank`.
#[derive(Debug, Deserialize)]
pub struct RerankRequest {
    #[serde(default)]
    pub model: Option<String>,
    pub query: String,
    pub documents: Vec<String>,
    #[serde(default)]
    pub top_n: Option<usize>,
    #[serde(default)]
    pub return_documents: Option<bool>,
}

#[derive(Debug, Serialize)]
pub struct RerankDocument {
    pub text: String,
}

#[derive(Debug, Serialize)]
pub struct RerankResultBody {
    pub index: usize,
    pub relevance_score: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub document: Option<RerankDocument>,
}

#[derive(Debug, Serialize)]
pub struct RerankBilledUnits {
    pub input_tokens: usize,
}

#[derive(Debug, Serialize)]
pub struct RerankTokens {
    pub input_tokens: usize,
    pub output_tokens: usize,
}

#[derive(Debug, Serialize)]
pub struct RerankMeta {
    pub api_version: RerankApiVersion,
    pub billed_units: RerankBilledUnits,
    pub tokens: RerankTokens,
}

#[derive(Debug, Serialize)]
pub struct RerankApiVersion {
    pub version: &'static str,
}

#[derive(Debug, Serialize)]
pub struct RerankUsage {
    pub prompt_tokens: usize,
    pub completion_tokens: usize,
    pub total_tokens: usize,
}

#[derive(Debug, Serialize)]
pub struct RerankResponseBody {
    pub id: String,
    pub results: Vec<RerankResultBody>,
    pub usage: RerankUsage,
    /// Cohere's `meta`, which is where LiteLLM's rerank path looks for the
    /// billable token count. Emitting both shapes is deliberate: one adapter
    /// reads `meta`, another reads `usage`, and a missing one bills zero.
    pub meta: RerankMeta,
}
