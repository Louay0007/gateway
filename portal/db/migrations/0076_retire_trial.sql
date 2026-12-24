-- The free plan replaces the trial. Ending the live trial rows makes every
-- surface read those accounts as free, exactly as an expired trial already did.
UPDATE subscriptions SET status = 'canceled', updated_at = now()
 WHERE status IN ('trialing', 'active')
   AND plan_id IN (SELECT id FROM plans WHERE code = 'trial');
