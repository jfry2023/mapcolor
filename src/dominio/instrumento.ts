import type { NivelLogro } from './escala';
import type {
  AgrupadorId,
  AreaId,
  GradoId,
  InstitucionId,
  InstrumentoId,
  ItemCriterioId,
  NivelId,
  PeriodoId,
  ValorRubricaId,
} from './ids';

export const TIPOS_MOTOR = ['ITEMS', 'RUBRICA_CRITERIOS'] as const;
export type TipoMotor = (typeof TIPOS_MOTOR)[number];

export const ESTADOS_INSTRUMENTO = ['BORRADOR', 'PUBLICADO', 'CERRADO'] as const;
export type EstadoInstrumento = (typeof ESTADOS_INSTRUMENTO)[number];

export const VALORES_ITEM = ['CORRECTA', 'PARCIAL', 'INCORRECTA', 'OMITIDA'] as const;
export type ValorItem = (typeof VALORES_ITEM)[number];

export interface Agrupador {
  readonly id: AgrupadorId;
  readonly tipo: string;
  readonly nombre: string;
  readonly orden: number;
}

export interface ItemPregunta {
  readonly id: ItemCriterioId;
  readonly agrupadorId: AgrupadorId | null;
  readonly codigo: string;
  readonly descripcion: string;
  readonly puntajeMaximoCent: number;
  readonly orden: number;
}

export interface CriterioRubrica {
  readonly id: ItemCriterioId;
  readonly agrupadorId: AgrupadorId | null;
  readonly codigo: string;
  readonly descripcion: string;
  readonly orden: number;
}

export interface ValorItemConfig {
  readonly valor: ValorItem;
  readonly etiqueta: string;
  readonly simbolo: string;
  readonly aliasCaptura: string;
  readonly color: string;
}

export interface ValorRubrica {
  readonly id: ValorRubricaId;
  readonly codigo: string;
  readonly etiqueta: string;
  readonly pesoCent: number;
  readonly color: string;
  readonly orden: number;
}

export interface InstrumentoResumen {
  readonly id: InstrumentoId;
  readonly institucionId: InstitucionId;
  readonly periodoId: PeriodoId;
  readonly nivelId: NivelId;
  readonly areaId: AreaId;
  readonly gradosIds: ReadonlyArray<GradoId>;
  readonly nombre: string;
  readonly tipoMotor: TipoMotor;
  readonly permiteParcial: boolean;
  readonly pesoParcialCent: number;
  readonly umbralCriticoCent: number;
  readonly estado: EstadoInstrumento;
  readonly versionEstructura: number;
  readonly instrumentoOrigenId: InstrumentoId | null;
}

export interface ConfiguracionInstrumentoItems {
  readonly instrumentoId: InstrumentoId;
  readonly tipoMotor: 'ITEMS';
  readonly permiteParcial: boolean;
  readonly pesoParcialCent: number;
  readonly umbralCriticoCent: number;
  readonly agrupadores: ReadonlyArray<Agrupador>;
  readonly valores: ReadonlyArray<ValorItemConfig>;
  readonly items: ReadonlyArray<ItemPregunta>;
  readonly niveles: ReadonlyArray<NivelLogro>;
}

export interface ConfiguracionInstrumentoRubrica {
  readonly instrumentoId: InstrumentoId;
  readonly tipoMotor: 'RUBRICA_CRITERIOS';
  readonly umbralCriticoCent: number;
  readonly agrupadores: ReadonlyArray<Agrupador>;
  readonly criterios: ReadonlyArray<CriterioRubrica>;
  readonly valores: ReadonlyArray<ValorRubrica>;
  readonly niveles: ReadonlyArray<NivelLogro>;
}

export type ConfiguracionInstrumento =
  | ConfiguracionInstrumentoItems
  | ConfiguracionInstrumentoRubrica;
