import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  construirSerieNivelesLogro,
  formatearCent,
  type ResultadoComparativoGrupos,
  type ResultadoComparativoSecciones,
} from '../../motor';
import { dibujarBarrasEnPdf } from './dibujarBarrasPdf';
import { registrarFuenteUnicodePdf } from './fuenteUnicodePdf';

export interface EntradaExportarComparativoPdf {
  readonly institucionNombre: string;
  readonly periodoNombre: string;
  readonly gradoEtiqueta: string;
  readonly areaNombre: string;
  readonly instrumentoNombre: string;
  readonly comparativo: ResultadoComparativoSecciones;
  readonly comparativoGrupos?: ResultadoComparativoGrupos;
  readonly fuenteUnicodeBase64?: string;
}

/**
 * Genera el reporte PDF A4 horizontal de comparativo entre secciones y Total Grado
 * exclusivo para ADMIN (RF-12.3, RF-12.4, B2).
 */
export function exportarComparativoPdf(entrada: EntradaExportarComparativoPdf): Uint8Array {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const fuente = registrarFuenteUnicodePdf(doc, entrada.fuenteUnicodeBase64);

  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(`${entrada.institucionNombre} — Reporte Comparativo (${entrada.gradoEtiqueta})`, 14, 16);

  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Periodo: ${entrada.periodoNombre} · Área: ${entrada.areaNombre} · Instrumento: ${entrada.instrumentoNombre}`,
    14,
    23,
  );

  // Tabla comparativa de niveles lado a lado + Total Grado (pooled)
  const encabezados = [
    'Nivel de logro',
    ...entrada.comparativo.secciones.map((s) => s.etiqueta),
    'Total Grado',
  ];
  const filas = entrada.comparativo.tablaNiveles.map((fila) => [
    fila.nombre,
    ...fila.porSeccion.map((c) =>
      c.porcentajeCent === null ? 'Sin datos' : `${c.cantidad} (${formatearCent(c.porcentajeCent)}%)`,
    ),
    fila.totalGrado.porcentajeCent === null
      ? 'Sin datos'
      : `${fila.totalGrado.cantidad} (${formatearCent(fila.totalGrado.porcentajeCent)}%)`,
  ]);

  autoTable(doc, {
    startY: 30,
    head: [encabezados],
    body: filas,
    styles: { font: fuente, fontSize: 9 },
    headStyles: { fillColor: [15, 118, 110] },
  });

  // Gráfico vectorial del Total Grado
  const serieTotal = construirSerieNivelesLogro(entrada.comparativo.totalGrado.resumenAula);
  dibujarBarrasEnPdf(doc, serieTotal, 14, 96, 260, 85);

  if (entrada.comparativoGrupos !== undefined && entrada.comparativoGrupos.grupos.length > 0) {
    doc.addPage('a4', 'landscape');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Comparativo entre grados / niveles (% de logro normalizado)', 14, 16);

    autoTable(doc, {
      startY: 24,
      head: [['Grupo', 'Evaluados completos', '% Logro normalizado promedio']],
      body: entrada.comparativoGrupos.grupos.map((g) => [
        g.etiqueta,
        String(g.completos),
        g.logroNormalizadoPromedioCent === null
          ? 'Sin datos'
          : `${formatearCent(g.logroNormalizadoPromedioCent)}%`,
      ]),
      styles: { font: fuente, fontSize: 9 },
      headStyles: { fillColor: [15, 118, 110] },
    });
  }

  return new Uint8Array(doc.output('arraybuffer'));
}
