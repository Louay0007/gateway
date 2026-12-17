'use strict';

const { px, C, F, S, G } = require('./theme');

/**
 * The component library the brief specifies, one function per component.
 *
 * Every helper takes the slide and draws with `isTextBox` and `margin: 0`
 * so text baselines land on the coordinates the grid names — pptxgenjs
 * otherwise insets a text box by its default internal padding and every
 * measured position drifts.
 */

const text = (slide, body, opts) => ({ body, opts });

/** Absolute-positioned single paragraph. */
function T(slide, str, o) {
  slide.addText(str, {
    x: px(o.x), y: px(o.y), w: px(o.w), h: px(o.h ?? 48),
    fontSize: o.size ?? S.body,
    fontFace: F,
    color: o.color ?? C.text,
    bold: (o.weight ?? 400) >= 600,
    align: o.align ?? 'left',
    valign: o.valign ?? 'top',
    margin: 0,
    isTextBox: true,
    lineSpacingMultiple: o.lsm ?? 1.5,
    charSpacing: o.tracking ?? 0,
    fit: 'none',
    ...(o.inset ? { inset: o.inset } : {}),
  });
}

/** Cover and closing text, on ink. */
function coverLine(slide, str, o) {
  return T(slide, str, { color: C.white, ...o });
}

/** Slide kicker: small, uppercase, tracked. */
function kicker(slide, str) {
  T(slide, str.toUpperCase(), {
    x: G.margin, y: G.kickerY, w: 700, h: 24,
    size: S.kicker, weight: 600, color: C.textSoft, tracking: 2,
  });
}

/** Action title — a sentence stating the takeaway, never a label. */
function title(slide, str, opts = {}) {
  const width = opts.w ?? G.contentW;
  T(slide, str, {
    x: G.margin, y: G.titleY, w: width, h: opts.h ?? 60,
    size: S.title, weight: 600, color: C.ink, lsm: 1.12,
  });
}

/**
 * The 2 px coral rule under the title.
 *
 * The brief calls for it explicitly (a 240 px mark on cover and closing,
 * a 2 px line under every title). The academic skill advises against
 * underlines under titles, but the user's own art direction wins — this
 * is their house style, not a default.
 */
function accentRule(slide, o = {}) {
  slide.addShape('rect', {
    x: px(o.x ?? G.margin), y: px(o.y ?? G.underlineY),
    w: px(o.w ?? G.contentW), h: px(2),
    fill: { color: C.accent }, line: { color: C.accent, width: 0 },
  });
}

/** Dashes-first bullet, at most 1130 px wide. */
function bullets(slide, items, o = {}) {
  const x = o.x ?? G.margin;
  const w = o.w ?? G.bulletW;
  const startY = o.y ?? G.contentY;
  const gap = o.gap ?? 24;
  const size = o.size ?? S.body;
  const lh = size * 1.5;
  const lineChars = Math.floor(w / (size * 0.52));

  let y = startY;
  for (const item of items) {
    const lines = Math.max(1, Math.ceil(item.length / lineChars));
    const h = lines * lh;
    slide.addText('—', {
      x: px(x), y: px(y), w: px(16), h: px(lh),
      fontSize: size, fontFace: F, color: C.accent, margin: 0,
      isTextBox: true, valign: 'top', lineSpacingMultiple: 1.5,
    });
    slide.addText(item, {
      x: px(x + 16), y: px(y), w: px(w - 16), h: px(h),
      fontSize: size, fontFace: F, color: o.color ?? C.text,
      margin: 0, isTextBox: true, valign: 'top', lineSpacingMultiple: 1.5,
    });
    y += h + gap;
  }
  return y;
}

/** KPI card: white ground, hairline border, 12 px radius, no shadow. */
function kpiCard(slide, o) {
  const w = o.w, h = o.h;
  slide.addShape('roundRect', {
    x: px(o.x), y: px(o.y), w: px(w), h: px(h),
    rectRadius: px(12),
    fill: { color: C.white }, line: { color: C.rule, width: 0.75 },
  });
  slide.addText(o.value, {
    x: px(o.x + 48), y: px(o.y + 48), w: px(w - 96), h: px(140),
    fontSize: S.kpi, fontFace: F, bold: true, color: C.accent,
    margin: 0, isTextBox: true, valign: 'top',
    lineSpacingMultiple: 1.0,
  });
  slide.addText(o.label, {
    x: px(o.x + 48), y: px(o.y + 48 + 140 + 8), w: px(w - 96), h: px(60),
    fontSize: S.kpiLabel, fontFace: F, color: C.text,
    margin: 0, isTextBox: true, valign: 'top', lineSpacingMultiple: 1.4,
  });
}

/** Right-hand callout box: coral left border, light tint, dark accent text. */
function callout(slide, str, o = {}) {
  const x = o.x ?? G.margin;
  const y = o.y ?? 860;
  const w = o.w ?? G.contentW;
  const h = o.h ?? 72;
  slide.addShape('rect', {
    x: px(x), y: px(y), w: px(w), h: px(h),
    fill: { color: C.accentLight }, line: { color: C.accentLight, width: 0 },
  });
  slide.addShape('rect', {
    x: px(x), y: px(y), w: px(4), h: px(h),
    fill: { color: C.accent }, line: { color: C.accent, width: 0 },
  });
  T(slide, str, {
    x: x + 32, y: y + (h - 28) / 2, w: w - 64, h: 28,
    size: S.callout, color: C.accentDark, weight: 400, lsm: 1.25,
    valign: 'middle',
  });
}

/** Footer: product name left, slide number right, hairline above. */
function footer(slide, n) {
  slide.addShape('rect', {
    x: px(G.margin), y: px(G.footRuleY), w: px(G.contentW), h: px(1),
    fill: { color: C.rule }, line: { color: C.rule, width: 0 },
  });
  T(slide, 'Zaino AI', { x: G.margin, y: G.footY, w: 300, h: 20, size: S.foot, color: C.text, lsm: 1.3 });
  T(slide, `${n} / 15`, {
    x: G.right - 120, y: G.footY, w: 120, h: 20,
    size: S.foot, color: C.text, align: 'right', lsm: 1.3,
  });
}

/**
 * Table. No vertical rules, hairline horizontal rules only, zebra rows,
 * numerals right-aligned. `highlight` marks one row with a coral left
 * border and the light tint.
 */
function table(slide, o) {
  const { x, y, w, cols, rows, highlight = [] } = o;
  const headH = 44;
  const rowH = o.rowH ?? 56;

  slide.addShape('rect', {
    x: px(x), y: px(y), w: px(w), h: px(headH),
    fill: { color: C.alt }, line: { color: C.alt, width: 0 },
  });

  let cx = x;
  cols.forEach((col, i) => {
    const cw = col.w;
    T(slide, col.label.toUpperCase(), {
      x: cx + 24, y: y + 14, w: cw - 48, h: 20,
      size: S.tableHead, weight: 600, color: C.textSoft, tracking: 1,
    });
    cx += cw;
  });

  rows.forEach((row, ri) => {
    const ry = y + headH + ri * rowH;
    const hl = highlight.includes(ri);
    slide.addShape('rect', {
      x: px(x), y: px(ry), w: px(w), h: px(rowH),
      fill: { color: hl ? C.accentLight : (ri % 2 ? C.alt2 : C.white) },
      line: { color: hl ? C.accentLight : (ri % 2 ? C.alt2 : C.white), width: 0 },
    });
    if (hl) {
      slide.addShape('rect', {
        x: px(x), y: px(ry), w: px(4), h: px(rowH),
        fill: { color: C.accent }, line: { color: C.accent, width: 0 },
      });
    }
    slide.addShape('rect', {
      x: px(x), y: px(ry + rowH - 1), w: px(w), h: px(1),
      fill: { color: C.rule }, line: { color: C.rule, width: 0 },
    });

    let cxx = x;
    row.cells.forEach((cell, ci) => {
      const cw = cols[ci].w;
      const right = cols[ci].align === 'right';
      T(slide, String(cell), {
        x: cxx + 24, y: ry + (rowH - 24) / 2, w: cw - 48, h: 24,
        size: S.cell, color: hl ? C.accentDark : C.ink,
        weight: hl ? 600 : 400, align: right ? 'right' : 'left', lsm: 1.4,
        valign: 'middle',
      });
      cxx += cw;
    });
  });
  return y + headH + rows.length * rowH;
}

module.exports = { text, T, coverLine, kicker, title, accentRule, bullets, kpiCard, callout, footer, table };
