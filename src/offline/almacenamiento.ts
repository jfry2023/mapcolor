import { err, ok, type Result } from '../dominio';

export interface EstadoCuotaAlmacenamiento {
  readonly usadoBytes: number;
  readonly cuotaBytes: number;
  readonly disponibleBytes: number;
  readonly alertaEspacioBajo: boolean;
}

export type ErrorAlmacenamientoLocal =
  | { readonly codigo: 'CUOTA_INSUFICIENTE'; readonly mensaje: string }
  | { readonly codigo: 'ALMACENAMIENTO_NO_DISPONIBLE'; readonly mensaje: string }
  | { readonly codigo: 'ERROR_PERSISTENCIA_LOCAL'; readonly mensaje: string };

export interface ProveedorStorageEstimate {
  estimate(): Promise<{ readonly usage?: number; readonly quota?: number }>;
}

const UMBRAL_MINIMO_DISPONIBLE_BYTES = 1_048_576; // 1 MB mínimo seguro para operar offline
const UMBRAL_ALERTA_PROPORCION = 0.85;

/**
 * Verifica el espacio disponible en el navegador mediante StorageManager.estimate() (CL-18).
 */
export async function verificarCuotaAlmacenamiento(
  storage?: ProveedorStorageEstimate,
): Promise<Result<EstadoCuotaAlmacenamiento, ErrorAlmacenamientoLocal>> {
  const proveedor =
    storage ??
    (typeof navigator !== 'undefined' && navigator.storage?.estimate !== undefined
      ? navigator.storage
      : undefined);

  if (proveedor === undefined) {
    return err({
      codigo: 'ALMACENAMIENTO_NO_DISPONIBLE',
      mensaje: 'El navegador no expone información de almacenamiento local.',
    });
  }

  try {
    const est = await proveedor.estimate();
    const usadoBytes = est.usage ?? 0;
    const cuotaBytes = est.quota ?? 0;
    const disponibleBytes = Math.max(0, cuotaBytes - usadoBytes);

    if (cuotaBytes > 0 && disponibleBytes < UMBRAL_MINIMO_DISPONIBLE_BYTES) {
      return err({
        codigo: 'CUOTA_INSUFICIENTE',
        mensaje: 'Espacio local insuficiente para guardar registros offline con seguridad.',
      });
    }

    const alertaEspacioBajo = cuotaBytes > 0 && usadoBytes / cuotaBytes >= UMBRAL_ALERTA_PROPORCION;
    return ok({
      usadoBytes,
      cuotaBytes,
      disponibleBytes,
      alertaEspacioBajo,
    });
  } catch {
    return err({
      codigo: 'ALMACENAMIENTO_NO_DISPONIBLE',
      mensaje: 'IndexedDB o el almacenamiento local está bloqueado en este dispositivo.',
    });
  }
}

/** Clasifica errores nativos de Dexie / IndexedDB en errores tipados de almacenamiento (CL-18). */
export function clasificarErrorAlmacenamiento(causa: unknown): ErrorAlmacenamientoLocal {
  if (causa instanceof DOMException && causa.name === 'QuotaExceededError') {
    return {
      codigo: 'CUOTA_INSUFICIENTE',
      mensaje: 'Se agotó la cuota de almacenamiento local (QuotaExceededError).',
    };
  }
  if (
    typeof causa === 'object' &&
    causa !== null &&
    'name' in causa &&
    (causa.name === 'QuotaExceededError' || causa.name === 'AbortError')
  ) {
    return {
      codigo: 'CUOTA_INSUFICIENTE',
      mensaje: 'Se agotó el espacio de almacenamiento local del navegador.',
    };
  }
  return {
    codigo: 'ERROR_PERSISTENCIA_LOCAL',
    mensaje: causa instanceof Error ? causa.message : 'Error inesperado al escribir en IndexedDB.',
  };
}
