import { afterEach, describe, expect, it } from 'vitest';
import {
  crearEvaluacionAulaId,
  crearInstitucionId,
  crearItemCriterioId,
  crearMatriculaId,
  crearMutacionId,
  crearUsuarioId,
  desempaquetarO,
  esErr,
  esOk,
} from '../../src/dominio';
import {
  clasificarErrorAlmacenamiento,
  verificarCuotaAlmacenamiento,
} from '../../src/offline/almacenamiento';
import {
  cerrarTodasLasBases,
  eliminarBaseUsuarioInstitucion,
  nombreBaseUsuarioInstitucion,
  obtenerBaseUsuarioInstitucion,
} from '../../src/offline/db/gestorDb';
import {
  obtenerEstadoPendientes,
  obtenerRespuestasPorEvaluacion,
} from '../../src/offline/db/repositorios';

const usrA = desempaquetarO(crearUsuarioId('usr-a'), '' as never);
const inst1 = desempaquetarO(crearInstitucionId('inst-1'), '' as never);
const inst2 = desempaquetarO(crearInstitucionId('inst-2'), '' as never);
const ev1 = desempaquetarO(crearEvaluacionAulaId('ev-1'), '' as never);
const mat1 = desempaquetarO(crearMatriculaId('mat-1'), '' as never);
const it1 = desempaquetarO(crearItemCriterioId('it-1'), '' as never);
const mut1 = desempaquetarO(crearMutacionId('11111111-1111-4111-8111-111111111111'), '' as never);

afterEach(async () => {
  await cerrarTodasLasBases();
  await eliminarBaseUsuarioInstitucion(usrA, inst1);
  await eliminarBaseUsuarioInstitucion(usrA, inst2);
});

describe('T21 — Esquema Dexie aislado por (usuario_id, institucion_id) y monitor de cuota (RF-1.7, RF-8.2, RF-8.9, RNF-8, CL-18, CL-21)', () => {
  it('abre bases físicamente separadas mapcolor_${usuarioId}_${institucionId} sin mezclar datos entre colegios (CL-21)', async () => {
    expect(nombreBaseUsuarioInstitucion(usrA, inst1)).toBe('mapcolor_usr-a_inst-1');
    expect(nombreBaseUsuarioInstitucion(usrA, inst2)).toBe('mapcolor_usr-a_inst-2');

    const db1 = obtenerBaseUsuarioInstitucion(usrA, inst1);
    const db2 = obtenerBaseUsuarioInstitucion(usrA, inst2);

    await db1.respuestas.put({
      evaluacionAulaId: ev1,
      matriculaId: mat1,
      itemCriterioId: it1,
      valor: { tipo: 'ITEM', valor: 'CORRECTA' },
      clientMutationId: mut1,
      clientUpdatedAt: '2026-03-10T10:00:00.000Z',
      pendienteSync: true,
    });

    const resp1 = await obtenerRespuestasPorEvaluacion(db1, ev1);
    const resp2 = await obtenerRespuestasPorEvaluacion(db2, ev1);

    expect(resp1).toHaveLength(1);
    expect(resp2).toHaveLength(0);

    const estado = await obtenerEstadoPendientes(db1);
    expect(estado.pendientes).toBe(0);
    expect(estado.rechazadas).toBe(0);
  });

  it('detecta falta de cuota o indisponibilidad de IndexedDB devolviendo error tipado (CL-18)', async () => {
    const okCuota = await verificarCuotaAlmacenamiento({
      estimate: async () => ({ usage: 5_000_000, quota: 100_000_000 }),
    });
    expect(esOk(okCuota)).toBe(true);
    if (esOk(okCuota)) {
      expect(okCuota.valor.disponibleBytes).toBe(95_000_000);
      expect(okCuota.valor.alertaEspacioBajo).toBe(false);
    }

    const sinCuota = await verificarCuotaAlmacenamiento({
      estimate: async () => ({ usage: 99_900_000, quota: 100_000_000 }),
    });
    expect(esErr(sinCuota)).toBe(true);
    if (esErr(sinCuota)) {
      expect(sinCuota.error.codigo).toBe('CUOTA_INSUFICIENTE');
    }

    const noDisponible = await verificarCuotaAlmacenamiento({
      estimate: async () => {
        throw new Error('SecurityError');
      },
    });
    expect(esErr(noDisponible) && noDisponible.error.codigo).toBe('ALMACENAMIENTO_NO_DISPONIBLE');

    const errQuota = new DOMException('Quota exceeded', 'QuotaExceededError');
    expect(clasificarErrorAlmacenamiento(errQuota).codigo).toBe('CUOTA_INSUFICIENTE');
    expect(clasificarErrorAlmacenamiento(new Error('Unknown')).codigo).toBe(
      'ERROR_PERSISTENCIA_LOCAL',
    );
  });
});
