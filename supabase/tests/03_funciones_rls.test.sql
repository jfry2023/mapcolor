BEGIN;
SELECT plan(4);
SELECT has_function('public', 'institucion_activa_jwt', 'Existe institucion_activa_jwt');
SELECT has_function('public', 'es_admin', ARRAY['uuid'], 'Existe es_admin');
SELECT has_function('public', 'docente_tiene_aula', ARRAY['uuid'], 'Existe docente_tiene_aula');
SELECT has_function('public', 'docente_tiene_evaluacion', ARRAY['uuid'], 'Existe docente_tiene_evaluacion');
SELECT * FROM finish();
ROLLBACK;
