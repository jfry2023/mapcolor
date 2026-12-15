import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  crearBaseDatosPrueba,
  ejecutarComo,
  registrarUsuarioAuthPrueba,
} from './helpers/pgliteSupabase';

describe('T9 y T10 — Triggers de bloqueo/auditoría y RPCs de gestión y reportes ADMIN (RF-2.7..2.9, RF-3.5..3.8, RF-4.4..4.7, RF-11.3..11.7)', () => {
  let db: PGlite;

  const INST = '40000000-0000-4000-8000-000000000001';
  const ADMIN_1 = '41000000-0000-4000-8000-000000000001';
  const DOC_1 = '42000000-0000-4000-8000-000000000001';

  let perId: string;
  let nivId: string;
  let graId: string;
  let areaId: string;
  let aulaAId: string;
  let aulaBId: string;

  beforeAll(async () => {
    db = await crearBaseDatosPrueba();
    await db.query(`INSERT INTO instituciones (id, nombre, codigo_modular) VALUES ($1, 'IE Nacional', '4001')`, [INST]);
    await registrarUsuarioAuthPrueba(db, { id: ADMIN_1, email: 'dir@ien.pe', nombres: 'Marco', apellidos: 'Dir', institucionActivaId: INST });
    await registrarUsuarioAuthPrueba(db, { id: DOC_1, email: 'doc@ien.pe', nombres: 'Sara', apellidos: 'Doc', institucionActivaId: INST });

    await db.query(
      `INSERT INTO usuarios_roles (institucion_id, usuario_id, rol, estado) VALUES
       ($1, $2, 'ADMIN', 'ACTIVA'),
       ($1, $3, 'DOCENTE', 'PENDIENTE')`,
      [INST, ADMIN_1, DOC_1],
    );

    perId = (await db.query<{ id: string }>(`INSERT INTO periodos (institucion_id, nombre) VALUES ($1, '2026') RETURNING id`, [INST])).rows[0]!.id;
    nivId = (await db.query<{ id: string }>(`INSERT INTO niveles (institucion_id, nombre, orden) VALUES ($1, 'Primaria', 1) RETURNING id`, [INST])).rows[0]!.id;
    graId = (await db.query<{ id: string }>(`INSERT INTO grados (institucion_id, nivel_id, nombre, orden) VALUES ($1, $2, '1.°', 1) RETURNING id`, [INST, nivId])).rows[0]!.id;
    areaId = (await db.query<{ id: string }>(`INSERT INTO areas (institucion_id, nombre) VALUES ($1, 'Lectura') RETURNING id`, [INST])).rows[0]!.id;

    aulaAId = (await db.query<{ id: string }>(`INSERT INTO aulas (institucion_id, periodo_id, grado_id, seccion) VALUES ($1, $2, $3, 'A') RETURNING id`, [INST, perId, graId])).rows[0]!.id;
    aulaBId = (await db.query<{ id: string }>(`INSERT INTO aulas (institucion_id, periodo_id, grado_id, seccion) VALUES ($1, $2, $3, 'B') RETURNING id`, [INST, perId, graId])).rows[0]!.id;
  });

  afterAll(async () => {
    await db?.close();
  });

  it('impide desactivar o degradar al último ADMIN activo de la institución (RF-2.9, CL-27)', async () => {
    await expect(
      ejecutarComo(
        db,
        { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
        async () => {
          await db.query(
            `UPDATE usuarios_roles SET estado = 'INACTIVA' WHERE institucion_id = $1 AND usuario_id = $2`,
            [INST, ADMIN_1],
          );
        },
      ),
    ).rejects.toThrow();

    await expect(
      ejecutarComo(
        db,
        { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
        async () => {
          await db.query(
            `UPDATE usuarios_roles SET rol = 'DOCENTE' WHERE institucion_id = $1 AND usuario_id = $2`,
            [INST, ADMIN_1],
          );
        },
      ),
    ).rejects.toThrow();
  });

  it('permite al usuario aceptar su invitación PENDIENTE y fijar su institución activa en JWT (RF-1.9, RF-2.7, CL-33)', async () => {
    const memId = (
      await db.query<{ id: string }>(
        `SELECT id FROM usuarios_roles WHERE usuario_id = $1 AND institucion_id = $2`,
        [DOC_1, INST],
      )
    ).rows[0]!.id;

    await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: DOC_1, institucionActivaId: null },
      async () => {
        await db.query(`SELECT aceptar_invitacion($1)`, [memId]);
        await db.query(`SELECT seleccionar_institucion_activa($1)`, [INST]);
      },
    );

    const estadoActual = (
      await db.query<{ estado: string }>(`SELECT estado FROM usuarios_roles WHERE id = $1`, [memId])
    ).rows[0]!.estado;
    expect(estadoActual).toBe('ACTIVA');

    const meta = (
      await db.query<{ inst: string }>(
        `SELECT raw_app_meta_data ->> 'institucion_activa_id' AS inst FROM auth.users WHERE id = $1`,
        [DOC_1],
      )
    ).rows[0]!.inst;
    expect(meta).toBe(INST);
  });

  it('valida continuidad de escala al publicar, invalida al cambiar dominio en BORRADOR, bloquea estructura desde PUBLICADO y audita cambios (RF-3.5..3.8, RF-4.4..4.7, CL-15, CL-31)', async () => {
    let instrumentoId = '';
    let escalaId = '';

    await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
      async () => {
        const ins = await db.query<{ id: string }>(
          `INSERT INTO instrumentos (institucion_id, periodo_id, nivel_id, area_id, nombre, tipo_motor, permite_parcial, peso_parcial)
           VALUES ($1, $2, $3, $4, 'Lectura 1.° Primaria', 'ITEMS', false, 0) RETURNING id`,
          [INST, perId, nivId, areaId],
        );
        instrumentoId = ins.rows[0]!.id;

        await db.query(
          `INSERT INTO instrumentos_grados (institucion_id, instrumento_id, grado_id) VALUES ($1, $2, $3)`,
          [INST, instrumentoId, graId],
        );

        await db.query(
          `INSERT INTO valores_item (institucion_id, instrumento_id, valor, etiqueta, simbolo, alias_captura, color) VALUES
           ($1, $2, 'CORRECTA', 'Adecuadas', '√', 'C', '#00B050'),
           ($1, $2, 'INCORRECTA', 'Inadecuadas', 'x', 'X', '#FF0000'),
           ($1, $2, 'OMITIDA', 'Omitidas', '−', '-', '#9CA3AF')`,
          [INST, instrumentoId],
        );

        for (let i = 1; i <= 7; i++) {
          await db.query(
            `INSERT INTO items_criterios (institucion_id, instrumento_id, codigo, descripcion, puntaje_maximo, orden)
             VALUES ($1, $2, $3, $4, 1.00, $5)`,
            [INST, instrumentoId, `P${i}`, `Pregunta ${i}`, i],
          );
        }

        const esc = await db.query<{ id: string }>(
          `INSERT INTO escalas_logro (institucion_id, instrumento_id, nombre, tipo_motor)
           VALUES ($1, $2, 'Escala Lectura 7p', 'ITEMS') RETURNING id`,
          [INST, instrumentoId],
        );
        escalaId = esc.rows[0]!.id;

        // Escala con hueco (0..4 y 4.50..7) debe fallar al publicar (CL-2)
        await db.query(
          `INSERT INTO niveles_logro (institucion_id, escala_id, orden, nombre, abreviatura, color, limite_inferior, limite_superior) VALUES
           ($1, $2, 1, 'Inicio', 'I', '#EF4444', 0, 4.00),
           ($1, $2, 2, 'Logrado', 'L', '#22C55E', 4.50, 7.00)`,
          [INST, escalaId],
        );
      },
    );

    await expect(
      ejecutarComo(
        db,
        { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
        async () => {
          await db.query(`SELECT publicar_instrumento($1)`, [instrumentoId]);
        },
      ),
    ).rejects.toThrow();

    // Corregir escala continua [0, 4], (4, 6], (6, 7] pero luego agregar P8 en BORRADOR -> invalida escala (RF-4.7)
    await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
      async () => {
        await db.query(`DELETE FROM niveles_logro WHERE escala_id = $1`, [escalaId]);
        await db.query(
          `INSERT INTO niveles_logro (institucion_id, escala_id, orden, nombre, abreviatura, color, limite_inferior, limite_superior) VALUES
           ($1, $2, 1, 'Inicio', 'I', '#EF4444', 0, 4.00),
           ($1, $2, 2, 'Proceso', 'P', '#FACC15', 4.00, 6.00),
           ($1, $2, 3, 'Logrado', 'L', '#22C55E', 6.00, 7.00)`,
          [INST, escalaId],
        );

        const p8 = await db.query<{ id: string }>(
          `INSERT INTO items_criterios (institucion_id, instrumento_id, codigo, descripcion, puntaje_maximo, orden)
           VALUES ($1, $2, 'P8', 'Pregunta extra', 1.00, 8) RETURNING id`,
          [INST, instrumentoId],
        );

        const escInvalida = await db.query<{ invalida: boolean }>(
          `SELECT invalida FROM escalas_logro WHERE id = $1`,
          [escalaId],
        );
        expect(escInvalida.rows[0]!.invalida).toBe(true);

        // Quitar P8 y rehabilitar escala válida para 7 puntos
        await db.query(`DELETE FROM items_criterios WHERE id = $1`, [p8.rows[0]!.id]);
        await db.query(`UPDATE escalas_logro SET invalida = false WHERE id = $1`, [escalaId]);

        await db.query(`SELECT publicar_instrumento($1)`, [instrumentoId]);
      },
    );

    // Al publicar debe haber creado evaluaciones_aula para 1.° A y 1.° B
    const evals = await db.query<{ aula_id: string }>(
      `SELECT aula_id FROM evaluaciones_aula WHERE instrumento_id = $1`,
      [instrumentoId],
    );
    expect(evals.rows.map((e) => e.aula_id).sort()).toEqual([aulaAId, aulaBId].sort());

    // Desde PUBLICADO (aunque hay 0 respuestas), bloquea cambios estructurales y DELETE físico (CL-31)
    await expect(
      ejecutarComo(
        db,
        { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
        async () => {
          await db.query(
            `INSERT INTO items_criterios (institucion_id, instrumento_id, codigo, descripcion, orden)
             VALUES ($1, $2, 'P9', 'Bloqueada', 9)`,
            [INST, instrumentoId],
          );
        },
      ),
    ).rejects.toThrow();

    // RLS oculta instrumentos fuera de BORRADOR: el DELETE afecta 0 filas y el instrumento sobrevive (RF-3.5, CL-31)
    const filasBorradasPorAdmin = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
      async () => {
        const res = await db.query(`DELETE FROM instrumentos WHERE id = $1 RETURNING id`, [
          instrumentoId,
        ]);
        return res.rows.length;
      },
    );
    expect(filasBorradasPorAdmin).toBe(0);

    const sigueExistiendo = await db.query(`SELECT id FROM instrumentos WHERE id = $1`, [
      instrumentoId,
    ]);
    expect(sigueExistiendo.rows).toHaveLength(1);

    // Defensa en profundidad: aun saltando RLS (rol propietario), el trigger rechaza el DELETE físico
    await expect(db.query(`DELETE FROM instrumentos WHERE id = $1`, [instrumentoId])).rejects.toThrow(
      /BORRADOR/,
    );

    // Sí permite editar umbral_critico (no estructural), cerrar, rechazar reapertura sin motivo, reabrir con motivo y duplicar versión (RF-3.5, RF-3.6, RF-3.7, CL-15)
    await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
      async () => {
        await db.query(`UPDATE instrumentos SET umbral_critico = 60.00 WHERE id = $1`, [instrumentoId]);
        await db.query(`SELECT cerrar_instrumento($1)`, [instrumentoId]);
      },
    );

    await expect(
      ejecutarComo(
        db,
        { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
        async () => {
          await db.query(`SELECT reabrir_instrumento($1, '   ')`, [instrumentoId]);
        },
      ),
    ).rejects.toThrow();

    const copiaId = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
      async () => {
        await db.query(`SELECT reabrir_instrumento($1, 'Regularización autorizada por Dirección')`, [
          instrumentoId,
        ]);

        const dup = await db.query<{ duplicar_instrumento: string }>(
          `SELECT duplicar_instrumento($1)`,
          [instrumentoId],
        );
        return dup.rows[0]!.duplicar_instrumento;
      },
    );

    const copia = (
      await db.query<{ estado: string; instrumento_origen_id: string }>(
        `SELECT estado, instrumento_origen_id FROM instrumentos WHERE id = $1`,
        [copiaId],
      )
    ).rows[0]!;
    expect(copia.estado).toBe('BORRADOR');
    expect(copia.instrumento_origen_id).toBe(instrumentoId);

    const registrosAuditoria = (
      await db.query<{ accion: string; motivo: string | null }>(
        `SELECT accion, motivo FROM auditoria WHERE registro_id = $1`,
        [instrumentoId],
      )
    ).rows;
    expect(registrosAuditoria.length).toBeGreaterThanOrEqual(2);
    expect(registrosAuditoria.some((a) => a.motivo?.includes('Regularización'))).toBe(true);

    // RPCs de comparativo y consolidado rechazan a DOCENTE y permiten a ADMIN (RF-11.5)
    await db.query(
      `INSERT INTO docentes_aulas (institucion_id, aula_id, docente_id, area_id) VALUES ($1, $2, $3, NULL), ($1, $4, $3, NULL)`,
      [INST, aulaAId, DOC_1, aulaBId],
    );

    await expect(
      ejecutarComo(
        db,
        { rolPg: 'authenticated', usuarioId: DOC_1, institucionActivaId: INST },
        async () => {
          await db.query(`SELECT obtener_comparativo_admin($1, $2)`, [INST, instrumentoId]);
        },
      ),
    ).rejects.toThrow();

    const comparativoAdmin = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_1, institucionActivaId: INST },
      async () => {
        const res = await db.query<{ obtener_comparativo_admin: { evaluaciones: unknown[] } }>(
          `SELECT obtener_comparativo_admin($1, $2)`,
          [INST, instrumentoId],
        );
        return res.rows[0]!.obtener_comparativo_admin;
      },
    );
    expect(comparativoAdmin.evaluaciones).toHaveLength(2);
  });
});
