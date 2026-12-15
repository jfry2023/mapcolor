import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const RAIZ = resolve(__dirname, '../../..');

const ARCHIVOS_MIGRACION: ReadonlyArray<string> = [
  'supabase/migrations/0001_estructura_institucional.sql',
  'supabase/migrations/0002_instrumentos_y_respuestas.sql',
  'supabase/migrations/0003_funciones_rls.sql',
  'supabase/migrations/0004_politicas_rls.sql',
  'supabase/migrations/0005_triggers_integridad_auditoria.sql',
  'supabase/migrations/0006_rpc_gestion_y_reportes.sql',
  'supabase/migrations/0007_rpc_aplicar_mutaciones.sql',
  'supabase/plantillas/semillas_institucion.sql',
];

const BOOTSTRAP_SUPABASE_AUTH = `
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS auth.users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  raw_app_meta_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS JSONB
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
$$;

GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.jwt() TO anon, authenticated, service_role;
`;

const PERMISOS_POST_MIGRACION = `
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;
`;

export interface SesionJwtSimulada {
  readonly rolPg: 'anon' | 'authenticated';
  readonly usuarioId?: string;
  readonly institucionActivaId?: string | null;
}

export async function crearBaseDatosPrueba(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(BOOTSTRAP_SUPABASE_AUTH);

  for (const rutaRelativa of ARCHIVOS_MIGRACION) {
    const sql = readFileSync(resolve(RAIZ, rutaRelativa), 'utf-8');
    await db.exec(sql);
  }

  await db.exec(PERMISOS_POST_MIGRACION);
  return db;
}

export async function registrarUsuarioAuthPrueba(
  db: PGlite,
  datos: {
    readonly id: string;
    readonly email: string;
    readonly nombres: string;
    readonly apellidos: string;
    readonly institucionActivaId?: string | null;
  },
): Promise<void> {
  const appMeta = datos.institucionActivaId
    ? JSON.stringify({ institucion_activa_id: datos.institucionActivaId })
    : '{}';

  await db.query(
    `INSERT INTO auth.users (id, email, raw_app_meta_data)
     VALUES ($1, $2, $3::jsonb)`,
    [datos.id, datos.email, appMeta],
  );

  await db.query(
    `INSERT INTO public.perfiles_usuario (id, email, nombres, apellidos)
     VALUES ($1, $2, $3, $4)`,
    [datos.id, datos.email, datos.nombres, datos.apellidos],
  );
}

export async function ejecutarComo<T>(
  db: PGlite,
  sesion: SesionJwtSimulada,
  accion: () => Promise<T>,
): Promise<T> {
  const sub = sesion.usuarioId ?? '';
  const claims = JSON.stringify({
    sub: sesion.usuarioId ?? null,
    role: sesion.rolPg,
    app_metadata: sesion.institucionActivaId
      ? { institucion_activa_id: sesion.institucionActivaId }
      : {},
  });

  await db.exec('BEGIN');
  try {
    await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [sub]);
    await db.query(`SELECT set_config('request.jwt.claims', $1, true)`, [claims]);
    await db.exec(`SET LOCAL ROLE ${sesion.rolPg}`);
    const resultado = await accion();
    await db.exec('COMMIT');
    return resultado;
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }
}
