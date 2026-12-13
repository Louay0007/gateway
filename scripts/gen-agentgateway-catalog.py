#!/usr/bin/env python3
"""Generate config/agentgateway/catalog.json from prices/models.yaml.

prices/models.yaml is the single price source for the portal ledger; the
agentgateway catalog is a second consumer (its own realized-cost/budget
pricing). This script is the only sanctioned way to (re)create the catalog:
edit prices, re-run this, commit both. pricing-consistency.test.ts asserts
the two agree, so a stale catalog fails CI instead of silently mispricing.

Rates are USD per million tokens, as stringified numbers, matching the
catalog schema's `rates` shape ({input, output, cacheRead, cacheWrite}).
Limits advertise context 262144 — the same effective window the edge used
to advertise (see edge/server.mjs MODEL_CONTEXT history in git): the
upstream serves 1M, but clients that read /v1/models compact by percentage,
and 256k keeps their histories cheap to prefill.
"""
import json
import pathlib
import sys

try:
    import yaml
except ImportError:
    sys.exit("PyYAML required: python3 -c 'import yaml' failed")

ROOT = pathlib.Path(__file__).resolve().parent.parent
prices = yaml.safe_load((ROOT / "prices/models.yaml").read_text())["models"]

CHAT_LIMITS = {"context": 262144, "output": 65536}
CHAT_MODEL = {
    "limits": CHAT_LIMITS,
    "modalities": {"input": ["text", "image", "file"], "output": ["text"]},
    "capabilities": {"toolCall": True, "structuredOutput": True, "reasoning": False},
    "endpoints": ["/chat/completions", "/messages"],
}

models = {}
for name, row in prices.items():
    entry = {
        "rates": {
            "input": str(row["input_per_mtok"]),
            "output": str(row.get("output_per_mtok", 0)),
        }
    }
    if "cache_read_per_mtok" in row:
        entry["rates"]["cacheRead"] = str(row["cache_read_per_mtok"])
    if "cache_write_5m_per_mtok" in row:
        entry["rates"]["cacheWrite"] = str(row["cache_write_5m_per_mtok"])
    if row.get("mode") == "embedding":
        entry["limits"] = {"context": 512}
        entry["modalities"] = {"input": ["text"], "output": ["embedding"]}
        entry["capabilities"] = {"embedding": True}
        entry["endpoints"] = ["/embeddings"]
    elif row.get("mode") == "rerank":
        entry["limits"] = {"context": 512}
        entry["modalities"] = {"input": ["text"], "output": ["text"]}
        entry["capabilities"] = {"rerank": True}
        entry["endpoints"] = ["/rerank"]
    else:
        entry.update(CHAT_MODEL)
    models[name] = entry

catalog = {"providers": {"custom": {"models": models}}}
out = ROOT / "config/agentgateway/catalog.json"
out.write_text(json.dumps(catalog, indent=2) + "\n")
print(f"wrote {out} ({len(models)} models)")
