import {
  crearMutacionId,
  err,
  ok,
  type CeldaRespuesta,
  type EvaluacionAulaId,
  type InstrumentoId,
  type MutacionRespuesta,
  type Result,
  type ResultadoAplicacionMutacion,
} from '../../dominio';
import type { FilaMutacionRpc } from '../tipos.generados';

export interface SnapshotAulaRemoto {
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly instrumentoId: InstrumentoId;
  readonly versionEstructura: number;
  readonly actualizadoHasta: string;
  readonly respuestas: ReadonlyArray<CeldaRespuesta>;
}

export interface ErrorTransporteSincronizacion {
  readonly codigo: 'ERROR_RED' | 'ERROR_RESPUESTA_SERVIDOR';
  readonly mensaje: string;
}

export interface AdaptadorSincronizacion {
  aplicarMutaciones(
    lote: ReadonlyArray<MutacionRespuesta>,
  ): Promise<Result<ReadonlyArray<ResultadoAplicacionMutacion>, ErrorTransporteSincronizacion>>;
  descargarSnapshotAula(
    evaluacionAulaId: EvaluacionAulaId,
    desdeIso: string | null,
  ): Promise<Result<SnapshotAulaRemoto, ErrorTransporteSincronizacion>>;
}

export interface ClienteRpcSupabase {
  rpc(
    fn: 'aplicar_mutaciones',
    params: { readonly p_lote: ReadonlyArray<Record<string, unknown>> },
  ): Promise<{ readonly data: ReadonlyArray<FilaMutacionRpc> | null; readonly error: { readonly message: string } | null }>;
  descargarSnapshot(
    evaluacionAulaId: EvaluacionAulaId,
    desdeIso: string | null,
  ): Promise<{ readonly data: SnapshotAulaRemoto | null; readonly error: { readonly message: string } | null }>;
}

function serializarMutacionParaRpc(m: MutacionRespuesta): Record<string, unknown> {
  return {
    client_mutation_id: m.clientMutationId,
    evaluacion_aula_id: m.evaluacionAulaId,
    matricula_id: m.matriculaId,
    item_criterio_id: m.itemCriterioId,
    valor_item: m.valor.tipo === 'ITEM' ? m.valor.valor : null,
    valor_rubrica_id: m.valor.tipo === 'RUBRICA' ? m.valor.valorRubricaId : null,
    client_updated_at: m.clientUpdatedAt,
    dispositivo_id: m.dispositivoId,
  };
}

/**
 * Envuelve el cliente RPC de Supabase tras la interfaz inyectable AdaptadorSincronizacion (T20).
 */
export function crearAdaptadorSincronizacionSupabase(
  cliente: ClienteRpcSupabase,
): AdaptadorSincronizacion {
  return {
    async aplicarMutaciones(lote) {
      if (lote.length === 0) {
        return ok([]);
      }
      try {
        const { data, error } = await cliente.rpc('aplicar_mutaciones', {
          p_lote: lote.map(serializarMutacionParaRpc),
        });
        if (error !== null || data === null) {
          return err({
            codigo: 'ERROR_RED',
            mensaje: error?.message ?? 'Respuesta vacía de aplicar_mutaciones.',
          });
        }

        const resultados: ResultadoAplicacionMutacion[] = [];
        for (const fila of data) {
          const mutIdRes = crearMutacionId(fila.client_mutation_id);
          if (!mutIdRes.ok) {
            return err({
              codigo: 'ERROR_RESPUESTA_SERVIDOR',
              mensaje: `client_mutation_id inválido recibido del servidor: ${fila.client_mutation_id}`,
            });
          }
          const item: ResultadoAplicacionMutacion =
            fila.motivo !== undefined
              ? { clientMutationId: mutIdRes.valor, estado: fila.estado, motivo: fila.motivo }
              : { clientMutationId: mutIdRes.valor, estado: fila.estado };
          resultados.push(item);
        }

        return ok(resultados);
      } catch (causa) {
        return err({
          codigo: 'ERROR_RED',
          mensaje: causa instanceof Error ? causa.message : 'Fallo de red en aplicar_mutaciones.',
        });
      }
    },

    async descargarSnapshotAula(evaluacionAulaId, desdeIso) {
      try {
        const { data, error } = await cliente.descargarSnapshot(evaluacionAulaId, desdeIso);
        if (error !== null || data === null) {
          return err({
            codigo: 'ERROR_RED',
            mensaje: error?.message ?? 'No se pudo descargar el snapshot del aula.',
          });
        }
        return ok(data);
      } catch (causa) {
        return err({
          codigo: 'ERROR_RED',
          mensaje: causa instanceof Error ? causa.message : 'Fallo de red al descargar snapshot.',
        });
      }
    },
  };
}
