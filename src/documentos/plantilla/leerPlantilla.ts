import ExcelJS from 'exceljs';

export interface LibroPlantillaLeido {
  readonly workbook: ExcelJS.Workbook;
  readonly metadatosMapa: ReadonlyMap<string, string>;
}

/** Extrae el valor de texto plano de una celda Excel sin ejecutar fórmulas ni macros (RNF-7). */
export function textoPlanoCelda(valor: ExcelJS.CellValue): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'string') return valor;
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor);
  if (typeof valor === 'object' && 'richText' in valor && Array.isArray(valor.richText)) {
    return valor.richText.map((r) => r.text).join('');
  }
  if (typeof valor === 'object' && 'result' in valor && valor.result !== undefined) {
    return String(valor.result);
  }
  return '';
}

export function aArrayBufferEstricto(bytes: Uint8Array): ArrayBuffer {
  const copia = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copia).set(bytes);
  return copia;
}

export async function leerLibroPlantilla(bytes: Uint8Array): Promise<LibroPlantillaLeido | null> {
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(aArrayBufferEstricto(bytes));
    const wsMeta = workbook.getWorksheet('_mapcolor_meta');
    const metadatosMapa = new Map<string, string>();
    if (wsMeta !== undefined) {
      wsMeta.eachRow((row) => {
        const k = textoPlanoCelda(row.getCell(1).value).trim();
        const v = textoPlanoCelda(row.getCell(2).value);
        if (k.length > 0) {
          metadatosMapa.set(k, v);
        }
      });
    }
    return { workbook, metadatosMapa };
  } catch {
    return null;
  }
}
