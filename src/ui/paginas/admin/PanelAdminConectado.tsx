import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  AreaCurricular,
  AreaId,
  AsignacionDocenteAula,
  Aula,
  AulaId,
  ClaveCelda,
  ConfiguracionInstrumento,
  EscalaLogro,
  EstadoMembresia,
  EvaluacionAulaId,
  Grado,
  GradoId,
  InstitucionId,
  InstrumentoId,
  InstrumentoResumen,
  MatriculaId,
  Membresia,
  NivelEducativo,
  NivelId,
  PerfilUsuario,
  Periodo,
  PeriodoId,
  RolUsuario,
  TipoMotor,
  UsuarioId,
  ValorCelda,
} from '../../../dominio';
import { exportarAulaExcel } from '../../../documentos/excel/exportarAulaExcel';
import {
  exportarGradoExcel,
  type SeccionDetalleExcel,
} from '../../../documentos/excel/exportarGradoExcel';
import { exportarComparativoPdf } from '../../../documentos/pdf/exportarComparativoPdf';
import { exportarAulaPdf } from '../../../documentos/pdf/exportarPdf';
import {
  calcularMapaCalor,
  compararGrupos,
  compararSecciones,
  type EntradaGrupoComparar,
  type EntradaSeccionComparar,
  type RegistroEvaluacionConsolidado,
} from '../../../motor';
import {
  VALORES_ITEM_INICIALES_MOTOR_A,
  cargarEvaluacionesYRespuestasInstitucion,
  cargarPaqueteInstrumentosInstitucion,
  type ClienteLecturaRaw,
  type EstudianteEvaluacionDto,
  type EvaluacionAulaDto,
} from '../../../supabase/api/cargadorDatos';
import type { ClienteSupabaseTipado } from '../../../supabase/cliente';
import { GraficoBarrasItems } from '../../componentes/Graficos/GraficoBarrasItems';
import { GraficoBarrasNiveles } from '../../componentes/Graficos/GraficoBarrasNiveles';
import {
  descargarArchivoNavegador,
  limpiarNombreArchivo,
} from '../../utilidades/descargaArchivos';
import { MapaCalorAulaPage } from '../docente/MapaCalorAulaPage';
import {
  AulasMatriculasPage,
  type MatriculaConEstudiante,
} from './AulasMatriculasPage';
import { CatalogosPage } from './CatalogosPage';
import { ComparativoPage } from './ComparativoPage';
import {
  ConfiguradorInstrumentoCompleto,
  type ClienteEscrituraInstrumentoRaw,
  type QueryEscrituraRaw,
} from './ConfiguradorInstrumentoCompleto';
import { ConsolidadosPage } from './ConsolidadosPage';
import { InstrumentosPage } from './InstrumentosPage';
import { UsuariosPage, type EntradaInvitacionUi } from './UsuariosPage';

export type RutaAdmin =
  | '/admin/catalogos'
  | '/admin/aulas'
  | '/admin/usuarios'
  | '/admin/instrumentos'
  | '/admin/comparativo'
  | '/admin/consolidados'
  | '/';

export interface PropsPanelAdminConectado {
  readonly ruta: string;
  readonly institucionId: InstitucionId;
  readonly institucionNombre: string;
  readonly clienteSupabase?: ClienteSupabaseTipado;
  readonly onNavegar: (ruta: RutaAdmin) => void;
}

interface ClienteAdminRaw extends ClienteLecturaRaw, ClienteEscrituraInstrumentoRaw {
  from: (tabla: string) => QueryEscrituraRaw;
  functions?: {
    invoke: (
      fn: string,
      opts: { readonly body: Record<string, unknown> },
    ) => Promise<{
      readonly data: Record<string, unknown> | null;
      readonly error: { readonly message: string } | null;
    }>;
  };
}

/**
 * Contenedor vivo del Panel Director (ADMIN) conectado a Supabase PostgreSQL y Edge Functions:
 * - Catálogos, Aulas y Matrículas
 * - Invitación real de usuarios (`invitar-usuario`) y asignaciones docente–aula
 * - Configurador completo y ciclo de vida de instrumentos (BORRADOR → PUBLICADO → CERRADO / REABRIR / DUPLICAR)
 * - Comparativo real entre secciones y grados con exportación Excel multi-pestaña y PDF comparativo
 * - Consolidados institucionales y vista de Mapa de Calor en modo estricto solo lectura (`RF-7.7`)
 */
export function PanelAdminConectado({
  ruta,
  institucionId,
  institucionNombre,
  clienteSupabase,
  onNavegar,
}: PropsPanelAdminConectado): JSX.Element {
  const [periodos, setPeriodos] = useState<ReadonlyArray<Periodo>>([]);
  const [niveles, setNiveles] = useState<ReadonlyArray<NivelEducativo>>([]);
  const [grados, setGrados] = useState<ReadonlyArray<Grado>>([]);
  const [areas, setAreas] = useState<ReadonlyArray<AreaCurricular>>([]);
  const [aulas, setAulas] = useState<ReadonlyArray<Aula>>([]);
  const [matriculas, setMatriculas] = useState<ReadonlyArray<MatriculaConEstudiante>>([]);
  const [docentes, setDocentes] = useState<ReadonlyArray<PerfilUsuario>>([]);
  const [membresiasInst, setMembresiasInst] = useState<ReadonlyArray<Membresia>>([]);
  const [asignaciones, setAsignaciones] = useState<ReadonlyArray<AsignacionDocenteAula>>([]);

  // Instrumentos y configuraciones completas
  const [instrumentos, setInstrumentos] = useState<ReadonlyArray<InstrumentoResumen>>([]);
  const [configsPorInstrumento, setConfigsPorInstrumento] = useState<
    ReadonlyMap<InstrumentoId, ConfiguracionInstrumento>
  >(new Map());
  const [escalasPorInstrumento, setEscalasPorInstrumento] = useState<
    ReadonlyMap<InstrumentoId, EscalaLogro>
  >(new Map());
  const [plantillasEscala, setPlantillasEscala] = useState<ReadonlyArray<EscalaLogro>>([]);
  const [instrumentoEditandoId, setInstrumentoEditandoId] = useState<InstrumentoId | null>(null);

  // Evaluaciones y respuestas reales para reportes y supervisión solo lectura
  const [evaluaciones, setEvaluaciones] = useState<ReadonlyArray<EvaluacionAulaDto>>([]);
  const [estudiantesPorAula, setEstudiantesPorAula] = useState<
    ReadonlyMap<AulaId, ReadonlyArray<EstudianteEvaluacionDto>>
  >(new Map());
  const [celdasPorEvaluacion, setCeldasPorEvaluacion] = useState<
    ReadonlyMap<EvaluacionAulaId, ReadonlyMap<ClaveCelda, ValorCelda>>
  >(new Map());

  // Selectores de Comparativo y vista solo lectura de aula
  const [compInstrumentoId, setCompInstrumentoId] = useState<InstrumentoId | ''>('');
  const [compGradoId, setCompGradoId] = useState<GradoId | ''>('');
  const [inspeccionAula, setInspeccionAula] = useState<{
    readonly aulaId: AulaId;
    readonly instrumentoId: InstrumentoId;
  } | null>(null);

  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Formulario de creación de instrumento
  const [mostrarNuevoIns, setMostrarNuevoIns] = useState(false);
  const [nuevoInsNombre, setNuevoInsNombre] = useState('');
  const [nuevoInsMotor, setNuevoInsMotor] = useState<TipoMotor>('ITEMS');
  const [nuevoInsPeriodoId, setNuevoInsPeriodoId] = useState<PeriodoId | ''>('');
  const [nuevoInsNivelId, setNuevoInsNivelId] = useState<NivelId | ''>('');
  const [nuevoInsAreaId, setNuevoInsAreaId] = useState<AreaId | ''>('');

  const raw = clienteSupabase as unknown as ClienteAdminRaw | undefined;

  const recargarTodo = useCallback(async (): Promise<void> => {
    if (raw === undefined) return;
    const [
      rPer,
      rNiv,
      rGra,
      rAre,
      rAul,
      rMat,
      rEst,
      rPerfiles,
      rRoles,
      rAsig,
      paqueteIns,
      paqueteEv,
    ] = await Promise.all([
      raw.from('periodos').select('*').eq('institucion_id', institucionId),
      raw.from('niveles').select('*').eq('institucion_id', institucionId),
      raw.from('grados').select('*').eq('institucion_id', institucionId),
      raw.from('areas').select('*').eq('institucion_id', institucionId),
      raw.from('aulas').select('*').eq('institucion_id', institucionId),
      raw.from('matriculas').select('*').eq('institucion_id', institucionId),
      raw.from('estudiantes').select('*').eq('institucion_id', institucionId),
      raw.from('perfiles_usuario').select('*'),
      raw.from('usuarios_roles').select('*').eq('institucion_id', institucionId),
      raw.from('docentes_aulas').select('*').eq('institucion_id', institucionId),
      cargarPaqueteInstrumentosInstitucion(raw, institucionId),
      cargarEvaluacionesYRespuestasInstitucion(raw, institucionId),
    ]);

    const perList: Periodo[] = (rPer.data ?? []).map((p) => ({
      id: String(p.id) as PeriodoId,
      institucionId,
      nombre: String(p.nombre),
      archivado: Boolean(p.archivado),
    }));
    const nivList: NivelEducativo[] = (rNiv.data ?? []).map((n) => ({
      id: String(n.id) as NivelId,
      institucionId,
      nombre: String(n.nombre),
      orden: Number(n.orden ?? 1),
      archivado: Boolean(n.archivado),
    }));
    const graList: Grado[] = (rGra.data ?? []).map((g) => ({
      id: String(g.id) as GradoId,
      institucionId,
      nivelId: String(g.nivel_id) as NivelId,
      nombre: String(g.nombre),
      orden: Number(g.orden ?? 1),
      archivado: Boolean(g.archivado),
    }));
    const areList: AreaCurricular[] = (rAre.data ?? []).map((a) => ({
      id: String(a.id) as AreaId,
      institucionId,
      nombre: String(a.nombre),
      archivado: Boolean(a.archivado),
    }));

    setPeriodos(perList);
    setNiveles(nivList);
    setGrados(graList);
    setAreas(areList);
    setAulas(
      (rAul.data ?? []).map((a) => ({
        id: String(a.id) as AulaId,
        institucionId,
        periodoId: String(a.periodo_id) as PeriodoId,
        gradoId: String(a.grado_id) as GradoId,
        seccion: String(a.seccion),
        archivado: Boolean(a.archivado),
      })),
    );

    const estPorId = new Map((rEst.data ?? []).map((e) => [String(e.id), e]));
    setMatriculas(
      (rMat.data ?? []).map((m) => {
        const est = estPorId.get(String(m.estudiante_id));
        return {
          matricula: {
            id: String(m.id) as MatriculaId,
            institucionId,
            aulaId: String(m.aula_id) as AulaId,
            estudianteId: String(
              m.estudiante_id,
            ) as MatriculaConEstudiante['matricula']['estudianteId'],
            ordenLista: Number(m.orden_lista ?? 1),
            estado: m.estado === 'RETIRADO' ? 'RETIRADO' : 'ACTIVO',
            fechaRetiro:
              m.fecha_retiro === null || m.fecha_retiro === undefined
                ? null
                : String(m.fecha_retiro),
          },
          apellidos: String(est?.apellidos ?? ''),
          nombres: String(est?.nombres ?? ''),
          codigo: est?.codigo === null || est?.codigo === undefined ? null : String(est.codigo),
        };
      }),
    );

    setDocentes(
      (rPerfiles.data ?? []).map((p) => ({
        id: String(p.id) as UsuarioId,
        email: String(p.email),
        nombres: String(p.nombres),
        apellidos: String(p.apellidos),
      })),
    );

    setMembresiasInst(
      (rRoles.data ?? []).map((ur) => ({
        id: String(ur.id),
        institucionId,
        usuarioId: String(ur.usuario_id) as UsuarioId,
        rol: (ur.rol === 'ADMIN' ? 'ADMIN' : 'DOCENTE') as RolUsuario,
        estado: (
          ur.estado === 'ACTIVA' || ur.estado === 'INACTIVA' ? ur.estado : 'PENDIENTE'
        ) as EstadoMembresia,
      })),
    );

    setAsignaciones(
      (rAsig.data ?? []).map((a) => ({
        id: String(a.id),
        institucionId,
        aulaId: String(a.aula_id) as AulaId,
        docenteId: String(a.docente_id) as UsuarioId,
        areaId: a.area_id === null || a.area_id === undefined ? null : (String(a.area_id) as AreaId),
      })),
    );

    setInstrumentos(paqueteIns.resumenes);
    setConfigsPorInstrumento(paqueteIns.configuracionesPorId);
    setEscalasPorInstrumento(paqueteIns.escalasPorInstrumentoId);
    setPlantillasEscala(paqueteIns.plantillasEscala);

    setEvaluaciones(paqueteEv.evaluaciones);
    setEstudiantesPorAula(paqueteEv.estudiantesPorAula);
    setCeldasPorEvaluacion(paqueteEv.celdasPorEvaluacion);
  }, [raw, institucionId]);

  useEffect(() => {
    void recargarTodo();
  }, [recargarTodo]);

  // Valores por defecto en selectores
  useEffect(() => {
    if (nuevoInsPeriodoId === '' && periodos[0] !== undefined) setNuevoInsPeriodoId(periodos[0].id);
    if (nuevoInsNivelId === '' && niveles[0] !== undefined) setNuevoInsNivelId(niveles[0].id);
    if (nuevoInsAreaId === '' && areas[0] !== undefined) setNuevoInsAreaId(areas[0].id);
  }, [periodos, niveles, areas, nuevoInsPeriodoId, nuevoInsNivelId, nuevoInsAreaId]);

  useEffect(() => {
    const publicados = instrumentos.filter((i) => i.estado !== 'BORRADOR');
    if (compInstrumentoId === '' && publicados[0] !== undefined) {
      setCompInstrumentoId(publicados[0].id);
      if (publicados[0].gradosIds[0] !== undefined) {
        setCompGradoId(publicados[0].gradosIds[0]);
      }
    }
  }, [instrumentos, compInstrumentoId]);

  const ejecutarAccion = async (
    fn: () => PromiseLike<{ readonly error: { readonly message: string } | null }>,
    exito: string,
  ): Promise<void> => {
    setError(null);
    setMensaje(null);
    const res = await fn();
    if (res.error !== null) {
      setError(res.error.message);
      return;
    }
    setMensaje(exito);
    await recargarTodo();
  };

  const manejarCrearInstrumento = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (raw === undefined || nuevoInsNombre.trim().length === 0) return;
    const perId = nuevoInsPeriodoId || periodos[0]?.id;
    const nivId = nuevoInsNivelId || niveles[0]?.id;
    const areId = nuevoInsAreaId || areas[0]?.id;
    if (perId === undefined || nivId === undefined || areId === undefined) {
      setError('Primero cree al menos un Periodo, un Nivel y un Área en Catálogos.');
      return;
    }

    void (async () => {
      setError(null);
      setMensaje(null);
      const rIns = await raw
        .from('instrumentos')
        .insert({
          institucion_id: institucionId,
          periodo_id: perId,
          nivel_id: nivId,
          area_id: areId,
          nombre: nuevoInsNombre.trim(),
          tipo_motor: nuevoInsMotor,
          permite_parcial: nuevoInsMotor === 'ITEMS',
          peso_parcial: 0,
          umbral_critico: 50,
        })
        .select('*')
        .single();

      if (rIns.error !== null || rIns.data === null) {
        setError(rIns.error?.message ?? 'No se pudo crear el instrumento.');
        return;
      }

      const nuevoId = String(rIns.data.id) as InstrumentoId;
      if (nuevoInsMotor === 'ITEMS') {
        await raw.from('valores_item').insert(
          VALORES_ITEM_INICIALES_MOTOR_A.map((v) => ({
            institucion_id: institucionId,
            instrumento_id: nuevoId,
            valor: v.valor,
            etiqueta: v.etiqueta,
            simbolo: v.simbolo,
            alias_captura: v.aliasCaptura,
            color: v.color,
          })),
        );
      }

      setNuevoInsNombre('');
      setMostrarNuevoIns(false);
      setMensaje('Instrumento creado en BORRADOR. Configure sus grados, preguntas/criterios y escala.');
      await recargarTodo();
      setInstrumentoEditandoId(nuevoId);
    })();
  };

  const manejarInvitarUsuario = (entrada: EntradaInvitacionUi): void => {
    if (raw?.functions === undefined) {
      setError('El cliente de Edge Functions no está disponible en este entorno.');
      return;
    }
    setError(null);
    setMensaje(null);
    void raw.functions
      .invoke('invitar-usuario', {
        body: {
          institucionId,
          email: entrada.email,
          rol: entrada.rol,
          ...(entrada.nombres !== undefined ? { nombres: entrada.nombres } : {}),
          ...(entrada.apellidos !== undefined ? { apellidos: entrada.apellidos } : {}),
          ...(entrada.passwordTemporal !== undefined
            ? { passwordTemporal: entrada.passwordTemporal }
            : {}),
        },
      })
      .then(async (res) => {
        if (res.error !== null) {
          setError(res.error.message);
          return;
        }
        setMensaje(
          entrada.passwordTemporal !== undefined && entrada.passwordTemporal.length >= 8
            ? `Usuario ${entrada.email} (${entrada.rol}) creado y activado con éxito.`
            : `Invitación registrada para ${entrada.email} (${entrada.rol}).`,
        );
        await recargarTodo();
      });
  };

  // Mapas auxiliares de etiquetas
  const gradoPorId = useMemo(() => new Map(grados.map((g) => [g.id, g])), [grados]);
  const areaPorId = useMemo(() => new Map(areas.map((a) => [a.id, a])), [areas]);
  const periodoPorId = useMemo(() => new Map(periodos.map((p) => [p.id, p])), [periodos]);
  const aulaPorId = useMemo(() => new Map(aulas.map((a) => [a.id, a])), [aulas]);

  const etiquetasAulaPorId = useMemo(() => {
    const mapa = new Map<AulaId, string>();
    for (const a of aulas) {
      const gra = gradoPorId.get(a.gradoId);
      const per = periodoPorId.get(a.periodoId);
      mapa.set(
        a.id,
        `${gra?.nombre ?? ''} ${a.seccion}${per !== undefined ? ` (${per.nombre})` : ''}`.trim(),
      );
    }
    return mapa;
  }, [aulas, gradoPorId, periodoPorId]);

  // Cálculos reales para Consolidados
  const registrosConsolidados: ReadonlyArray<RegistroEvaluacionConsolidado> = useMemo(() => {
    const lista: RegistroEvaluacionConsolidado[] = [];
    for (const ev of evaluaciones) {
      const ins = instrumentos.find((i) => i.id === ev.instrumentoId);
      const cfg = configsPorInstrumento.get(ev.instrumentoId);
      const aula = aulaPorId.get(ev.aulaId);
      if (ins === undefined || cfg === undefined || aula === undefined) continue;

      const ests = estudiantesPorAula.get(ev.aulaId) ?? [];
      const celdas = celdasPorEvaluacion.get(ev.id) ?? new Map<ClaveCelda, ValorCelda>();
      const calc = calcularMapaCalor({
        config: cfg,
        estudiantes: ests.map((e) => ({ matriculaId: e.matriculaId, retirado: e.retirado })),
        celdas,
      });
      if (!calc.ok) continue;

      const gra = gradoPorId.get(aula.gradoId);
      const are = areaPorId.get(ins.areaId);
      const etiquetaAula = `${gra?.nombre ?? ''} ${aula.seccion} · ${are?.nombre ?? ''} (${ins.nombre})`.trim();

      lista.push({
        periodoId: ins.periodoId,
        nivelId: ins.nivelId,
        areaId: ins.areaId,
        gradoId: aula.gradoId,
        instrumentoId: ins.id,
        aulaId: aula.id,
        etiquetaAula,
        resultado: calc.valor,
      });
    }
    return lista;
  }, [
    evaluaciones,
    instrumentos,
    configsPorInstrumento,
    aulaPorId,
    estudiantesPorAula,
    celdasPorEvaluacion,
    gradoPorId,
    areaPorId,
  ]);

  // Cálculos reales para Comparativo entre secciones y entre grados
  const datosComparativo = useMemo(() => {
    if (compInstrumentoId === '') {
      return {
        comparativoSecciones: null,
        comparativoGrupos: null,
        seccionesDetalle: [] as ReadonlyArray<SeccionDetalleExcel>,
        instrumento: null as InstrumentoResumen | null,
        config: null as ConfiguracionInstrumento | null,
        gradoEtiqueta: '',
      };
    }

    const ins = instrumentos.find((i) => i.id === compInstrumentoId) ?? null;
    const cfg = configsPorInstrumento.get(compInstrumentoId) ?? null;
    if (ins === null || cfg === null) {
      return {
        comparativoSecciones: null,
        comparativoGrupos: null,
        seccionesDetalle: [] as ReadonlyArray<SeccionDetalleExcel>,
        instrumento: null,
        config: null,
        gradoEtiqueta: '',
      };
    }

    const evsIns = evaluaciones.filter((e) => e.instrumentoId === ins.id);
    const evsFiltradas =
      compGradoId === ''
        ? evsIns
        : evsIns.filter((e) => aulaPorId.get(e.aulaId)?.gradoId === compGradoId);

    const entradasSeccion: EntradaSeccionComparar[] = [];
    const seccionesDetalle: SeccionDetalleExcel[] = [];

    for (const ev of evsFiltradas) {
      const aula = aulaPorId.get(ev.aulaId);
      if (aula === undefined) continue;
      const gra = gradoPorId.get(aula.gradoId);
      const etiqueta = `${gra?.nombre ?? ''} ${aula.seccion}`.trim() || `Sección ${aula.seccion}`;
      const ests = estudiantesPorAula.get(ev.aulaId) ?? [];
      const celdas = celdasPorEvaluacion.get(ev.id) ?? new Map<ClaveCelda, ValorCelda>();

      entradasSeccion.push({
        aulaId: aula.id,
        etiqueta,
        estudiantes: ests.map((e) => ({ matriculaId: e.matriculaId, retirado: e.retirado })),
        celdas,
      });
      seccionesDetalle.push({
        etiqueta,
        estudiantes: ests.map((e) => ({
          matriculaId: e.matriculaId,
          ordenLista: e.ordenLista,
          codigo: e.codigo,
          nombreCompleto: e.nombreCompleto,
          retirado: e.retirado,
        })),
        celdas,
      });
    }

    const compSecRes =
      entradasSeccion.length > 0 ? compararSecciones(cfg, entradasSeccion) : null;

    // Comparativo entre grados de la misma área para visión institucional (RF-11.7)
    const gruposPorGrado: EntradaGrupoComparar[] = [];
    for (const otroIns of instrumentos.filter(
      (i) => i.areaId === ins.areaId && i.periodoId === ins.periodoId && i.estado !== 'BORRADOR',
    )) {
      const otroCfg = configsPorInstrumento.get(otroIns.id);
      if (otroCfg === undefined) continue;
      const evsOtro = evaluaciones.filter((e) => e.instrumentoId === otroIns.id);
      if (evsOtro.length === 0) continue;

      const secsOtro: EntradaSeccionComparar[] = evsOtro.map((ev) => {
        const a = aulaPorId.get(ev.aulaId);
        const ests = estudiantesPorAula.get(ev.aulaId) ?? [];
        const celdas = celdasPorEvaluacion.get(ev.id) ?? new Map<ClaveCelda, ValorCelda>();
        return {
          aulaId: ev.aulaId,
          etiqueta: a?.seccion ?? '',
          estudiantes: ests.map((e) => ({ matriculaId: e.matriculaId, retirado: e.retirado })),
          celdas,
        };
      });
      const totOtro = compararSecciones(otroCfg, secsOtro);
      if (totOtro.ok) {
        gruposPorGrado.push({
          etiqueta: otroIns.nombre,
          niveles: otroCfg.niveles,
          resultado: totOtro.valor.totalGrado,
        });
      }
    }

    const compGrupos = gruposPorGrado.length >= 2 ? compararGrupos(gruposPorGrado) : null;
    const gradoEtiqueta =
      compGradoId !== ''
        ? (gradoPorId.get(compGradoId)?.nombre ?? 'Grado')
        : 'Todas las secciones';

    return {
      comparativoSecciones: compSecRes !== null && compSecRes.ok ? compSecRes.valor : null,
      comparativoGrupos: compGrupos,
      seccionesDetalle,
      instrumento: ins,
      config: cfg,
      gradoEtiqueta,
    };
  }, [
    compInstrumentoId,
    compGradoId,
    instrumentos,
    configsPorInstrumento,
    evaluaciones,
    aulaPorId,
    gradoPorId,
    estudiantesPorAula,
    celdasPorEvaluacion,
  ]);

  const instrumentoEditando =
    instrumentoEditandoId === null
      ? null
      : (instrumentos.find((i) => i.id === instrumentoEditandoId) ?? null);
  const configEditando =
    instrumentoEditandoId === null
      ? null
      : (configsPorInstrumento.get(instrumentoEditandoId) ?? null);

  return (
    <div className="space-y-4">
      {error !== null && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </div>
      )}
      {mensaje !== null && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {mensaje}
        </div>
      )}

      {ruta === '/admin/catalogos' && (
        <CatalogosPage
          institucionId={institucionId}
          periodos={periodos}
          niveles={niveles}
          grados={grados}
          areas={areas}
          onCrearPeriodo={(nombre) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () =>
                raw
                  .from('periodos')
                  .insert({ institucion_id: institucionId, nombre })
                  .select('*')
                  .single(),
              `Periodo "${nombre}" creado.`,
            );
          }}
          onArchivarPeriodo={(id) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () => raw.from('periodos').update({ archivado: true }).eq('id', id),
              'Periodo archivado.',
            );
          }}
          onCrearNivel={(nombre) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () =>
                raw
                  .from('niveles')
                  .insert({ institucion_id: institucionId, nombre, orden: niveles.length + 1 })
                  .select('*')
                  .single(),
              `Nivel "${nombre}" creado.`,
            );
          }}
          onCrearGrado={(nivelId, nombre) => {
            if (raw === undefined) return;
            const ordenNivel = grados.filter((g) => g.nivelId === nivelId).length + 1;
            void ejecutarAccion(
              () =>
                raw
                  .from('grados')
                  .insert({
                    institucion_id: institucionId,
                    nivel_id: nivelId,
                    nombre,
                    orden: ordenNivel,
                  })
                  .select('*')
                  .single(),
              `Grado "${nombre}" creado.`,
            );
          }}
          onCrearArea={(nombre) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () =>
                raw
                  .from('areas')
                  .insert({ institucion_id: institucionId, nombre })
                  .select('*')
                  .single(),
              `Área "${nombre}" creada.`,
            );
          }}
        />
      )}

      {ruta === '/admin/aulas' && (
        <AulasMatriculasPage
          periodos={periodos}
          grados={grados}
          aulas={aulas}
          matriculas={matriculas}
          onCrearAula={({ periodoId, gradoId, seccion }) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () =>
                raw
                  .from('aulas')
                  .insert({
                    institucion_id: institucionId,
                    periodo_id: periodoId,
                    grado_id: gradoId,
                    seccion,
                  })
                  .select('*')
                  .single(),
              `Aula sección "${seccion}" creada.`,
            );
          }}
          onMatricular={({ aulaId, apellidos, nombres, codigo }) => {
            if (raw === undefined) return;
            void (async () => {
              setError(null);
              const rEst = await raw
                .from('estudiantes')
                .insert({ institucion_id: institucionId, apellidos, nombres, codigo })
                .select('*')
                .single();
              if (rEst.error !== null || rEst.data === null) {
                setError(rEst.error?.message ?? 'No se pudo registrar al estudiante.');
                return;
              }
              const ordenLista =
                matriculas.filter((m) => m.matricula.aulaId === aulaId).length + 1;
              await ejecutarAccion(
                () =>
                  raw
                    .from('matriculas')
                    .insert({
                      institucion_id: institucionId,
                      aula_id: aulaId,
                      estudiante_id: String(rEst.data!.id),
                      orden_lista: ordenLista,
                      estado: 'ACTIVO',
                    })
                    .select('*')
                    .single(),
                `Estudiante "${apellidos}, ${nombres}" matriculado.`,
              );
            })();
          }}
          onRetirarMatricula={(matriculaId) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () =>
                raw
                  .from('matriculas')
                  .update({ estado: 'RETIRADO', fecha_retiro: new Date().toISOString() })
                  .eq('id', matriculaId),
              'Estudiante marcado como RETIRADO.',
            );
          }}
        />
      )}

      {ruta === '/admin/usuarios' && (
        <UsuariosPage
          aulas={aulas}
          areas={areas}
          docentes={docentes}
          membresias={membresiasInst}
          etiquetasAulaPorId={etiquetasAulaPorId}
          asignaciones={asignaciones}
          onInvitarUsuario={manejarInvitarUsuario}
          onAsignarDocente={({ aulaId, docenteId, areaId }) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () =>
                raw
                  .from('docentes_aulas')
                  .insert({
                    institucion_id: institucionId,
                    aula_id: aulaId,
                    docente_id: docenteId,
                    area_id: areaId,
                  })
                  .select('*')
                  .single(),
              'Docente asignado al aula.',
            );
          }}
          onRetirarAsignacion={(asigId) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () => raw.from('docentes_aulas').delete().eq('id', asigId),
              'Asignación retirada.',
            );
          }}
        />
      )}

      {ruta === '/admin/instrumentos' && (
        <div className="space-y-4">
          {instrumentoEditando !== null && configEditando !== null && raw !== undefined ? (
            <ConfiguradorInstrumentoCompleto
              institucionId={institucionId}
              instrumento={instrumentoEditando}
              config={configEditando}
              escalaActual={escalasPorInstrumento.get(instrumentoEditando.id) ?? null}
              plantillasEscala={plantillasEscala}
              gradosNivel={grados.filter(
                (g) => g.nivelId === instrumentoEditando.nivelId && !g.archivado,
              )}
              cliente={raw}
              onVolver={() => setInstrumentoEditandoId(null)}
              onRecargar={async (nuevoSeleccionadoId) => {
                await recargarTodo();
                if (nuevoSeleccionadoId !== undefined) {
                  setInstrumentoEditandoId(nuevoSeleccionadoId);
                }
              }}
            />
          ) : (
            <>
              <InstrumentosPage
                instrumentos={instrumentos}
                onSeleccionar={(id) => setInstrumentoEditandoId(id)}
                onCrearNuevo={() => setMostrarNuevoIns((v) => !v)}
              />
              {mostrarNuevoIns && (
                <form
                  onSubmit={manejarCrearInstrumento}
                  className="space-y-3 rounded-xl border bg-white p-4"
                >
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Periodo del instrumento"
                      value={nuevoInsPeriodoId}
                      onChange={(e) => setNuevoInsPeriodoId(e.target.value as PeriodoId)}
                      className="rounded border px-2 py-1.5 text-sm"
                    >
                      {periodos
                        .filter((p) => !p.archivado)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            Periodo: {p.nombre}
                          </option>
                        ))}
                    </select>
                    <select
                      aria-label="Nivel del instrumento"
                      value={nuevoInsNivelId}
                      onChange={(e) => setNuevoInsNivelId(e.target.value as NivelId)}
                      className="rounded border px-2 py-1.5 text-sm"
                    >
                      {niveles
                        .filter((n) => !n.archivado)
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            Nivel: {n.nombre}
                          </option>
                        ))}
                    </select>
                    <select
                      aria-label="Área del instrumento"
                      value={nuevoInsAreaId}
                      onChange={(e) => setNuevoInsAreaId(e.target.value as AreaId)}
                      className="rounded border px-2 py-1.5 text-sm"
                    >
                      {areas
                        .filter((a) => !a.archivado)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            Área: {a.nombre}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      aria-label="Nombre del instrumento"
                      value={nuevoInsNombre}
                      onChange={(e) => setNuevoInsNombre(e.target.value)}
                      placeholder="Ej. Evaluación Diagnóstica Lectura 1.°"
                      className="flex-1 rounded border px-3 py-1.5 text-sm"
                    />
                    <select
                      aria-label="Tipo de motor"
                      value={nuevoInsMotor}
                      onChange={(e) => setNuevoInsMotor(e.target.value as TipoMotor)}
                      className="rounded border px-2 py-1.5 text-sm"
                    >
                      <option value="ITEMS">Motor A — Ítems / Preguntas</option>
                      <option value="RUBRICA_CRITERIOS">Motor B — Rúbrica / Criterios</option>
                    </select>
                    <button
                      type="submit"
                      className="rounded bg-teal-700 px-4 py-1.5 text-sm font-semibold text-white"
                    >
                      Guardar borrador
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      )}

      {ruta === '/admin/comparativo' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
            <select
              aria-label="Seleccionar instrumento a comparar"
              value={compInstrumentoId}
              onChange={(e) => {
                const id = e.target.value as InstrumentoId | '';
                setCompInstrumentoId(id);
                const insSel = instrumentos.find((i) => i.id === id);
                setCompGradoId(insSel?.gradosIds[0] ?? '');
              }}
              className="rounded border px-2 py-1.5"
            >
              <option value="">Seleccione un instrumento publicado</option>
              {instrumentos
                .filter((i) => i.estado !== 'BORRADOR')
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nombre} ({areaPorId.get(i.areaId)?.nombre ?? ''})
                  </option>
                ))}
            </select>

            <select
              aria-label="Filtrar comparativo por grado"
              value={compGradoId}
              onChange={(e) => setCompGradoId(e.target.value as GradoId | '')}
              className="rounded border px-2 py-1.5"
            >
              <option value="">Todas las secciones del instrumento</option>
              {grados.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre}
                </option>
              ))}
            </select>
          </div>

          <ComparativoPage
            titulo={`Comparativo institucional — ${institucionNombre}`}
            comparativoSecciones={datosComparativo.comparativoSecciones}
            comparativoGrupos={datosComparativo.comparativoGrupos}
            {...(datosComparativo.comparativoSecciones !== null &&
            datosComparativo.instrumento !== null &&
            datosComparativo.config !== null
              ? {
                  onExportarExcel: () => {
                    const ins = datosComparativo.instrumento!;
                    const cfg = datosComparativo.config!;
                    const comp = datosComparativo.comparativoSecciones!;
                    const areaNombre = areaPorId.get(ins.areaId)?.nombre ?? 'Área';
                    void exportarGradoExcel({
                      institucionNombre,
                      gradoEtiqueta: datosComparativo.gradoEtiqueta,
                      areaNombre,
                      instrumentoNombre: ins.nombre,
                      config: cfg,
                      comparativo: comp,
                      seccionesDetalle: datosComparativo.seccionesDetalle,
                    }).then((bytes) => {
                      descargarArchivoNavegador(
                        bytes,
                        `Comparativo_${limpiarNombreArchivo(datosComparativo.gradoEtiqueta)}_${limpiarNombreArchivo(ins.nombre)}.xlsx`,
                        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                      );
                    });
                  },
                  onExportarPdf: () => {
                    const ins = datosComparativo.instrumento!;
                    const comp = datosComparativo.comparativoSecciones!;
                    const areaNombre = areaPorId.get(ins.areaId)?.nombre ?? 'Área';
                    const periodoNombre = periodoPorId.get(ins.periodoId)?.nombre ?? 'Actual';
                    const bytes = exportarComparativoPdf({
                      institucionNombre,
                      periodoNombre,
                      gradoEtiqueta: datosComparativo.gradoEtiqueta,
                      areaNombre,
                      instrumentoNombre: ins.nombre,
                      comparativo: comp,
                      ...(datosComparativo.comparativoGrupos !== null
                        ? { comparativoGrupos: datosComparativo.comparativoGrupos }
                        : {}),
                    });
                    descargarArchivoNavegador(
                      bytes,
                      `Comparativo_${limpiarNombreArchivo(datosComparativo.gradoEtiqueta)}_${limpiarNombreArchivo(ins.nombre)}.pdf`,
                      'application/pdf',
                    );
                  },
                }
              : {})}
          />
        </div>
      )}

      {ruta === '/admin/consolidados' && (
        <div className="space-y-4">
          {inspeccionAula !== null ? (
            (() => {
              const ev = evaluaciones.find(
                (e) =>
                  e.aulaId === inspeccionAula.aulaId &&
                  e.instrumentoId === inspeccionAula.instrumentoId,
              );
              const reg = registrosConsolidados.find(
                (r) =>
                  r.aulaId === inspeccionAula.aulaId &&
                  r.instrumentoId === inspeccionAula.instrumentoId,
              );
              const cfg = configsPorInstrumento.get(inspeccionAula.instrumentoId);
              const ins = instrumentos.find((i) => i.id === inspeccionAula.instrumentoId);

              if (ev === undefined || reg === undefined || cfg === undefined || ins === undefined) {
                return (
                  <button
                    type="button"
                    onClick={() => setInspeccionAula(null)}
                    className="rounded border px-3 py-1.5 text-sm"
                  >
                    ← Volver a consolidados
                  </button>
                );
              }

              const ests = (estudiantesPorAula.get(ev.aulaId) ?? []).map((e) => ({
                matriculaId: e.matriculaId,
                ordenLista: e.ordenLista,
                codigo: e.codigo,
                nombreCompleto: e.nombreCompleto,
                retirado: e.retirado,
              }));
              const celdas = celdasPorEvaluacion.get(ev.id) ?? new Map<ClaveCelda, ValorCelda>();
              const areaNombre = areaPorId.get(ins.areaId)?.nombre ?? '';
              const periodoNombre = periodoPorId.get(ins.periodoId)?.nombre ?? '';

              return (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setInspeccionAula(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      ← Volver a consolidados
                    </button>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void exportarAulaExcel({
                            institucionNombre,
                            aulaEtiqueta: reg.etiquetaAula,
                            areaNombre,
                            instrumentoNombre: ins.nombre,
                            pendientesSync: 0,
                            config: cfg,
                            estudiantes: ests,
                            celdas,
                            resultado: reg.resultado,
                          }).then((bytes) => {
                            descargarArchivoNavegador(
                              bytes,
                              `MapaCalor_${limpiarNombreArchivo(reg.etiquetaAula)}.xlsx`,
                              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                            );
                          });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        Exportar Excel coloreado
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const bytes = exportarAulaPdf({
                            institucionNombre,
                            periodoNombre,
                            aulaEtiqueta: reg.etiquetaAula,
                            areaNombre,
                            instrumentoNombre: ins.nombre,
                            docenteNombre: 'Supervisión Dirección (ADMIN)',
                            pendientesSync: 0,
                            config: cfg,
                            estudiantes: ests,
                            celdas,
                            resultado: reg.resultado,
                          });
                          descargarArchivoNavegador(
                            bytes,
                            `Reporte_${limpiarNombreArchivo(reg.etiquetaAula)}.pdf`,
                            'application/pdf',
                          );
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        Exportar PDF
                      </button>
                    </div>
                  </div>

                  {/* Vista de supervisión estrictamente solo lectura para ADMIN (RF-7.7) */}
                  <MapaCalorAulaPage
                    tituloAula={reg.etiquetaAula}
                    config={cfg}
                    estudiantes={ests}
                    celdas={celdas}
                    resultado={reg.resultado}
                    soloLectura={true}
                  />

                  <div className="grid gap-4 lg:grid-cols-2">
                    <GraficoBarrasNiveles resumen={reg.resultado.resumenAula} />
                    <GraficoBarrasItems
                      items={reg.resultado.porItem}
                      umbralCriticoCent={cfg.umbralCriticoCent}
                    />
                  </div>
                </div>
              );
            })()
          ) : (
            <ConsolidadosPage
              periodos={periodos.map((p) => ({ id: p.id, nombre: p.nombre }))}
              niveles={niveles.map((n) => ({ id: n.id, nombre: n.nombre }))}
              areas={areas.map((a) => ({ id: a.id, nombre: a.nombre }))}
              grados={grados.map((g) => ({ id: g.id, nombre: g.nombre }))}
              registros={registrosConsolidados}
              onVerMapaCalor={(sel) => setInspeccionAula(sel)}
            />
          )}
        </div>
      )}

      {(ruta === '/' || !ruta.startsWith('/admin')) && (
        <section className="space-y-4">
          <h1 className="text-xl font-bold text-slate-900">
            Resumen institucional — IE {institucionNombre}
          </h1>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => onNavegar('/admin/catalogos')}
              className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-500"
            >
              <p className="text-xs font-semibold text-slate-500">Catálogos</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {periodos.length} periodos · {areas.length} áreas
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavegar('/admin/aulas')}
              className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-500"
            >
              <p className="text-xs font-semibold text-slate-500">Aulas y Matrículas</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {aulas.length} aulas · {matriculas.length} estudiantes
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavegar('/admin/instrumentos')}
              className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-500"
            >
              <p className="text-xs font-semibold text-slate-500">Instrumentos</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {instrumentos.length} configurados · {evaluaciones.length} evaluaciones
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavegar('/admin/usuarios')}
              className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-teal-500"
            >
              <p className="text-xs font-semibold text-slate-500">Usuarios y Docentes</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {docentes.length} perfiles · {asignaciones.length} asignaciones
              </p>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
