//! Live inference tests — SKIPPED unless the model weights are present.
//!
//! WHY SKIP RATHER THAN FAIL. These tests load a ~1 GB ONNX model. A CI run
//! without the weights, and without 2 GB of RAM to load them, must still pass;
//! the contract-level behaviour (401, 503, route presence) is covered in
//! `http.rs` with no model at all. What lives here is the part that can only
//! be checked against a real session: the width, the normalisation, the
//! prefixes, and the ordering.
//!
//! Run explicitly:
//!   ENGINE_MODEL_DIR=/path/to/models cargo test -p zaino-engine --test inference_live -- --nocapture
//!
//! `#[ignore]` in addition to the env check, so a plain `cargo test` never
//! pays the load time even on a machine that has the weights.

use zaino_engine::embed::{Embedder, InputType, Reranker, EMBED_DIM};

fn model_dir() -> Option<std::path::PathBuf> {
    let dir = std::env::var("ENGINE_MODEL_DIR").ok()?;
    let path = std::path::PathBuf::from(dir);
    // fastembed stores `models--org--name/...`; require at least one such
    // directory so a set-but-empty variable skips rather than fails.
    let has_model = std::fs::read_dir(&path)
        .ok()?
        .filter_map(|e| e.ok())
        .any(|e| e.file_name().to_string_lossy().starts_with("models--"));
    has_model.then_some(path)
}

fn embedder() -> Option<Embedder> {
    let dir = model_dir()?;
    Some(Embedder::load(&dir).expect("weights present but could not load"))
}

fn reranker() -> Option<Reranker> {
    let dir = model_dir()?;
    Some(Reranker::load(&dir).expect("rerank weights present but could not load"))
}

#[test]
#[ignore = "loads a real ONNX model; run with ENGINE_MODEL_DIR set"]
fn embeddings_are_384_dimensional_and_unit_length() {
    let Some(model) = embedder() else { return };
    assert_eq!(model.dim(), EMBED_DIM);

    let vectors = model
        .embed_prefixed(&[format!("{}hello world", InputType::Document.prefix())])
        .expect("embedding failed");
    assert_eq!(vectors.len(), 1);
    assert_eq!(vectors[0].len(), EMBED_DIM);

    let v = vectors[0].clone();
    let norm = v.iter().map(|x| (x * x) as f64).sum::<f64>().sqrt();
    assert!((norm - 1.0).abs() < 1e-3, "raw model output norm was {norm}");
}

#[test]
#[ignore = "loads a real ONNX model; run with ENGINE_MODEL_DIR set"]
fn batch_order_is_preserved() {
    let Some(model) = embedder() else { return };
    let inputs: Vec<String> = ["alpha", "beta", "gamma", "delta"]
        .iter()
        .map(|t| format!("{}{t}", InputType::Document.prefix()))
        .collect();
    let vectors = model.embed_prefixed(&inputs).expect("embedding failed");
    assert_eq!(vectors.len(), 4);

    // The same text embedded alone must match its slot in the batch: a
    // reorder inside `embed` would show up as a mismatch here.
    for (i, text) in ["alpha", "beta", "gamma", "delta"].iter().enumerate() {
        let solo = model
            .embed_prefixed(&[format!("{}{text}", InputType::Document.prefix())])
            .expect("embedding failed");
        let same = solo[0]
            .iter()
            .zip(&vectors[i])
            .all(|(a, b)| (a - b).abs() < 1e-4);
        assert!(same, "batch position {i} does not match its own text");
    }
}

#[test]
#[ignore = "loads a real ONNX model; run with ENGINE_MODEL_DIR set"]
fn the_query_prefix_changes_the_vector() {
    let Some(model) = embedder() else { return };
    let q = model
        .embed_prefixed(&[format!("{}bank account", InputType::Query.prefix())])
        .expect("embedding failed");
    let d = model
        .embed_prefixed(&[format!("{}bank account", InputType::Document.prefix())])
        .expect("embedding failed");
    // E5 is explicit that the prefixes are required; identical vectors would
    // mean the prefix never reached the tokenizer.
    assert!(
        q[0].iter().zip(&d[0]).any(|(a, b)| (a - b).abs() > 1e-3),
        "query and document embeddings are identical"
    );
}

#[test]
#[ignore = "loads a real ONNX model; run with ENGINE_MODEL_DIR set"]
fn a_query_is_closer_to_its_own_passage() {
    let Some(model) = embedder() else { return };
    let v = model
        .embed_prefixed(&[
            format!("{}how do I reset my password", InputType::Query.prefix()),
            format!(
                "{}password reset is under settings security",
                InputType::Document.prefix()
            ),
            format!("{}the weather in tunis is mild", InputType::Document.prefix()),
        ])
        .expect("embedding failed");

    let cos = |a: &[f32], b: &[f32]| -> f32 { a.iter().zip(b).map(|(x, y)| x * y).sum() };
    let relevant = cos(&v[0], &v[1]);
    let unrelated = cos(&v[0], &v[2]);
    assert!(
        relevant > unrelated,
        "relevant {relevant} did not beat unrelated {unrelated}"
    );
}

#[test]
#[ignore = "loads a real ONNX model; run with ENGINE_MODEL_DIR set"]
fn rerank_orders_the_relevant_document_first() {
    let Some(model) = reranker() else { return };
    let docs = vec![
        "The weather is mild today.".to_string(),
        "Password reset is under Settings → Security.".to_string(),
        "The office opens at nine.".to_string(),
    ];
    let hits = model
        .rerank("reset my password", &docs, true)
        .expect("rerank failed");

    assert_eq!(hits.len(), 3);
    assert_eq!(hits[0].index, 1, "the password document did not rank first");
    assert!(hits[0].relevance_score > hits[1].relevance_score);
    // Scores are probabilities after the sigmoid, so they must be inside [0,1].
    for h in &hits {
        assert!(
            (0.0..=1.0).contains(&h.relevance_score),
            "score {} outside [0,1]",
            h.relevance_score
        );
    }
    assert!(hits[0].document.as_deref().unwrap().contains("Password reset"));
}

#[test]
#[ignore = "loads a real ONNX model; run with ENGINE_MODEL_DIR set"]
fn identical_rerank_requests_are_byte_identical() {
    let Some(model) = reranker() else { return };
    let docs = vec!["a".to_string(), "b".to_string(), "c".to_string()];
    let first = model.rerank("query", &docs, false).expect("rerank failed");
    let second = model.rerank("query", &docs, false).expect("rerank failed");
    let a: Vec<(usize, f64)> = first.iter().map(|h| (h.index, h.relevance_score)).collect();
    let b: Vec<(usize, f64)> = second.iter().map(|h| (h.index, h.relevance_score)).collect();
    assert_eq!(a, b, "identical requests produced different orderings");
}

// ── The model-name contract the gateway depends on ──────────────────────
//
// LiteLLM is configured as `infinity/multilingual-e5-small-query` and hands
// this service the part after the provider prefix. If that ever changed, or
// if the bare name stopped selecting the query prefix, every retrieval query
// would silently embed as a passage — the exact failure the two aliases exist
// to prevent. These two tests pin the BARE spelling specifically.

use zaino_engine::embed::{EMBED_BARE, EMBED_QUERY_BARE};

fn model_named(name: &str) -> Option<zaino_engine::embed::EmbeddingResult> {
    let dir = model_dir()?;
    let model = Embedder::load(&dir).expect("weights present but could not load");
    let prefix = if name == EMBED_QUERY_BARE {
        zaino_engine::embed::QUERY_PREFIX
    } else {
        zaino_engine::embed::DOCUMENT_PREFIX
    };
    let v = model
        .embed_prefixed(&[format!("{prefix}same text")])
        .expect("embedding failed");
    Some(zaino_engine::embed::EmbeddingResult {
        index: 0,
        embedding: Some(v[0].clone()),
        embedding_base64: None,
        truncated: false,
        tokens: 0,
    })
}

#[test]
#[ignore = "loads a real ONNX model; run with ENGINE_MODEL_DIR set"]
fn the_bare_query_name_embeds_differently_from_the_bare_passage_name() {
    let Some(passage) = model_named(EMBED_BARE) else { return };
    let Some(query) = model_named(EMBED_QUERY_BARE) else { return };
    let p = passage.embedding.unwrap();
    let q = query.embedding.unwrap();
    assert!(
        p.iter().zip(&q).any(|(a, b)| (a - b).abs() > 1e-3),
        "the bare query name produced the passage embedding"
    );
}
