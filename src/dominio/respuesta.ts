import type {
  EvaluacionAulaId,
  ItemCriterioId,
  MatriculaId,
  MutacionId,
  UsuarioId,
  ValorRubricaId,
} from './ids';
import type { ValorItem } from './instrumento';

export const MOTIVOS_RECHAZO_MUTACION = [
  'SIN_ASIGNACION',
  'INSTRUMENTO_CERRADO',
  'ESTUDIANTE_INVALIDO',
  'VALOR_INVALIDO',
] as const;

export type MotivoRechazoMutacion = (typeof MOTIVOS_RECHAZO_MUTACION)[number];

export type EstadoResultadoMutacion =
  | 'APLICADA'
  | 'DUPLICADA'
  | 'DESCARTADA_LWW'
  | 'RELOJ_ADELANTADO'
  | 'RECHAZADA';

export type ValorCelda =
  | { readonly tipo: 'ITEM'; readonly valor: ValorItem }
  | { readonly tipo: 'RUBRICA'; readonly valorRubricaId: ValorRubricaId }
  | { readonly tipo: 'VACIA' };

export interface CeldaRespuesta {
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly matriculaId: MatriculaId;
  readonly itemCriterioId: ItemCriterioId;
  readonly valor: ValorCelda;
  readonly clientMutationId: MutacionId;
  readonly clientUpdatedAt: string;
  readonly pendienteSync: boolean;
}

export interface MutacionRespuesta {
  readonly clientMutationId: MutacionId;
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly matriculaId: MatriculaId;
  readonly itemCriterioId: ItemCriterioId;
  readonly valor: ValorCelda;
  readonly clientUpdatedAt: string;
  readonly dispositivoId: string;
  readonly usuarioId: UsuarioId;
}

export interface ResultadoAplicacionMutacion {
  readonly clientMutationId: MutacionId;
  readonly estado: EstadoResultadoMutacion;
  readonly motivo?: MotivoRechazoMutacion;
}
