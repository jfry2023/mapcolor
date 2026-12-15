import ExcelJS from 'exceljs';
import type { ClaveCelda, ConfiguracionInstrumento, ValorCelda } from '../../dominio';
import { formatearCent, type ResultadoComparativoSecciones } from '../../motor';
import type { EstudiantePlantilla } from '../plantilla/generarPlantilla';
import { poblarHojaMapaCalor } from './exportarAulaExcel';

export interface SeccionDetalleExcel {
  readonly etiqueta: string;
  readonly estudiantes: ReadonlyArray<EstudiantePlantilla>;
  readonly celdas: ReadonlyMap<ClaveCelda, ValorCelda>;
}

export interface EntradaExportarGradoExcel {
  readonly institucionNombre: string;
  readonly gradoEtiqueta: string;
  readonly areaNombre: string;
  readonly instrumentoNombre: string;
  readonly config: ConfiguracionInstrumento;
  readonly comparativo: ResultadoComparativoSecciones;
  readonly seccionesDetalle: ReadonlyArray<SeccionDetalleExcel>;
}

/**
 * Exporta para ADMIN un único libro Excel con la pestaña `Comparativo` + una pestaña individual
 * por cada sección comparada (ej. `1.° A`, `1.° B`, RF-12.3).
 */
export async function exportarGradoExcel(entrada: EntradaExportarGradoExcel): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Mapcolor';

  const wsComp = wb.addWorksheet('Comparativo');
  wsComp.getCell('A1').value = `${entrada.institucionNombre} — Comparativo ${entrada.gradoEtiqueta} (${entrada.areaNombre})`;
  wsComp.getCell('A3').value = 'Nivel de logro';
  entrada.comparativo.secciones.forEach((sec, idx) => {
    wsComp.getCell(3, 2 + idx).value = sec.etiqueta;
  });
  const colTotal = 2 + entrada.comparativo.secciones.length;
  wsComp.getCell(3, colTotal).value = 'Total Grado';

  entrada.comparativo.tablaNiveles.forEach((fila, idx) => {
    const r = 4 + idx;
    wsComp.getCell(r, 1).value = fila.nombre;
    fila.porSeccion.forEach((celda, sIdx) => {
      wsComp.getCell(r, 2 + sIdx).value =
        celda.porcentajeCent === null
          ? 'Sin datos'
          : `${celda.cantidad} (${formatearCent(celda.porcentajeCent)}%)`;
    });
    wsComp.getCell(r, colTotal).value =
      fila.totalGrado.porcentajeCent === null
        ? 'Sin datos'
        : `${fila.totalGrado.cantidad} (${formatearCent(fila.totalGrado.porcentajeCent)}%)`;
  });

  // Una pestaña individual con el mapa de calor completo de cada sección
  entrada.seccionesDetalle.forEach((det) => {
    const secComp = entrada.comparativo.secciones.find((s) => s.etiqueta === det.etiqueta);
    if (secComp === undefined) return;
    const nombreHoja = det.etiqueta.slice(0, 31);
    const wsSec = wb.addWorksheet(nombreHoja);
    poblarHojaMapaCalor(wsSec, {
      institucionNombre: entrada.institucionNombre,
      aulaEtiqueta: det.etiqueta,
      areaNombre: entrada.areaNombre,
      instrumentoNombre: entrada.instrumentoNombre,
      pendientesSync: 0,
      config: entrada.config,
      estudiantes: det.estudiantes,
      celdas: det.celdas,
      resultado: secComp.resultado,
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
