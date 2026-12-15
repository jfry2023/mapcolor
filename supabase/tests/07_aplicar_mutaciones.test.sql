BEGIN;
SELECT plan(1);
SELECT has_function('public', 'aplicar_mutaciones', ARRAY['jsonb'], 'RPC aplicar_mutaciones');
SELECT * FROM finish();
ROLLBACK;
