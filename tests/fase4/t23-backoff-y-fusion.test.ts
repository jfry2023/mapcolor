import { describe, expect, it } from 'vitest';
import {
  crearEvaluacionAulaId,
  crearItemCriterioId,
  crearMatriculaId,
  crearMutacionId,
  desempaquetarO,
  type CeldaRespuesta,
} from '../../src/dominio';
import { calcularBackoffMs, TOPE_BACKOFF_MS } from '../../src/offline/cola/backoff';
import { fusionarSnapshotRespuestas } from '../../src/offline/cola/fusionarSnapshot';

describe('T23 — Backoff exponencial con jitter y fusión de snapshot sin pisar outbox (RF-3.7, RF-8.8, RF-8.9, RNF-9)', () => {
  it('calcula backoff exponencial con jitter respetando el tope de 300 s (RF-8.8)', () => {
    expect(TOPE_BACKOFF_MS).toBe(300_000);
    // random = 0.5 -> factor = 1.0 exacto
    expect(calcularBackoffMs(0, () => 0.5)).toBe(1000);
    expect(calcularBackoffMs(1, () => 0.5)).toBe(2000);
    expect(calcularBackoffMs(2, () => 0.5)).toBe(4000);
    expect(calcularBackoffMs(10, () => 0.5)).toBe(300_000);

    // jitter mínimo (0.8) y máximo (1.2) sobre tope
    expect(calcularBackoffMs(20, () => 0)).toBe(240_000);
    expect(calcularBackoffMs(20, () => 1)).toBe(360_000);
  });

  it('fusionarSnapshotRespuestas aplica cambios del servidor pero preserva intactas las celdas con mutación en outbox', () => {
    const ev = desempaquetarO(crearEvaluacionAulaId('ev-1'), '' as never);
    const mat1 = desempaquetarO(crearMatriculaId('mat-1'), '' as never);
    const it1 = desempaquetarO(crearItemCriterioId('it-1'), '' as never);
    const it2 = desempaquetarO(crearItemCriterioId('it-2'), '' as never);
    const mutLocal = desempaquetarO(
      crearMutacionId('11111111-1111-4111-8111-111111111111'),
      '' as never,
    );
    const mutRemota1 = desempaquetarO(
      crearMutacionId('22222222-2222-4222-8222-222222222222'),
      '' as never,
    );
    const mutRemota2 = desempaquetarO(
      crearMutacionId('33333333-3333-4333-8333-333333333333'),
      '' as never,
    );

    const locales: CeldaRespuesta[] = [
      {
        evaluacionAulaId: ev,
        matriculaId: mat1,
        itemCriterioId: it1,
        valor: { tipo: 'ITEM', valor: 'CORRECTA' },
        clientMutationId: mutLocal,
        clientUpdatedAt: '2026-03-10T10:05:00.000Z',
        pendienteSync: true,
      },
    ];

    const remotas: CeldaRespuesta[] = [
      {
        evaluacionAulaId: ev,
        matriculaId: mat1,
        itemCriterioId: it1,
        valor: { tipo: 'ITEM', valor: 'INCORRECTA' },
        clientMutationId: mutRemota1,
        clientUpdatedAt: '2026-03-10T10:01:00.000Z',
        pendienteSync: false,
      },
      {
        evaluacionAulaId: ev,
        matriculaId: mat1,
        itemCriterioId: it2,
        valor: { tipo: 'ITEM', valor: 'PARCIAL' },
        clientMutationId: mutRemota2,
        clientUpdatedAt: '2026-03-10T10:02:00.000Z',
        pendienteSync: false,
      },
    ];

    const clavesEnOutbox = new Set<string>([`${ev}::${mat1}::${it1}`]);
    const resultado = fusionarSnapshotRespuestas(locales, remotas, clavesEnOutbox);

    expect(resultado.actualizadas).toHaveLength(1);
    expect(resultado.actualizadas[0]?.itemCriterioId).toBe(it2);
    expect(resultado.preservadasPorOutbox).toBe(1);
    expect(resultado.fusionadas).toHaveLength(2);
    const celdaIt1 = resultado.fusionadas.find((c) => c.itemCriterioId === it1);
    expect(celdaIt1?.valor).toEqual({ tipo: 'ITEM', valor: 'CORRECTA' });
    expect(celdaIt1?.pendienteSync).toBe(true);
  });
});
