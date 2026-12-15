import type { NivelLogro } from './escala';
import type {
  AgrupadorId,
  AulaId,
  ItemCriterioId,
  MatriculaId,
  NivelLogroId,
  ValorRubricaId,
} from './ids';
import type { ValorItem } from './instrumento';

export type EstadoEvaluacionEstudiante = 'COMPLETO' | 'INCOMPLETO' | 'SIN_EVALUAR' | 'RETIRADO';

export interface ResumenAgrupadorEstudiante {
  readonly agrupadorId: AgrupadorId | null;
  readonly valorCent: number | null;
  readonly logroNormalizadoCent: number | null;
  readonly registradas: number;
  readonly total: number;
  readonly provisional: boolean;
}

export interface ResultadoEstudianteItems {
  readonly tipoMotor: 'ITEMS';
  readonly matriculaId: MatriculaId;
  readonly estado: EstadoEvaluacionEstudiante;
  readonly conteosPorValor: Readonly<Record<ValorItem, number>>;
  readonly puntajeCent: number | null;
  readonly porcentajeCent: number | null;
  readonly registradas: number;
  readonly total: number;
  readonly nivel: NivelLogro | null;
  readonly porAgrupador: ReadonlyArray<ResumenAgrupadorEstudiante>;
}

export interface ResultadoEstudianteRubrica {
  readonly tipoMotor: 'RUBRICA_CRITERIOS';
  readonly matriculaId: MatriculaId;
  readonly estado: EstadoEvaluacionEstudiante;
  readonly conteosPorLetra: Readonly<Record<ValorRubricaId, number>>;
  readonly promedioCent: number | null;
  readonly logroNormalizadoCent: number | null;
  readonly registradas: number;
  readonly total: number;
  readonly nivel: NivelLogro | null;
  readonly porAgrupador: ReadonlyArray<ResumenAgrupadorEstudiante>;
}

export type ResultadoEstudiante = ResultadoEstudianteItems | ResultadoEstudianteRubrica;

export interface EstadisticaItem {
  readonly itemCriterioId: ItemCriterioId;
  readonly codigo: string;
  readonly agrupadorId: AgrupadorId | null;
  readonly registradas: number;
  readonly vacias: number;
  readonly logroNormalizadoCent: number | null;
  readonly promedioLiteralCent: number | null;
  readonly critico: boolean;
}

export interface DistribucionNivelAula {
  readonly nivelId: NivelLogroId;
  readonly nombre: string;
  readonly abreviatura: string;
  readonly color: string;
  readonly cantidad: number;
  readonly porcentajeCent: number | null;
}

export interface ResumenAula {
  readonly totalActivos: number;
  readonly completos: number;
  readonly incompletos: number;
  readonly sinEvaluar: number;
  readonly retirados: number;
  readonly sinDatos: boolean;
  readonly distribucionNiveles: ReadonlyArray<DistribucionNivelAula>;
  readonly itemsCriticosIds: ReadonlyArray<ItemCriterioId>;
}

export interface ResultadoMapaCalor {
  readonly porEstudiante: ReadonlyArray<ResultadoEstudiante>;
  readonly porItem: ReadonlyArray<EstadisticaItem>;
  readonly resumenAula: ResumenAula;
}

export interface ResumenSeccionComparada {
  readonly aulaId: AulaId;
  readonly etiqueta: string;
  readonly resultado: ResultadoMapaCalor;
}
