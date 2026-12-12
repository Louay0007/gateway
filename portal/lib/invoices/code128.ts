/**
 * Code 128 (Set B) encoding, and its rendering as LaTeX rules.
 *
 * WHY HAND-ROLLED. The LaTeX `code128` package is not in the Tectonic bundle
 * (measured: "File `code128.sty' not found"), and adding an image dependency
 * to every invoice would mean shipping a per-invoice PNG through both compile
 * backends. The symbology is a fixed table plus a checksum, so encoding it
 * here keeps the barcode VECTOR: the template draws black bars as \rule and
 * white space as \hspace, which prints sharp at any size.
 *
 * SET B ONLY. It covers ASCII 32–126, which is every character a token uses
 * (uppercase, digits, dash). No set switching, no FNC codes: a token that
 * needs them is a bug, and `encode` throws instead of printing a wrong code.
 *
 * The 107 patterns are the standard Code 128 bar/space widths, each as an
 * 11-module bit string (the stop symbol is 13), starting with a bar and
 * ending with a space. Source: the Code 128 specification as implemented by
 * JsBarcode (MIT), transcribed verbatim.
 */

export const CODE128_PATTERNS: readonly string[] = [
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100',
  '10001001100', '10011001000', '10011000100', '10001100100', '11001001000',
  '11001000100', '11000100100', '10110011100', '10011011100', '10011001110',
  '10111001100', '10011101100', '10011100110', '11001110010', '11001011100',
  '11001001110', '11011100100', '11001110100', '11101101110', '11101001100',
  '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000',
  '10001000110', '10110001000', '10001101000', '10001100010', '11010001000',
  '11000101000', '11000100010', '10110111000', '10110001110', '10001101110',
  '10111011000', '10111000110', '10001110110', '11101110110', '11010001110',
  '11000101110', '11011101000', '11011100010', '11011101110', '11101011000',
  '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100',
  '10010110000', '10010000110', '10000101100', '10000100110', '10110010000',
  '10110000100', '10011010000', '10011000010', '10000110100', '10000110010',
  '11000010010', '11001010000', '11110111010', '11000010100', '10001111010',
  '10100111100', '10010111100', '10010011110', '10111100100', '10011110100',
  '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110',
  '10111101000', '10111100010', '11110101000', '11110100010', '10111011110',
  '10111101110', '11101011110', '11110101110', '11010000100', '11010010000',
  '11010011100', '1100011101011',
];

const START_B = 104;
const STOP = 106;
const MODULO = 103;

/**
 * The Code 128 symbol values for `text`, start and checksum included.
 *
 * Throws outside ASCII 32–126 rather than silently dropping a character: a
 * token with a stray byte would otherwise print a barcode that scans to a
 * different string than the one under it.
 */
export function code128Symbols(text: string): number[] {
  const values: number[] = [];
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code > 126) {
      throw new Error(`Code 128 Set B cannot encode ${JSON.stringify(ch)} (U+${code.toString(16)})`);
    }
    values.push(code - 32);
  }
  let checksum = START_B;
  values.forEach((value, index) => {
    checksum += value * (index + 1);
  });
  return [START_B, ...values, checksum % MODULO, STOP];
}

/**
 * Run lengths in modules, starting with a black bar and alternating.
 *
 * Concatenated across symbols: every symbol begins with a bar and ends with a
 * space, so the alternation survives the boundary without merging.
 */
export function code128Runs(text: string): number[] {
  const runs: number[] = [];
  for (const value of code128Symbols(text)) {
    const pattern = CODE128_PATTERNS[value]!;
    let current = pattern[0]!;
    let length = 0;
    for (const bit of pattern) {
      if (bit === current) {
        length++;
      } else {
        runs.push(length);
        current = bit;
        length = 1;
      }
    }
    runs.push(length);
  }
  return runs;
}

export interface BarcodeStyle {
  /** Width of one module, in millimetres. */
  moduleMm?: number;
  heightMm?: number;
  /** White margin on each side, in modules (the scanner needs it). */
  quietModules?: number;
}

/**
 * The barcode as LaTeX: black runs are \rule, white runs are \hspace.
 *
 * 0.36 mm modules put a 33-character token at about 150 mm, inside the A4
 * content width and above the ~0.3 mm a phone camera resolves.
 */
export function code128Latex(text: string, style: BarcodeStyle = {}): string {
  const moduleMm = style.moduleMm ?? 0.36;
  const heightMm = style.heightMm ?? 9;
  const quiet = style.quietModules ?? 10;

  const mm = (modules: number) => `${(modules * moduleMm).toFixed(2)}mm`;
  const parts: string[] = [`\\hspace*{${mm(quiet)}}`];

  let bar = true;
  for (const length of code128Runs(text)) {
    parts.push(bar ? `\\rule{${mm(length)}}{${heightMm}mm}` : `\\hspace{${mm(length)}}`);
    bar = !bar;
  }
  parts.push(`\\hspace*{${mm(quiet)}}`);
  return parts.join('');
}
