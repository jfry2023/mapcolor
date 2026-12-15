import {
  err,
  ok,
  type EvaluacionAulaId,
  type MutacionRespuesta,
  type Result,
  type ResultadoAplicacionMutacion,
} from '../../dominio';
import type {
  AdaptadorSincronizacion,
  ErrorTransporteSincronizacion,
} from '../../supabase/api/sincronizacion';
import type { MapcolorDb, RegistroOutboxLocal } from '../db/esquema';
import { calcularBackoffMs } from './backoff';
import { claveRespuestaTriple, fusionarSnapshotRespuestas } from './fusionarSnapshot';

export const TAMANO_LOTE_SYNC = 100;

export interface OpcionesCicloSync {
  readonly ahoraMs?: number;
  readonly aleatorio?: () => number;
  readonly tamanoLote?: number;
  readonly ejecutarConBloqueo?: <T>(clave: string, tarea: () => Promise<T>) => Promise<T>;
}

export interface ResumenCicloSync {
  readonly procesadas: number;
  readonly aplicadas: number;
  readonly duplicadas: number;
  readonly descartadasLww: number;
  readonly relojAdelantado: number;
  readonly rechazadas: number;
  readonly snapshotsActualizados: number;
}

async function bloqueoPorDefecto<T>(clave: string, tarea: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request !== undefined) {
    return navigator.locks.request(clave, () => tarea());
  }
  return tarea();
}

function aMutacionRespuesta(reg: RegistroOutboxLocal): MutacionRespuesta {
  return {
    clientMutationId: reg.clientMutationId,
    evaluacionAulaId: reg.evaluacionAulaId,
    matriculaId: reg.matriculaId,
    itemCriterioId: reg.itemCriterioId,
    valor: reg.valor,
    clientUpdatedAt: reg.clientUpdatedAt,
    dispositivoId: reg.dispositivoId,
    usuarioId: reg.usuarioId,
  };
}

/**
 * Orquestador de un ciclo de sincronización (push FIFO en lotes <= 100 + pull incremental)
 * con exclusión entre pestañas, idempotencia, backoff y bandeja "No sincronizados" (T24).
 */
export async function ejecutarCicloSincronizacion(
  db: MapcolorDb,
  transporte: AdaptadorSincronizacion,
  opciones?: OpcionesCicloSync,
): Promise<Result<ResumenCicloSync, ErrorTransporteSincronizacion>> {
  const conBloqueo = opciones?.ejecutarConBloqueo ?? bloqueoPorDefecto;

  return conBloqueo(`mapcolor_sync_${db.name}`, async () => {
    const ahoraMs = opciones?.ahoraMs ?? Date.now();
    const aleatorio = opciones?.aleatorio ?? Math.random;
    const tamanoLote = Math.max(1, opciones?.tamanoLote ?? TAMANO_LOTE_SYNC);

    // 1. Seleccionar lote PENDIENTE listo para reintento en orden FIFO (seq)
    const candidatas = await db.outbox.orderBy('seq').toArray();
    const lote = candidatas
      .filter((item) => item.estado === 'PENDIENTE' && item.proximoIntentoEnMs <= ahoraMs)
      .slice(0, tamanoLote);

    if (lote.length === 0) {
      return ok({
        procesadas: 0,
        aplicadas: 0,
        duplicadas: 0,
        descartadasLww: 0,
        relojAdelantado: 0,
        rechazadas: 0,
        snapshotsActualizados: 0,
      });
    }

    // 2. Marcar lote EN_VUELO
    await db.transaction('rw', db.outbox, async () => {
      for (const item of lote) {
        if (item.seq !== undefined) {
          await db.outbox.update(item.seq, { estado: 'EN_VUELO' });
        }
      }
    });

    // 3. Enviar lote al servidor
    const resEnvio = await transporte.aplicarMutaciones(lote.map(aMutacionRespuesta));
    if (!resEnvio.ok) {
      // Revertir a PENDIENTE con backoff exponencial con jitter sin perder ni duplicar (RF-8.8)
      await db.transaction('rw', db.outbox, async () => {
        for (const item of lote) {
          if (item.seq !== undefined) {
            const nuevosIntentos = item.intentos + 1;
            await db.outbox.update(item.seq, {
              estado: 'PENDIENTE',
              intentos: nuevosIntentos,
              proximoIntentoEnMs: ahoraMs + calcularBackoffMs(item.intentos, aleatorio),
            });
          }
        }
      });
      return err(resEnvio.error);
    }

    // 4. Procesar resultados por mutación
    const resultadosPorId = new Map<string, ResultadoAplicacionMutacion>();
    for (const r of resEnvio.valor) {
      resultadosPorId.set(r.clientMutationId, r);
    }

    let aplicadas = 0;
    let duplicadas = 0;
    let descartadasLww = 0;
    let relojAdelantado = 0;
    let rechazadas = 0;

    const evaluacionesTocados = new Set<EvaluacionAulaId>();

    await db.transaction('rw', db.outbox, db.respuestas, db.rechazadas, db.meta, async () => {
      for (const item of lote) {
        evaluacionesTocados.add(item.evaluacionAulaId);
        const resultado = resultadosPorId.get(item.clientMutationId);

        if (resultado === undefined) {
          if (item.seq !== undefined) {
            await db.outbox.update(item.seq, {
              estado: 'PENDIENTE',
              intentos: item.intentos + 1,
              proximoIntentoEnMs: ahoraMs + calcularBackoffMs(item.intentos, aleatorio),
            });
          }
          continue;
        }

        switch (resultado.estado) {
          case 'APLICADA':
          case 'DUPLICADA':
          case 'DESCARTADA_LWW': {
            if (resultado.estado === 'APLICADA') aplicadas += 1;
            else if (resultado.estado === 'DUPLICADA') duplicadas += 1;
            else descartadasLww += 1;

            if (item.seq !== undefined) {
              await db.outbox.delete(item.seq);
            }
            const restantesCelda = await db.outbox
              .where('[evaluacionAulaId+matriculaId+itemCriterioId]')
              .equals([item.evaluacionAulaId, item.matriculaId, item.itemCriterioId])
              .count();
            if (restantesCelda === 0) {
              await db.respuestas.update(
                [item.evaluacionAulaId, item.matriculaId, item.itemCriterioId],
                { pendienteSync: false },
              );
            }
            break;
          }

          case 'RELOJ_ADELANTADO': {
            relojAdelantado += 1;
            if (item.seq !== undefined) {
              await db.outbox.update(item.seq, {
                estado: 'PENDIENTE',
                intentos: item.intentos + 1,
                proximoIntentoEnMs: ahoraMs + calcularBackoffMs(item.intentos, aleatorio),
              });
            }
            await db.meta.put({
              clave: 'alertaRelojAdelantado',
              valor: new Date(ahoraMs).toISOString(),
            });
            break;
          }

          case 'RECHAZADA': {
            rechazadas += 1;
            if (item.seq !== undefined) {
              await db.outbox.delete(item.seq);
            }
            await db.rechazadas.put({
              clientMutationId: item.clientMutationId,
              evaluacionAulaId: item.evaluacionAulaId,
              matriculaId: item.matriculaId,
              itemCriterioId: item.itemCriterioId,
              valor: item.valor,
              motivo: resultado.motivo ?? 'VALOR_INVALIDO',
              rechazadaEn: new Date(ahoraMs).toISOString(),
            });
            const restantesCelda = await db.outbox
              .where('[evaluacionAulaId+matriculaId+itemCriterioId]')
              .equals([item.evaluacionAulaId, item.matriculaId, item.itemCriterioId])
              .count();
            if (restantesCelda === 0) {
              await db.respuestas.update(
                [item.evaluacionAulaId, item.matriculaId, item.itemCriterioId],
                { pendienteSync: false },
              );
            }
            break;
          }
        }
      }
    });

    // 5. Pull incremental por cada evaluación tocada respetando celdas aún en outbox
    let snapshotsActualizados = 0;
    for (const evId of evaluacionesTocados) {
      const evLocal = await db.evaluaciones.get(evId);
      const resSnap = await transporte.descargarSnapshotAula(
        evId,
        evLocal?.ultimoPullRespuestasEn ?? null,
      );
      if (!resSnap.ok) {
        continue;
      }

      const [locales, outboxActual] = await Promise.all([
        db.respuestas.where('evaluacionAulaId').equals(evId).toArray(),
        db.outbox.toArray(),
      ]);

      const clavesOutbox = new Set<string>(
        outboxActual.map((o) =>
          claveRespuestaTriple(o.evaluacionAulaId, o.matriculaId, o.itemCriterioId),
        ),
      );

      const fusion = fusionarSnapshotRespuestas(locales, resSnap.valor.respuestas, clavesOutbox);
      await db.transaction('rw', db.respuestas, db.evaluaciones, async () => {
        if (fusion.actualizadas.length > 0) {
          await db.respuestas.bulkPut([...fusion.actualizadas]);
        }
        if (evLocal !== undefined) {
          await db.evaluaciones.update(evId, {
            ultimoPullRespuestasEn: resSnap.valor.actualizadoHasta,
          });
        }
      });
      snapshotsActualizados += 1;
    }

    return ok({
      procesadas: lote.length,
      aplicadas,
      duplicadas,
      descartadasLww,
      relojAdelantado,
      rechazadas,
      snapshotsActualizados,
    });
  });
}
