import {
  claveCelda,
  err,
  ok,
  type AulaId,
  type ClaveCelda,
  type ConfiguracionInstrumento,
  type EvaluacionAulaId,
  type InstitucionId,
  type InstrumentoId,
  type Result,
  type ValorCelda,
} from '../../dominio';
import {
  FILA_ENCABEZADOS_PLANTILLA,
  FORMATO_PLANTILLA_VERSION,
  MAX_TAMANO_PLANTILLA_BYTES,
  type ColumnaPlantillaMeta,
  type FilaPlantillaMeta,
  type PayloadFirmaPlantilla,
} from './contratoPlantilla';
import { calcularFirmaPlantillaSha256 } from './firma';
import type { EstudiantePlantilla } from './generarPlantilla';
import { leerLibroPlantilla, textoPlanoCelda } from './leerPlantilla';
import { normalizarEntradaCelda } from './normalizarSimbolo';

export type CodigoErrorPlantilla =
  | 'ARCHIVO_DEMASIADO_GRANDE'
  | 'EXTENSION_INVALIDA'
  | 'PLANTILLA_NO_OFICIAL'
  | 'FIRMA_ESTRUCTURA_INVALIDA'
  | 'CONTEXTO_NO_AUTORIZADO'
  | 'VERSION_INSTRUMENTO_OBSOLETA'
  | 'COLUMNA_ALTERADA'
  | 'FILA_ESTUDIANTE_ALTERADA'
  | 'ESTUDIANTE_RETIRADO'
  | 'VALOR_CELDA_INVALIDO';

export interface ErrorValidacionPlantilla {
  readonly codigo: CodigoErrorPlantilla;
  readonly hoja?: string;
  readonly fila?: number;
  readonly columna?: string;
  readonly mensaje: string;
}

export interface ContextoValidacionPlantilla {
  readonly institucionId: InstitucionId;
  readonly aulaId: AulaId;
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly instrumentoId: InstrumentoId;
  readonly versionEstructuraVigente: number;
  readonly instrumentoPublicado: boolean;
  readonly config: ConfiguracionInstrumento;
  readonly estudiantesActuales: ReadonlyArray<EstudiantePlantilla>;
}

export interface ResultadoPlantillaValida {
  readonly celdasLeidas: ReadonlyMap<ClaveCelda, ValorCelda>;
}

/**
 * Valida estrictamente un archivo .xlsx contra la plantilla oficial de Mapcolor,
 * acumulando todos los errores encontrados antes de responder (RF-10.1..10.6, RNF-7, CL-16, CL-17).
 */
export async function validarPlantillaExcel(
  bytes: Uint8Array,
  nombreArchivo: string,
  contexto: ContextoValidacionPlantilla,
): Promise<Result<ResultadoPlantillaValida, ReadonlyArray<ErrorValidacionPlantilla>>> {
  const errores: ErrorValidacionPlantilla[] = [];

  if (!nombreArchivo.toLowerCase().endsWith('.xlsx')) {
    errores.push({
      codigo: 'EXTENSION_INVALIDA',
      mensaje: 'Solo se admiten archivos .xlsx.',
    });
  }

  if (bytes.byteLength > MAX_TAMANO_PLANTILLA_BYTES) {
    errores.push({
      codigo: 'ARCHIVO_DEMASIADO_GRANDE',
      mensaje: 'El archivo supera el límite máximo permitido de 5 MB.',
    });
  }

  if (errores.length > 0) {
    return err(errores);
  }

  const leido = await leerLibroPlantilla(bytes);
  if (leido === null) {
    return err([
      {
        codigo: 'PLANTILLA_NO_OFICIAL',
        mensaje: 'No se pudo leer el archivo como libro Excel válido.',
      },
    ]);
  }

  const { workbook, metadatosMapa } = leido;
  const wsResp = workbook.getWorksheet('Respuestas');
  if (
    wsResp === undefined ||
    metadatosMapa.size === 0 ||
    metadatosMapa.get('formato_version') !== FORMATO_PLANTILLA_VERSION
  ) {
    return err([
      {
        codigo: 'PLANTILLA_NO_OFICIAL',
        mensaje: 'El archivo no es una plantilla oficial vigente de Mapcolor. Descargue la plantilla oficial.',
      },
    ]);
  }

  let columnasMeta: ColumnaPlantillaMeta[] = [];
  let filasMeta: FilaPlantillaMeta[] = [];
  try {
    columnasMeta = JSON.parse(metadatosMapa.get('columnas_json') ?? '[]') as ColumnaPlantillaMeta[];
    filasMeta = JSON.parse(metadatosMapa.get('filas_json') ?? '[]') as FilaPlantillaMeta[];
  } catch {
    return err([
      {
        codigo: 'PLANTILLA_NO_OFICIAL',
        mensaje: 'Los metadatos internos de la plantilla están dañados.',
      },
    ]);
  }

  const payload: PayloadFirmaPlantilla = {
    formato_version: metadatosMapa.get('formato_version') ?? '',
    institucion_id: (metadatosMapa.get('institucion_id') ?? '') as InstitucionId,
    aula_id: (metadatosMapa.get('aula_id') ?? '') as AulaId,
    evaluacion_aula_id: (metadatosMapa.get('evaluacion_aula_id') ?? '') as EvaluacionAulaId,
    instrumento_id: (metadatosMapa.get('instrumento_id') ?? '') as InstrumentoId,
    version_estructura: Number(metadatosMapa.get('version_estructura') ?? '0'),
    tipo_motor: (metadatosMapa.get('tipo_motor') ?? 'ITEMS') as 'ITEMS' | 'RUBRICA_CRITERIOS',
    permite_parcial: metadatosMapa.get('permite_parcial') === 'true',
    columnas_json: columnasMeta,
    filas_json: filasMeta,
  };

  const firmaEsperada = await calcularFirmaPlantillaSha256(payload);
  if (firmaEsperada !== metadatosMapa.get('firma_sha256')) {
    errores.push({
      codigo: 'FIRMA_ESTRUCTURA_INVALIDA',
      mensaje: 'La firma de integridad de la plantilla no coincide. Descargue la plantilla vigente.',
    });
  }

  if (
    !contexto.instrumentoPublicado ||
    payload.institucion_id !== contexto.institucionId ||
    payload.aula_id !== contexto.aulaId ||
    payload.evaluacion_aula_id !== contexto.evaluacionAulaId ||
    payload.instrumento_id !== contexto.instrumentoId
  ) {
    errores.push({
      codigo: 'CONTEXTO_NO_AUTORIZADO',
      mensaje: 'La plantilla corresponde a otra aula, instrumento o a un instrumento no publicado.',
    });
  }

  if (payload.version_estructura < contexto.versionEstructuraVigente) {
    errores.push({
      codigo: 'VERSION_INSTRUMENTO_OBSOLETA',
      mensaje: `La plantilla corresponde a la versión ${payload.version_estructura}, pero la vigente es ${contexto.versionEstructuraVigente}.`,
    });
  }

  // Verificar encabezados de columnas (fila 5)
  for (const col of columnasMeta) {
    const actual = textoPlanoCelda(wsResp.getCell(FILA_ENCABEZADOS_PLANTILLA, col.colExcel).value).trim();
    if (actual !== col.codigo) {
      errores.push({
        codigo: 'COLUMNA_ALTERADA',
        hoja: 'Respuestas',
        fila: FILA_ENCABEZADOS_PLANTILLA,
        columna: col.codigo,
        mensaje: `Encabezado alterado en columna ${col.codigo} (se encontró "${actual}").`,
      });
    }
  }

  const actualesPorMat = new Map(contexto.estudiantesActuales.map((e) => [e.matriculaId, e]));
  const celdasLeidas = new Map<ClaveCelda, ValorCelda>();

  for (const fila of filasMeta) {
    const estActual = actualesPorMat.get(fila.matriculaId);
    if (estActual === undefined || estActual.retirado) {
      errores.push({
        codigo: 'ESTUDIANTE_RETIRADO',
        hoja: 'Respuestas',
        fila: fila.filaExcel,
        mensaje: `El estudiante "${fila.nombreCompleto}" está retirado o no pertenece al aula.`,
      });
      continue;
    }

    const nombreEnExcel = textoPlanoCelda(wsResp.getCell(fila.filaExcel, 3).value).trim();
    const codigoEnExcel = textoPlanoCelda(wsResp.getCell(fila.filaExcel, 2).value).trim();
    const codigoEsperado = (fila.codigo ?? '').trim();

    if (nombreEnExcel !== fila.nombreCompleto.trim() || codigoEnExcel !== codigoEsperado) {
      errores.push({
        codigo: 'FILA_ESTUDIANTE_ALTERADA',
        hoja: 'Respuestas',
        fila: fila.filaExcel,
        mensaje: `La fila ${fila.filaExcel} fue alterada o reordenada (esperado: "${fila.nombreCompleto}").`,
      });
    }

    for (const col of columnasMeta) {
      const texto = textoPlanoCelda(wsResp.getCell(fila.filaExcel, col.colExcel).value);
      const valor = normalizarEntradaCelda(texto, contexto.config);
      if (valor === null) {
        errores.push({
          codigo: 'VALOR_CELDA_INVALIDO',
          hoja: 'Respuestas',
          fila: fila.filaExcel,
          columna: col.codigo,
          mensaje: `Valor no admitido "${texto}" en fila ${fila.filaExcel}, columna ${col.codigo}.`,
        });
      } else {
        celdasLeidas.set(claveCelda(fila.matriculaId, col.itemCriterioId), valor);
      }
    }
  }

  if (errores.length > 0) {
    return err(errores);
  }

  return ok({ celdasLeidas });
}
