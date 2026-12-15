import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { procesarAprovisionamientoInstitucion } from '../../supabase/functions/aprovisionar-institucion/handler';
import { procesarInvitacionUsuario } from '../../supabase/functions/invitar-usuario/handler';
import {
  crearBaseDatosPrueba,
  ejecutarComo,
  registrarUsuarioAuthPrueba,
} from './helpers/pgliteSupabase';

interface ResultadoRpcMutacion {
  readonly client_mutation_id: string;
  readonly estado: string;
  readonly motivo: string | null;
}

describe('T11 y T12 — SyncQueue RPC aplicar_mutaciones, semillas MINEDU y Edge Functions (RF-2.5..2.7, RF-4.2, RF-8.4..8.7)', () => {
  let db: PGlite;

  const INST = '50000000-0000-4000-8000-000000000001';
  const ADMIN = '51000000-0000-4000-8000-000000000001';
  const DOCENTE = '52000000-0000-4000-8000-000000000001';

  let evalLecturaId: string;
  let evalOtraAulaId: string;
  let matActivoId: string;
  let matRetiradoId: string;
  let itemP1Id: string;
  let instrumentoId: string;

  beforeAll(async () => {
    db = await crearBaseDatosPrueba();

    // T12: Aprovisionar institución con handler tipado + semillas SQL
    const resAprov = await procesarAprovisionamientoInstitucion(
      {
        secretoRecibido: 'SECRETO_OPERADOR_TEST',
        secretoEsperado: 'SECRETO_OPERADOR_TEST',
        nombreInstitucion: 'IE Conozcamos Nuestros Aprendizajes',
        codigoModular: '0554321',
        primerAdmin: {
          usuarioId: ADMIN,
          email: 'director@cna.edu.pe',
          nombres: 'Julio',
          apellidos: 'Tello',
        },
      },
      {
        ejecutarTransaccionAprovisionamiento: async (entrada) => {
          await db.query(`INSERT INTO instituciones (id, nombre, codigo_modular) VALUES ($1, $2, $3)`, [
            INST,
            entrada.nombreInstitucion,
            entrada.codigoModular,
          ]);
          await registrarUsuarioAuthPrueba(db, {
            id: entrada.primerAdmin.usuarioId,
            email: entrada.primerAdmin.email,
            nombres: entrada.primerAdmin.nombres,
            apellidos: entrada.primerAdmin.apellidos,
            institucionActivaId: INST,
          });
          await db.query(
            `INSERT INTO usuarios_roles (institucion_id, usuario_id, rol, estado) VALUES ($1, $2, 'ADMIN', 'ACTIVA')`,
            [INST, entrada.primerAdmin.usuarioId],
          );
          await db.query(`SELECT sembrar_plantillas_institucion($1)`, [INST]);
          return { institucionId: INST };
        },
      },
    );

    expect(resAprov.ok).toBe(true);

    await registrarUsuarioAuthPrueba(db, {
      id: DOCENTE,
      email: 'docente@cna.edu.pe',
      nombres: 'María',
      apellidos: 'Arguedas',
      institucionActivaId: INST,
    });
    await db.query(
      `INSERT INTO usuarios_roles (institucion_id, usuario_id, rol, estado) VALUES ($1, $2, 'DOCENTE', 'ACTIVA')`,
      [INST, DOCENTE],
    );

    const perId = (await db.query<{ id: string }>(`INSERT INTO periodos (institucion_id, nombre) VALUES ($1, '2026') RETURNING id`, [INST])).rows[0]!.id;
    const nivId = (await db.query<{ id: string }>(`INSERT INTO niveles (institucion_id, nombre, orden) VALUES ($1, 'Primaria', 1) RETURNING id`, [INST])).rows[0]!.id;
    const graId = (await db.query<{ id: string }>(`INSERT INTO grados (institucion_id, nivel_id, nombre, orden) VALUES ($1, $2, '1.°', 1) RETURNING id`, [INST, nivId])).rows[0]!.id;
    const areaId = (await db.query<{ id: string }>(`INSERT INTO areas (institucion_id, nombre) VALUES ($1, 'Comunicación') RETURNING id`, [INST])).rows[0]!.id;

    const aulaAsignadaId = (await db.query<{ id: string }>(`INSERT INTO aulas (institucion_id, periodo_id, grado_id, seccion) VALUES ($1, $2, $3, 'A') RETURNING id`, [INST, perId, graId])).rows[0]!.id;
    const aulaNoAsignadaId = (await db.query<{ id: string }>(`INSERT INTO aulas (institucion_id, periodo_id, grado_id, seccion) VALUES ($1, $2, $3, 'B') RETURNING id`, [INST, perId, graId])).rows[0]!.id;

    await db.query(
      `INSERT INTO docentes_aulas (institucion_id, aula_id, docente_id, area_id) VALUES ($1, $2, $3, NULL)`,
      [INST, aulaAsignadaId, DOCENTE],
    );

    const est1 = (await db.query<{ id: string }>(`INSERT INTO estudiantes (institucion_id, apellidos, nombres) VALUES ($1, 'ALVAREZ', 'ZOE') RETURNING id`, [INST])).rows[0]!.id;
    const est2 = (await db.query<{ id: string }>(`INSERT INTO estudiantes (institucion_id, apellidos, nombres) VALUES ($1, 'SOTO', 'GUIDO') RETURNING id`, [INST])).rows[0]!.id;

    matActivoId = (await db.query<{ id: string }>(`INSERT INTO matriculas (institucion_id, aula_id, estudiante_id, orden_lista, estado) VALUES ($1, $2, $3, 1, 'ACTIVO') RETURNING id`, [INST, aulaAsignadaId, est1])).rows[0]!.id;
    matRetiradoId = (await db.query<{ id: string }>(`INSERT INTO matriculas (institucion_id, aula_id, estudiante_id, orden_lista, estado, fecha_retiro) VALUES ($1, $2, $3, 2, 'RETIRADO', now()) RETURNING id`, [INST, aulaAsignadaId, est2])).rows[0]!.id;

    // Instrumento Motor A con permite_parcial = false (como Lectura 1.°): crear en BORRADOR, añadir P1 y pasar a PUBLICADO
    instrumentoId = (
      await db.query<{ id: string }>(
        `INSERT INTO instrumentos (institucion_id, periodo_id, nivel_id, area_id, nombre, tipo_motor, permite_parcial, peso_parcial)
         VALUES ($1, $2, $3, $4, 'Lectura 1.°', 'ITEMS', false, 0) RETURNING id`,
        [INST, perId, nivId, areaId],
      )
    ).rows[0]!.id;

    itemP1Id = (
      await db.query<{ id: string }>(
        `INSERT INTO items_criterios (institucion_id, instrumento_id, codigo, descripcion, orden)
         VALUES ($1, $2, 'P1', 'Obtiene información', 1) RETURNING id`,
        [INST, instrumentoId],
      )
    ).rows[0]!.id;

    await db.query(`UPDATE instrumentos SET estado = 'PUBLICADO' WHERE id = $1`, [instrumentoId]);

    evalLecturaId = (await db.query<{ id: string }>(`INSERT INTO evaluaciones_aula (institucion_id, instrumento_id, aula_id) VALUES ($1, $2, $3) RETURNING id`, [INST, instrumentoId, aulaAsignadaId])).rows[0]!.id;
    evalOtraAulaId = (await db.query<{ id: string }>(`INSERT INTO evaluaciones_aula (institucion_id, instrumento_id, aula_id) VALUES ($1, $2, $3) RETURNING id`, [INST, instrumentoId, aulaNoAsignadaId])).rows[0]!.id;
  });

  afterAll(async () => {
    await db?.close();
  });

  it('siembra plantillas editables de escalas Motor A (3 y 4 niveles) y Motor B (3 y 4 letras) sin valores fijos en código (RF-4.2)', async () => {
    const plantillas = await db.query<{ nombre: string; tipo_motor: string }>(
      `SELECT nombre, tipo_motor FROM escalas_logro WHERE institucion_id = $1 AND es_plantilla = true`,
      [INST],
    );
    expect(plantillas.rows.length).toBeGreaterThanOrEqual(4);
    expect(plantillas.rows.some((p) => p.tipo_motor === 'ITEMS')).toBe(true);
    expect(plantillas.rows.some((p) => p.tipo_motor === 'RUBRICA_CRITERIOS')).toBe(true);
  });

  it('aplicar_mutaciones garantiza idempotencia, guardia de reloj, LWW con auditoría, conservación histórica de RETIRADO y motivos de rechazo (RF-8.4..8.7, CL-8, CL-11..14, CL-29)', async () => {
    const MUT_1 = '60000000-0000-4000-8000-000000000001';
    const MUT_VIEJA = '60000000-0000-4000-8000-000000000002';
    const MUT_NUEVA = '60000000-0000-4000-8000-000000000003';
    const MUT_RELOJ_FUTURO = '60000000-0000-4000-8000-000000000004';
    const MUT_RETIRADO = '60000000-0000-4000-8000-000000000005';
    const MUT_PARCIAL_PROHIBIDO = '60000000-0000-4000-8000-000000000006';
    const MUT_SIN_ASIGNACION = '60000000-0000-4000-8000-000000000007';
    const MUT_CERRADO = '60000000-0000-4000-8000-000000000008';

    const tBase = new Date(Date.now() - 60_000).toISOString();
    const tVieja = new Date(Date.now() - 120_000).toISOString();
    const tNueva = new Date(Date.now() - 10_000).toISOString();
    const tRelojAdelantado = new Date(Date.now() + 20 * 60_000).toISOString();

    const lote1 = [
      {
        client_mutation_id: MUT_1,
        evaluacion_aula_id: evalLecturaId,
        matricula_id: matActivoId,
        item_criterio_id: itemP1Id,
        valor_item: 'INCORRECTA',
        valor_rubrica_id: null,
        client_updated_at: tBase,
        dispositivo_id: 'cel-1',
      },
      {
        client_mutation_id: MUT_RELOJ_FUTURO,
        evaluacion_aula_id: evalLecturaId,
        matricula_id: matActivoId,
        item_criterio_id: itemP1Id,
        valor_item: 'CORRECTA',
        valor_rubrica_id: null,
        client_updated_at: tRelojAdelantado,
        dispositivo_id: 'cel-reloj-malo',
      },
      {
        client_mutation_id: MUT_RETIRADO,
        evaluacion_aula_id: evalLecturaId,
        matricula_id: matRetiradoId,
        item_criterio_id: itemP1Id,
        valor_item: 'CORRECTA',
        valor_rubrica_id: null,
        client_updated_at: tBase,
        dispositivo_id: 'cel-1',
      },
      {
        client_mutation_id: MUT_PARCIAL_PROHIBIDO,
        evaluacion_aula_id: evalLecturaId,
        matricula_id: matActivoId,
        item_criterio_id: itemP1Id,
        valor_item: 'PARCIAL',
        valor_rubrica_id: null,
        client_updated_at: tNueva,
        dispositivo_id: 'cel-1',
      },
      {
        client_mutation_id: MUT_SIN_ASIGNACION,
        evaluacion_aula_id: evalOtraAulaId,
        matricula_id: matActivoId,
        item_criterio_id: itemP1Id,
        valor_item: 'CORRECTA',
        valor_rubrica_id: null,
        client_updated_at: tNueva,
        dispositivo_id: 'cel-1',
      },
    ];

    const res1 = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: DOCENTE, institucionActivaId: INST },
      async () => {
        const r = await db.query<{ aplicar_mutaciones: ResultadoRpcMutacion[] }>(
          `SELECT aplicar_mutaciones($1::jsonb)`,
          [JSON.stringify(lote1)],
        );
        return r.rows[0]!.aplicar_mutaciones;
      },
    );

    const porId1 = new Map(res1.map((x) => [x.client_mutation_id, x]));
    expect(porId1.get(MUT_1)?.estado).toBe('APLICADA');
    expect(porId1.get(MUT_RELOJ_FUTURO)?.estado).toBe('RELOJ_ADELANTADO');
    expect(porId1.get(MUT_RETIRADO)?.estado).toBe('APLICADA');
    expect(porId1.get(MUT_PARCIAL_PROHIBIDO)).toMatchObject({
      estado: 'RECHAZADA',
      motivo: 'VALOR_INVALIDO',
    });
    expect(porId1.get(MUT_SIN_ASIGNACION)).toMatchObject({
      estado: 'RECHAZADA',
      motivo: 'SIN_ASIGNACION',
    });

    // Lote 2: reenvío de MUT_1 (debe ser DUPLICADA aunque entre MUT_NUEVA después), MUT_NUEVA gana LWW, y MUT_VIEJA pierde LWW (CL-11, CL-12)
    const lote2 = [
      {
        client_mutation_id: MUT_NUEVA,
        evaluacion_aula_id: evalLecturaId,
        matricula_id: matActivoId,
        item_criterio_id: itemP1Id,
        valor_item: 'CORRECTA',
        valor_rubrica_id: null,
        client_updated_at: tNueva,
        dispositivo_id: 'cel-2',
      },
      {
        client_mutation_id: MUT_1,
        evaluacion_aula_id: evalLecturaId,
        matricula_id: matActivoId,
        item_criterio_id: itemP1Id,
        valor_item: 'INCORRECTA',
        valor_rubrica_id: null,
        client_updated_at: tBase,
        dispositivo_id: 'cel-1',
      },
      {
        client_mutation_id: MUT_VIEJA,
        evaluacion_aula_id: evalLecturaId,
        matricula_id: matActivoId,
        item_criterio_id: itemP1Id,
        valor_item: 'OMITIDA',
        valor_rubrica_id: null,
        client_updated_at: tVieja,
        dispositivo_id: 'tablet-atrasada',
      },
    ];

    const res2 = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: DOCENTE, institucionActivaId: INST },
      async () => {
        const r = await db.query<{ aplicar_mutaciones: ResultadoRpcMutacion[] }>(
          `SELECT aplicar_mutaciones($1::jsonb)`,
          [JSON.stringify(lote2)],
        );
        return r.rows[0]!.aplicar_mutaciones;
      },
    );

    const porId2 = new Map(res2.map((x) => [x.client_mutation_id, x]));
    expect(porId2.get(MUT_NUEVA)?.estado).toBe('APLICADA');
    expect(porId2.get(MUT_1)?.estado).toBe('DUPLICADA');
    expect(porId2.get(MUT_VIEJA)?.estado).toBe('DESCARTADA_LWW');

    const valorFinal = (
      await db.query<{ valor_item: string }>(
        `SELECT valor_item FROM respuestas_estudiantes WHERE evaluacion_aula_id = $1 AND matricula_id = $2 AND item_criterio_id = $3`,
        [evalLecturaId, matActivoId, itemP1Id],
      )
    ).rows[0]!.valor_item;
    expect(valorFinal).toBe('CORRECTA');

    // Si ADMIN cierra el instrumento, las mutaciones pendientes se rechazan con INSTRUMENTO_CERRADO (CL-14)
    await db.query(`UPDATE instrumentos SET estado = 'CERRADO' WHERE id = $1`, [instrumentoId]);

    const resCerrado = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: DOCENTE, institucionActivaId: INST },
      async () => {
        const r = await db.query<{ aplicar_mutaciones: ResultadoRpcMutacion[] }>(
          `SELECT aplicar_mutaciones($1::jsonb)`,
          [
            JSON.stringify([
              {
                client_mutation_id: MUT_CERRADO,
                evaluacion_aula_id: evalLecturaId,
                matricula_id: matActivoId,
                item_criterio_id: itemP1Id,
                valor_item: 'OMITIDA',
                valor_rubrica_id: null,
                client_updated_at: new Date().toISOString(),
                dispositivo_id: 'cel-1',
              },
            ]),
          ],
        );
        return r.rows[0]!.aplicar_mutaciones;
      },
    );

    expect(resCerrado[0]).toMatchObject({
      client_mutation_id: MUT_CERRADO,
      estado: 'RECHAZADA',
      motivo: 'INSTRUMENTO_CERRADO',
    });
  });

  it('handlers de Edge Functions rechazan secretos inválidos y crean invitaciones PENDIENTE sin filtrar otros colegios (RF-2.6, RF-2.7, CL-33)', async () => {
    const falloSecreto = await procesarAprovisionamientoInstitucion(
      {
        secretoRecibido: 'INCORRECTO',
        secretoEsperado: 'REAL',
        nombreInstitucion: 'X',
        codigoModular: null,
        primerAdmin: { usuarioId: ADMIN, email: 'a@b.pe', nombres: 'A', apellidos: 'B' },
      },
      {
        ejecutarTransaccionAprovisionamiento: async () => ({ institucionId: INST }),
      },
    );
    expect(falloSecreto.ok).toBe(false);

    const inv1 = await procesarInvitacionUsuario(
      {
        emailInvitado: 'nuevo.docente@colegio.pe',
        rol: 'DOCENTE',
      },
      {
        verificarAdminInstitucionActiva: async () => ({ esAdmin: true, institucionId: INST }),
        asegurarUsuarioYMembresiaPendiente: async () => ({ estadoMembresia: 'PENDIENTE' }),
      },
    );

    const inv2 = await procesarInvitacionUsuario(
      {
        emailInvitado: 'docente.ya.en.otro.colegio@colegio.pe',
        rol: 'DOCENTE',
      },
      {
        verificarAdminInstitucionActiva: async () => ({ esAdmin: true, institucionId: INST }),
        asegurarUsuarioYMembresiaPendiente: async () => ({ estadoMembresia: 'PENDIENTE' }),
      },
    );

    // Respuesta opaca uniforme (no revela si pertenecía a otra institución, CL-33)
    expect(inv1).toEqual(inv2);
    expect(inv1.ok && inv1.valor.estado).toBe('INVITACION_REGISTRADA');
  });
});
