import ExcelJS from 'exceljs';
import {
  claveCelda,
  type ClaveCelda,
  type ConfiguracionInstrumento,
  type ResultadoMapaCalor,
  type ValorCelda,
} from '../../dominio';
import { formatearCent } from '../../motor';
import type { EstudiantePlantilla } from '../plantilla/generarPlantilla';

export interface EntradaExportarAulaExcel {
  readonly institucionNombre: string;
  readonly aulaEtiqueta: string;
  readonly areaNombre: string;
  readonly instrumentoNombre: string;
  readonly pendientesSync: number;
  readonly config: ConfiguracionInstrumento;
  readonly estudiantes: ReadonlyArray<EstudiantePlantilla>;
  readonly celdas: ReadonlyMap<ClaveCelda, ValorCelda>;
  readonly resultado: ResultadoMapaCalor;
}

function hexAArgb(colorHex: string): string {
  const limpio = colorHex.replace('#', '').toUpperCase();
  return limpio.length === 6 ? `FF${limpio}` : 'FFE2E8F0';
}

export function poblarHojaMapaCalor(
  ws: ExcelJS.Worksheet,
  entrada: EntradaExportarAulaExcel,
): void {
  const { config, estudiantes, celdas, resultado } = entrada;

  ws.getCell('A1').value = `${entrada.institucionNombre} — ${entrada.aulaEtiqueta} · ${entrada.areaNombre} (${entrada.instrumentoNombre})`;
  ws.getCell('A2').value =
    entrada.pendientesSync > 0
      ? `Aviso offline: ${entrada.pendientesSync} registros pendientes de sincronizar.`
      : 'Estado: datos sincronizados.';

  const columnas =
    config.tipoMotor === 'ITEMS'
      ? [...config.items].sort((a, b) => a.orden - b.orden).map((i) => ({ id: i.id, codigo: i.codigo }))
      : [...config.criterios].sort((a, b) => a.orden - b.orden).map((c) => ({ id: c.id, codigo: c.codigo }));

  // Fila 4: encabezados
  ws.getCell(4, 1).value = 'N.°';
  ws.getCell(4, 2).value = 'Código';
  ws.getCell(4, 3).value = 'Apellidos y nombres';
  columnas.forEach((col, idx) => {
    ws.getCell(4, 4 + idx).value = col.codigo;
  });
  const colResumen = 4 + columnas.length;
  ws.getCell(4, colResumen).value = config.tipoMotor === 'ITEMS' ? 'Puntaje' : 'Promedio';
  ws.getCell(4, colResumen + 1).value = 'Nivel de logro';

  const resPorMat = new Map(resultado.porEstudiante.map((r) => [r.matriculaId, r]));

  estudiantes.forEach((est, rIdx) => {
    const fila = 5 + rIdx;
    ws.getCell(fila, 1).value = est.ordenLista;
    ws.getCell(fila, 2).value = est.codigo ?? '';
    ws.getCell(fila, 3).value = est.nombreCompleto;

    columnas.forEach((col, cIdx) => {
      const celda = celdas.get(claveCelda(est.matriculaId, col.id));
      const cell = ws.getCell(fila, 4 + cIdx);
      if (celda === undefined || celda.tipo === 'VACIA') {
        cell.value = '';
        return;
      }
      if (config.tipoMotor === 'ITEMS' && celda.tipo === 'ITEM') {
        const cfg = config.valores.find((v) => v.valor === celda.valor);
        cell.value = cfg?.simbolo ?? celda.valor;
        if (cfg !== undefined) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hexAArgb(cfg.color) } };
        }
      } else if (config.tipoMotor === 'RUBRICA_CRITERIOS' && celda.tipo === 'RUBRICA') {
        const cfg = config.valores.find((v) => v.id === celda.valorRubricaId);
        cell.value = cfg?.codigo ?? '';
        if (cfg !== undefined) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hexAArgb(cfg.color) } };
        }
      }
    });

    const resEst = resPorMat.get(est.matriculaId);
    if (resEst !== undefined) {
      const valorCent = resEst.tipoMotor === 'ITEMS' ? resEst.puntajeCent : resEst.promedioCent;
      ws.getCell(fila, colResumen).value = valorCent === null ? '—' : formatearCent(valorCent);
      const cellNivel = ws.getCell(fila, colResumen + 1);
      cellNivel.value = resEst.estado === 'COMPLETO' ? (resEst.nivel?.nombre ?? '—') : resEst.estado;
      if (resEst.nivel !== null) {
        cellNivel.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: hexAArgb(resEst.nivel.color) },
        };
      }
    }
  });

  // Fila pie: % logro por ítem
  const filaPie = 5 + estudiantes.length + 1;
  ws.getCell(filaPie, 3).value = '% Logro por ítem';
  resultado.porItem.forEach((it, idx) => {
    const cell = ws.getCell(filaPie, 4 + idx);
    cell.value = it.logroNormalizadoCent === null ? '—' : `${formatearCent(it.logroNormalizadoCent)}%`;
    if (it.critico) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
    }
  });
}

/**
 * Exporta el mapa de calor de un aula a Excel (.xlsx) con colores, resúmenes y aviso offline (RF-12.1, RF-12.4, RF-12.5).
 */
export async function exportarAulaExcel(entrada: EntradaExportarAulaExcel): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Mapcolor';

  const wsMapa = wb.addWorksheet('Mapa de calor');
  poblarHojaMapaCalor(wsMapa, entrada);

  const wsResumen = wb.addWorksheet('Resumen y críticos');
  wsResumen.getCell('A1').value = 'Distribución de Niveles de Logro';
  wsResumen.getCell('A2').value = 'Nivel';
  wsResumen.getCell('B2').value = 'Cantidad';
  wsResumen.getCell('C2').value = '%';

  entrada.resultado.resumenAula.distribucionNiveles.forEach((d, idx) => {
    wsResumen.getCell(3 + idx, 1).value = d.nombre;
    wsResumen.getCell(3 + idx, 2).value = d.cantidad;
    wsResumen.getCell(3 + idx, 3).value =
      d.porcentajeCent === null ? 'Sin datos' : `${formatearCent(d.porcentajeCent)}%`;
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
