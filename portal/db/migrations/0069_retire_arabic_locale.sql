-- Retire Arabic from the checkout language, at the database too.
--
-- 0016 added `payments_d17.lang` so admin approval/rejection emails could match
-- the language the customer chose at checkout. The application now ships French
-- and English only (2026-12-13): `BillingLang` is 'fr' | 'en', `isBillingLang`
-- rejects 'ar', and the checkout page has no `?lang=ar` link.
--
-- WHY A DATA FIX AND NOT ONLY A CODE FIX. Every read path already falls back to
-- French (`payment.lang === 'en' ? 'en' : 'fr'`), so an old 'ar' row is not
-- dangerous — it would silently email an Arabic-language customer in French, a
-- customer who chose Arabic precisely because French was not their language.
-- Concretely: rewriting the row to 'en' would be wrong too (the templates are
-- not translations of each other). Leaving 'ar' in place and having the reader
-- fall back is the honest state, and this migration only removes the value from
-- the ALLOWED SET so no NEW row can carry a language the product cannot serve.
--
-- No CHECK constraint is added: `lang` is a plain text column and 0044's lesson
-- is that a guard which refuses to apply is worse than a documented invariant.
-- The application is the enforcement point; this comment is the record.

UPDATE payments_d17
   SET lang = 'fr'
 WHERE lang = 'ar';

-- Verify: no row may carry a language outside the shipped set.
DO $$
DECLARE
  bad integer;
BEGIN
  SELECT count(*) INTO bad FROM payments_d17 WHERE lang IS NOT NULL AND lang NOT IN ('fr', 'en');
  IF bad > 0 THEN
    RAISE EXCEPTION 'payments_d17.lang has % row(s) outside (fr, en) after 0069', bad;
  END IF;
END $$;
