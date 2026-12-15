import { afterEach, describe, expect, it } from 'vitest';
import {
  crearEvaluacionAulaId,
  crearInstitucionId,
  crearItemCriterioId,
  crearMatriculaId,
  crearUsuarioId,
  desempaquetarO,
  esErr,
  esOk,
} from '../../src/dominio';
import { registrarMutacionLocal } from '../../src/offline/cola/registrarMutacion';
import {
  cerrarTodasLasBases,
  eliminarBaseUsuarioInstitucion,
  obtenerBaseUsuarioInstitucion,
} from '../../src/offline/db/gestorDb';

const usr = desempaquetarO(crearUsuarioId('usr-t22'), '' as never);
const inst = desempaquetarO(crearInstitucionId('inst-t22'), '' as never);
const ev = desempaquetarO(crearEvaluacionAulaId('ev-t22'), '' as never);
const mat = desempaquetarO(crearMatriculaId('mat-t22'), '' as never);
const it1 = desempaquetarO(crearItemCriterioId('it-1'), '' as never);

afterEach(async () => {
  await cerrarTodasLasBases();
  await eliminarBaseUsuarioInstitucion(usr, inst);
});

describe('T22 — Escritura transaccional y compactación de SyncQueue (RF-8.2, RNF-9, CL-18)', () => {
  it('escribe atómicamente en respuestas y outbox con UUID v4 y compacta ediciones PENDIENTE en la misma celda', async () => {
    const db = obtenerBaseUsuarioInstitucion(usr, inst);

    const r1 = await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat,
      itemCriterioId: it1,
      valor: { tipo: 'ITEM', valor: 'CORRECTA' },
      dispositivoId: 'disp-1',
      usuarioId: usr,
      ahoraIso: '2026-03-10T10:00:00.000Z',
    });
    expect(esOk(r1)).toBe(true);
    if (!esOk(r1)) return;
    const primerMutId = r1.valor.clientMutationId;

    // Segunda edición sobre la misma celda mientras la primera está PENDIENTE -> compacta
    const r2 = await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat,
      itemCriterioId: it1,
      valor: { tipo: 'ITEM', valor: 'INCORRECTA' },
      dispositivoId: 'disp-1',
      usuarioId: usr,
      ahoraIso: '2026-03-10T10:00:05.000Z',
    });
    expect(esOk(r2)).toBe(true);
    if (!esOk(r2)) return;

    expect(r2.valor.clientMutationId).not.toBe(primerMutId);
    const outbox = await db.outbox.toArray();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.valor).toEqual({ tipo: 'ITEM', valor: 'INCORRECTA' });
    expect(outbox[0]?.clientMutationId).toBe(r2.valor.clientMutationId);

    const resp = await db.respuestas.get([ev, mat, it1]);
    expect(resp?.valor).toEqual({ tipo: 'ITEM', valor: 'INCORRECTA' });
    expect(resp?.pendienteSync).toBe(true);
  });

  it('no toca una entrada EN_VUELO al encolar una nueva edición de la misma celda', async () => {
    const db = obtenerBaseUsuarioInstitucion(usr, inst);

    const r1 = await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat,
      itemCriterioId: it1,
      valor: { tipo: 'ITEM', valor: 'CORRECTA' },
      dispositivoId: 'disp-1',
      usuarioId: usr,
      ahoraIso: '2026-03-10T10:00:00.000Z',
    });
    expect(esOk(r1)).toBe(true);
    if (!esOk(r1)) return;

    // Simular que la primera mutación pasó a EN_VUELO
    const primera = await db.outbox.toCollection().first();
    await db.outbox.update(primera!.seq!, { estado: 'EN_VUELO' });

    const r2 = await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat,
      itemCriterioId: it1,
      valor: { tipo: 'ITEM', valor: 'OMITIDA' },
      dispositivoId: 'disp-1',
      usuarioId: usr,
      ahoraIso: '2026-03-10T10:00:10.000Z',
    });
    expect(esOk(r2)).toBe(true);

    const outbox = await db.outbox.orderBy('seq').toArray();
    expect(outbox).toHaveLength(2);
    expect(outbox[0]?.estado).toBe('EN_VUELO');
    expect(outbox[1]?.estado).toBe('PENDIENTE');
    expect(outbox[1]?.valor).toEqual({ tipo: 'ITEM', valor: 'OMITIDA' });
  });

  it('devuelve error tipado CUOTA_INSUFICIENTE sin pérdida silenciosa ante QuotaExceededError (CL-18)', async () => {
    const db = obtenerBaseUsuarioInstitucion(usr, inst);
    const txOriginal = db.transaction.bind(db);
    db.transaction = (() => {
      return Promise.reject(new DOMException('Quota exceeded', 'QuotaExceededError'));
    }) as unknown as typeof db.transaction;

    const r = await registrarMutacionLocal(db, {
      evaluacionAulaId: ev,
      matriculaId: mat,
      itemCriterioId: it1,
      valor: { tipo: 'ITEM', valor: 'CORRECTA' },
      dispositivoId: 'disp-1',
      usuarioId: usr,
    });
    db.transaction = txOriginal;

    expect(esErr(r) && r.error.codigo).toBe('CUOTA_INSUFICIENTE');
  });
});
