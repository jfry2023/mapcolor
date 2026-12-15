import Dexie from 'dexie';
import type { InstitucionId, UsuarioId } from '../../dominio';
import { MapcolorDb, MapcolorSesionDb } from './esquema';

const instanciasAbiertas = new Map<string, MapcolorDb>();
let instanciaSesion: MapcolorSesionDb | null = null;

/** Construye el nombre físico aislado `mapcolor_${usuarioId}_${institucionId}` (CL-21). */
export function nombreBaseUsuarioInstitucion(
  usuarioId: UsuarioId,
  institucionId: InstitucionId,
): string {
  return `mapcolor_${usuarioId}_${institucionId}`;
}

/** Obtiene o abre la instancia Dexie aislada para el par (usuarioId, institucionId). */
export function obtenerBaseUsuarioInstitucion(
  usuarioId: UsuarioId,
  institucionId: InstitucionId,
): MapcolorDb {
  const nombre = nombreBaseUsuarioInstitucion(usuarioId, institucionId);
  const existente = instanciasAbiertas.get(nombre);
  if (existente !== undefined) {
    return existente;
  }
  const nueva = new MapcolorDb(nombre);
  instanciasAbiertas.set(nombre, nueva);
  return nueva;
}

/** Obtiene la base global liviana `mapcolor_sesion_local`. */
export function obtenerBaseSesionLocal(): MapcolorSesionDb {
  if (instanciaSesion === null) {
    instanciaSesion = new MapcolorSesionDb();
  }
  return instanciaSesion;
}

/** Cierra todas las conexiones Dexie abiertas en memoria (útil en cambio de colegio o tests). */
export async function cerrarTodasLasBases(): Promise<void> {
  for (const db of instanciasAbiertas.values()) {
    db.close();
  }
  instanciasAbiertas.clear();
}

/** Elimina físicamente la base IndexedDB del par (usuarioId, institucionId). */
export async function eliminarBaseUsuarioInstitucion(
  usuarioId: UsuarioId,
  institucionId: InstitucionId,
): Promise<void> {
  const nombre = nombreBaseUsuarioInstitucion(usuarioId, institucionId);
  const abierta = instanciasAbiertas.get(nombre);
  if (abierta !== undefined) {
    abierta.close();
    instanciasAbiertas.delete(nombre);
  }
  await Dexie.delete(nombre);
}
