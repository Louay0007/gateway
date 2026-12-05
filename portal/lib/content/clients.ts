/**
 * What the clients are, in one place.
 *
 * The download page and the landing page's product section both name the
 * extension file, its version and the browser app's origin. Those drifted
 * twice already on the pricing numbers — a version printed in two files is a
 * version that will eventually disagree with itself.
 */

/** Served by Caddy (`handle_path /downloads/*`) from data/downloads. */
export const EXTENSION_FILE = '/downloads/zaino-1.0.1.vsix';
export const EXTENSION_VERSION = '1.0.1';

/**
 * The hosted shell. It serves static files only; the coding runs in a
 * sidecar on the visitor's own machine, which is why the section says
 * "runs on your computer" and not "works with nothing installed".
 */
export const WEB_APP_URL = 'https://app.zaino-ai.com';
