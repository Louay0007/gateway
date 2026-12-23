/**
 * Turning stored image bytes into something the model can see.
 *
 * WHY THIS EXISTS AT ALL. Until 0034 an attachment was text or nothing:
 * the engine returns an empty string for an image, the upload route threw
 * the bytes away, and `buildUserTurn` silently skipped the file. An image
 * reached the model as a filename, which reads as a model that ignored the
 * picture. The whole chain had to change for the pixels to arrive:
 *
 *   upload → store bytes → build an image content part → a wire format that
 *   carries it → an SSE parser that understands the reply.
 *
 * WHAT THE GATEWAY ACTUALLY ACCEPTS. Measured against the live upstream:
 * `/v1/chat/completions` accepts an `image_url` part, returns 200, and
 * answers "Blue" about a solid red image — the images are stripped
 * somewhere between the edge and the model. `/v1/messages` and
 * `/v1/responses` both read pixels correctly (red → "Red", green →
 * "Green"). Vision is therefore reachable only by speaking Anthropic's
 * wire format, which is why this module emits Anthropic image blocks and
 * `buildUserTurn` emits Anthropic content blocks.
 *
 * WHY A SIZE CEILING. Every image is re-sent as base64 on every later turn
 * that has history, and base64 inflates by a third. A 20MB photo would be
 * billed on every turn of the conversation, so an image too large to be
 * worth that is refused at upload rather than silently making every
 * subsequent answer more expensive.
 */

import { MAX_INLINE_IMAGE_BYTES } from './attachments';
import type { ImageMediaType } from './attachments';

/**
 * The largest image we will send inline, before base64. Defined in
 * attachments.ts (the one policy module the composer also reads, for its
 * client-side shrink); re-exported here for the route and tests that
 * already import it from vision.
 */
export { MAX_INLINE_IMAGE_BYTES };

/** The media types an Anthropic image block accepts. */
const MEDIA_TYPES: Record<string, ImageMediaType> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

/**
 * The media type for a filename, or null when this is not an image we can
 * send.
 *
 * Derived from the EXTENSION, not from the browser-supplied MIME: the
 * upload route already trusts the extension for its allow-list, and a
 * browser that sends `application/octet-stream` for a `.png` would
 * otherwise make a perfectly good image unsendable.
 */
export function imageMediaTypeFor(filename: string): ImageMediaType | null {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  return MEDIA_TYPES[ext] ?? null;
}

/** An Anthropic image block. The only shape the upstream actually reads. */
export interface ImageBlock {
  type: 'image';
  source: { type: 'base64'; media_type: ImageMediaType; data: string };
}

/**
 * The image block for stored bytes, or null when this file cannot be sent
 * as pixels.
 *
 * Returns null rather than throwing: a caller is a prompt builder that
 * must always produce a turn, and an image it cannot send is a fact to
 * report in the prompt (see `buildUserTurn`), not an exception that costs
 * the user their whole message.
 */
export function imageBlockFor(
  filename: string,
  bytes: Uint8Array | null,
): ImageBlock | null {
  if (!bytes || bytes.byteLength === 0) return null;
  if (bytes.byteLength > MAX_INLINE_IMAGE_BYTES) return null;
  const mediaType = imageMediaTypeFor(filename);
  if (!mediaType) return null;
  return {
    type: 'image',
    source: {
      type: 'base64',
      media_type: mediaType,
      data: Buffer.from(bytes).toString('base64'),
    },
  };
}

/** Anthropic's content-part union, narrowed to what this product sends. */
export type ContentPart =
  | { type: 'text'; text: string }
  | ImageBlock;

/**
 * Base64 that survived a trip through something that line-wraps it.
 *
 * WHY THIS EXISTS. Postgres's `encode(bytea, 'base64')` is MIME base64: it
 * inserts a newline every 76 characters, 668 of them for one 38KB PNG. That
 * shape went straight into an `image.source.data` field, and a base64 field
 * with newlines is not base64 to the upstream — it answers
 * `400 invalid_request_error`, LiteLLM retries the same deterministic 400
 * six times, and the portal turns it into a 502 the customer reads as "try
 * again in a moment". Every retry failed identically.
 *
 * The base64 alphabet is `A-Z a-z 0-9 + / =`, so removing whitespace is
 * LOSSLESS — it cannot corrupt a payload that was correct, and it repairs
 * one that was line-wrapped. Returns null when what is left is not base64 at
 * all, so a caller can drop the image instead of shipping a 400.
 */
export function cleanBase64(data: string): string | null {
  const stripped = data.replace(/[\s\u0000]+/g, '');
  if (stripped.length === 0) return null;
  // Four characters per three bytes; a length that is not a multiple of
  // four means characters were lost, not merely wrapped.
  if (stripped.length % 4 !== 0) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) return null;
  return stripped;
}

/**
 * The media type the BYTES claim, or null when they are not an image we
 * send.
 *
 * Read from the first four bytes of the decoded payload rather than from
 * the filename. `attachments.mime_type` is the browser's claim and the
 * filename extension is the uploader's — the magic number is the file's.
 * Where they disagree, the upstream rejects the whole request with a 400
 * that names no field, which is the same dead end as a bad encoding. Twelve
 * bytes is enough for every signature below and costs one O(1) decode.
 */
export function sniffImageMediaType(base64: string): ImageMediaType | null {
  const head = Buffer.from(base64.slice(0, 16), 'base64');
  if (head.length < 4) return null;
  // PNG: 89 50 4E 47
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  // GIF: "GIF8"
  if (head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x38) {
    return 'image/gif';
  }
  // WebP: "RIFF" … "WEBP"
  if (
    head.length >= 12 &&
    head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46 &&
    head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * An image block from a base64 string that came from STORAGE, or null when
 * it cannot be sent.
 *
 * The storage path is not trusted: `imageBlockFor` above encodes bytes it
 * was handed this process, but a replayed history row was encoded by the
 * database, and every encoding step in between is a place a newline can
 * appear. This is the single gate every replayed image passes through, so
 * whatever produced `data`, what leaves here is a block the upstream will
 * accept — or nothing at all, which costs the picture and never the turn.
 */
export function imageBlockFromBase64(
  declared: ImageMediaType | null,
  data: string,
): ImageBlock | null {
  const clean = cleanBase64(data);
  if (!clean) return null;
  // Base64 inflates by a third, so the inline ceiling is compared on the
  // encoded length. Over it, the upstream downscales anyway.
  if (clean.length > MAX_INLINE_IMAGE_BYTES * 1.4) return null;
  // The bytes decide the media type; a name that disagrees is a 400.
  const media_type = sniffImageMediaType(clean) ?? declared;
  if (!media_type) return null;
  return { type: 'image', source: { type: 'base64', media_type, data: clean } };
}

/**
 * A user turn as content parts.
 *
 * A single text part is still an array: the upstream treats a bare string
 * and a one-part array identically, and emitting one shape everywhere
 * keeps the caller from branching on "did this turn have an image".
 */
export function toContentParts(text: string, images: ImageBlock[]): ContentPart[] {
  const parts: ContentPart[] = [];
  if (text.trim().length > 0) parts.push({ type: 'text', text });
  parts.push(...images);
  return parts;
}
