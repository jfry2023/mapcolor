import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  claveCelda,
  type ClaveCelda,
  type ConfiguracionInstrumento,
  type ResultadoMapaCalor,
  type ValorCelda,
} from '../../dominio';
import {
  construirSerieItems,
  construirSerieNivelesLogro,
  formatearCent,
} from '../../motor';
import type { EstudiantePlantilla } from '../plantilla/generarPlantilla';
import { dibujarBarrasEnPdf } from './dibujarBarrasPdf';
import { registrarFuenteUnicodePdf } from './fuenteUnicodePdf';

export interface EntradaExportarAulaPdf {
  readonly institucionNombre: string;
  readonly periodoNombre: string;
  readonly aulaEtiqueta: string;
  readonly areaNombre: string;
  readonly instrumentoNombre: string;
  readonly docenteNombre: string;
  readonly pendientesSync: number;
  readonly config: ConfiguracionInstrumento;
  readonly estudiantes: ReadonlyArray<EstudiantePlantilla>;
  readonly celdas?: ReadonlyMap<ClaveCelda, ValorCelda>;
  readonly resultado: ResultadoMapaCalor;
  readonly fuenteUnicodeBase64?: string;
}

function textoCeldaPdf(
  celda: ValorCelda | undefined,
  config: ConfiguracionInstrumento,
): string {
  if (celda === undefined || celda.tipo === 'VACIA') return '';
  if (config.tipoMotor === 'ITEMS' && celda.tipo === 'ITEM') {
    return config.valores.find((v) => v.valor === celda.valor)?.simbolo ?? celda.valor;
  }
  if (config.tipoMotor === 'RUBRICA_CRITERIOS' && celda.tipo === 'RUBRICA') {
    return config.valores.find((v) => v.id === celda.valorRubricaId)?.codigo ?? '';
  }
  return '';
}

/**
 * Genera el reporte PDF A4 horizontal del aula con membrete, gráficos vectoriales idénticos
 * a pantalla (graficos.ts), fuente Unicode opcional (NotoSans) y matriz paginada con jspdf-autotable
 * (`horizontalPageBreak: true`, repitiendo `N.°` y `Apellidos y nombres`, RF-12.2, RF-12.4, RF-12.5, B3).
 */
export function exportarAulaPdf(entrada: EntradaExportarAulaPdf): Uint8Array {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const fuente = registrarFuenteUnicodePdf(doc, entrada.fuenteUnicodeBase64);

  // Página 1: Membrete + Gráfico de Niveles de Logro
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(`${entrada.institucionNombre} — Reporte de Mapa de Calor`, 14, 16);

  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Periodo: ${entrada.periodoNombre} · Aula: ${entrada.aulaEtiqueta} · Área: ${entrada.areaNombre} · Instrumento: ${entrada.instrumentoNombre}`,
    14,
    23,
  );
  doc.text(`Docente: ${entrada.docenteNombre}`, 14, 29);

  if (entrada.pendientesSync > 0) {
    doc.setTextColor(180, 83, 9);
    doc.text(
      `Aviso: reporte generado sin conexión (${entrada.pendientesSync} registros pendientes de sincronizar).`,
      14,
      35,
    );
  }

  const serieNiveles = construirSerieNivelesLogro(entrada.resultado.resumenAula);
  dibujarBarrasEnPdf(doc, serieNiveles, 14, 46, 260, 90);

  // Página 2: Gráfico de Ítems/Criterios + tabla de críticos
  doc.addPage('a4', 'landscape');
  const serieItems = construirSerieItems(entrada.resultado.porItem, {
    ordenarAscendente: true,
    umbralCriticoCent: entrada.config.umbralCriticoCent,
  });
  dibujarBarrasEnPdf(doc, serieItems, 14, 18, 260, 85);

  const criticos = entrada.resultado.porItem.filter((i) => i.critico);
  autoTable(doc, {
    startY: 112,
    head: [['Ítem / Criterio crítico', '% Logro', 'Registradas']],
    body:
      criticos.length === 0
        ? [['Ningún ítem por debajo del umbral crítico', '—', '—']]
        : criticos.map((item) => [
            item.codigo,
            item.logroNormalizadoCent === null ? '—' : `${formatearCent(item.logroNormalizadoCent)}%`,
            String(item.registradas),
          ]),
    styles: { font: fuente, fontSize: 8 },
    headStyles: { fillColor: [185, 28, 28] },
  });

  // Página 3+: Matriz del mapa de calor paginada horizontalmente con jspdf-autotable (B3)
  doc.addPage('a4', 'landscape');
  const columnasItems =
    entrada.config.tipoMotor === 'ITEMS'
      ? [...entrada.config.items].sort((a, b) => a.orden - b.orden).map((i) => ({ id: i.id, codigo: i.codigo }))
      : [...entrada.config.criterios].sort((a, b) => a.orden - b.orden).map((c) => ({ id: c.id, codigo: c.codigo }));

  const resPorMat = new Map(entrada.resultado.porEstudiante.map((r) => [r.matriculaId, r]));
  const encabezadoMatriz = [
    'N.°',
    'Apellidos y nombres',
    ...columnasItems.map((c) => c.codigo),
    entrada.config.tipoMotor === 'ITEMS' ? 'Puntaje' : 'Promedio',
    'Nivel',
  ];

  const cuerpoMatriz = entrada.estudiantes.map((est) => {
    const res = resPorMat.get(est.matriculaId);
    const valCent =
      res !== undefined ? (res.tipoMotor === 'ITEMS' ? res.puntajeCent : res.promedioCent) : null;
    const nivelTxt =
      res?.estado === 'COMPLETO' ? (res.nivel?.nombre ?? '—') : (res?.estado ?? '—');

    const celdasFila = columnasItems.map((col) =>
      entrada.celdas !== undefined
        ? textoCeldaPdf(entrada.celdas.get(claveCelda(est.matriculaId, col.id)), entrada.config)
        : '',
    );

    return [
      String(est.ordenLista),
      est.nombreCompleto,
      ...celdasFila,
      valCent === null ? '—' : formatearCent(valCent),
      nivelTxt,
    ];
  });

  autoTable(doc, {
    startY: 16,
    head: [encabezadoMatriz],
    body: cuerpoMatriz,
    styles: { font: fuente, fontSize: 7, cellPadding: 1.5 },
    headStyles: { fillColor: [15, 118, 110] },
    horizontalPageBreak: true,
    horizontalPageBreakRepeat: [0, 1],
  });

  const arrayBuffer = doc.output('arraybuffer');
  return new Uint8Array(arrayBuffer);
}
