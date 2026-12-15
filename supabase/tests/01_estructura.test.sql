BEGIN;
SELECT plan(4);
SELECT has_table('public', 'instituciones', 'Existe tabla instituciones');
SELECT has_table('public', 'perfiles_usuario', 'Existe tabla perfiles_usuario');
SELECT has_table('public', 'aulas', 'Existe tabla aulas');
SELECT has_table('public', 'matriculas', 'Existe tabla matriculas');
SELECT * FROM finish();
ROLLBACK;
