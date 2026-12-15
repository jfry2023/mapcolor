BEGIN;
SELECT plan(5);
SELECT has_table('public', 'instrumentos', 'Existe tabla instrumentos');
SELECT has_table('public', 'valores_item', 'Existe tabla valores_item');
SELECT has_table('public', 'respuestas_estudiantes', 'Existe tabla respuestas_estudiantes');
SELECT has_table('public', 'mutaciones_aplicadas', 'Existe tabla mutaciones_aplicadas');
SELECT has_table('public', 'auditoria', 'Existe tabla auditoria');
SELECT * FROM finish();
ROLLBACK;
