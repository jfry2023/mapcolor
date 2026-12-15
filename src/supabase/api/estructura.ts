import {
  err,
  ok,
  type AreaCurricular,
  type AreaId,
  type Aula,
  type AulaId,
  type Grado,
  type GradoId,
  type InstitucionId,
  type Matricula,
  type MatriculaId,
  type NivelEducativo,
  type NivelId,
  type Periodo,
  type PeriodoId,
  type Result,
} from '../../dominio';

export interface ErrorApiEstructura {
  readonly codigo: 'AULA_DUPLICADA' | 'ERROR_API_ESTRUCTURA';
  readonly mensaje: string;
}

export interface ApiEstructura {
  listarPeriodos(institucionId: InstitucionId): Promise<Result<ReadonlyArray<Periodo>, ErrorApiEstructura>>;
  crearPeriodo(institucionId: InstitucionId, nombre: string): Promise<Result<Periodo, ErrorApiEstructura>>;
  archivarPeriodo(periodoId: PeriodoId): Promise<Result<void, ErrorApiEstructura>>;

  listarNiveles(institucionId: InstitucionId): Promise<Result<ReadonlyArray<NivelEducativo>, ErrorApiEstructura>>;
  crearNivel(institucionId: InstitucionId, nombre: string, orden: number): Promise<Result<NivelEducativo, ErrorApiEstructura>>;

  listarGrados(institucionId: InstitucionId): Promise<Result<ReadonlyArray<Grado>, ErrorApiEstructura>>;
  crearGrado(institucionId: InstitucionId, nivelId: NivelId, nombre: string, orden: number): Promise<Result<Grado, ErrorApiEstructura>>;

  listarAreas(institucionId: InstitucionId): Promise<Result<ReadonlyArray<AreaCurricular>, ErrorApiEstructura>>;
  crearArea(institucionId: InstitucionId, nombre: string): Promise<Result<AreaCurricular, ErrorApiEstructura>>;
  archivarArea(areaId: AreaId): Promise<Result<void, ErrorApiEstructura>>;

  crearAula(
    institucionId: InstitucionId,
    periodoId: PeriodoId,
    gradoId: GradoId,
    seccion: string,
  ): Promise<Result<Aula, ErrorApiEstructura>>;
  retirarMatricula(matriculaId: MatriculaId, fechaRetiro: string): Promise<Result<Matricula, ErrorApiEstructura>>;
  listarAulas(institucionId: InstitucionId, periodoId: PeriodoId): Promise<Result<ReadonlyArray<Aula>, ErrorApiEstructura>>;
  obtenerAula(aulaId: AulaId): Promise<Result<Aula | null, ErrorApiEstructura>>;
}

interface RespuestaTabla<T> {
  readonly data: T | null;
  readonly error: { readonly message: string; readonly code?: string } | null;
}

export interface ConstructorConsultaSupabase {
  select(cols?: string): ConstructorConsultaSupabase & PromiseLike<RespuestaTabla<ReadonlyArray<Record<string, unknown>>>>;
  insert(fila: Record<string, unknown>): ConstructorConsultaSupabase;
  update(fila: Record<string, unknown>): ConstructorConsultaSupabase;
  delete(): ConstructorConsultaSupabase;
  eq(col: string, valor: unknown): ConstructorConsultaSupabase & PromiseLike<RespuestaTabla<ReadonlyArray<Record<string, unknown>>>>;
  single(): Promise<RespuestaTabla<Record<string, unknown>>>;
  maybeSingle(): Promise<RespuestaTabla<Record<string, unknown>>>;
}

export interface ClienteTablasSupabase {
  from(tabla: string): ConstructorConsultaSupabase;
}

function mapearError(error: { readonly message: string; readonly code?: string }): ErrorApiEstructura {
  return {
    codigo: error.code === '23505' ? 'AULA_DUPLICADA' : 'ERROR_API_ESTRUCTURA',
    mensaje: error.message,
  };
}

function aPeriodo(r: Record<string, unknown>): Periodo {
  return {
    id: String(r.id) as PeriodoId,
    institucionId: String(r.institucion_id) as InstitucionId,
    nombre: String(r.nombre),
    archivado: Boolean(r.archivado),
  };
}

function aNivel(r: Record<string, unknown>): NivelEducativo {
  return {
    id: String(r.id) as NivelId,
    institucionId: String(r.institucion_id) as InstitucionId,
    nombre: String(r.nombre),
    orden: Number(r.orden ?? 1),
    archivado: Boolean(r.archivado),
  };
}

function aGrado(r: Record<string, unknown>): Grado {
  return {
    id: String(r.id) as GradoId,
    institucionId: String(r.institucion_id) as InstitucionId,
    nivelId: String(r.nivel_id) as NivelId,
    nombre: String(r.nombre),
    orden: Number(r.orden ?? 1),
    archivado: Boolean(r.archivado),
  };
}

function aArea(r: Record<string, unknown>): AreaCurricular {
  return {
    id: String(r.id) as AreaId,
    institucionId: String(r.institucion_id) as InstitucionId,
    nombre: String(r.nombre),
    archivado: Boolean(r.archivado),
  };
}

function aAula(r: Record<string, unknown>): Aula {
  return {
    id: String(r.id) as AulaId,
    institucionId: String(r.institucion_id) as InstitucionId,
    periodoId: String(r.periodo_id) as PeriodoId,
    gradoId: String(r.grado_id) as GradoId,
    seccion: String(r.seccion),
    archivado: Boolean(r.archivado),
  };
}

function aMatricula(r: Record<string, unknown>): Matricula {
  return {
    id: String(r.id) as MatriculaId,
    institucionId: String(r.institucion_id) as InstitucionId,
    aulaId: String(r.aula_id) as AulaId,
    estudianteId: String(r.estudiante_id) as Matricula['estudianteId'],
    ordenLista: Number(r.orden_lista ?? 1),
    estado: (r.estado === 'RETIRADO' ? 'RETIRADO' : 'ACTIVO'),
    fechaRetiro: r.fecha_retiro === null || r.fecha_retiro === undefined ? null : String(r.fecha_retiro),
  };
}

/** Implementación concreta de ApiEstructura sobre Supabase PostgreSQL (B1). */
export function crearApiEstructuraSupabase(cliente: ClienteTablasSupabase): ApiEstructura {
  return {
    async listarPeriodos(institucionId) {
      const { data, error } = await cliente.from('periodos').select('*').eq('institucion_id', institucionId);
      if (error !== null) return err(mapearError(error));
      return ok((data ?? []).map(aPeriodo));
    },
    async crearPeriodo(institucionId, nombre) {
      const { data, error } = await cliente.from('periodos').insert({ institucion_id: institucionId, nombre }).select('*').single();
      if (error !== null || data === null) return err(mapearError(error ?? { message: 'Sin respuesta' }));
      return ok(aPeriodo(data));
    },
    async archivarPeriodo(periodoId) {
      const { error } = await cliente.from('periodos').update({ archivado: true }).eq('id', periodoId);
      if (error !== null) return err(mapearError(error));
      return ok(undefined);
    },
    async listarNiveles(institucionId) {
      const { data, error } = await cliente.from('niveles').select('*').eq('institucion_id', institucionId);
      if (error !== null) return err(mapearError(error));
      return ok((data ?? []).map(aNivel));
    },
    async crearNivel(institucionId, nombre, orden) {
      const { data, error } = await cliente.from('niveles').insert({ institucion_id: institucionId, nombre, orden }).select('*').single();
      if (error !== null || data === null) return err(mapearError(error ?? { message: 'Sin respuesta' }));
      return ok(aNivel(data));
    },
    async listarGrados(institucionId) {
      const { data, error } = await cliente.from('grados').select('*').eq('institucion_id', institucionId);
      if (error !== null) return err(mapearError(error));
      return ok((data ?? []).map(aGrado));
    },
    async crearGrado(institucionId, nivelId, nombre, orden) {
      const { data, error } = await cliente.from('grados').insert({ institucion_id: institucionId, nivel_id: nivelId, nombre, orden }).select('*').single();
      if (error !== null || data === null) return err(mapearError(error ?? { message: 'Sin respuesta' }));
      return ok(aGrado(data));
    },
    async listarAreas(institucionId) {
      const { data, error } = await cliente.from('areas').select('*').eq('institucion_id', institucionId);
      if (error !== null) return err(mapearError(error));
      return ok((data ?? []).map(aArea));
    },
    async crearArea(institucionId, nombre) {
      const { data, error } = await cliente.from('areas').insert({ institucion_id: institucionId, nombre }).select('*').single();
      if (error !== null || data === null) return err(mapearError(error ?? { message: 'Sin respuesta' }));
      return ok(aArea(data));
    },
    async archivarArea(areaId) {
      const { error } = await cliente.from('areas').update({ archivado: true }).eq('id', areaId);
      if (error !== null) return err(mapearError(error));
      return ok(undefined);
    },
    async crearAula(institucionId, periodoId, gradoId, seccion) {
      const { data, error } = await cliente
        .from('aulas')
        .insert({ institucion_id: institucionId, periodo_id: periodoId, grado_id: gradoId, seccion })
        .select('*')
        .single();
      if (error !== null || data === null) return err(mapearError(error ?? { message: 'Sin respuesta' }));
      return ok(aAula(data));
    },
    async retirarMatricula(matriculaId, fechaRetiro) {
      const { data, error } = await cliente
        .from('matriculas')
        .update({ estado: 'RETIRADO', fecha_retiro: fechaRetiro })
        .eq('id', matriculaId)
        .select('*')
        .single();
      if (error !== null || data === null) return err(mapearError(error ?? { message: 'Sin respuesta' }));
      return ok(aMatricula(data));
    },
    async listarAulas(institucionId, periodoId) {
      const { data, error } = await cliente
        .from('aulas')
        .select('*')
        .eq('institucion_id', institucionId)
        .eq('periodo_id', periodoId);
      if (error !== null) return err(mapearError(error));
      return ok((data ?? []).map(aAula));
    },
    async obtenerAula(aulaId) {
      const { data, error } = await cliente.from('aulas').select('*').eq('id', aulaId).maybeSingle();
      if (error !== null) return err(mapearError(error));
      return ok(data === null ? null : aAula(data));
    },
  };
}
