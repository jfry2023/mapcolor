import { err, ok, type InstitucionId, type Result, type UsuarioId } from '../dominio';
import type { MapcolorDb } from './db/esquema';
import {
  cerrarTodasLasBases,
  eliminarBaseUsuarioInstitucion,
  obtenerBaseSesionLocal,
} from './db/gestorDb';

export interface ContextoRespaldoLocal {
  readonly usuarioId: UsuarioId;
  readonly institucionId: InstitucionId;
  readonly exportadoEn?: string;
}

export interface ErrorConfirmacionBorrado {
  readonly codigo: 'CONFIRMACION_INVALIDA';
  readonly mensaje: string;
}

/**
 * Genera un respaldo JSON descargable con respuestas, outbox pendiente y bandeja "No sincronizados" (RF-8.10).
 */
export async function exportarRespaldoLocalJson(
  db: MapcolorDb,
  contexto: ContextoRespaldoLocal,
): Promise<string> {
  const [respuestas, outbox, rechazadas] = await Promise.all([
    db.respuestas.toArray(),
    db.outbox.toArray(),
    db.rechazadas.toArray(),
  ]);

  return JSON.stringify(
    {
      formatoVersion: 1,
      usuarioId: contexto.usuarioId,
      institucionId: contexto.institucionId,
      exportadoEn: contexto.exportadoEn ?? new Date().toISOString(),
      respuestas,
      outbox,
      rechazadas,
    },
    null,
    2,
  );
}

/**
 * Cierra la sesión activa limpiando `mapcolor_sesion_local` pero conservando intactas
 * las bases IndexedDB aisladas por (usuario_id, institucion_id) para equipos compartidos (RF-8.10, CL-32).
 */
export async function cerrarSesionLocalSegura(): Promise<void> {
  const sesionDb = obtenerBaseSesionLocal();
  await sesionDb.sesion.clear();
  await cerrarTodasLasBases();
}

/**
 * Elimina los datos locales de un usuario en una institución SOLO tras doble confirmación exacta `"BORRAR"` (CL-32).
 */
export async function borrarDatosLocalesUsuario(
  usuarioId: UsuarioId,
  institucionId: InstitucionId,
  confirmacion: string,
): Promise<Result<void, ErrorConfirmacionBorrado>> {
  if (confirmacion !== 'BORRAR') {
    return err({
      codigo: 'CONFIRMACION_INVALIDA',
      mensaje: 'Debe escribir exactamente "BORRAR" para eliminar los datos locales del equipo.',
    });
  }

  await eliminarBaseUsuarioInstitucion(usuarioId, institucionId);
  return ok(undefined);
}
