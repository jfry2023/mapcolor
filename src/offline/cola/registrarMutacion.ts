import {
  crearMutacionId,
  err,
  ok,
  type EvaluacionAulaId,
  type ItemCriterioId,
  type MatriculaId,
  type MutacionId,
  type Result,
  type UsuarioId,
  type ValorCelda,
} from '../../dominio';
import {
  clasificarErrorAlmacenamiento,
  type ErrorAlmacenamientoLocal,
} from '../almacenamiento';
import type { MapcolorDb } from '../db/esquema';

export interface EntradaRegistrarMutacion {
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly matriculaId: MatriculaId;
  readonly itemCriterioId: ItemCriterioId;
  readonly valor: ValorCelda;
  readonly dispositivoId: string;
  readonly usuarioId: UsuarioId;
  readonly ahoraIso?: string;
  readonly generarUuid?: () => string;
}

export interface ResultadoRegistrarMutacion {
  readonly clientMutationId: MutacionId;
  readonly compactada: boolean;
}

function generarUuidV4Defecto(): string {
  return crypto.randomUUID();
}

/**
 * Escribe atómicamente en `respuestas` y `outbox` con `client_mutation_id` (UUID v4).
 * Compacta ediciones repetidas sobre una celda si existe una entrada `PENDIENTE`,
 * sin tocar nunca una entrada `EN_VUELO` (RF-8.2, CL-18).
 */
export async function registrarMutacionLocal(
  db: MapcolorDb,
  entrada: EntradaRegistrarMutacion,
): Promise<Result<ResultadoRegistrarMutacion, ErrorAlmacenamientoLocal>> {
  const uuidCrudo = (entrada.generarUuid ?? generarUuidV4Defecto)();
  const mutIdRes = crearMutacionId(uuidCrudo);
  if (!mutIdRes.ok) {
    return err({
      codigo: 'ERROR_PERSISTENCIA_LOCAL',
      mensaje: `No se pudo generar un client_mutation_id válido: ${mutIdRes.error}`,
    });
  }
  const clientMutationId = mutIdRes.valor;
  const clientUpdatedAt = entrada.ahoraIso ?? new Date().toISOString();

  try {
    let compactada = false;

    await db.transaction('rw', db.respuestas, db.outbox, async () => {
      const existentes = await db.outbox
        .where('[evaluacionAulaId+matriculaId+itemCriterioId]')
        .equals([entrada.evaluacionAulaId, entrada.matriculaId, entrada.itemCriterioId])
        .toArray();

      const pendiente = existentes.find((item) => item.estado === 'PENDIENTE');

      if (pendiente !== undefined && pendiente.seq !== undefined) {
        compactada = true;
        await db.outbox.update(pendiente.seq, {
          clientMutationId,
          valor: entrada.valor,
          clientUpdatedAt,
          dispositivoId: entrada.dispositivoId,
          usuarioId: entrada.usuarioId,
          intentos: 0,
          proximoIntentoEnMs: 0,
        });
      } else {
        await db.outbox.add({
          clientMutationId,
          evaluacionAulaId: entrada.evaluacionAulaId,
          matriculaId: entrada.matriculaId,
          itemCriterioId: entrada.itemCriterioId,
          valor: entrada.valor,
          clientUpdatedAt,
          dispositivoId: entrada.dispositivoId,
          usuarioId: entrada.usuarioId,
          estado: 'PENDIENTE',
          intentos: 0,
          proximoIntentoEnMs: 0,
        });
      }

      await db.respuestas.put({
        evaluacionAulaId: entrada.evaluacionAulaId,
        matriculaId: entrada.matriculaId,
        itemCriterioId: entrada.itemCriterioId,
        valor: entrada.valor,
        clientMutationId,
        clientUpdatedAt,
        pendienteSync: true,
      });
    });

    return ok({ clientMutationId, compactada });
  } catch (causa) {
    return err(clasificarErrorAlmacenamiento(causa));
  }
}
