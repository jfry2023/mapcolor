BEGIN;
SELECT plan(3);
SELECT is(
  (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r' AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)),
  0,
  'Todas las tablas public tienen ENABLE y FORCE ROW LEVEL SECURITY'
);
SELECT policy_roles_are('public', 'aulas', 'aulas_select', ARRAY['authenticated']);
SELECT policy_roles_are('public', 'respuestas_estudiantes', 'respuestas_insert_docente', ARRAY['authenticated']);
SELECT * FROM finish();
ROLLBACK;
