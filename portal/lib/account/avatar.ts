/**
 * Avatar validation — pure rules, zero infrastructure.
 *
 * Same discipline as lib/keys/policy.ts: the rule that guards a write
 * lives in a module with no database import, so it can be unit-tested
 * anywhere. `lib/account/service.ts` calls `validateAvatarDataUrl` and
 * owns the write; this file decides what is acceptable.
 */

import { AccountError } from '@/lib/account/errors';

/**
 * Maximum DECODED picture size, as stored.
 *
 * THE UPLOAD CAP AND THE STORAGE CAP ARE DIFFERENT NUMBERS, and that is
 * deliberate. A customer may choose a 10MB phone photo — `MAX_UPLOAD_BYTES`
 * in the settings form accepts it — but what lands in `users.image` is the
 * downscaled WebP that `lib/account/downscale-image.ts` produces: a 256px
 * edge, single-digit KB for a photograph.
 *
 * This is the ceiling on the STORED bytes and it is enforced here, on the
 * server, because the browser's re-encode is a courtesy and not a control.
 * An avatar is read back on every `GET /api/profile`, which the shell calls
 * on every page load — so unbounded growth here is not a table-size
 * curiosity, it is a slower dashboard for that customer forever.
 *
 * The value is 256 KiB, unchanged from when uploads were capped at 256 KiB
 * too. It is now a generous allowance for a 256px WebP (a 256×256 WebP at
 * q0.82 is ~10–30KB) rather than a hard ceiling on what a customer may pick.
 */
export const MAX_AVATAR_BYTES = 256 * 1024;

/**
 * Maximum size of a file the SETTINGS FORM will read.
 *
 * Enforced in the browser before decoding, so an absurd pick (a 200MB RAW)
 * is refused with a sentence instead of locking the tab while the decoder
 * chews on it. The server never sees a number this large: by the time the
 * request is made, the payload is a downscaled WebP.
 */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * What the stored picture may weigh, in bytes, after the server re-decodes.
 *
 * Kept in step with `MAX_AVATAR_BYTES`; named separately so the copy in the
 * UI ("a few KB") and the enforcement point cannot drift.
 */
export const AVATAR_STORAGE_LIMIT = MAX_AVATAR_BYTES;

/** `data:image/<png|jpeg|webp>;base64,…` — the only accepted envelope. */
const AVATAR_DATA_URL = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

/**
 * Validate a profile picture WITHOUT touching the database, so the rule is
 * unit-testable and the route rejects garbage before any write.
 *
 * Returns the normalised data URL, or null when `input` is null/undefined
 * (meaning "remove the picture"). Throws AccountError on anything else.
 *
 * Magic bytes are checked AFTER decoding because the prefix is a claim,
 * not proof: `data:image/png;base64,` followed by a JPEG still decodes,
 * and the decoder is what would choke on it later.
 */
export function validateAvatarDataUrl(input: string | null | undefined): string | null {
  if (input === null || input === undefined) return null;

  const m = AVATAR_DATA_URL.exec(input.trim());
  if (!m || !m[1] || !m[2]) {
    throw new AccountError(
      'Picture must be a PNG, JPEG, or WebP image.',
      'validation',
      400,
      'image',
    );
  }

  let bytes: Buffer;
  try {
    bytes = Buffer.from(m[2], 'base64');
  } catch {
    throw new AccountError('Picture data is not valid base64.', 'validation', 400, 'image');
  }

  if (bytes.length === 0 || bytes.length > MAX_AVATAR_BYTES) {
    throw new AccountError(
      // The customer chose the file and the browser shrank it, so this is
      // almost always a re-encode that failed rather than a user error. Say
      // what to do, not what the byte ceiling is.
      'That picture could not be stored. Try a smaller image, or a JPEG or PNG.',
      'validation',
      400,
      'image',
    );
  }

  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp =
    bytes.length > 12 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!isPng && !isJpeg && !isWebp) {
    throw new AccountError(
      'Picture content does not match its format.',
      'validation',
      400,
      'image',
    );
  }

  return `data:image/${m[1]};base64,${bytes.toString('base64')}`;
}
