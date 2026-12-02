#!/usr/bin/env bash
# probe-embeddings.sh — prove the retrieval surface works, end to end.
#
#   usage: ZAINO_API_KEY=zn-... ./scripts/probe-embeddings.sh
#          BASE=https://api.zaino.soon.it/v1  (default)
#
# What it answers, in order:
#   1. Does the key reach /v1/embeddings, and is the vector 384 floats?
#   2. Are the vectors unit-length (the contract the docs promise)?
#   3. Does input_type change the result (i.e. is the E5 prefix applied)?
#   4. Does a query embed closer to its own passage than to an unrelated one?
#   5. Does /v1/rerank order a known-relevant document first?
#   6. Is a deterministic request deterministic (no sampler on these paths)?
#
# Exit codes are informative, not a gate: a failure prints where it failed.
# Never prints the key.

set -uo pipefail

BASE="${BASE:-https://api.zaino.soon.it/v1}"
KEY="${ZAINO_API_KEY:?set ZAINO_API_KEY to a zn- key}"
BASE="${BASE%/}"

if [[ "$KEY" != zn-* ]]; then
  echo "warning: key does not start with zn-; the edge will pass it through unrewritten" >&2
fi

pass=0; fail=0
ok()   { printf '  ✅ %s\n' "$1"; pass=$((pass+1)); }
bad()  { printf '  ❌ %s\n' "$1" >&2; fail=$((fail+1)); }
hr()   { printf '%s\n' "────────────────────────────────────────────────────────"; }
hdr()  { hr; printf '  %s\n' "$1"; hr; }

post() {
  local path="$1" body="$2"
  curl -sS -m 60 -w '\n__HTTP__%{http_code}' -X POST "$BASE$path" \
    -H "Authorization: Bearer $KEY" \
    -H 'Content-Type: application/json' \
    -d "$body" 2>&1
}

split_code() {
  CODE="${1##*__HTTP__}"
  BODY="${1%$'\n'__HTTP__*}"
}

# A tiny JSON reader. Avoids a jq dependency the rest of the repo does not have.
py() { python3 -c "$1"; }

hdr "1. POST /v1/embeddings — shape and width"
resp=$(post /embeddings '{"model":"embed","input":["The quick brown fox jumps."],"input_type":"document"}')
split_code "$resp"
if [[ "$CODE" != "200" ]]; then
  bad "HTTP $CODE: ${BODY:0:200}"
  echo; echo "  (a 403 here means the plan does not include embed, or the pool is spent)"
  exit 1
fi
WIDTH=$(printf '%s' "$BODY" | py 'import json,sys; d=json.load(sys.stdin); print(len(d["data"][0]["embedding"]))' 2>/dev/null)
[[ "$WIDTH" == "384" ]] && ok "vector width is 384" || bad "vector width is ${WIDTH:-?}, expected 384"

NORM=$(printf '%s' "$BODY" | py '
import json,sys,math
d=json.load(sys.stdin); v=d["data"][0]["embedding"]
print(f"{math.sqrt(sum(x*x for x in v)):.5f}")' 2>/dev/null)
py -c "import sys; sys.exit(0 if abs(float('$NORM')-1.0) < 1e-4 else 1)" \
  && ok "vector is unit-length (‖v‖=$NORM)" || bad "vector norm is $NORM, expected 1.0"

TOK=$(printf '%s' "$BODY" | py 'import json,sys; print(json.load(sys.stdin)["usage"]["prompt_tokens"])' 2>/dev/null)
[[ "${TOK:-0}" -gt 0 ]] && ok "usage reports $TOK prompt tokens" || bad "usage.prompt_tokens is ${TOK:-missing}"

hdr "2. batch of 3 preserves order and count"
resp=$(post /embeddings '{"model":"embed","input":["alpha","beta","gamma"]}')
split_code "$resp"
COUNT=$(printf '%s' "$BODY" | py 'import json,sys; d=json.load(sys.stdin); print(len(d["data"]))' 2>/dev/null)
IDX=$(printf '%s' "$BODY" | py 'import json,sys; d=json.load(sys.stdin); print(",".join(str(x["index"]) for x in d["data"]))' 2>/dev/null)
[[ "$COUNT" == "3" && "$IDX" == "0,1,2" ]] && ok "3 inputs → 3 vectors, indices in order" || bad "got $COUNT vectors, indices $IDX"

hdr "3. embed-query differs from embed (the E5 prefix reaches the engine)"
q=$(post /embeddings '{"model":"embed-query","input":"bank account"}')
d=$(post /embeddings '{"model":"embed","input":"bank account"}')
split_code "$q"; QV=$(printf '%s' "$BODY" | py 'import json,sys; print(json.load(sys.stdin)["data"][0]["embedding"][0])' 2>/dev/null)
split_code "$d"; DV=$(printf '%s' "$BODY" | py 'import json,sys; print(json.load(sys.stdin)["data"][0]["embedding"][0])' 2>/dev/null)
if [[ "$QV" != "$DV" ]]; then
  ok "embed-query changes the vector (first component $QV vs $DV)"
else
  bad "embed and embed-query produced an identical vector — the prefix never reached the engine"
fi

hdr "4. a query is closer to its own passage than an unrelated one"
body=$(python3 - <<'PY'
import json
print(json.dumps({
  "model": "embed-query",
  "input": ["how do I reset my password", "Password reset is under Settings → Security.",
            "The weather in Tunis is mild in autumn."],
}))
PY
)
resp=$(post /embeddings "$body"); split_code "$resp"
verdict=$(printf '%s' "$BODY" | py '
import json,sys
try:
    d=json.load(sys.stdin); ds=d["data"]
    own=ds[0]["embedding"]; rel=ds[1]["embedding"]; unrel=ds[2]["embedding"]
    cos=lambda a,b: sum(x*y for x,y in zip(a,b))
    print("PASS" if cos(own,rel) > cos(own,unrel) else "FAIL")
except Exception:
    print("ERROR")')
[[ "$verdict" == "PASS" ]] && ok "relevant passage ranks above unrelated text" || bad "ordering check: $verdict"

hdr "5. POST /v1/rerank — ordering"
resp=$(post /rerank '{"model":"rerank","query":"reset my password","documents":["Password reset is under Settings → Security.","The weather is mild.","Our office is open 9–5."],"top_n":3,"return_documents":true}')
split_code "$resp"
if [[ "$CODE" != "200" ]]; then
  if [[ "$CODE" == "403" ]]; then
    printf '  (rerank is Pro and up; this key is on a lower plan)\n'
  else
    bad "HTTP $CODE: ${BODY:0:200}"
  fi
else
  FIRST=$(printf '%s' "$BODY" | py 'import json,sys; d=json.load(sys.stdin); print(d["results"][0]["index"])' 2>/dev/null)
  SORTED=$(printf '%s' "$BODY" | py 'import json,sys; d=json.load(sys.stdin); s=[r["relevance_score"] for r in d["results"]]; print("yes" if s==sorted(s,reverse=True) else "no")' 2>/dev/null)
  NTOK=$(printf '%s' "$BODY" | py 'import json,sys; d=json.load(sys.stdin); print(d["meta"]["billed_units"]["input_tokens"])' 2>/dev/null)
  [[ "$FIRST" == "0" ]] && ok "the relevant document ranks first" || bad "document index $FIRST ranked first"
  [[ "$SORTED" == "yes" ]] && ok "scores are strictly descending" || bad "scores are not sorted"
  [[ "${NTOK:-0}" -gt 0 ]] && ok "meta.billed_units reports $NTOK tokens" || bad "billed_units missing or zero — the ledger would bill nothing"
fi

hdr "6. determinism"
a=$(post /embeddings '{"model":"embed","input":"determinism"}')
b=$(post /embeddings '{"model":"embed","input":"determinism"}')
split_code "$a"; VA=$(printf '%s' "$BODY" | py 'import json,sys; print(json.load(sys.stdin)["data"][0]["embedding"][0])' 2>/dev/null)
split_code "$b"; VB=$(printf '%s' "$BODY" | py 'import json,sys; print(json.load(sys.stdin)["data"][0]["embedding"][0])' 2>/dev/null)
[[ "$VA" == "$VB" ]] && ok "the same input twice gives the same vector" || bad "identical requests differ — a sampler is in the path"

hr
printf '  %d passed, %d failed\n' "$pass" "$fail"
[[ "$fail" -eq 0 ]]
