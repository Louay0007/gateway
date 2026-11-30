/**
 * Avatar downscaling — a 10MB upload becomes a 256px picture.
 *
 * WHY THIS EXISTS. Raising the upload limit does not raise what an avatar
 * NEEDS. A profile picture renders at 32–96px in the header and the sidebar,
 * so a 10MB original is ~40× the pixels any screen shows, and it is stored
 * as a data URL in `users.image` and shipped in `/api/profile` on EVERY page
 * load. Accepting 10MB without shrinking it would turn a generous limit into
 * a slow dashboard and a bloated table.
 *
 * So the upload cap and the storage cap are now deliberately different
 * numbers, and this module is the bridge:
 *
 *   MAX_UPLOAD_BYTES  what we accept from the browser (10MB)
 *   MAX_AVATAR_BYTES  what we store, after re-encoding (256KB)
 *   MAX_AVATAR_EDGE   the pixel edge we store (256px, 3x the largest render)
 *
 * The re-encode is what makes the promise safe: whatever the customer picks,
 * what lands in the row is a 256px WebP, which is single-digit KB for a
 * photograph and well under the storage cap. A 10MP phone photo passes.
 *
 * NO SERVER DEPENDENCY. `createImageBitmap` + `<canvas>` are the platform's
 * own decoder and resampler, so this costs nothing in the bundle and needs
 * no `sharp` (which is a native build) on a control plane that otherwise
 * never touches image bytes. `imageOrientation: 'from-image'` applies the
 * EXIF rotation, so a portrait photo is not stored on its side.
 */

/** Edge length of the stored picture, in pixels. */
export const MAX_AVATAR_EDGE = 256;

/**
 * WebP quality. 0.82 is the point where a 256px avatar is indistinguishable
 * from the source at display size but a photograph still compresses to
 * single-digit KBs.
 */
const WEBP_QUALITY = 0.82;

export interface DownscaleResult {
  /** `data:image/webp;base64,…`, safe to PATCH to /api/profile. */
  dataUrl: string;
  /** Decoded byte length of `dataUrl` — what the server's cap measures. */
  bytes: number;
  /** Stored dimensions, after the fit. */
  width: number;
  height: number;
}

/**
 * Re-encode an image File to a small square-ish WebP data URL.
 *
 * Rejects with a message written for a customer, not a stack trace: this runs
 * in the browser, and the whole point is that the person choosing the file
 * learns what went wrong before a doomed upload crosses the network. The
 * server re-checks every one of these (magic bytes, decoded size), so a
 * client that lies changes nothing.
 */
export async function downscaleImage(file: File): Promise<DownscaleResult> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // The decoder is the authority on whether these bytes are an image at
    // all. A file renamed to .png that is not one fails here, which is
    // exactly the check a magic-byte sniff cannot make on the client.
    throw new Error("That file could not be read as an image.");
  }

  try {
    const scale = Math.min(1, MAX_AVATAR_EDGE / Math.max(bitmap.width, bitmap.height));
    // Never upscale: a 64px source stays 64px rather than being smeared to
    // 256 and stored four times larger for no gain.
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    // `2d` can return null where the canvas is unavailable (a hardened
    // browser profile). Falling back to the original is worse than an
    // honest error: the original is what the size cap exists to stop.
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser could not process the picture.");

    // White behind the image: a PNG with transparency flattened onto WebP
    // keeps its alpha, but a JPEG-ish source pasted onto a dark avatar
    // surface would otherwise show a black fringe on the rounded edge.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    const dataUrl = canvas.toDataURL("image/webp", WEBP_QUALITY);

    // A browser without WebP encoding silently answers a PNG data URL. That
    // is still a valid avatar, but it can be much larger than the cap, so
    // the caller is told the real size rather than being promised one.
    if (!dataUrl.startsWith("data:image/webp;base64,")) {
      throw new Error("This browser could not convert the picture. Try another file.");
    }

    const base64 = dataUrl.slice("data:image/webp;base64,".length);
    // base64 → bytes: 3 bytes per 4 chars, less the padding.
    const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
    const bytes = Math.floor((base64.length * 3) / 4) - padding;

    return { dataUrl, bytes, width, height };
  } finally {
    // Free the decoded bitmap now rather than at GC time: a 10MP source is
    // ~40MB of RGBA sitting in memory while the customer picks again.
    bitmap.close();
  }
}
