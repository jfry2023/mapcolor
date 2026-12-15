import {
  err,
  ok,
  type AreaId,
  type AulaId,
  type GradoId,
  type InstitucionId,
  type InstrumentoId,
  type NivelId,
  type PeriodoId,
  type Result,
} from '../../dominio';

export interface FiltroReporteAdmin {
  readonly institucionId: InstitucionId;
  readonly periodoId?: PeriodoId;
  readonly nivelId?: NivelId;
  readonly areaId?: AreaId;
  readonly gradoId?: GradoId;
  readonly instrumentoId?: InstrumentoId;
}

export interface ResumenEvaluacionRemota {
  readonly evaluacionAulaId: string;
  readonly aulaId: AulaId;
  readonly etiquetaAula: string;
  readonly instrumentoId: InstrumentoId;
}

export interface ErrorApiReportesAdmin {
  readonly codigo: 'SOLO_ADMIN' | 'ERROR_API_REPORTES';
  readonly mensaje: string;
}

/**
 * Interfaz tipada para RPCs exclusivas del rol ADMIN (RF-11.3..11.5, RF-11.7).
 */
export interface ApiReportesAdmin {
  obtenerComparativoSecciones(
    gradoId: GradoId,
    instrumentoId: InstrumentoId,
  ): Promise<Result<ReadonlyArray<ResumenEvaluacionRemota>, ErrorApiReportesAdmin>>;
  obtenerConsolidado(
    filtro: FiltroReporteAdmin,
  ): Promise<Result<ReadonlyArray<ResumenEvaluacionRemota>, ErrorApiReportesAdmin>>;
}

export interface ClienteRpcReportesAdmin {
  rpc(
    fn: string,
    params?: Record<string, unknown>,
  ): Promise<{
    readonly data: ReadonlyArray<Record<string, unknown>> | null;
    readonly error: { readonly message: string } | null;
  }>;
}

function aResumenRemoto(r: Record<string, unknown>): ResumenEvaluacionRemota {
  return {
    evaluacionAulaId: String(r.evaluacion_aula_id ?? r.id ?? ''),
    aulaId: String(r.aula_id ?? '') as AulaId,
    etiquetaAula: String(r.etiqueta_aula ?? r.seccion ?? ''),
    instrumentoId: String(r.instrumento_id ?? '') as InstrumentoId,
  };
}

/** Implementación concreta de ApiReportesAdmin sobre RPCs exclusivas de ADMIN (B1). */
export function crearApiReportesAdminSupabase(
  cliente: ClienteRpcReportesAdmin,
): ApiReportesAdmin {
  return {
    async obtenerComparativoSecciones(gradoId, instrumentoId) {
      const { data, error } = await cliente.rpc('obtener_comparativo_secciones', {
        p_grado_id: gradoId,
        p_instrumento_id: instrumentoId,
      });
      if (error !== null) {
        const soloAdmin = /admin/i.test(error.message);
        return err({
          codigo: soloAdmin ? 'SOLO_ADMIN' : 'ERROR_API_REPORTES',
          mensaje: error.message,
        });
      }
      return ok((data ?? []).map(aResumenRemoto));
    },

    async obtenerConsolidado(filtro) {
      const { data, error } = await cliente.rpc('obtener_consolidado_evaluaciones', {
        p_periodo_id: filtro.periodoId ?? null,
        p_nivel_id: filtro.nivelId ?? null,
        p_area_id: filtro.areaId ?? null,
        p_grado_id: filtro.gradoId ?? null,
        p_instrumento_id: filtro.instrumentoId ?? null,
      });
      if (error !== null) {
        const soloAdmin = /admin/i.test(error.message);
        return err({
          codigo: soloAdmin ? 'SOLO_ADMIN' : 'ERROR_API_REPORTES',
          mensaje: error.message,
        });
      }
      return ok((data ?? []).map(aResumenRemoto));
    },
  };
}
