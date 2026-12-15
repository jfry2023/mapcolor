import { describe, expect, it, vi } from 'vitest';
import {
  crearEvaluacionAulaId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearMutacionId,
  crearUsuarioId,
  desempaquetarO,
  esErr,
  esOk,
  type MutacionRespuesta,
} from '../../src/dominio';
import {
  crearAdaptadorSincronizacionSupabase,
  type ClienteRpcSupabase,
} from '../../src/supabase/api/sincronizacion';
import { crearClienteSupabase, leerConfigSupabase } from '../../src/supabase/cliente';

describe('T20 — Cliente tipado Supabase y adaptador de transporte de sincronización (RF-1.1, RF-8.3, RF-8.9, RNF-1, RNF-5)', () => {
  it('valida que únicamente existan variables públicas VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (RNF-5)', () => {
    const okCfg = leerConfigSupabase({
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'anon-key-publica',
    });
    expect(esOk(okCfg)).toBe(true);
    if (esOk(okCfg)) {
      expect(okCfg.valor.url).toBe('https://demo.supabase.co');
      expect(okCfg.valor.anonKey).toBe('anon-key-publica');
    }

    const faltante = leerConfigSupabase({});
    expect(esErr(faltante)).toBe(true);

    const cliente = crearClienteSupabase({
      url: 'https://demo.supabase.co',
      anonKey: 'anon-key-publica',
    });
    expect(typeof cliente.rpc).toBe('function');
    expect(typeof cliente.from).toBe('function');
  });

  it('envía lotes a RPC aplicar_mutaciones y mapea respuestas y errores transitorios (RF-8.3)', async () => {
    const mutacion: MutacionRespuesta = {
      clientMutationId: desempaquetarO(
        crearMutacionId('11111111-1111-4111-8111-111111111111'),
        '' as never,
      ),
      evaluacionAulaId: desempaquetarO(crearEvaluacionAulaId('ev-1'), '' as never),
      matriculaId: desempaquetarO(crearMatriculaId('mat-1'), '' as never),
      itemCriterioId: desempaquetarO(crearItemCriterioId('it-1'), '' as never),
      valor: { tipo: 'ITEM', valor: 'CORRECTA' },
      clientUpdatedAt: '2026-03-10T10:00:00.000Z',
      dispositivoId: 'disp-1',
      usuarioId: desempaquetarO(crearUsuarioId('usr-1'), '' as never),
    };

    const rpcMock = vi.fn().mockResolvedValue({
      data: [
        {
          client_mutation_id: mutacion.clientMutationId,
          estado: 'APLICADA',
        },
      ],
      error: null,
    });

    const clienteMock: ClienteRpcSupabase = {
      rpc: rpcMock,
      descargarSnapshot: vi.fn().mockResolvedValue({
        data: {
          evaluacionAulaId: mutacion.evaluacionAulaId,
          instrumentoId: desempaquetarO(crearInstrumentoId('ins-1'), '' as never),
          versionEstructura: 1,
          actualizadoHasta: '2026-03-10T10:05:00.000Z',
          respuestas: [],
        },
        error: null,
      }),
    };

    const adaptador = crearAdaptadorSincronizacionSupabase(clienteMock);
    const resLote = await adaptador.aplicarMutaciones([mutacion]);
    expect(esOk(resLote)).toBe(true);
    if (esOk(resLote)) {
      expect(resLote.valor).toHaveLength(1);
      expect(resLote.valor[0]?.estado).toBe('APLICADA');
    }
    expect(rpcMock).toHaveBeenCalledWith('aplicar_mutaciones', expect.objectContaining({
      p_lote: expect.any(Array),
    }));

    const resSnap = await adaptador.descargarSnapshotAula(mutacion.evaluacionAulaId, null);
    expect(esOk(resSnap)).toBe(true);
    if (esOk(resSnap)) {
      expect(resSnap.valor.versionEstructura).toBe(1);
    }

    // Error de red/servidor
    const adaptadorError = crearAdaptadorSincronizacionSupabase({
      rpc: vi.fn().mockResolvedValue({ data: null, error: { message: 'timeout' } }),
      descargarSnapshot: vi.fn().mockResolvedValue({ data: null, error: { message: 'offline' } }),
    });
    expect(esErr(await adaptadorError.aplicarMutaciones([mutacion]))).toBe(true);
    expect(esErr(await adaptadorError.descargarSnapshotAula(mutacion.evaluacionAulaId, null))).toBe(true);
  });
});
