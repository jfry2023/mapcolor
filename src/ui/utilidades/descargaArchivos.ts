/**
 * Dispara la descarga en el navegador de un arreglo de bytes (`Uint8Array` o `string`)
 * bajo el nombre de archivo y tipo MIME indicados.
 */
export function descargarArchivoNavegador(
  contenido: Uint8Array | string,
  nombreArchivo: string,
  mimeType: string,
): void {
  if (typeof document === 'undefined') return;

  const parteBlob: BlobPart =
    typeof contenido === 'string'
      ? contenido
      : (contenido.slice().buffer as ArrayBuffer);

  const blob = new Blob([parteBlob], { type: mimeType });
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;

  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  URL.revokeObjectURL(url);
}

/** Limpia un texto para usarlo como fragmento seguro en nombres de archivo. */
export function limpiarNombreArchivo(texto: string): string {
  return texto
    .trim()
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'mapcolor';
}
