import type { jsPDF } from 'jspdf';

export const NOMBRE_FUENTE_UNICODE_PDF = 'NotoSans';
const ARCHIVO_VFS_FUENTE = 'NotoSans-Regular.ttf';

/**
 * Registra la fuente Unicode NotoSans (soporte de √, ●, x, − y tildes) en una instancia jsPDF
 * cuando se provee el binario TTF en base64; si no se provee, mantiene la fuente estándar sin fallar (B3).
 */
export function registrarFuenteUnicodePdf(doc: jsPDF, fuenteTtfBase64?: string): string {
  if (fuenteTtfBase64 === undefined || fuenteTtfBase64.trim().length === 0) {
    return 'helvetica';
  }
  doc.addFileToVFS(ARCHIVO_VFS_FUENTE, fuenteTtfBase64);
  doc.addFont(ARCHIVO_VFS_FUENTE, NOMBRE_FUENTE_UNICODE_PDF, 'normal');
  doc.setFont(NOMBRE_FUENTE_UNICODE_PDF, 'normal');
  return NOMBRE_FUENTE_UNICODE_PDF;
}
