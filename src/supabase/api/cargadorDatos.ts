import {
  claveCelda,
  crearMutacionId,
  type Agrupador,
  type AgrupadorId,
  type AreaId,
  type AulaId,
  type CeldaRespuesta,
  type ClaveCelda,
  type ConfiguracionInstrumento,
  type CriterioRubrica,
  type EscalaId,
  type EscalaLogro,
  type EstadoInstrumento,
  type EvaluacionAulaId,
  type GradoId,
  type InstitucionId,
  type InstrumentoId,
  type InstrumentoResumen,
  type ItemCriterioId,
  type ItemPregunta,
  type MatriculaId,
  type NivelId,
  type NivelLogro,
  type NivelLogroId,
  type PeriodoId,
  type TipoMotor,
  type ValorCelda,
  type ValorItem,
  type ValorItemConfig,
  type ValorRubrica,
  type ValorRubricaId,
} from '../../dominio';

export interface QueryRawLectura {
  select: (
    cols: string,
  ) => QueryRawLectura &
    PromiseLike<{
      readonly data: ReadonlyArray<Record<string, unknown>> | null;
      readonly error: { readonly message: string } | null;
    }>;
  eq: (
    col: string,
    val: unknown,
  ) => QueryRawLectura &
    PromiseLike<{
      readonly data: ReadonlyArray<Record<string, unknown>> | null;
      readonly error: { readonly message: string } | null;
    }>;
  gt?: (
    col: string,
    val: unknown,
  ) => QueryRawLectura &
    PromiseLike<{
      readonly data: ReadonlyArray<Record<string, unknown>> | null;
      readonly error: { readonly message: string } | null;
    }>;
}

export interface ClienteLecturaRaw {
  from: (tabla: string) => QueryRawLectura;
}

export interface EstudianteEvaluacionDto {
  readonly matriculaId: MatriculaId;
  readonly aulaId: AulaId;
  readonly ordenLista: number;
  readonly codigo: string | null;
  readonly nombreCompleto: string;
  readonly retirado: boolean;
}

export interface EvaluacionAulaDto {
  readonly id: EvaluacionAulaId;
  readonly institucionId: InstitucionId;
  readonly instrumentoId: InstrumentoId;
  readonly aulaId: AulaId;
}

export interface PaqueteInstrumentosInstitucion {
  readonly resumenes: ReadonlyArray<InstrumentoResumen>;
  readonly configuracionesPorId: ReadonlyMap<InstrumentoId, ConfiguracionInstrumento>;
  readonly escalasPorInstrumentoId: ReadonlyMap<InstrumentoId, EscalaLogro>;
  readonly plantillasEscala: ReadonlyArray<EscalaLogro>;
}

const MUTACION_REMOTA_RESPALDO = '00000000-0000-4000-8000-000000000000';

/** Valores iniciales configurables por defecto para nuevos instrumentos Motor A (RF-3.9). */
export const VALORES_ITEM_INICIALES_MOTOR_A: ReadonlyArray<ValorItemConfig> = [
  { valor: 'CORRECTA', etiqueta: 'Adecuadas', simbolo: '√', aliasCaptura: 'C', color: '#16A34A' },
  { valor: 'PARCIAL', etiqueta: 'Parciales', simbolo: '●', aliasCaptura: 'P', color: '#EAB308' },
  { valor: 'INCORRECTA', etiqueta: 'Inadecuadas', simbolo: 'x', aliasCaptura: 'X', color: '#DC2626' },
  { valor: 'OMITIDA', etiqueta: 'Omitidas', simbolo: '−', aliasCaptura: 'O', color: '#94A3B8' },
];

function centDeNumeric(val: unknown, defecto = 0): number {
  const num = Number(val ?? defecto);
  return Number.isFinite(num) ? Math.round(num * 100) : Math.round(defecto * 100);
}

function mapearNivelLogro(r: Record<string, unknown>, escalaId: EscalaId): NivelLogro {
  return {
    id: String(r.id) as NivelLogroId,
    escalaId,
    orden: Number(r.orden ?? 1),
    nombre: String(r.nombre ?? ''),
    abreviatura: String(r.abreviatura ?? ''),
    color: String(r.color ?? '#94A3B8'),
    limiteInferiorCent: centDeNumeric(r.limite_inferior, 0),
    limiteSuperiorCent: centDeNumeric(r.limite_superior, 100),
  };
}

/**
 * Carga en lote todos los instrumentos, grados asociados, agrupadores, preguntas/criterios,
 * valores Motor A/B, escalas de logro y las 4 plantillas editables MINEDU de la institución.
 */
export async function cargarPaqueteInstrumentosInstitucion(
  cliente: ClienteLecturaRaw,
  institucionId: InstitucionId,
): Promise<PaqueteInstrumentosInstitucion> {
  const [rIns, rInsGra, rAgr, rItems, rValItem, rValRub, rEsc, rNiv] = await Promise.all([
    cliente.from('instrumentos').select('*').eq('institucion_id', institucionId),
    cliente.from('instrumentos_grados').select('*').eq('institucion_id', institucionId),
    cliente.from('agrupadores').select('*').eq('institucion_id', institucionId),
    cliente.from('items_criterios').select('*').eq('institucion_id', institucionId),
    cliente.from('valores_item').select('*').eq('institucion_id', institucionId),
    cliente.from('valores_rubrica').select('*').eq('institucion_id', institucionId),
    cliente.from('escalas_logro').select('*').eq('institucion_id', institucionId),
    cliente.from('niveles_logro').select('*').eq('institucion_id', institucionId),
  ]);

  const gradosPorIns = new Map<string, GradoId[]>();
  for (const fg of rInsGra.data ?? []) {
    const k = String(fg.instrumento_id);
    const arr = gradosPorIns.get(k) ?? [];
    arr.push(String(fg.grado_id) as GradoId);
    gradosPorIns.set(k, arr);
  }

  const agrPorIns = new Map<string, Agrupador[]>();
  for (const fa of rAgr.data ?? []) {
    const k = String(fa.instrumento_id);
    const arr = agrPorIns.get(k) ?? [];
    arr.push({
      id: String(fa.id) as AgrupadorId,
      tipo: String(fa.tipo ?? 'COMPETENCIA'),
      nombre: String(fa.nombre ?? ''),
      orden: Number(fa.orden ?? 1),
    });
    agrPorIns.set(k, arr);
  }

  const itemsRawPorIns = new Map<string, Record<string, unknown>[]>();
  for (const fi of rItems.data ?? []) {
    const k = String(fi.instrumento_id);
    const arr = itemsRawPorIns.get(k) ?? [];
    arr.push(fi);
    itemsRawPorIns.set(k, arr);
  }

  const valItemPorIns = new Map<string, ValorItemConfig[]>();
  for (const fv of rValItem.data ?? []) {
    const k = String(fv.instrumento_id);
    const arr = valItemPorIns.get(k) ?? [];
    arr.push({
      valor: String(fv.valor) as ValorItem,
      etiqueta: String(fv.etiqueta ?? ''),
      simbolo: String(fv.simbolo ?? ''),
      aliasCaptura: String(fv.alias_captura ?? ''),
      color: String(fv.color ?? '#94A3B8'),
    });
    valItemPorIns.set(k, arr);
  }

  const valRubPorIns = new Map<string, ValorRubrica[]>();
  for (const fv of rValRub.data ?? []) {
    const k = String(fv.instrumento_id);
    const arr = valRubPorIns.get(k) ?? [];
    arr.push({
      id: String(fv.id) as ValorRubricaId,
      codigo: String(fv.codigo ?? ''),
      etiqueta: String(fv.etiqueta ?? ''),
      pesoCent: centDeNumeric(fv.peso, 1),
      color: String(fv.color ?? '#94A3B8'),
      orden: Number(fv.orden ?? 1),
    });
    valRubPorIns.set(k, arr);
  }

  const nivelesPorEscala = new Map<string, NivelLogro[]>();
  for (const fn of rNiv.data ?? []) {
    const escId = String(fn.escala_id) as EscalaId;
    const arr = nivelesPorEscala.get(escId) ?? [];
    arr.push(mapearNivelLogro(fn, escId));
    nivelesPorEscala.set(escId, arr);
  }

  const escalasPorInstrumentoId = new Map<InstrumentoId, EscalaLogro>();
  const plantillasEscala: EscalaLogro[] = [];

  for (const fe of rEsc.data ?? []) {
    const escId = String(fe.id) as EscalaId;
    const niveles = [...(nivelesPorEscala.get(escId) ?? [])].sort((a, b) => a.orden - b.orden);
    const insId =
      fe.instrumento_id === null || fe.instrumento_id === undefined
        ? null
        : (String(fe.instrumento_id) as InstrumentoId);

    const escala: EscalaLogro = {
      id: escId,
      institucionId,
      instrumentoId: insId,
      nombre: String(fe.nombre ?? ''),
      tipoMotor: (fe.tipo_motor === 'RUBRICA_CRITERIOS' ? 'RUBRICA_CRITERIOS' : 'ITEMS') as TipoMotor,
      esPlantilla: Boolean(fe.es_plantilla),
      invalida: Boolean(fe.invalida),
      niveles,
    };

    if (escala.esPlantilla) {
      plantillasEscala.push(escala);
    } else if (insId !== null) {
      escalasPorInstrumentoId.set(insId, escala);
    }
  }

  const resumenes: InstrumentoResumen[] = [];
  const configuracionesPorId = new Map<InstrumentoId, ConfiguracionInstrumento>();

  for (const ins of rIns.data ?? []) {
    const id = String(ins.id) as InstrumentoId;
    const tipoMotor: TipoMotor =
      ins.tipo_motor === 'RUBRICA_CRITERIOS' ? 'RUBRICA_CRITERIOS' : 'ITEMS';
    const permiteParcial = Boolean(ins.permite_parcial);
    const pesoParcialCent = centDeNumeric(ins.peso_parcial, 0);
    const umbralCriticoCent = centDeNumeric(ins.umbral_critico, 50);

    resumenes.push({
      id,
      institucionId,
      periodoId: String(ins.periodo_id) as PeriodoId,
      nivelId: String(ins.nivel_id) as NivelId,
      areaId: String(ins.area_id) as AreaId,
      gradosIds: gradosPorIns.get(id) ?? [],
      nombre: String(ins.nombre ?? ''),
      tipoMotor,
      permiteParcial,
      pesoParcialCent,
      umbralCriticoCent,
      estado: (
        ins.estado === 'PUBLICADO' || ins.estado === 'CERRADO' ? ins.estado : 'BORRADOR'
      ) as EstadoInstrumento,
      versionEstructura: Number(ins.version_estructura ?? 1),
      instrumentoOrigenId:
        ins.instrumento_origen_id === null || ins.instrumento_origen_id === undefined
          ? null
          : (String(ins.instrumento_origen_id) as InstrumentoId),
    });

    const agrupadores = [...(agrPorIns.get(id) ?? [])].sort((a, b) => a.orden - b.orden);
    const filasItems = [...(itemsRawPorIns.get(id) ?? [])].sort(
      (a, b) => Number(a.orden ?? 1) - Number(b.orden ?? 1),
    );
    const niveles = escalasPorInstrumentoId.get(id)?.niveles ?? [];

    if (tipoMotor === 'ITEMS') {
      const items: ItemPregunta[] = filasItems.map((fi) => ({
        id: String(fi.id) as ItemCriterioId,
        agrupadorId:
          fi.agrupador_id === null || fi.agrupador_id === undefined
            ? null
            : (String(fi.agrupador_id) as AgrupadorId),
        codigo: String(fi.codigo ?? ''),
        descripcion: String(fi.descripcion ?? ''),
        puntajeMaximoCent: centDeNumeric(fi.puntaje_maximo, 1),
        orden: Number(fi.orden ?? 1),
      }));
      const valoresExistentes = valItemPorIns.get(id) ?? [];
      const valores =
        valoresExistentes.length > 0 ? valoresExistentes : VALORES_ITEM_INICIALES_MOTOR_A;

      configuracionesPorId.set(id, {
        instrumentoId: id,
        tipoMotor: 'ITEMS',
        permiteParcial,
        pesoParcialCent,
        umbralCriticoCent,
        agrupadores,
        valores,
        items,
        niveles,
      });
    } else {
      const criterios: CriterioRubrica[] = filasItems.map((fi) => ({
        id: String(fi.id) as ItemCriterioId,
        agrupadorId:
          fi.agrupador_id === null || fi.agrupador_id === undefined
            ? null
            : (String(fi.agrupador_id) as AgrupadorId),
        codigo: String(fi.codigo ?? ''),
        descripcion: String(fi.descripcion ?? ''),
        orden: Number(fi.orden ?? 1),
      }));
      const valores = [...(valRubPorIns.get(id) ?? [])].sort((a, b) => a.orden - b.orden);

      configuracionesPorId.set(id, {
        instrumentoId: id,
        tipoMotor: 'RUBRICA_CRITERIOS',
        umbralCriticoCent,
        agrupadores,
        criterios,
        valores,
        niveles,
      });
    }
  }

  return {
    resumenes,
    configuracionesPorId,
    escalasPorInstrumentoId,
    plantillasEscala,
  };
}

/** Convierte una fila de `respuestas_estudiantes` de PostgreSQL en `CeldaRespuesta`. */
export function mapearFilaRespuestaRemota(fila: Record<string, unknown>): CeldaRespuesta {
  let valor: ValorCelda = { tipo: 'VACIA' };
  if (fila.valor_item !== null && fila.valor_item !== undefined && String(fila.valor_item) !== '') {
    valor = { tipo: 'ITEM', valor: String(fila.valor_item) as ValorItem };
  } else if (
    fila.valor_rubrica_id !== null &&
    fila.valor_rubrica_id !== undefined &&
    String(fila.valor_rubrica_id) !== ''
  ) {
    valor = { tipo: 'RUBRICA', valorRubricaId: String(fila.valor_rubrica_id) as ValorRubricaId };
  }

  const mutRes = crearMutacionId(String(fila.client_mutation_id ?? MUTACION_REMOTA_RESPALDO));
  const fallbackRes = crearMutacionId(MUTACION_REMOTA_RESPALDO);
  const clientMutationId = mutRes.ok
    ? mutRes.valor
    : (fallbackRes.ok ? fallbackRes.valor : (MUTACION_REMOTA_RESPALDO as CeldaRespuesta['clientMutationId']));

  return {
    evaluacionAulaId: String(fila.evaluacion_aula_id) as EvaluacionAulaId,
    matriculaId: String(fila.matricula_id) as MatriculaId,
    itemCriterioId: String(fila.item_criterio_id) as ItemCriterioId,
    valor,
    clientMutationId,
    clientUpdatedAt: String(fila.client_updated_at ?? new Date().toISOString()),
    pendienteSync: false,
  };
}

/** Construye un `Map<ClaveCelda, ValorCelda>` a partir de una lista de `CeldaRespuesta`. */
export function construirMapaCeldas(
  respuestas: ReadonlyArray<CeldaRespuesta>,
): Map<ClaveCelda, ValorCelda> {
  const mapa = new Map<ClaveCelda, ValorCelda>();
  for (const r of respuestas) {
    mapa.set(claveCelda(r.matriculaId, r.itemCriterioId), r.valor);
  }
  return mapa;
}

/**
 * Carga todas las evaluaciones de aula, matrículas (con datos de estudiante) y respuestas
 * visibles para el usuario autenticado en la institución activa (bajo RLS).
 */
export async function cargarEvaluacionesYRespuestasInstitucion(
  cliente: ClienteLecturaRaw,
  institucionId: InstitucionId,
): Promise<{
  readonly evaluaciones: ReadonlyArray<EvaluacionAulaDto>;
  readonly estudiantesPorAula: ReadonlyMap<AulaId, ReadonlyArray<EstudianteEvaluacionDto>>;
  readonly celdasPorEvaluacion: ReadonlyMap<EvaluacionAulaId, ReadonlyMap<ClaveCelda, ValorCelda>>;
  readonly respuestasPorEvaluacion: ReadonlyMap<EvaluacionAulaId, ReadonlyArray<CeldaRespuesta>>;
}> {
  const [rEv, rMat, rEst, rResp] = await Promise.all([
    cliente.from('evaluaciones_aula').select('*').eq('institucion_id', institucionId),
    cliente.from('matriculas').select('*').eq('institucion_id', institucionId),
    cliente.from('estudiantes').select('*').eq('institucion_id', institucionId),
    cliente.from('respuestas_estudiantes').select('*').eq('institucion_id', institucionId),
  ]);

  const evaluaciones: EvaluacionAulaDto[] = (rEv.data ?? []).map((ev) => ({
    id: String(ev.id) as EvaluacionAulaId,
    institucionId,
    instrumentoId: String(ev.instrumento_id) as InstrumentoId,
    aulaId: String(ev.aula_id) as AulaId,
  }));

  const estPorId = new Map((rEst.data ?? []).map((e) => [String(e.id), e]));
  const listaPorAula = new Map<AulaId, EstudianteEvaluacionDto[]>();

  for (const m of rMat.data ?? []) {
    const aulaId = String(m.aula_id) as AulaId;
    const est = estPorId.get(String(m.estudiante_id));
    const apellidos = String(est?.apellidos ?? '').trim();
    const nombres = String(est?.nombres ?? '').trim();
    const nombreCompleto =
      apellidos.length > 0 && nombres.length > 0
        ? `${apellidos}, ${nombres}`
        : `${apellidos}${nombres}`.trim() || String(m.id);

    const arr = listaPorAula.get(aulaId) ?? [];
    arr.push({
      matriculaId: String(m.id) as MatriculaId,
      aulaId,
      ordenLista: Number(m.orden_lista ?? 1),
      codigo: est?.codigo === null || est?.codigo === undefined ? null : String(est.codigo),
      nombreCompleto,
      retirado: m.estado === 'RETIRADO',
    });
    listaPorAula.set(aulaId, arr);
  }

  const estudiantesPorAula = new Map<AulaId, ReadonlyArray<EstudianteEvaluacionDto>>();
  for (const [aulaId, arr] of listaPorAula) {
    estudiantesPorAula.set(
      aulaId,
      [...arr].sort((a, b) => a.ordenLista - b.ordenLista),
    );
  }

  const respPorEval = new Map<EvaluacionAulaId, CeldaRespuesta[]>();
  for (const fr of rResp.data ?? []) {
    const celda = mapearFilaRespuestaRemota(fr);
    const arr = respPorEval.get(celda.evaluacionAulaId) ?? [];
    arr.push(celda);
    respPorEval.set(celda.evaluacionAulaId, arr);
  }

  const respuestasPorEvaluacion = new Map<EvaluacionAulaId, ReadonlyArray<CeldaRespuesta>>();
  const celdasPorEvaluacion = new Map<EvaluacionAulaId, ReadonlyMap<ClaveCelda, ValorCelda>>();
  for (const ev of evaluaciones) {
    const lista = respPorEval.get(ev.id) ?? [];
    respuestasPorEvaluacion.set(ev.id, lista);
    celdasPorEvaluacion.set(ev.id, construirMapaCeldas(lista));
  }

  return {
    evaluaciones,
    estudiantesPorAula,
    celdasPorEvaluacion,
    respuestasPorEvaluacion,
  };
}
