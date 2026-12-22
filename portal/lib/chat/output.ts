/**
 * Normalising the model's "tool call" text into real markdown.
 *
 * WHY THIS EXISTS. This product has no tool-call loop: the chat route sends
 * one completion and renders the answer. Some upstream models still emit
 * assistant-internal tool syntax as plain text anyway —
 *
 *   <invoke name="write">
 *   <parameter name="file_path">/tmp/index.html</parameter>
 *   <parameter name="content"><!DOCTYPE html>…</parameter>
 *   </invoke>
 *
 * With no tool runtime to catch it, that XML lands in the transcript verbatim
 * and the HTML inside it never becomes a fenced block, so no preview opens.
 * The model was trying to write a file; in this product the equivalent is one
 * fenced code block in the reply.
 *
 * ONE IMPLEMENTATION, TWO ENTRY POINTS. `normalizeModelOutput` is literally
 * push-all-then-flush through `createOutputStreamNormalizer`, so the live
 * transcript, the persisted row and a reloaded conversation cannot drift.
 *
 * STREAMING-SAFE. Truncated output is expected: a reply cut off mid-tag still
 * yields an open fence around whatever content arrived, because half an HTML
 * document is still a previewable document. A hold-back buffer keeps a
 * possible `<invoke` / `</parameter` prefix from leaking before it is known.
 *
 * PURE. No DOM, no network. HTML inside the payload is NEVER executed here —
 * it is only moved inside a markdown code fence for the existing sandboxed
 * preview to render under its own CSP.
 */

/** Openers that mark a model-internal tool call, not user-visible text. */
const INVOKE_OPEN = /^<(?:antml:)?(?:invoke|function_calls)\b/i;

/** Complete opening tag, with its attributes, for an invoke block. */
const INVOKE_OPEN_FULL = /^<(?:antml:)?(?:invoke|function_calls)\b[^>]*>/i;

/** Strings a held-back `<…` candidate must be a prefix of to keep waiting. */
const PREFIXES = [
  '<invoke',
  '<function_calls',
  '<antml:invoke',
  '<antml:function_calls',
  '<parameter',
  '</parameter',
  '</invoke',
  '</function_calls',
  '</antml:invoke',
  '</antml:function_calls',
  '</antml:parameter',
];

/** The content-bearing parameter name inside an invoke block. */
const CONTENT_OPEN = /<(?:antml:)?parameter\s+name\s*=\s*["']?(?:content|code|text|body)["']?\s*>/i;

/** A closing parameter tag. */
const PARAM_CLOSE = /<\/(?:antml:)?parameter\s*>/i;

/** Closing tags skipped after a block, before ordinary text resumes. */
const CLOSING_TAG = /^\s*<\/(?:antml:)?(?:invoke|function_calls|parameter)\s*>/i;

/** An invoke/function_calls closing tag anywhere in a region. */
const INVOKE_CLOSE = /<\/(?:antml:)?(?:invoke|function_calls)\s*>/i;

/** Extension → fence language. */
const EXT_LANG: Record<string, string> = {
  html: 'html',
  htm: 'html',
  svg: 'svg',
  json: 'json',
  csv: 'csv',
  tsv: 'csv',
  md: 'markdown',
  markdown: 'markdown',
  mdx: 'markdown',
  mermaid: 'mermaid',
  mmd: 'mermaid',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  tsx: 'tsx',
  jsx: 'jsx',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  go: 'go',
  java: 'java',
  c: 'c',
  cpp: 'cpp',
  h: 'c',
  css: 'css',
  scss: 'scss',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  sql: 'sql',
  yaml: 'yaml',
  yml: 'yaml',
  xml: 'xml',
};

/** Basename of a file path, or '' when it has no usable name. */
function baseName(path: string): string {
  const trimmed = path.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return '';
  const parts = trimmed.split(/[\\/]/).filter(Boolean);
  const last = parts[parts.length - 1] ?? '';
  return /^[\w.-]+\.[a-z0-9]{1,8}$/i.test(last) ? last : '';
}

/** Fence language from a file name. '' when unknown. */
function langFromFilename(name: string): string {
  const m = /\.([a-z0-9]{1,8})$/i.exec(name);
  return m ? (EXT_LANG[m[1]!.toLowerCase()] ?? '') : '';
}

/** Read a `<parameter name="X">value</parameter>` value from XML-ish text. */
function readParameter(xml: string, name: string): string | null {
  const open = new RegExp(`<(?:antml:)?parameter\\s+name\\s*=\\s*["']?${name}["']?\\s*>`, 'i').exec(xml);
  if (!open) return null;
  const rest = xml.slice(open.index + open[0].length);
  const close = PARAM_CLOSE.exec(rest);
  return close ? rest.slice(0, close.index) : rest;
}

/** A backtick fence longer than any run inside `body`. */
function fenceFor(body: string): string {
  let longest = 0;
  for (const m of body.matchAll(/`+/g)) longest = Math.max(longest, m[0].length);
  return '`'.repeat(Math.max(3, longest + 1));
}

/** Would this held-back `<…` tail still turn into a tool tag? */
function couldBeTag(candidate: string): boolean {
  const lower = candidate.toLowerCase();
  if (candidate.includes('>')) {
    // A complete `<…>` that is not an invoke opener is ordinary text.
    return false;
  }
  if (lower.length > 24) return false;
  return PREFIXES.some((p) => p.startsWith(lower));
}

export interface OutputStreamNormalizer {
  push(delta: string): string;
  flush(): string;
}

/**
 * Streaming normaliser. `push` returns whatever is safe to show now (often ''
 * while a tool call is being identified); `flush` emits the tail at end of
 * stream. Every push result plus flush, concatenated, is the whole answer.
 */
export function createOutputStreamNormalizer(): OutputStreamNormalizer {
  type State = 'text' | 'invoke' | 'content' | 'after';
  let state: State = 'text';
  let pending = '';
  /** Prefix of the answer already emitted, for spacing a fence properly. */
  let emittedTail = '';
  let invokeRaw = '';
  let fence = '```';

  const emit = (piece: string): string => {
    if (piece.length > 0) emittedTail = (emittedTail + piece).slice(-4);
    return piece;
  };

  /** Opening of a fenced block, separated from prose. */
  const openFence = (info: string): string => {
    const sep = emittedTail.length > 0 && !emittedTail.endsWith('\n') ? '\n\n' : '\n';
    return emit(`${sep}${fence}${info}\n`);
  };

  const push = (delta: string): string => {
    pending += delta;
    let out = '';

    for (let loops = 0; loops < 512; loops++) {
      if (state === 'after') {
        // Drop whitespace and closing tool tags until ordinary text resumes.
        // A tag may still be arriving one char at a time, so hold a partial
        // `</invoke` instead of emitting it as text. An empty buffer means
        // more closing tags may still follow: wait rather than switching to
        // text and leaking them.
        if (pending.length === 0) break;
        const ws = /^\s+/.exec(pending);
        if (ws) {
          pending = pending.slice(ws[0].length);
          if (pending.length === 0) break;
        }
        const close = CLOSING_TAG.exec(pending);
        if (close) {
          pending = pending.slice(close[0].length);
          if (pending.length === 0) break;
          continue;
        }
        if (pending.startsWith('<')) {
          const gt = pending.indexOf('>');
          if (gt === -1) {
            // Incomplete tag: hold it.
            break;
          }
          const tag = pending.slice(0, gt + 1);
          if (/^<\/(?:antml:)?(?:invoke|function_calls|parameter)\s*>$/i.test(tag)) {
            pending = pending.slice(gt + 1);
            if (pending.length === 0) break;
            continue;
          }
        }
        state = 'text';
        continue;
      }

      if (state === 'content') {
        const close = PARAM_CLOSE.exec(pending);
        if (close) {
          const body = pending.slice(0, close.index).replace(/\s+$/, '');
          // The body may contain a backtick run that arrived during
          // streaming; widen the fence so the markdown still closes.
          if (/`{3,}/.test(body)) fence = fenceFor(body);
          out += emit(body);
          out += emit(`\n${fence}\n`);
          pending = pending.slice(close.index + close[0].length);
          state = 'after';
          continue;
        }
        // Hold trailing whitespace and a tail that might be the start of
        // `</parameter>` — including a lone trailing `<` — so the tag never
        // leaks piece by piece and the body is trimmed identically whether
        // it streams in one chunk or one char at a time.
        let holdAt = pending.length;
        const ws = /\s+$/.exec(pending);
        if (ws) holdAt = ws.index;
        const lt = pending.lastIndexOf('<');
        if (lt >= 0) {
          const tail = pending.slice(lt).toLowerCase();
          if (
            tail.length <= 20 &&
            ('</parameter>'.startsWith(tail) || '</antml:parameter>'.startsWith(tail))
          ) {
            // Hold the whitespace before a potential closing tag too, since
            // it is trimmed if the tag completes and stays if it does not.
            let start = lt;
            while (start > 0 && /\s/.test(pending[start - 1]!)) start--;
            holdAt = Math.min(holdAt, start);
          }
        }
        out += emit(pending.slice(0, holdAt));
        pending = pending.slice(holdAt);
        break;
      }

      if (state === 'invoke') {
        const source = invokeRaw + pending;
        const tag = CONTENT_OPEN.exec(source);
        // An invoke with no content parameter (a read, a shell call) is not
        // a file to show: discard the region and skip its closing tags.
        const closeBefore = INVOKE_CLOSE.exec(source);
        if (closeBefore && (!tag || closeBefore.index < tag.index)) {
          pending = source.slice(closeBefore.index + closeBefore[0].length);
          invokeRaw = '';
          state = 'after';
          continue;
        }
        if (!tag) {
          invokeRaw = source;
          pending = '';
          break;
        }
        const before = source.slice(0, tag.index);
        const filePath =
          readParameter(before, 'file_path') ?? readParameter(before, 'path') ?? '';
        const name = baseName(filePath);
        const info = [name ? langFromFilename(name) : '', name].filter(Boolean).join(' ');
        const bodyStart = tag.index + tag[0].length;
        const bodySoFar = source.slice(bodyStart);
        // Fence length must clear any backtick run inside the body. The body
        // may still be growing, so start generous and only widen if needed.
        fence = '```';
        if (/`{3,}/.test(bodySoFar)) fence = fenceFor(bodySoFar);
        out += openFence(info);
        pending = bodySoFar;
        invokeRaw = '';
        state = 'content';
        continue;
      }

      // state === 'text'
      const lt = pending.indexOf('<');
      if (lt === -1) {
        out += emit(pending);
        pending = '';
        break;
      }
      if (lt > 0) {
        out += emit(pending.slice(0, lt));
        pending = pending.slice(lt);
      }
      const full = INVOKE_OPEN_FULL.exec(pending);
      if (full) {
        pending = pending.slice(full[0].length);
        invokeRaw = '';
        state = 'invoke';
        continue;
      }
      if (INVOKE_OPEN.test(pending) || couldBeTag(pending)) {
        // Either a partial opener or one still waiting for its `>`.
        break;
      }
      // A complete tag that is not a tool opener, or plain `<`: emit it.
      if (pending.length > 0) {
        out += emit('<');
        pending = pending.slice(1);
        continue;
      }
      break;
    }

    return out;
  };

  const flush = (): string => {
    let out = '';
    if (state === 'content') {
      const body = pending.replace(/\s+$/, '');
      if (/`{3,}/.test(body)) fence = fenceFor(body);
      out += emit(body);
      out += emit(`\n${fence}\n`);
    } else if (state === 'text') {
      out += emit(pending);
    }
    // `invoke` without a content parameter was pure tool syntax: nothing to
    // show. `after` only swallows closing tags.
    pending = '';
    invokeRaw = '';
    state = 'text';
    return out;
  };

  return { push, flush };
}

/**
 * Whole-string normalisation. Idempotent: text with no tool tags — including
 * text that already contains fenced blocks — is returned unchanged.
 */
export function normalizeModelOutput(input: string): string {
  if (!INVOKE_OPEN.test(input) && !/<(?:antml:)?invoke\b/i.test(input)) return input;
  const n = createOutputStreamNormalizer();
  return n.push(input) + n.flush();
}

/**
 * Does a reply contain an unwrapped tool call that the normaliser should
 * rewrite? Used by the persisted-history path to skip work on clean rows.
 */
export function hasToolCallSyntax(text: string): boolean {
  return /<(?:antml:)?invoke\b/i.test(text);
}
