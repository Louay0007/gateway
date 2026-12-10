/**
 * Message-feedback rules that can be checked without a browser or a database.
 *
 * The table and the route enforce ownership; what is testable here is the
 * three-state interaction (up / down / none) and the comment hygiene. Those
 * are the parts a mis-edit silently breaks — a toggle that stops toggling
 * still renders, and a whitespace comment still renders as a blank quote.
 */
import { describe, expect, it } from 'vitest';

import {
  canRate,
  feedbackToast,
  MAX_FEEDBACK_COMMENT,
  nextRating,
  normalizeComment,
} from '@/lib/chat/feedback';

describe('nextRating', () => {
  it('rates from nothing', () => {
    expect(nextRating(null, 'up')).toBe('up');
    expect(nextRating(null, 'down')).toBe('down');
  });

  it('presses the same thumb to clear it', () => {
    expect(nextRating('up', 'up')).toBeNull();
    expect(nextRating('down', 'down')).toBeNull();
  });

  it('switches when the other thumb is pressed', () => {
    expect(nextRating('up', 'down')).toBe('down');
    expect(nextRating('down', 'up')).toBe('up');
  });

  it('only ever returns up, down or null', () => {
    for (const current of ['up', 'down', null] as const) {
      for (const pressed of ['up', 'down'] as const) {
        expect([null, 'up', 'down']).toContain(nextRating(current, pressed));
      }
    }
  });
});

describe('normalizeComment', () => {
  it('treats blank and whitespace as absent, never an empty string', () => {
    expect(normalizeComment(null)).toBeNull();
    expect(normalizeComment(undefined)).toBeNull();
    expect(normalizeComment('')).toBeNull();
    expect(normalizeComment('   \n\t ')).toBeNull();
  });

  it('trims a real note', () => {
    expect(normalizeComment('  wrong file  ')).toBe('wrong file');
  });

  it('clamps to the column the panel advertises', () => {
    const long = 'x'.repeat(MAX_FEEDBACK_COMMENT + 50);
    expect(normalizeComment(long)).toHaveLength(MAX_FEEDBACK_COMMENT);
  });
});

describe('canRate', () => {
  it('rates a finished assistant answer', () => {
    expect(canRate({ role: 'assistant', content: 'Paris.' })).toBe(true);
  });

  it('never rates the question', () => {
    expect(canRate({ role: 'user', content: 'What is the capital?' })).toBe(false);
  });

  it('never rates an empty turn cut off before the first token', () => {
    expect(canRate({ role: 'assistant', content: '   ' })).toBe(false);
  });
});

describe('feedbackToast', () => {
  it('names the outcome for each state', () => {
    expect(feedbackToast('up')).toMatch(/helpful/i);
    expect(feedbackToast('down')).toMatch(/improve/i);
    expect(feedbackToast(null)).toMatch(/removed/i);
  });
});
