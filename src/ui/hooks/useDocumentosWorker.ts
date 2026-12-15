import { useCallback, useRef } from 'react';
import type {
  RespuestaDocumentosWorker,
  SolicitudDocumentosWorker,
} from '../../documentos/worker/documentos.worker';

/**
 * Hook que instancia el Web Worker de documentos bajo demanda (carga diferida RNF-3, RNF-4).
 */
export function useDocumentosWorker(): (
  solicitud: Omit<SolicitudDocumentosWorker, 'id'>,
) => Promise<Uint8Array> {
  const workerRef = useRef<Worker | null>(null);

  return useCallback((solicitud) => {
    if (workerRef.current === null) {
      workerRef.current = new Worker(
        new URL('../../documentos/worker/documentos.worker.ts', import.meta.url),
        { type: 'module' },
      );
    }

    const worker = workerRef.current;
    const id = crypto.randomUUID();

    return new Promise<Uint8Array>((resolve, reject) => {
      const manejarMensaje = (ev: MessageEvent<RespuestaDocumentosWorker>): void => {
        if (ev.data.id !== id) return;
        worker.removeEventListener('message', manejarMensaje);
        if (ev.data.ok) {
          resolve(ev.data.bytes);
        } else {
          reject(new Error(ev.data.mensaje));
        }
      };

      worker.addEventListener('message', manejarMensaje);
      worker.postMessage({ ...solicitud, id });
    });
  }, []);
}
