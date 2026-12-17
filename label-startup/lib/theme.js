'use strict';

/**
 * The deck's design system, in one place.
 *
 * The brief fixes every colour, size and coordinate; nothing here is a
 * judgement call. Coordinates are in px on a 1920 x 1080 canvas and are
 * divided by 96 to reach PowerPoint inches, so the brief's numbers can be
 * typed in as written.
 */

const PX = 96;
const px = (n) => n / PX;

// ── Colour ────────────────────────────────────────────────────────────
const C = {
  ink: '0B1220',
  inkSoft: '1A2433',
  text: '5B6472',
  textSoft: '8A93A0',
  rule: 'E3E6EA',
  white: 'FFFFFF',
  alt: 'F6F7F9',
  alt2: 'FBFBFC',
  accent: 'E11D48',
  accentDark: '9F1239',
  accentLight: 'FDECEF',
  accentMid: 'FDA4AF',
  done: '0F766E',
  pending: 'B45309',
  blocked: '9F1239',
};

// ── Type ──────────────────────────────────────────────────────────────
// The face is "Inter or an equivalent geometric sans". Inter is not
// installed on every reviewer's machine; the brief allows the equivalent,
// and Arial's metrics are the only ones every Office install renders the
// same, so the file names Arial and the deck reads identically anywhere.
const F = 'Arial';
const S = {
  coverTitle: 76,
  coverSub: 26,
  kicker: 14,
  title: 42,
  body: 21,
  kpi: 132,
  kpiLabel: 16,
  tableHead: 13,
  cell: 17,
  closing: 34,
  foot: 12,
  caption: 14,
  callout: 18,
};

// ── Grid ──────────────────────────────────────────────────────────────
const G = {
  margin: 96,
  right: 1824,          // 1920 - 96
  contentW: 1728,
  usableH: 888,
  kickerY: 96,
  titleY: 128,
  underlineY: 196,
  contentY: 240,
  footY: 1024,
  footRuleY: 1008,
  gutter: 32,
  bulletW: 1130,        // 8 columns
};

module.exports = { PX, px, C, F, S, G };
