BEGIN;
SELECT plan(3);
SELECT has_trigger('public', 'usuarios_roles', 'trg_proteger_ultimo_admin', 'Trigger proteger último ADMIN');
SELECT has_trigger('public', 'instrumentos', 'trg_bloquear_estructura_instrumento', 'Trigger bloqueo estructural');
SELECT has_trigger('public', 'instrumentos', 'trg_auditar_instrumentos', 'Trigger auditoría instrumentos');
SELECT * FROM finish();
ROLLBACK;
