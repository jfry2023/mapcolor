import type {
  AulaId,
  EvaluacionAulaId,
  InstitucionId,
  InstrumentoId,
  ItemCriterioId,
  MatriculaId,
  TipoMotor,
} from '../../dominio';

export const FORMATO_PLANTILLA_VERSION = '1';
export const MAX_TAMANO_PLANTILLA_BYTES = 5 * 1024 * 1024; // 5 MB (RNF-7)
export const FILA_ENCABEZADOS_PLANTILLA = 5;
export const FILA_INICIO_ESTUDIANTES_PLANTILLA = 6;

export interface ColumnaPlantillaMeta {
  readonly colExcel: number;
  readonly itemCriterioId: ItemCriterioId;
  readonly codigo: string;
}

export interface FilaPlantillaMeta {
  readonly filaExcel: number;
  readonly matriculaId: MatriculaId;
  readonly ordenLista: number;
  readonly codigo: string | null;
  readonly nombreCompleto: string;
}

export interface PayloadFirmaPlantilla {
  readonly formato_version: string;
  readonly institucion_id: InstitucionId;
  readonly aula_id: AulaId;
  readonly evaluacion_aula_id: EvaluacionAulaId;
  readonly instrumento_id: InstrumentoId;
  readonly version_estructura: number;
  readonly tipo_motor: TipoMotor;
  readonly permite_parcial: boolean;
  readonly columnas_json: ReadonlyArray<ColumnaPlantillaMeta>;
  readonly filas_json: ReadonlyArray<FilaPlantillaMeta>;
}

export interface MetadatosPlantilla extends PayloadFirmaPlantilla {
  readonly generado_en: string;
  readonly generado_por: string;
  readonly firma_sha256: string;
}
