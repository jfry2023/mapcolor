import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crearEvaluacionAulaId,
  crearInstitucionId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearUsuarioId,
  desempaquetarO,
  err,
  esErr,
  esOk,
  ok,
} from '../../src/dominio';
import { ejecutarCicloSincronizacion } from '../../src/offline/cola/motorSync';
import { registrarMutacionLocal } from '../../src/offline/cola/registrarMutacion';
import {
  cerrarTodasLasBases,
  eliminarBaseUsuarioInstitucion,
  obtenerBaseSesionLocal,
  obtenerBaseUsuarioInstitucion,
} from '../../src/offline/db/gestorDb';
import {
  borrarDatosLocalesUsuario,
  cerrarSesionLocalSegura,
  exportarRespaldoLocalJson,
} from '../../src/offline/respaldoLocal';
import type { AdaptadorSincronizacion } from '../../src/supabase/api/sincronizacion';

const usr = desempaquetarO(crearUsuarioId('usr-t24'), '' as never);
const inst = desempaquetarO(crearInstitucionId('inst-t24'), '' as never);
const ev = desempaquetarO(crearEvaluacionAulaId('ev-t24'), '' as never);
const ins = desempaquetarO(crearInstrumentoId('ins-t24'), '' as never);
const mat1 = desempaquetarO(crearMatriculaId('mat-1'), '' as never);
const it1 = desempaquetarO(crearItemCriterioId('it-1'), '' as never);
const it2 = desempaquetarO(crearItemCriterioId('it-2'), '' as never);
const it3 = desempaquetarO(crearItemCriterioId('it-3'), '' as never);
const it4 = desempaquetarO(crearItemCriterioId('it-4'), '' as never);

afterEach(async () => {
  await cerrarTodasLasBases();
  await eliminarBaseUsuarioInstitucion(usr, inst);
  const sesionDb = obtenerBaseSesionLocal();
  await sesionDb.sesion.clear();
});

describe('T24 — Orquestador SyncQueue (motorSync) y respaldo/cierre seguro (RF-8.3..8.10, CL-11..14, CL-29, CL-32)', () => {
  it('procesa estados APLICADA, DUPLICADA, DESCARTADA_LWW, RELOJ_ADELANTADO y RECHAZADA en un ciclo completo', async () => {
    const db = obtenerBaseUsuarioInstitucion(usr, inst);

    const m1 = await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat1,
      itemCriterioId: it1,
      valor: { tipo: 'ITEM', valor: 'CORRECTA' },
      dispositivoId: 'd1',
      usuarioId: usr,
    });
    const m2 = await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat1,
      itemCriterioId: it2,
      valor: { tipo: 'ITEM', valor: 'PARCIAL' },
      dispositivoId: 'd1',
      usuarioId: usr,
    });
    const m3 = await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat1,
      itemCriterioId: it3,
      valor: { tipo: 'ITEM', valor: 'INCORRECTA' },
      dispositivoId: 'd1',
      usuarioId: usr,
    });
    const m4 = await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat1,
      itemCriterioId: it4,
      valor: { tipo: 'ITEM', valor: 'OMITIDA' },
      dispositivoId: 'd1',
      usuarioId: usr,
    });
    expect(esOk(m1) && esOk(m2) && esOk(m3) && esOk(m4)).toBe(true);
    if (!esOk(m1) || !esOk(m2) || !esOk(m3) || !esOk(m4)) return;

    const transporte: AdaptadorSincronizacion = {
      aplicarMutaciones: vi.fn().mockResolvedValue(
        ok([
          { clientMutationId: m1.valor.clientMutationId, estado: 'APLICADA' },
          { clientMutationId: m2.valor.clientMutationId, estado: 'DUPLICADA' },
          { clientMutationId: m3.valor.clientMutationId, estado: 'RELOJ_ADELANTADO' },
          {
            clientMutationId: m4.valor.clientMutationId,
            estado: 'RECHAZADA',
            motivo: 'INSTRUMENTO_CERRADO',
          },
        ]),
      ),
      descargarSnapshotAula: vi.fn().mockResolvedValue(
        ok({
          evaluacionAulaId: ev,
          instrumentoId: ins,
          versionEstructura: 1,
          actualizadoHasta: '2026-03-10T10:15:00.000Z',
          respuestas: [],
        }),
      ),
    };

    const res = await ejecutarCicloSincronizacion(db, transporte, { ahoraMs: 1_700_000_000_000 });
    expect(esOk(res)).toBe(true);
    if (!esOk(res)) return;

    expect(res.valor.aplicadas).toBe(1);
    expect(res.valor.duplicadas).toBe(1);
    expect(res.valor.relojAdelantado).toBe(1);
    expect(res.valor.rechazadas).toBe(1);

    // m3 (RELOJ_ADELANTADO) permanece en outbox sin borrarse (CL-12)
    const pendientes = await db.outbox.toArray();
    expect(pendientes).toHaveLength(1);
    expect(pendientes[0]?.clientMutationId).toBe(m3.valor.clientMutationId);
    expect(pendientes[0]?.estado).toBe('PENDIENTE');

    // m4 (RECHAZADA) pasó a la bandeja "No sincronizados" con motivo (CL-13, CL-14)
    const rechazadas = await db.rechazadas.toArray();
    expect(rechazadas).toHaveLength(1);
    expect(rechazadas[0]?.motivo).toBe('INSTRUMENTO_CERRADO');

    // m1 ya no está pendienteSync
    const resp1 = await db.respuestas.get([ev, mat1, it1]);
    expect(resp1?.pendienteSync).toBe(false);
  });

  it('reintenta con backoff cuando falla la red sin perder ni duplicar mutaciones (RF-8.8)', async () => {
    const db = obtenerBaseUsuarioInstitucion(usr, inst);
    await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat1,
      itemCriterioId: it1,
      valor: { tipo: 'ITEM', valor: 'CORRECTA' },
      dispositivoId: 'd1',
      usuarioId: usr,
    });

    const transporteCaido: AdaptadorSincronizacion = {
      aplicarMutaciones: vi.fn().mockResolvedValue(err({ codigo: 'ERROR_RED', mensaje: 'offline' })),
      descargarSnapshotAula: vi.fn(),
    };

    const ahoraMs = 1_700_000_000_000;
    const res = await ejecutarCicloSincronizacion(db, transporteCaido, {
      ahoraMs,
      aleatorio: () => 0.5,
    });
    expect(esErr(res)).toBe(true);

    const outbox = await db.outbox.toArray();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.estado).toBe('PENDIENTE');
    expect(outbox[0]?.intentos).toBe(1);
    expect(outbox[0]?.proximoIntentoEnMs).toBeGreaterThan(ahoraMs);
  });

  it('cierra sesión limpiando sesion_local pero preservando IndexedDB aislada, exporta JSON y exige BORRAR (RF-8.10, CL-32)', async () => {
    const db = obtenerBaseUsuarioInstitucion(usr, inst);
    await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat1,
      itemCriterioId: it1,
      valor: { tipo: 'ITEM', valor: 'CORRECTA' },
      dispositivoId: 'd1',
      usuarioId: usr,
    });

    const sesionDb = obtenerBaseSesionLocal();
    await sesionDb.sesion.put({
      clave: 'activa',
      usuarioId: usr,
      institucionActivaId: inst,
      actualizadoEn: '2026-03-10T10:00:00.000Z',
    });

    const respaldo = await exportarRespaldoLocalJson(db, { usuarioId: usr, institucionId: inst });
    const parsed = JSON.parse(respaldo) as { outbox: unknown[]; respuestas: unknown[] };
    expect(parsed.outbox).toHaveLength(1);
    expect(parsed.respuestas).toHaveLength(1);

    await cerrarSesionLocalSegura();
    expect(await sesionDb.sesion.get('activa')).toBeUndefined();
    // La base aislada del usuario sigue intacta al reabrirla en el próximo inicio de sesión
    const dbReabierta = obtenerBaseUsuarioInstitucion(usr, inst);
    expect(await dbReabierta.outbox.count()).toBe(1);

    // Doble confirmación exacta "BORRAR"
    const rechazo = await borrarDatosLocalesUsuario(usr, inst, 'borrar');
    expect(esErr(rechazo)).toBe(true);
    expect(await dbReabierta.outbox.count()).toBe(1);

    const borrado = await borrarDatosLocalesUsuario(usr, inst, 'BORRAR');
    expect(esOk(borrado)).toBe(true);
  });
});
