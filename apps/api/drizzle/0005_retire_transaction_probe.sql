-- Both the current and rollback-eligible application builds use SELECT 1.
-- Deliberately omit CASCADE so an unexpected dependency stops the rollout.
DROP TABLE public.s01_transaction_probe;
