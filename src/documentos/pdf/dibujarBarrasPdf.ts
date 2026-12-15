import type { jsPDF } from 'jspdf';
import {
  calcularGeometriaBarras,
  formatearCent,
  type SerieGraficoBarras,
} from '../../motor';

function hexARgb(colorHex: string): readonly [number, number, number] {
  const limpio = colorHex.replace('#', '');
  if (limpio.length !== 6) return [59, 130, 246];
  const r = Number.parseInt(limpio.slice(0, 2), 16);
  const g = Number.parseInt(limpio.slice(2, 4), 16);
  const b = Number.parseInt(limpio.slice(4, 6), 16);
  return [
    Number.isNaN(r) ? 59 : r,
    Number.isNaN(g) ? 130 : g,
    Number.isNaN(b) ? 246 : b,
  ];
}

/**
 * Dibuja un gráfico de barras vectorial en jsPDF reutilizando exactamente
 * las coordenadas calculadas por `src/motor/graficos.ts` (RF-12.4).
 */
export function dibujarBarrasEnPdf(
  doc: jsPDF,
  serie: SerieGraficoBarras,
  origenX: number,
  origenY: number,
  anchoMm: number,
  altoMm: number,
): void {
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(serie.titulo, origenX, origenY);

  if (serie.sinDatos) {
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Sin datos disponibles para graficar.', origenX, origenY + 8);
    return;
  }

  const geom = calcularGeometriaBarras(serie, anchoMm, altoMm);

  if (geom.lineaUmbralY !== null) {
    doc.setDrawColor(220, 38, 38);
    doc.line(
      origenX + geom.areaGrafico.x,
      origenY + 4 + geom.lineaUmbralY,
      origenX + geom.areaGrafico.x + geom.areaGrafico.ancho,
      origenY + 4 + geom.lineaUmbralY,
    );
  }

  for (const rect of geom.rectangulos) {
    const [r, g, b] = hexARgb(rect.color);
    doc.setFillColor(r, g, b);
    doc.rect(origenX + rect.x, origenY + 4 + rect.y, rect.ancho, rect.alto, 'F');

    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${formatearCent(rect.valorCent)}%`,
      origenX + rect.x + rect.ancho / 2,
      origenY + 2 + rect.y,
      { align: 'center' },
    );
    doc.text(
      rect.etiqueta,
      origenX + rect.x + rect.ancho / 2,
      origenY + 4 + geom.altoTotal - 2,
      { align: 'center' },
    );
  }
}
