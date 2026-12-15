import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearBaseDatosPrueba, registrarUsuarioAuthPrueba } from './helpers/pgliteSupabase';

const TABLAS_ESPERADAS: ReadonlyArray<string> = [
  'instituciones',
  'perfiles_usuario',
  'usuarios_roles',
  'periodos',
  'niveles',
  'grados',
  'areas',
  'aulas',
  'docentes_aulas',
  'estudiantes',
  'matriculas',
  'instrumentos',
  'instrumentos_grados',
  'agrupadores',
  'items_criterios',
  'valores_item',
  'valores_rubrica',
  'escalas_logro',
  'niveles_logro',
  'evaluaciones_aula',
  'respuestas_estudiantes',
  'mutaciones_aplicadas',
  'auditoria',
];

describe('T5 y T6 — Esquema PostgreSQL, FKs compuestas, unicidad y CHECKs (RF-1..RF-4, RF-6, RF-8, RNF-6, RNF-10)', () => {
  let db: PGlite;
  const INST_A = '11111111-1111-4111-8111-111111111111';
  const INST_B = '22222222-2222-4222-8222-222222222222';
  const USR_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  beforeAll(async () => {
    db = await crearBaseDatosPrueba();
    await db.query(`INSERT INTO instituciones (id, nombre, codigo_modular) VALUES ($1, 'IE A', '0100001'), ($2, 'IE B', '0200002')`, [
      INST_A,
      INST_B,
    ]);
    await registrarUsuarioAuthPrueba(db, {
      id: USR_1,
      email: 'director@iea.edu.pe',
      nombres: 'Rosa',
      apellidos: 'Quispe',
      institucionActivaId: INST_A,
    });
  });

  afterAll(async () => {
    await db?.close();
  });

  it('crea todas las tablas del dominio con RLS habilitado y forzado (RNF-6)', async () => {
    const res = await db.query<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r'`,
    );

    const mapa = new Map(res.rows.map((r) => [r.relname, r]));
    for (const tabla of TABLAS_ESPERADAS) {
      const info = mapa.get(tabla);
      expect(info, `Falta la tabla ${tabla}`).toBeDefined();
      expect(info?.relrowsecurity, `${tabla} debe tener ENABLE RLS`).toBe(true);
      expect(info?.relforcerowsecurity, `${tabla} debe tener FORCE RLS`).toBe(true);
    }
  });

  it('garantiza un único rol por usuario e institución y bloquea aulas duplicadas (RF-1.1, RF-2.4)', async () => {
    await db.query(
      `INSERT INTO usuarios_roles (institucion_id, usuario_id, rol, estado) VALUES ($1, $2, 'ADMIN', 'ACTIVA')`,
      [INST_A, USR_1],
    );

    await expect(
      db.query(
        `INSERT INTO usuarios_roles (institucion_id, usuario_id, rol, estado) VALUES ($1, $2, 'DOCENTE', 'ACTIVA')`,
        [INST_A, USR_1],
      ),
    ).rejects.toThrow();

    const per = await db.query<{ id: string }>(
      `INSERT INTO periodos (institucion_id, nombre) VALUES ($1, '2026') RETURNING id`,
      [INST_A],
    );
    const niv = await db.query<{ id: string }>(
      `INSERT INTO niveles (institucion_id, nombre, orden) VALUES ($1, 'Primaria', 1) RETURNING id`,
      [INST_A],
    );
    const gra = await db.query<{ id: string }>(
      `INSERT INTO grados (institucion_id, nivel_id, nombre, orden) VALUES ($1, $2, '1.°', 1) RETURNING id`,
      [INST_A, niv.rows[0]!.id],
    );

    await db.query(
      `INSERT INTO aulas (institucion_id, periodo_id, grado_id, seccion) VALUES ($1, $2, $3, 'A')`,
      [INST_A, per.rows[0]!.id, gra.rows[0]!.id],
    );

    await expect(
      db.query(
        `INSERT INTO aulas (institucion_id, periodo_id, grado_id, seccion) VALUES ($1, $2, $3, 'A')`,
        [INST_A, per.rows[0]!.id, gra.rows[0]!.id],
      ),
    ).rejects.toThrow();
  });

  it('impide físicamente FKs cruzadas entre instituciones distintas (RF-1.8, RNF-6)', async () => {
    const nivB = await db.query<{ id: string }>(
      `INSERT INTO niveles (institucion_id, nombre, orden) VALUES ($1, 'Secundaria', 2) RETURNING id`,
      [INST_B],
    );

    await expect(
      db.query(
        `INSERT INTO grados (institucion_id, nivel_id, nombre, orden) VALUES ($1, $2, '2.°', 2)`,
        [INST_A, nivB.rows[0]!.id],
      ),
    ).rejects.toThrow();
  });

  it('permite múltiples estudiantes sin código externo pero exige unicidad cuando código existe (RF-2.2, CL-35)', async () => {
    await db.query(
      `INSERT INTO estudiantes (institucion_id, codigo, apellidos, nombres)
       VALUES ($1, NULL, 'ALVAREZ', 'ALESSIA'), ($1, NULL, 'ARAGON', 'MARILYN')`,
      [INST_A],
    );

    await db.query(
      `INSERT INTO estudiantes (institucion_id, codigo, apellidos, nombres)
       VALUES ($1, 'DNI-7001', 'ARIAS', 'NAHOMI')`,
      [INST_A],
    );

    await expect(
      db.query(
        `INSERT INTO estudiantes (institucion_id, codigo, apellidos, nombres)
         VALUES ($1, 'DNI-7001', 'CANTA', 'SHARMELY')`,
        [INST_A],
      ),
    ).rejects.toThrow();
  });

  it('valida restricciones de peso_parcial < 1, permite_parcial y símbolos/alias sin duplicados (RF-3.3, RF-3.10, CL-24)', async () => {
    const per = (await db.query<{ id: string }>(`SELECT id FROM periodos WHERE institucion_id = $1 LIMIT 1`, [INST_A])).rows[0]!;
    const niv = (await db.query<{ id: string }>(`SELECT id FROM niveles WHERE institucion_id = $1 LIMIT 1`, [INST_A])).rows[0]!;
    const area = (
      await db.query<{ id: string }>(
        `INSERT INTO areas (institucion_id, nombre) VALUES ($1, 'Matemática') RETURNING id`,
        [INST_A],
      )
    ).rows[0]!;

    // Rechaza peso_parcial >= 1 (H-15)
    await expect(
      db.query(
        `INSERT INTO instrumentos (institucion_id, periodo_id, nivel_id, area_id, nombre, tipo_motor, permite_parcial, peso_parcial)
         VALUES ($1, $2, $3, $4, 'Prueba inválida', 'ITEMS', true, 1.00)`,
        [INST_A, per.id, niv.id, area.id],
      ),
    ).rejects.toThrow();

    // Rechaza peso_parcial > 0 si permite_parcial = false
    await expect(
      db.query(
        `INSERT INTO instrumentos (institucion_id, periodo_id, nivel_id, area_id, nombre, tipo_motor, permite_parcial, peso_parcial)
         VALUES ($1, $2, $3, $4, 'Lectura sin parcial', 'ITEMS', false, 0.50)`,
        [INST_A, per.id, niv.id, area.id],
      ),
    ).rejects.toThrow();

    const ins = (
      await db.query<{ id: string; peso_parcial: string; umbral_critico: string }>(
        `INSERT INTO instrumentos (institucion_id, periodo_id, nivel_id, area_id, nombre, tipo_motor)
         VALUES ($1, $2, $3, $4, 'Matemática 1.°', 'ITEMS')
         RETURNING id, peso_parcial, umbral_critico`,
        [INST_A, per.id, niv.id, area.id],
      )
    ).rows[0]!;

    expect(Number(ins.peso_parcial)).toBe(0);
    expect(Number(ins.umbral_critico)).toBe(50);

    await db.query(
      `INSERT INTO valores_item (institucion_id, instrumento_id, valor, etiqueta, simbolo, alias_captura, color)
       VALUES ($1, $2, 'CORRECTA', 'Adecuadas', '√', 'C', '#00B050')`,
      [INST_A, ins.id],
    );

    // Rechaza símbolo duplicado (CL-24)
    await expect(
      db.query(
        `INSERT INTO valores_item (institucion_id, instrumento_id, valor, etiqueta, simbolo, alias_captura, color)
         VALUES ($1, $2, 'INCORRECTA', 'Inadecuadas', '√', 'X', '#FF0000')`,
        [INST_A, ins.id],
      ),
    ).rejects.toThrow();

    // Rechaza alias duplicado sin distinguir mayúsculas/minúsculas ('c' vs 'C') (CL-24)
    await expect(
      db.query(
        `INSERT INTO valores_item (institucion_id, instrumento_id, valor, etiqueta, simbolo, alias_captura, color)
         VALUES ($1, $2, 'INCORRECTA', 'Inadecuadas', 'x', 'c', '#FF0000')`,
        [INST_A, ins.id],
      ),
    ).rejects.toThrow();
  });
});
