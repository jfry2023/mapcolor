import ExcelJS from 'exceljs';
import {
  claveCelda,
  type AulaId,
  type ClaveCelda,
  type ConfiguracionInstrumento,
  type EvaluacionAulaId,
  type InstitucionId,
  type MatriculaId,
  type UsuarioId,
  type ValorCelda,
} from '../../dominio';
import {
  FILA_ENCABEZADOS_PLANTILLA,
  FILA_INICIO_ESTUDIANTES_PLANTILLA,
  FORMATO_PLANTILLA_VERSION,
  type ColumnaPlantillaMeta,
  type FilaPlantillaMeta,
  type PayloadFirmaPlantilla,
} from './contratoPlantilla';
import { calcularFirmaPlantillaSha256 } from './firma';

export interface EstudiantePlantilla {
  readonly matriculaId: MatriculaId;
  readonly ordenLista: number;
  readonly codigo: string | null;
  readonly nombreCompleto: string;
  readonly retirado: boolean;
}

export interface EntradaGenerarPlantilla {
  readonly institucionId: InstitucionId;
  readonly institucionNombre: string;
  readonly aulaId: AulaId;
  readonly aulaEtiqueta: string;
  readonly areaNombre: string;
  readonly instrumentoNombre: string;
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly versionEstructura: number;
  readonly generadoPor: UsuarioId;
  readonly config: ConfiguracionInstrumento;
  readonly estudiantes: ReadonlyArray<EstudiantePlantilla>;
  readonly celdas: ReadonlyMap<ClaveCelda, ValorCelda>;
}

function obtenerValoresLista(config: ConfiguracionInstrumento): ReadonlyArray<string> {
  if (config.tipoMotor === 'ITEMS') {
    return config.valores
      .filter((v) => config.permiteParcial || v.valor !== 'PARCIAL')
      .map((v) => v.simbolo);
  }
  return [...config.valores].sort((a, b) => a.orden - b.orden).map((v) => v.codigo);
}

function simboloDeCelda(
  celda: ValorCelda | undefined,
  config: ConfiguracionInstrumento,
): string {
  if (celda === undefined || celda.tipo === 'VACIA') return '';
  if (config.tipoMotor === 'ITEMS' && celda.tipo === 'ITEM') {
    return config.valores.find((v) => v.valor === celda.valor)?.simbolo ?? '';
  }
  if (config.tipoMotor === 'RUBRICA_CRITERIOS' && celda.tipo === 'RUBRICA') {
    return config.valores.find((v) => v.id === celda.valorRubricaId)?.codigo ?? '';
  }
  return '';
}

/**
 * Genera la plantilla Excel oficial de Mapcolor con hojas Respuestas, _listas (veryHidden)
 * y _mapcolor_meta (veryHidden) firmada con SHA-256 (RF-9.1..9.4, CL-8, CL-35).
 */
export async function generarPlantillaExcel(
  entrada: EntradaGenerarPlantilla,
): Promise<Uint8Array> {
  const { config } = entrada;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Mapcolor';

  const wsResp = wb.addWorksheet('Respuestas', {
    views: [{ state: 'frozen', xSplit: 3, ySplit: FILA_ENCABEZADOS_PLANTILLA }],
  });
  const wsListas = wb.addWorksheet('_listas', { state: 'veryHidden' });
  const wsMeta = wb.addWorksheet('_mapcolor_meta', { state: 'veryHidden' });

  const valoresLista = obtenerValoresLista(config);
  valoresLista.forEach((simbolo, idx) => {
    wsListas.getCell(idx + 1, 1).value = simbolo;
  });

  // Filas 1–3: encabezado institucional y leyenda
  wsResp.getCell('A1').value = `${entrada.institucionNombre} — ${entrada.aulaEtiqueta}`;
  wsResp.getCell('A2').value = `Área: ${entrada.areaNombre} · Instrumento: ${entrada.instrumentoNombre}`;
  wsResp.getCell('A3').value = `Valores permitidos: ${valoresLista.join(', ')}`;

  const columnasItems =
    config.tipoMotor === 'ITEMS'
      ? [...config.items]
          .sort((a, b) => a.orden - b.orden)
          .map((it) => ({ id: it.id, codigo: it.codigo, agrupadorId: it.agrupadorId }))
      : [...config.criterios]
          .sort((a, b) => a.orden - b.orden)
          .map((cr) => ({ id: cr.id, codigo: cr.codigo, agrupadorId: cr.agrupadorId }));

  // Fila 4: agrupadores y Fila 5: encabezados
  wsResp.getCell(FILA_ENCABEZADOS_PLANTILLA, 1).value = 'N.°';
  wsResp.getCell(FILA_ENCABEZADOS_PLANTILLA, 2).value = 'Código';
  wsResp.getCell(FILA_ENCABEZADOS_PLANTILLA, 3).value = 'Apellidos y nombres';

  const columnasMeta: ColumnaPlantillaMeta[] = [];
  columnasItems.forEach((col, idx) => {
    const colExcel = 4 + idx;
    const nombreAgr =
      col.agrupadorId === null
        ? 'Sin agrupador'
        : (config.agrupadores.find((a) => a.id === col.agrupadorId)?.nombre ?? '');
    wsResp.getCell(4, colExcel).value = nombreAgr;
    wsResp.getCell(FILA_ENCABEZADOS_PLANTILLA, colExcel).value = col.codigo;
    columnasMeta.push({ colExcel, itemCriterioId: col.id, codigo: col.codigo });
  });

  // Estudiantes activos ordenados por ordenLista (RF-9.1, CL-35)
  const activos = [...entrada.estudiantes]
    .filter((e) => !e.retirado)
    .sort((a, b) => a.ordenLista - b.ordenLista);

  const filasMeta: FilaPlantillaMeta[] = [];
  const formulaLista = `'_listas'!$A$1:$A$${Math.max(1, valoresLista.length)}`;

  activos.forEach((est, idx) => {
    const filaExcel = FILA_INICIO_ESTUDIANTES_PLANTILLA + idx;
    wsResp.getCell(filaExcel, 1).value = est.ordenLista;
    wsResp.getCell(filaExcel, 2).value = est.codigo ?? '';
    wsResp.getCell(filaExcel, 3).value = est.nombreCompleto;

    filasMeta.push({
      filaExcel,
      matriculaId: est.matriculaId,
      ordenLista: est.ordenLista,
      codigo: est.codigo,
      nombreCompleto: est.nombreCompleto,
    });

    columnasMeta.forEach((col) => {
      const cell = wsResp.getCell(filaExcel, col.colExcel);
      cell.value = simboloDeCelda(entrada.celdas.get(claveCelda(est.matriculaId, col.itemCriterioId)), config);
      cell.protection = { locked: false };
      cell.dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [formulaLista],
      };
    });
  });

  const payload: PayloadFirmaPlantilla = {
    formato_version: FORMATO_PLANTILLA_VERSION,
    institucion_id: entrada.institucionId,
    aula_id: entrada.aulaId,
    evaluacion_aula_id: entrada.evaluacionAulaId,
    instrumento_id: config.instrumentoId,
    version_estructura: entrada.versionEstructura,
    tipo_motor: config.tipoMotor,
    permite_parcial: config.tipoMotor === 'ITEMS' ? config.permiteParcial : false,
    columnas_json: columnasMeta,
    filas_json: filasMeta,
  };

  const firma = await calcularFirmaPlantillaSha256(payload);

  const paresMeta: ReadonlyArray<readonly [string, string]> = [
    ['formato_version', payload.formato_version],
    ['institucion_id', payload.institucion_id],
    ['aula_id', payload.aula_id],
    ['evaluacion_aula_id', payload.evaluacion_aula_id],
    ['instrumento_id', payload.instrumento_id],
    ['version_estructura', String(payload.version_estructura)],
    ['tipo_motor', payload.tipo_motor],
    ['permite_parcial', String(payload.permite_parcial)],
    ['columnas_json', JSON.stringify(payload.columnas_json)],
    ['filas_json', JSON.stringify(payload.filas_json)],
    ['generado_en', new Date().toISOString()],
    ['generado_por', entrada.generadoPor],
    ['firma_sha256', firma],
  ];

  paresMeta.forEach(([clave, valor], idx) => {
    wsMeta.getCell(idx + 1, 1).value = clave;
    wsMeta.getCell(idx + 1, 2).value = valor;
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
