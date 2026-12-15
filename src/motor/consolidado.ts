import type {
  AreaId,
  AulaId,
  GradoId,
  InstrumentoId,
  NivelId,
  PeriodoId,
  ResultadoMapaCalor,
} from '../dominio';

export interface FiltroConsolidado {
  readonly periodoId?: PeriodoId;
  readonly nivelId?: NivelId;
  readonly areaId?: AreaId;
  readonly gradoId?: GradoId;
  readonly instrumentoId?: InstrumentoId;
  readonly aulaId?: AulaId;
}

export interface RegistroEvaluacionConsolidado {
  readonly periodoId: PeriodoId;
  readonly nivelId: NivelId;
  readonly areaId: AreaId;
  readonly gradoId: GradoId;
  readonly instrumentoId: InstrumentoId;
  readonly aulaId: AulaId;
  readonly etiquetaAula: string;
  readonly resultado: ResultadoMapaCalor;
}

/**
 * Filtra evaluaciones consolidadas del rol ADMIN por periodo, nivel, área, grado, instrumento o aula (RF-11.4).
 */
export function consolidarEvaluaciones(
  filtro: FiltroConsolidado,
  registros: ReadonlyArray<RegistroEvaluacionConsolidado>,
): ReadonlyArray<RegistroEvaluacionConsolidado> {
  return registros.filter((reg) => {
    if (filtro.periodoId !== undefined && reg.periodoId !== filtro.periodoId) return false;
    if (filtro.nivelId !== undefined && reg.nivelId !== filtro.nivelId) return false;
    if (filtro.areaId !== undefined && reg.areaId !== filtro.areaId) return false;
    if (filtro.gradoId !== undefined && reg.gradoId !== filtro.gradoId) return false;
    if (filtro.instrumentoId !== undefined && reg.instrumentoId !== filtro.instrumentoId) {
      return false;
    }
    if (filtro.aulaId !== undefined && reg.aulaId !== filtro.aulaId) return false;
    return true;
  });
}
