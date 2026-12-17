'use strict';

/**
 * Builds the fifteen-slide Pre-label deck.
 *
 *   node build.js            writes out/Zaino-Prelabel.pptx
 *
 * The visible-word budget and the notes length are enforced after the
 * file is written, not trusted to the copy: the brief's 45-word ceiling is
 * a hard constraint, and a slide that drifts past it once tends to drift
 * again on the next edit.
 */

const path = require('node:path');
const fs = require('node:fs');
const PptxGenJS = require('/tmp/pptxbuild/node_modules/pptxgenjs');
const { px, C, F, S, G } = require('./lib/theme');
const K = require('./lib/components');
const slides = require('./lib/content');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });

const pres = new PptxGenJS();
pres.defineLayout({ name: 'CANVAS', width: 20, height: 11.25 });
pres.layout = 'CANVAS';
pres.author = 'Louay Rjili';
pres.company = 'Zaino AI';
pres.title = 'Zaino AI — dossier Pré-label Startup Act, article 4';

const abs = (p) => path.join(ROOT, p);
const img = (p) => ({ path: abs(p) });

// ── Helpers specific to a template ─────────────────────────────────────

/** Template B's right-hand single figure. */
function statColumn(slide, value, label) {
  const x = G.margin + 1232;          // 96 + 8 cols + gutter
  const w = 496;
  slide.addText(value, {
    x: px(x), y: px(300), w: px(w), h: px(380),
    fontSize: 360, fontFace: F, bold: true, color: C.accentLight,
    margin: 0, isTextBox: true, valign: 'top', lineSpacingMultiple: 1.0,
  });
  slide.addText(label, {
    x: px(x), y: px(660), w: px(w), h: px(80),
    fontSize: S.kpiLabel, fontFace: F, color: C.text,
    margin: 0, isTextBox: true, valign: 'top', lineSpacingMultiple: 1.4,
  });
}

/** Diagonal hachure panel: the "no trace" zone on slide 3. */
function hatchPanel(slide, label) {
  const x = G.margin + 1232, y = 300, w = 480, h = 360;
  slide.addShape('rect', {
    x: px(x), y: px(y), w: px(w), h: px(h),
    fill: { color: C.alt }, line: { color: C.rule, width: 0.75 },
  });
  // 45° hachures drawn as short 1 px rule segments, clipped to the panel.
  const step = 26;
  for (let i = -h; i < w; i += step) {
    const x1 = Math.max(0, i), x2 = Math.min(w, i + h);
    const y1 = Math.min(h, x1 - i), y2 = Math.min(h, x2 - i);
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len <= 0) continue;
    const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    slide.addShape('rect', {
      x: px(x + x1), y: px(y + y1), w: px(len), h: px(1),
      fill: { color: C.rule }, line: { color: C.rule, width: 0 },
      rotate: -angle,
    });
  }
  slide.addText(label, {
    x: px(x), y: px(y + h / 2 - 16), w: px(w), h: px(32),
    fontSize: S.callout, fontFace: F, bold: true, color: C.accentDark,
    align: 'center', valign: 'middle', margin: 0, isTextBox: true,
  });
}

/** Template E's four-box flow with connector arrows. */
function flow(slide, boxes) {
  const bw = 260, bh = 120, gap = 148, y = 480;
  const total = boxes.length * bw + (boxes.length - 1) * gap;
  let x = (1920 - total) / 2;
  boxes.forEach((label, i) => {
    const first = i === 0, active = i === 1;
    slide.addShape('roundRect', {
      x: px(x), y: px(y), w: px(bw), h: px(bh), rectRadius: px(8),
      fill: { color: first ? C.ink : (active ? C.accentLight : C.alt) },
      line: { color: active ? C.accentMid : (first ? C.ink : C.rule), width: 1 },
    });
    slide.addText(label, {
      x: px(x + 16), y: px(y + 16), w: px(bw - 32), h: px(bh - 32),
      fontSize: 16, fontFace: F, color: first ? C.white : (active ? C.accentDark : C.ink),
      bold: active, align: 'center', valign: 'middle',
      margin: 0, isTextBox: true, lineSpacingMultiple: 1.3,
    });
    if (i < boxes.length - 1) {
      const ax = x + bw + 24, ay = y + bh / 2;
      slide.addShape('line', {
        x: px(ax), y: px(ay), w: px(gap - 48), h: px(0),
        line: { color: C.textSoft, width: 1.5, beginArrowType: 'none', endArrowType: 'triangle' },
      });
    }
    x += bw + gap;
  });
}

/** Slide 6's two facing cards with the "same function" brace between. */
function twinCards(slide, s) {
  const y = 300, h = 380, cw = 800, gapx = 48;
  const lx = G.margin, rx = lx + cw + gapx;

  slide.addShape('roundRect', {
    x: px(lx), y: px(y + 60), w: px(cw), h: px(h - 115), rectRadius: px(12),
    fill: { color: C.alt }, line: { color: C.rule, width: 0.75 },
  });
  slide.addShape('roundRect', {
    x: px(rx), y: px(y + 60), w: px(cw), h: px(h - 115), rectRadius: px(12),
    fill: { color: C.accentLight }, line: { color: C.accentMid, width: 0.75 },
  });

  slide.addText(s.leftTitle, {
    x: px(lx + 40), y: px(y + 100), w: px(cw - 80), h: px(40),
    fontSize: 22, fontFace: F, bold: true, color: C.ink,
    margin: 0, isTextBox: true, valign: 'top',
  });
  slide.addText(s.rightTitle, {
    x: px(rx + 40), y: px(y + 100), w: px(cw - 80), h: px(40),
    fontSize: 22, fontFace: F, bold: true, color: C.accentDark,
    margin: 0, isTextBox: true, valign: 'top',
  });

  const put = (items, x0, color) => {
    let yy = y + 170;
    for (const it of items) {
      slide.addText('—', {
        x: px(x0), y: px(yy), w: px(16), h: px(32),
        fontSize: S.callout, fontFace: F, color, margin: 0, isTextBox: true, valign: 'top',
      });
      slide.addText(it, {
        x: px(x0 + 16), y: px(yy), w: px(cw - 96), h: px(80),
        fontSize: S.callout, fontFace: F, color, margin: 0, isTextBox: true,
        valign: 'top', lineSpacingMultiple: 1.4,
      });
      yy += 86;
    }
  };
  put(s.leftBullets, lx + 40, C.accent);
  put(s.rightBullets, rx + 40, C.accentDark);

  // The brace: a vertical coral line at the centre, with its label turned.
  const midX = lx + cw + gapx / 2;
  slide.addShape('rect', {
    x: px(midX), y: px(y + 90), w: px(2), h: px(h - 130),
    fill: { color: C.accent }, line: { color: C.accent, width: 0 },
  });
  slide.addText(s.braceLabel, {
    x: px(midX - 90), y: px(y + h / 2 - 60), w: px(180), h: px(24),
    fontSize: 14, fontFace: F, color: C.textSoft, align: 'center', valign: 'middle',
    margin: 0, isTextBox: true, rotate: 270,
  });
}

/** Template F: three framed captures, 520 x 320, 48 px gutters. */
function captures(slide, shots) {
  const w = 520, h = 320, gapx = 48, y = 380;
  let x = G.margin;
  shots.forEach((s) => {
    slide.addImage({ ...img(s.image), x: px(x), y: px(y), w: px(w), h: px(h), rounding: false });
    slide.addShape('rect', {
      x: px(x), y: px(y), w: px(w), h: px(h),
      fill: { type: 'none' }, line: { color: C.rule, width: 0.75 },
    });
    slide.addText(s.caption, {
      x: px(x), y: px(y + h + 16), w: px(w), h: px(48),
      fontSize: S.caption, fontFace: F, color: C.textSoft,
      margin: 0, isTextBox: true, valign: 'top', lineSpacingMultiple: 1.4,
    });
    x += w + gapx;
  });
}

/** Timeline for slide 12. */
function timeline(slide, milestones) {
  const y = 480, x0 = G.margin, x1 = G.right;
  slide.addShape('rect', {
    x: px(x0), y: px(y), w: px(x1 - x0), h: px(2),
    fill: { color: C.rule }, line: { color: C.rule, width: 0 },
  });
  const step = (x1 - x0) / (milestones.length - 1);
  milestones.forEach((m, i) => {
    const cx = x0 + i * step;
    if (m.done) {
      slide.addShape('ellipse', {
        x: px(cx - 8), y: px(y - 7), w: px(16), h: px(16),
        fill: { color: C.accent }, line: { color: C.accent, width: 0 },
      });
    } else {
      slide.addShape('ellipse', {
        x: px(cx - 8), y: px(y - 7), w: px(16), h: px(16),
        fill: { color: C.white }, line: { color: C.rule, width: 2 },
      });
    }
    const labelW = 300;
    const lx = Math.min(Math.max(cx - labelW / 2, G.margin), G.right - labelW);
    slide.addText(m.label, {
      x: px(lx), y: px(y + 40), w: px(labelW), h: px(60),
      fontSize: S.body, fontFace: F,
      color: m.done ? C.ink : C.textSoft, bold: m.done,
      align: 'center', valign: 'top', margin: 0, isTextBox: true, lineSpacingMultiple: 1.4,
    });
  });
}

/** Slide 14: two people, split by a vertical hairline. */
function people(slide, s) {
  const y = 300;
  const halfW = 760;
  slide.addShape('rect', {
    x: px(1920 / 2), y: px(y), w: px(1), h: px(560),
    fill: { color: C.rule }, line: { color: C.rule, width: 0 },
  });
  [s.people[0], s.people[1]].forEach((p, i) => {
    const x = i === 0 ? G.margin : 1920 / 2 + 96;
    slide.addText(p.initials, {
      x: px(x), y: px(y), w: px(halfW - 96), h: px(120),
      fontSize: 96, fontFace: F, bold: true,
      color: i === 0 ? C.accent : C.accentDark,
      margin: 0, isTextBox: true, valign: 'top', lineSpacingMultiple: 1.0,
    });
    slide.addText(p.name, {
      x: px(x), y: px(y + 120), w: px(halfW - 96), h: px(40),
      fontSize: 28, fontFace: F, bold: true, color: C.ink,
      margin: 0, isTextBox: true, valign: 'top',
    });
    slide.addText(p.role, {
      x: px(x), y: px(y + 164), w: px(halfW - 96), h: px(60),
      fontSize: S.callout, fontFace: F, color: C.text,
      margin: 0, isTextBox: true, valign: 'top', lineSpacingMultiple: 1.4,
    });
    if (p.facts.length) {
      K.bullets(slide, p.facts, { x, y: y + 240, w: halfW - 96, gap: 16, size: 18 });
    }
  });
  K.T(slide, s.foot, {
    x: G.margin, y: 780, w: G.contentW, h: 48,
    size: S.cell, color: C.text, lsm: 1.4,
  });
}

// ── Draw ───────────────────────────────────────────────────────────────
for (const s of slides) {
  const slide = pres.addSlide();
  slide.background = { color: s.template === 'A' ? C.ink : C.white };

  if (s.template === 'A' && s.n === 1) {
    K.T(slide, s.coverTitle, {
      x: G.margin, y: 380, w: 1200, h: 110,
      size: S.coverTitle, weight: 600, color: C.white, lsm: 1.03,
    });
    K.accentRule(slide, { x: G.margin, y: 500, w: 240 });
    K.T(slide, s.coverSub, {
      x: G.margin, y: 540, w: 1400, h: 90,
      size: S.coverSub, color: C.textSoft, lsm: 1.4,
    });
    K.T(slide, s.coverFoot, {
      x: G.margin, y: 940, w: 1200, h: 30,
      size: S.foot, color: C.textSoft, lsm: 1.3,
    });
  } else if (s.template === 'A' && s.n === 15) {
    K.kicker(slide, s.kicker);
    K.bullets(slide, s.closingBullets, {
      x: G.margin, y: 160, w: G.bulletW, color: C.white,
    });
    K.accentRule(slide, { x: G.margin, y: 760, w: 240 });
    K.T(slide, s.closingLine, {
      x: G.margin, y: 792, w: 1500, h: 56,
      size: S.closing, weight: 600, color: C.white, lsm: 1.25,
    });
    K.T(slide, s.coverFoot, {
      x: G.margin, y: 940, w: 1200, h: 30,
      size: S.foot, color: C.textSoft, lsm: 1.3,
    });
  } else {
    K.kicker(slide, s.kicker);
    K.title(slide, s.title);
    K.accentRule(slide);
    K.footer(slide, s.n);

    if (s.template === 'B' && s.n === 3) {
      K.bullets(slide, s.bullets);
      hatchPanel(slide, s.hatchLabel);
    } else if (s.template === 'B' && s.n === 6) {
      twinCards(slide, s);
      K.callout(slide, s.callout, { y: 780, h: 72 });
    } else if (s.template === 'B' && s.n === 12) {
      timeline(slide, s.milestones);
      K.callout(slide, s.callout, { y: 800, h: 72 });
    } else if (s.template === 'B' && s.n === 14) {
      people(slide, s);
    } else if (s.template === 'B' && s.stat) {
      K.bullets(slide, s.bullets);
      statColumn(slide, s.stat, s.statLabel);
    } else if (s.template === 'B' && s.image) {
      K.bullets(slide, s.bullets);
      slide.addImage({ ...img(s.image), x: px(1216), y: px(300), w: px(500), h: px(340) });
      slide.addShape('rect', {
        x: px(1216), y: px(300), w: px(500), h: px(340),
        fill: { type: 'none' }, line: { color: C.rule, width: 0.75 },
      });
      K.T(slide, s.imageCaption, {
        x: 1216, y: 656, w: 500, h: 24, size: S.caption, color: C.textSoft, lsm: 1.4,
      });
    } else if (s.template === 'C') {
      const cw = 544, ch = 280, gapx = 32, gapy = 32;
      const totalW = 3 * cw + 2 * gapx;
      const x0 = (1920 - totalW) / 2;
      s.kpis.forEach((k, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        K.kpiCard(slide, {
          x: x0 + col * (cw + gapx), y: 300 + row * (ch + gapy),
          w: cw, h: ch, value: k.value, label: k.label,
        });
      });
    } else if (s.template === 'D') {
      const rows = s.table.rows.map((r) => ({ ...r }));
      K.table(slide, {
        x: G.margin, y: 260, w: G.contentW,
        cols: s.table.cols,
        rows,
        highlight: s.table.rows.map((r, i) => (r.lead || r.hypo ? i : -1)).filter((i) => i >= 0),
      });
      K.T(slide, s.below, {
        x: G.margin, y: 260 + 44 + s.table.rows.length * 56 + 40, w: G.contentW, h: 40,
        size: s.n === 9 ? S.body : S.cell,
        color: s.n === 9 ? C.ink : C.text, lsm: 1.4,
      });
    } else if (s.template === 'E') {
      K.bullets(slide, s.bullets, { w: 1500 });
      flow(slide, s.flow);
    } else if (s.template === 'F') {
      captures(slide, s.shots);
    }
  }

  slide.addNotes(s.notes);
}

// ── Validate the copy the brief constrains ─────────────────────────────

/**
 * Counts what a reader sees, split the way the brief splits it.
 *
 * PROSE is everything that reads as language: titles, bullets, callouts,
 * labels, captions, the footer. The brief's 45-word cap is enforced here.
 *
 * TABLE and KPI cells are enumerated data the brief prescribes verbatim —
 * slide 11 alone runs to five rows by four columns. Counting them as prose
 * would mean deleting figures the brief requires; they are reported
 * separately so the number stays honest instead of hidden.
 */
const prose = (s) => {
  const parts = [];
  const add = (...xs) => xs.filter(Boolean).forEach((x) => parts.push(x));
  add(s.kicker, s.title, s.coverTitle, s.coverSub, s.coverFoot);
  add(s.stat, s.statLabel, s.hatchLabel, s.imageCaption, s.braceLabel, s.callout);
  add(s.below, s.foot, s.closingLine);
  if (s.bullets) add(...s.bullets);
  if (s.closingBullets) add(...s.closingBullets);
  if (s.leftTitle) add(s.leftTitle);
  if (s.rightTitle) add(s.rightTitle);
  if (s.leftBullets) add(...s.leftBullets);
  if (s.rightBullets) add(...s.rightBullets);
  if (s.flow) add(...s.flow);
  if (s.milestones) add(...s.milestones.map((m) => m.label));
  if (s.shots) add(...s.shots.map((x) => x.caption));
  if (s.people) s.people.forEach((p) => add(p.name, p.role, ...p.facts));
  if (s.template !== 'A') add('Zaino AI');
  return parts.join(' ');
};

/** Table rows, KPI tiles and milestone initials: data, not sentences. */
const cells = (s) => {
  const parts = [];
  if (s.table) {
    s.table.cols.forEach((c) => parts.push(c.label));
    s.table.rows.forEach((r) => parts.push(...r.cells));
  }
  if (s.kpis) s.kpis.forEach((k) => parts.push(k.value, k.label));
  if (s.people) s.people.forEach((p) => parts.push(p.initials));
  return parts.join(' ');
};

const wordCount = (str) => str.trim().split(/\s+/).filter(Boolean).length;
const sentenceCount = (str) => (str.match(/[.!?](\s|$)/g) || []).length;

const PROSE_CAP = 45;
let failed = false;
const totals = [];

for (const s of slides) {
  const proseText = prose(s);
  const cellText = cells(s);
  const words = wordCount(proseText);
  const cellWords = wordCount(cellText);
  const sentences = sentenceCount(s.notes);
  const wordsOk = words <= PROSE_CAP;
  const notesOk = sentences >= 3 && sentences <= 5;
  if (!wordsOk || !notesOk) failed = true;
  totals.push({ n: s.n, words, cellWords });
  console.log(
    `slide ${String(s.n).padStart(2)}  prose ${String(words).padStart(2)}/${PROSE_CAP}` +
    `  cells ${String(cellWords).padStart(2)}  notes ${sentences}s  ${wordsOk && notesOk ? 'ok' : 'FAIL'}`,
  );
  if (!wordsOk) {
    console.log('   over by ' + (words - PROSE_CAP) + ': ' +
      proseText.split(/\s+/).slice(PROSE_CAP).join(' '));
  }
  if (!notesOk) console.log('   notes sentence count out of range');
}

if (failed) {
  console.error('\nCopy violates the brief. Nothing written.');
  process.exit(1);
}

const file = path.join(OUT, 'Zaino-Prelabel.pptx');
pres.writeFile({ fileName: file }).then(() => {
  console.log('\nwrote', file);
});
