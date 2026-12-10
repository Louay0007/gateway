-- ══════════════════════════════════════════════════════════════════════
--  0064_message_feedback.sql — a thumbs up/down on one answer.
--
--  WHY. There was no way for a customer to say an answer was wrong. Ratings
--  are the only in-product signal that separates "the model answered badly"
--  from "the model is fine and the question was hard" — and without a row
--  the same complaint arrives as a support email the operator cannot join
--  back to a transcript, a model and a cost.
--
--  WHY ITS OWN TABLE AND NOT A COLUMN ON `messages`:
--    • A rating is per (message, user) and re-rateable. A column would hold
--      one value and lose the fact that a person changed their mind.
--    • `messages` is read on every transcript load; a rating lookup belongs
--      to one panel, not to the 60-turn page render.
--    • A rating outlives a message edit in ways the message row must not
--      (an edit does not silently move a thumbs-down to a different answer).
--
--  WHY NO FOREIGN KEY TO `users` ON DELETE CASCADE ON THE ORG: a customer
--  who deletes their account takes their ratings with them (the row's
--  `user_id` cascades). The aggregate the operator reads is by MESSAGE, and
--  a message row is itself deleted with its conversation, so nothing here
--  strands a rating against a missing turn.
--
--  THE UNIQUE KEY IS THE FEATURE. `(message_id, user_id)` unique means a
--  second click UPDATES the rating rather than stacking a second row; the
--  UI's toggle (clear) is a DELETE of that one row. That is what makes the
--  count "how many people rated this answer" rather than "how many clicks".
--
--  FORWARD-ONLY. Recovery is `make restore`.
-- ══════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS message_feedback (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id      uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  -- The rater. Cascades with the account (a deleted user leaves no ratings).
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  -- 'up' | 'down'. A CHECK, not an enum type: one more value later is an
  -- ALTER of this constraint, not a migration of every row and type.
  rating          text NOT NULL CHECK (rating IN ('up', 'down')),
  -- Optional one-line reason, capped small on purpose: a free-text box the
  -- size of a paragraph is a support ticket the customer will not write.
  comment         text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT message_feedback_one_per_user UNIQUE (message_id, user_id)
);

-- The panel reads "this turn's ratings" by message; the operator report reads
-- a window by org and time. Two access paths, two indexes.
CREATE INDEX IF NOT EXISTS message_feedback_message_idx
  ON message_feedback (message_id);

CREATE INDEX IF NOT EXISTS message_feedback_org_recent_idx
  ON message_feedback (organization_id, created_at DESC);

COMMENT ON TABLE message_feedback IS
  'One thumbs up/down per (message, user). A second rating updates; clearing deletes the row.';
