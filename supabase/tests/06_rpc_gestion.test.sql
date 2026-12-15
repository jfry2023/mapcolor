BEGIN;
SELECT plan(5);
SELECT has_function('public', 'seleccionar_institucion_activa', ARRAY['uuid'], 'RPC seleccionar_institucion_activa');
SELECT has_function('public', 'aceptar_invitacion', ARRAY['uuid'], 'RPC aceptar_invitacion');
SELECT has_function('public', 'publicar_instrumento', ARRAY['uuid'], 'RPC publicar_instrumento');
SELECT has_function('public', 'duplicar_instrumento', ARRAY['uuid'], 'RPC duplicar_instrumento');
SELECT has_function('public', 'obtener_comparativo_admin', ARRAY['uuid', 'uuid'], 'RPC obtener_comparativo_admin');
SELECT * FROM finish();
ROLLBACK;
