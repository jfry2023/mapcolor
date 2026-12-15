import type { CeldaRespuesta, EvaluacionAulaId } from '../../../dominio';
import type { MapcolorDb } from '../esquema';

export interface EstadoColaLocal {
  readonly pendientes: number;
  readonly rechazadas: number;
}

export async function obtenerRespuestasPorEvaluacion(
  db: MapcolorDb,
  evaluacionAulaId: EvaluacionAulaId,
): Promise<ReadonlyArray<CeldaRespuesta>> {
  return db.respuestas.where('evaluacionAulaId').equals(evaluacionAulaId).toArray();
}

export async function obtenerEstadoPendientes(db: MapcolorDb): Promise<EstadoColaLocal> {
  const [pendientes, rechazadas] = await Promise.all([db.outbox.count(), db.rechazadas.count()]);
  return { pendientes, rechazadas };
}
