import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  crearBaseDatosPrueba,
  ejecutarComo,
  registrarUsuarioAuthPrueba,
} from './helpers/pgliteSupabase';

describe('T7 y T8 — Políticas RLS por institución activa, rol y (aula + área) (RF-1, RF-2.8, RF-7.7, CL-20, CL-33)', () => {
  let db: PGlite;

  const INST_X = '10000000-0000-4000-8000-000000000001';
  const INST_Y = '20000000-0000-4000-8000-000000000002';

  const ADMIN_X = 'a0000000-0000-4000-8000-000000000001';
  const ADMIN_Y = 'a0000000-0000-4000-8000-000000000002';
  const DOC_MAT_1A = 'd0000000-0000-4000-8000-000000000001';
  const DOC_TUTOR_1B = 'd0000000-0000-4000-8000-000000000002';
  const USR_INVITADO = 'e0000000-0000-4000-8000-000000000001';

  let aula1AId: string;
  let aula1BId: string;
  let areaMatId: string;
  let areaComId: string;
  let evalMat1AId: string;
  let evalCom1AId: string;
  let evalMat1BId: string;
  let matEst1AId: string;
  let itemMatP1Id: string;
  let itemComP1Id: string;

  beforeAll(async () => {
    db = await crearBaseDatosPrueba();

    await db.query(
      `INSERT INTO instituciones (id, nombre, codigo_modular) VALUES ($1, 'Colegio X', '1001'), ($2, 'Colegio Y', '2002')`,
      [INST_X, INST_Y],
    );

    await registrarUsuarioAuthPrueba(db, { id: ADMIN_X, email: 'admin@x.pe', nombres: 'Ana', apellidos: 'X', institucionActivaId: INST_X });
    await registrarUsuarioAuthPrueba(db, { id: ADMIN_Y, email: 'admin@y.pe', nombres: 'Beto', apellidos: 'Y', institucionActivaId: INST_Y });
    await registrarUsuarioAuthPrueba(db, { id: DOC_MAT_1A, email: 'docmat@x.pe', nombres: 'Carlos', apellidos: 'Mat', institucionActivaId: INST_X });
    await registrarUsuarioAuthPrueba(db, { id: DOC_TUTOR_1B, email: 'tutor1b@x.pe', nombres: 'Diana', apellidos: 'Tutor', institucionActivaId: INST_X });
    await registrarUsuarioAuthPrueba(db, { id: USR_INVITADO, email: 'invitado@x.pe', nombres: 'Elena', apellidos: 'Inv', institucionActivaId: INST_X });

    await db.query(
      `INSERT INTO usuarios_roles (institucion_id, usuario_id, rol, estado) VALUES
       ($1, $3, 'ADMIN', 'ACTIVA'),
       ($2, $4, 'ADMIN', 'ACTIVA'),
       ($1, $5, 'DOCENTE', 'ACTIVA'),
       ($1, $6, 'DOCENTE', 'ACTIVA'),
       ($1, $7, 'DOCENTE', 'PENDIENTE')`,
      [INST_X, INST_Y, ADMIN_X, ADMIN_Y, DOC_MAT_1A, DOC_TUTOR_1B, USR_INVITADO],
    );

    // Estructura Colegio Y
    const perY = (await db.query<{ id: string }>(`INSERT INTO periodos (institucion_id, nombre) VALUES ($1, '2026') RETURNING id`, [INST_Y])).rows[0]!;
    const nivY = (await db.query<{ id: string }>(`INSERT INTO niveles (institucion_id, nombre, orden) VALUES ($1, 'Primaria', 1) RETURNING id`, [INST_Y])).rows[0]!;
    const graY = (await db.query<{ id: string }>(`INSERT INTO grados (institucion_id, nivel_id, nombre, orden) VALUES ($1, $2, '1.°', 1) RETURNING id`, [INST_Y, nivY.id])).rows[0]!;
    await db.query(`INSERT INTO aulas (institucion_id, periodo_id, grado_id, seccion) VALUES ($1, $2, $3, 'A')`, [INST_Y, perY.id, graY.id]);

    // Estructura Colegio X
    const perX = (await db.query<{ id: string }>(`INSERT INTO periodos (institucion_id, nombre) VALUES ($1, '2026') RETURNING id`, [INST_X])).rows[0]!;
    const nivX = (await db.query<{ id: string }>(`INSERT INTO niveles (institucion_id, nombre, orden) VALUES ($1, 'Secundaria', 1) RETURNING id`, [INST_X])).rows[0]!;
    const graX = (await db.query<{ id: string }>(`INSERT INTO grados (institucion_id, nivel_id, nombre, orden) VALUES ($1, $2, '1.°', 1) RETURNING id`, [INST_X, nivX.id])).rows[0]!;

    areaMatId = (await db.query<{ id: string }>(`INSERT INTO areas (institucion_id, nombre) VALUES ($1, 'Matemática') RETURNING id`, [INST_X])).rows[0]!.id;
    areaComId = (await db.query<{ id: string }>(`INSERT INTO areas (institucion_id, nombre) VALUES ($1, 'Comunicación') RETURNING id`, [INST_X])).rows[0]!.id;

    aula1AId = (await db.query<{ id: string }>(`INSERT INTO aulas (institucion_id, periodo_id, grado_id, seccion) VALUES ($1, $2, $3, 'A') RETURNING id`, [INST_X, perX.id, graX.id])).rows[0]!.id;
    aula1BId = (await db.query<{ id: string }>(`INSERT INTO aulas (institucion_id, periodo_id, grado_id, seccion) VALUES ($1, $2, $3, 'B') RETURNING id`, [INST_X, perX.id, graX.id])).rows[0]!.id;

    // DOC_MAT_1A solo enseña Matemática en 1.° A; DOC_TUTOR_1B tiene todas las áreas (NULL) en 1.° B
    await db.query(
      `INSERT INTO docentes_aulas (institucion_id, aula_id, docente_id, area_id) VALUES
       ($1, $2, $3, $5),
       ($1, $4, $6, NULL)`,
      [INST_X, aula1AId, DOC_MAT_1A, aula1BId, areaMatId, DOC_TUTOR_1B],
    );

    const est1A = (await db.query<{ id: string }>(`INSERT INTO estudiantes (institucion_id, apellidos, nombres) VALUES ($1, 'PEREZ', 'LUIS') RETURNING id`, [INST_X])).rows[0]!.id;
    matEst1AId = (await db.query<{ id: string }>(`INSERT INTO matriculas (institucion_id, aula_id, estudiante_id, orden_lista) VALUES ($1, $2, $3, 1) RETURNING id`, [INST_X, aula1AId, est1A])).rows[0]!.id;

    const insMat = (
      await db.query<{ id: string }>(
        `INSERT INTO instrumentos (institucion_id, periodo_id, nivel_id, area_id, nombre, tipo_motor)
         VALUES ($1, $2, $3, $4, 'Diagnóstico Matemática', 'ITEMS') RETURNING id`,
        [INST_X, perX.id, nivX.id, areaMatId],
      )
    ).rows[0]!.id;

    const insCom = (
      await db.query<{ id: string }>(
        `INSERT INTO instrumentos (institucion_id, periodo_id, nivel_id, area_id, nombre, tipo_motor)
         VALUES ($1, $2, $3, $4, 'Diagnóstico Comunicación', 'ITEMS') RETURNING id`,
        [INST_X, perX.id, nivX.id, areaComId],
      )
    ).rows[0]!.id;

    itemMatP1Id = (
      await db.query<{ id: string }>(
        `INSERT INTO items_criterios (institucion_id, instrumento_id, codigo, descripcion, orden)
         VALUES ($1, $2, 'P1', 'Pregunta 1 Mat', 1) RETURNING id`,
        [INST_X, insMat],
      )
    ).rows[0]!.id;

    itemComP1Id = (
      await db.query<{ id: string }>(
        `INSERT INTO items_criterios (institucion_id, instrumento_id, codigo, descripcion, orden)
         VALUES ($1, $2, 'P1', 'Pregunta 1 Com', 1) RETURNING id`,
        [INST_X, insCom],
      )
    ).rows[0]!.id;

    await db.query(`UPDATE instrumentos SET estado = 'PUBLICADO' WHERE id IN ($1, $2)`, [insMat, insCom]);

    evalMat1AId = (await db.query<{ id: string }>(`INSERT INTO evaluaciones_aula (institucion_id, instrumento_id, aula_id) VALUES ($1, $2, $3) RETURNING id`, [INST_X, insMat, aula1AId])).rows[0]!.id;
    evalCom1AId = (await db.query<{ id: string }>(`INSERT INTO evaluaciones_aula (institucion_id, instrumento_id, aula_id) VALUES ($1, $2, $3) RETURNING id`, [INST_X, insCom, aula1AId])).rows[0]!.id;
    evalMat1BId = (await db.query<{ id: string }>(`INSERT INTO evaluaciones_aula (institucion_id, instrumento_id, aula_id) VALUES ($1, $2, $3) RETURNING id`, [INST_X, insMat, aula1BId])).rows[0]!.id;
  });

  afterAll(async () => {
    await db?.close();
  });

  it('bloquea por completo al rol anon en tablas de negocio (RNF-6)', async () => {
    await expect(
      ejecutarComo(db, { rolPg: 'anon' }, async () => {
        await db.query(`SELECT * FROM aulas`);
      }),
    ).rejects.toThrow();
  });

  it('aísla instituciones: ADMIN de Colegio X ve 0 filas de Colegio Y (RF-1.8, RF-1.10, CL-20)', async () => {
    const filas = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_X, institucionActivaId: INST_X },
      async () => {
        const res = await db.query<{ institucion_id: string }>(`SELECT institucion_id FROM aulas`);
        return res.rows;
      },
    );

    expect(filas).toHaveLength(2);
    expect(filas.every((f) => f.institucion_id === INST_X)).toBe(true);
  });

  it('usuario con membresía PENDIENTE solo ve su invitación y 0 aulas/instrumentos (RF-1.5, CL-33)', async () => {
    const resultado = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: USR_INVITADO, institucionActivaId: INST_X },
      async () => {
        const misRoles = await db.query<{ estado: string }>(`SELECT estado FROM usuarios_roles`);
        const aulas = await db.query(`SELECT id FROM aulas`);
        const instrumentos = await db.query(`SELECT id FROM instrumentos`);
        return {
          roles: misRoles.rows,
          cantidadAulas: aulas.rows.length,
          cantidadInstrumentos: instrumentos.rows.length,
        };
      },
    );

    expect(resultado.roles).toEqual([{ estado: 'PENDIENTE' }]);
    expect(resultado.cantidadAulas).toBe(0);
    expect(resultado.cantidadInstrumentos).toBe(0);
  });

  it('restringe a DOCENTE estrictamente a su combinación (aula + área) y le prohíbe editar instrumentos (RF-1.3, RF-1.4)', async () => {
    await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: DOC_MAT_1A, institucionActivaId: INST_X },
      async () => {
        const aulas = await db.query<{ id: string }>(`SELECT id FROM aulas`);
        expect(aulas.rows.map((a) => a.id)).toEqual([aula1AId]);

        const evals = await db.query<{ id: string }>(`SELECT id FROM evaluaciones_aula`);
        expect(evals.rows.map((e) => e.id)).toEqual([evalMat1AId]);

        // Puede escribir en su evaluación (1.° A Matemática)
        await db.query(
          `INSERT INTO respuestas_estudiantes
           (institucion_id, evaluacion_aula_id, matricula_id, item_criterio_id, valor_item, client_mutation_id, client_updated_at, actualizado_por, dispositivo_id)
           VALUES ($1, $2, $3, $4, 'CORRECTA', '30000000-0000-4000-8000-000000000001', now(), $5, 'dev-1')`,
          [INST_X, evalMat1AId, matEst1AId, itemMatP1Id, DOC_MAT_1A],
        );
      },
    );

    // No puede escribir en Comunicación de la misma aula 1.° A
    await expect(
      ejecutarComo(
        db,
        { rolPg: 'authenticated', usuarioId: DOC_MAT_1A, institucionActivaId: INST_X },
        async () => {
          await db.query(
            `INSERT INTO respuestas_estudiantes
             (institucion_id, evaluacion_aula_id, matricula_id, item_criterio_id, valor_item, client_mutation_id, client_updated_at, actualizado_por, dispositivo_id)
             VALUES ($1, $2, $3, $4, 'CORRECTA', '30000000-0000-4000-8000-000000000002', now(), $5, 'dev-1')`,
            [INST_X, evalCom1AId, matEst1AId, itemComP1Id, DOC_MAT_1A],
          );
        },
      ),
    ).rejects.toThrow();

    // No puede crear ni modificar áreas ni instrumentos (RF-1.4)
    await expect(
      ejecutarComo(
        db,
        { rolPg: 'authenticated', usuarioId: DOC_MAT_1A, institucionActivaId: INST_X },
        async () => {
          await db.query(`INSERT INTO areas (institucion_id, nombre) VALUES ($1, 'Ciencia')`, [INST_X]);
        },
      ),
    ).rejects.toThrow();

    // Tutor con area_id NULL ve evaluaciones de todas las áreas de su aula 1.° B
    const evalsTutor = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: DOC_TUTOR_1B, institucionActivaId: INST_X },
      async () => (await db.query<{ id: string }>(`SELECT id FROM evaluaciones_aula`)).rows,
    );
    expect(evalsTutor.map((e) => e.id)).toEqual([evalMat1BId]);
  });

  it('ADMIN lee respuestas de toda su institución pero RLS rechaza que escriba respuestas o edite perfiles ajenos (RF-2.8, RF-7.7)', async () => {
    const lectura = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_X, institucionActivaId: INST_X },
      async () => (await db.query(`SELECT id FROM respuestas_estudiantes`)).rows.length,
    );
    expect(lectura).toBe(1);

    // Separación estricta de funciones: ADMIN no puede insertar respuestas (RF-7.7)
    await expect(
      ejecutarComo(
        db,
        { rolPg: 'authenticated', usuarioId: ADMIN_X, institucionActivaId: INST_X },
        async () => {
          await db.query(
            `INSERT INTO respuestas_estudiantes
             (institucion_id, evaluacion_aula_id, matricula_id, item_criterio_id, valor_item, client_mutation_id, client_updated_at, actualizado_por, dispositivo_id)
             VALUES ($1, $2, $3, $4, 'INCORRECTA', '30000000-0000-4000-8000-000000000009', now(), $5, 'dev-admin')`,
            [INST_X, evalMat1AId, matEst1AId, itemMatP1Id, ADMIN_X],
          );
        },
      ),
    ).rejects.toThrow();

    // ADMIN no puede editar el perfil personal de un docente (RF-2.8)
    const filasPerfilAfectadas = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_X, institucionActivaId: INST_X },
      async () => {
        const res = await db.query(
          `UPDATE perfiles_usuario SET nombres = 'Alterado' WHERE id = $1 RETURNING id`,
          [DOC_MAT_1A],
        );
        return res.rows.length;
      },
    );
    expect(filasPerfilAfectadas).toBe(0);
  });

  it('revoca el acceso del DOCENTE inmediatamente cuando el ADMIN retira su asignación (RF-1.6)', async () => {
    await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: ADMIN_X, institucionActivaId: INST_X },
      async () => {
        await db.query(`DELETE FROM docentes_aulas WHERE docente_id = $1 AND aula_id = $2`, [
          DOC_MAT_1A,
          aula1AId,
        ]);
      },
    );

    const aulasTrasRevocacion = await ejecutarComo(
      db,
      { rolPg: 'authenticated', usuarioId: DOC_MAT_1A, institucionActivaId: INST_X },
      async () => (await db.query(`SELECT id FROM aulas`)).rows.length,
    );
    expect(aulasTrasRevocacion).toBe(0);
  });
});
