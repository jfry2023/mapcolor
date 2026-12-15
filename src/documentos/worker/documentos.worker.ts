import type { EntradaExportarAulaExcel } from '../excel/exportarAulaExcel';
import type { EntradaExportarGradoExcel } from '../excel/exportarGradoExcel';
import type { EntradaExportarAulaPdf } from '../pdf/exportarPdf';
import type { EntradaExportarComparativoPdf } from '../pdf/exportarComparativoPdf';
import type { EntradaGenerarPlantilla } from '../plantilla/generarPlantilla';

export type SolicitudDocumentosWorker =
  | { readonly id: string; readonly tipo: 'PLANTILLA_EXCEL'; readonly payload: EntradaGenerarPlantilla }
  | { readonly id: string; readonly tipo: 'EXPORTAR_AULA_EXCEL'; readonly payload: EntradaExportarAulaExcel }
  | { readonly id: string; readonly tipo: 'EXPORTAR_GRADO_EXCEL'; readonly payload: EntradaExportarGradoExcel }
  | { readonly id: string; readonly tipo: 'EXPORTAR_AULA_PDF'; readonly payload: EntradaExportarAulaPdf }
  | { readonly id: string; readonly tipo: 'EXPORTAR_COMPARATIVO_PDF'; readonly payload: EntradaExportarComparativoPdf };

export type RespuestaDocumentosWorker =
  | { readonly id: string; readonly ok: true; readonly bytes: Uint8Array }
  | { readonly id: string; readonly ok: false; readonly mensaje: string };

/**
 * Web Worker dedicado con carga diferida (dynamic import) de ExcelJS y jsPDF
 * para no bloquear el hilo principal ni inflar el bundle inicial (RNF-3, RNF-4).
 */
self.addEventListener('message', async (evento: MessageEvent<SolicitudDocumentosWorker>) => {
  const msg = evento.data;
  try {
    let bytes: Uint8Array;
    switch (msg.tipo) {
      case 'PLANTILLA_EXCEL': {
        const { generarPlantillaExcel } = await import('../plantilla/generarPlantilla');
        bytes = await generarPlantillaExcel(msg.payload);
        break;
      }
      case 'EXPORTAR_AULA_EXCEL': {
        const { exportarAulaExcel } = await import('../excel/exportarAulaExcel');
        bytes = await exportarAulaExcel(msg.payload);
        break;
      }
      case 'EXPORTAR_GRADO_EXCEL': {
        const { exportarGradoExcel } = await import('../excel/exportarGradoExcel');
        bytes = await exportarGradoExcel(msg.payload);
        break;
      }
      case 'EXPORTAR_AULA_PDF': {
        const { exportarAulaPdf } = await import('../pdf/exportarPdf');
        bytes = exportarAulaPdf(msg.payload);
        break;
      }
      case 'EXPORTAR_COMPARATIVO_PDF': {
        const { exportarComparativoPdf } = await import('../pdf/exportarComparativoPdf');
        bytes = exportarComparativoPdf(msg.payload);
        break;
      }
    }

    const respuesta: RespuestaDocumentosWorker = { id: msg.id, ok: true, bytes };
    self.postMessage(respuesta);
  } catch (causa) {
    const respuesta: RespuestaDocumentosWorker = {
      id: msg.id,
      ok: false,
      mensaje: causa instanceof Error ? causa.message : 'Error al generar documento.',
    };
    self.postMessage(respuesta);
  }
});
