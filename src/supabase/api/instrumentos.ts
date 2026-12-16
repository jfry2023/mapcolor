import {
  err,
  ok,
  type AreaId,
  type EstadoInstrumento,
  type InstitucionId,
  type InstrumentoId,
  type InstrumentoResumen,
  type NivelId,
  type PeriodoId,
  type Result,
  type TipoMotor,
} from '../../dominio';
import type { ClienteTablasSupabase } from './estructura';

export interface ErrorApiInstrumentos {
  readonly codigo: 'ESTRUCTURA_BLOQUEADA' | 'MOTIVO_REQUERIDO' | 'ERROR_API_INSTRUMENTOS';
  readonly mensaje: string;
}

export interface ApiInstrumentos {
  listarInstrumentos(
    institucionId: InstitucionId,
  ): Promise<Result<ReadonlyArray<InstrumentoResumen>, ErrorApiInstrumentos>>;
  publicarInstrumento(instrumentoId: InstrumentoId): Promise<Result<void, ErrorApiInstrumentos>>;
  cerrarInstrumento(instrumentoId: InstrumentoId): Promise<Result<void, ErrorApiInstrumentos>>;
  reabrirInstrumento(
    instrumentoId: InstrumentoId,
    motivo: string,
  ): Promise<Result<void, ErrorApiInstrumentos>>;
  duplicarInstrumentoComoVersion(
    instrumentoId: InstrumentoId,
  ): Promise<Result<InstrumentoResumen, ErrorApiInstrumentos>>;
}

export interface ClienteInstrumentosSupabase extends ClienteTablasSupabase {
  rpc(
    fn: string,
    params?: Record<string, unknown>,
  ): Promise<{ readonly data: unknown; readonly error: { readonly message: string } | null }>;
}

function aInstrumentoResumen(r: Record<string, unknown>): InstrumentoResumen {
  return {
    id: String(r.id) as InstrumentoId,
    institucionId: String(r.institucion_id) as InstitucionId,
    periodoId: String(r.periodo_id) as PeriodoId,
    nivelId: String(r.nivel_id) as NivelId,
    areaId: String(r.area_id) as AreaId,
    gradosIds: [],
    nombre: String(r.nombre),
    tipoMotor: (r.tipo_motor === 'RUBRICA_CRITERIOS' ? 'RUBRICA_CRITERIOS' : 'ITEMS') as TipoMotor,
    permiteParcial: Boolean(r.permite_parcial),
    pesoParcialCent: Math.round(Number(r.peso_parcial ?? 0) * 100),
    umbralCriticoCent: Math.round(Number(r.umbral_critico ?? 50) * 100),
    estado: (r.estado === 'PUBLICADO' || r.estado === 'CERRADO' ? r.estado : 'BORRADOR') as EstadoInstrumento,
    versionEstructura: Number(r.version_estructura ?? 1),
    instrumentoOrigenId:
      r.instrumento_origen_id === null || r.instrumento_origen_id === undefined
        ? null
        : (String(r.instrumento_origen_id) as InstrumentoId),
  };
}

/** Implementación concreta de ApiInstrumentos sobre Supabase PostgreSQL + RPCs (B1). */
export function crearApiInstrumentosSupabase(
  cliente: ClienteInstrumentosSupabase,
): ApiInstrumentos {
  return {
    async listarInstrumentos(institucionId) {
      const { data, error } = await cliente
        .from('instrumentos')
        .select('*')
        .eq('institucion_id', institucionId);
      if (error !== null) return err({ codigo: 'ERROR_API_INSTRUMENTOS', mensaje: error.message });
      return ok((data ?? []).map(aInstrumentoResumen));
    },

    async publicarInstrumento(instrumentoId) {
      const { error } = await cliente.rpc('publicar_instrumento', {
        p_instrumento_id: instrumentoId,
      });
      if (error !== null) return err({ codigo: 'ERROR_API_INSTRUMENTOS', mensaje: error.message });
      return ok(undefined);
    },

    async cerrarInstrumento(instrumentoId) {
      const { error } = await cliente.rpc('cerrar_instrumento', {
        p_instrumento_id: instrumentoId,
      });
      if (error !== null) return err({ codigo: 'ERROR_API_INSTRUMENTOS', mensaje: error.message });
      return ok(undefined);
    },

    async reabrirInstrumento(instrumentoId, motivo) {
      if (motivo.trim().length === 0) {
        return err({ codigo: 'MOTIVO_REQUERIDO', mensaje: 'Debe ingresar un motivo para reabrir.' });
      }
      const { error } = await cliente.rpc('reabrir_instrumento', {
        p_instrumento_id: instrumentoId,
        p_motivo: motivo.trim(),
      });
      if (error !== null) return err({ codigo: 'ERROR_API_INSTRUMENTOS', mensaje: error.message });
      return ok(undefined);
    },

    async duplicarInstrumentoComoVersion(instrumentoId) {
      const { data, error } = await cliente.rpc('duplicar_instrumento', {
        p_instrumento_id: instrumentoId,
      });
      if (error !== null || data === null) {
        return err({
          codigo: 'ERROR_API_INSTRUMENTOS',
          mensaje: error?.message ?? 'No se pudo duplicar el instrumento.',
        });
      }
      if (typeof data === 'string') {
        const consulta = await cliente.from('instrumentos').select('*').eq('id', data).single();
        if (consulta.error !== null || consulta.data === null) {
          return err({
            codigo: 'ERROR_API_INSTRUMENTOS',
            mensaje: consulta.error?.message ?? 'No se pudo leer el instrumento duplicado.',
          });
        }
        return ok(aInstrumentoResumen(consulta.data));
      }
      return ok(aInstrumentoResumen(data as Record<string, unknown>));
    },
  };
}
