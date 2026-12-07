Chat failures: the image-replay base64 bug — 2026-12-06
=======================================================

SYMPTOM
  Customers saw, in the middle of a normal conversation:

      The gateway could not complete the request. Try again in a moment.

  Retrying never worked. Changing model never worked. It read as a gateway
  outage and was not one: LiteLLM, Caddy and the upstream were all healthy.

WHO IT HIT
  8 conversations, 6 users. 7 of the 8 had an IMAGE attached; the eighth
  (alaa.benhadjammar, 1 error) is an unrelated mid-stream disconnect.

      699a2a78  meissenmiled54@gmail.com              7 errors  1 image
      c6d0af45  jassemsghaier@zaino.ai                6 errors  2 images
      4a4ab0c6  jassemsghaier@zaino.ai                4 errors  3 images
      e157c4d1  orzicitta15@gmail.com                 3 errors  1 image
      0bf76e27  nourjday04@gmail.com                  3 errors  2 images
      396c5bd9  nourjday04@gmail.com                  3 errors  1 image
      89ed5b91  esouibguia@gmail.com                  2 errors  1 image
      9dcaf8d8  alaa.benhadjammar@issatm.ucar.tn     1 error   0 images

ROOT CAUSE
  Postgres's encode(bytea, 'base64') is MIME base64: it inserts a newline
  every 76 characters. One 38,116-byte PNG became 51,492 characters with
  668 newlines in it.

  portal/lib/chat/service.ts (historyForModel) selected that value straight
  into an Anthropic image block's `source.data`. Base64 with newlines is not
  base64 to the upstream:

      HTTP 400  invalid_request_error
                "La requête a été rejetée par le modèle."

WHY IT LOOKED INTERMITTENT
  The turn an image was attached to SUCCEEDED. That path encodes with
  Node's Buffer.toString('base64'), which does not wrap. The failure only
  began on the NEXT turn, when the conversation was replayed from the
  database. From then on the conversation was permanently poisoned: every
  new message re-sent the same image.

WHY RETRYING COULD NOT HELP
  The 400 is deterministic — the same body fails the same way forever.
  config/litellm.yaml sets num_retries: 6 with no fallbacks, so every
  attempt spent six retries on an identical rejection, then the portal
  mapped it to a 502 and errors.ts replaced the detail with GENERIC.upstream
  ("Try again in a moment") — the one sentence that was guaranteed not to.

PROOF (run against the live upstream before the fix)
  Same 38,116-byte PNG, same body, one difference:

      data = encode(content_bytes,'base64')       →  400  400  400
      data = same with newlines stripped          →  200  200  200

  Character counts, from the database:
      length(encode(...,'base64'))                      51492
      length(replace(..., chr(10), ''))                 50824
      difference                                          668  (newlines)

THE FIX — four layers, commit 027b6a6
  1. portal/lib/chat/service.ts — the query strips the wrapping with
     replace(encode(...), chr(10), ''). chr(10) rather than E'\n' because
     the statement is a JS template literal, where a backslash escape is
     easy to get wrong and impossible to read.

  2. portal/lib/chat/vision.ts + history.ts — every replayed image passes
     through imageBlockFromBase64(), which strips all whitespace (lossless:
     the base64 alphabet has none), rejects anything that is not really
     base64, enforces the inline ceiling, and reads the media type from the
     MAGIC BYTES rather than the filename. A name that disagrees with the
     payload is itself a 400, so the bytes now win.

  3. portal/lib/chat/gateway.ts — if an image turn is refused with a 400
     anyway, the call is retried WITHOUT the pictures and with a note
     saying so ([An image in this conversation could not be sent and is not
     visible to you.]), because a model shown a question about a picture it
     cannot see will invent one. Degraded answer beats permanent failure.

  4. GatewayStreamResult.wire — the result reports which dialect it speaks.
     The retry goes out as chat completions (no images left), so a relay
     that recomputed needsAnthropicWire() would parse chat frames with the
     Anthropic parser and stream a BLANK ANSWER with no error. Both the
     chat route and the playground now read `upstream.wire`.

SIDE BUG FOUND AND FIXED
  app/api/playground/route.ts read every upstream frame as a chat
  completion, but an image prompt is sent with /v1/messages. Every image
  prompt in the playground therefore streamed an EMPTY ANSWER with no
  error — the worst kind of failure, because it looks like the model chose
  to say nothing. It now parses with the dialect the gateway reports, and
  its image payload goes through the same gate as the history, so a bad
  data URL is refused at the door with a sentence the visitor can act on.

RECOVERY
  No data surgery needed. The poison was only ever in the query's output,
  never in the bytes, so the moment the new code runs the affected
  conversations send clean base64 and their next turn should succeed. Worth
  verifying on 699a2a78 (meissenmiled54) as the largest case.

TESTS
  portal/tests/chat-image-base64.test.ts — 18 tests, one per defence, plus
  the exact Postgres MIME wrapping reproduced as a fixture. Among them:
  a wrapped row still produces single-line data; a garbage payload is
  dropped without losing the text; a rejected image retries without
  pictures; the result reports 'chat' where a recomputation would say
  'anthropic'; a text-only turn still goes straight to chat completions.

  portal/tests/chat-history-images.test.ts — the mime-fallback fixture was
  updated, and a case added asserting the bytes beat a contradicting name.

  1558 tests pass. Typecheck clean apart from a pre-existing missing
  package (@astryxdesign/theme-neutral/built), unrelated to this change.
