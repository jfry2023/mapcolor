import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  AreaCurricular,
  AreaId,
  AsignacionDocenteAula,
  Aula,
  AulaId,
  EstadoInstrumento,
  Grado,
  GradoId,
  InstitucionId,
  InstrumentoId,
  InstrumentoResumen,
  MatriculaId,
  NivelEducativo,
  NivelId,
  PerfilUsuario,
  Periodo,
  PeriodoId,
  RolUsuario,
  TipoMotor,
  UsuarioId,
} from '../../../dominio';
import type { ClienteSupabaseTipado } from '../../../supabase/cliente';
import {
  AulasMatriculasPage,
  type MatriculaConEstudiante,
} from './AulasMatriculasPage';
import { CatalogosPage } from './CatalogosPage';
import { ComparativoPage } from './ComparativoPage';
import { ConsolidadosPage } from './ConsolidadosPage';
import { InstrumentosPage } from './InstrumentosPage';
import { UsuariosPage } from './UsuariosPage';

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

interface QueryBuilderRaw {
  select: (cols: string) => QueryBuilderRaw & PromiseLike<{ data: ReadonlyArray<Record<string, unknown>> | null; error: { message: string } | null }>;
  insert: (fila: Record<string, unknown>) => QueryBuilderRaw;
  update: (fila: Record<string, unknown>) => QueryBuilderRaw;
  delete: () => QueryBuilderRaw;
  eq: (col: string, val: unknown) => QueryBuilderRaw & PromiseLike<{ data: ReadonlyArray<Record<string, unknown>> | null; error: { message: string } | null }>;
  single: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
}

interface ClienteRaw {
  from: (tabla: string) => QueryBuilderRaw;
}

/**
 * Contenedor vivo del Panel Director (ADMIN) conectado directamente a Supabase PostgreSQL.
 * Permite crear catálogos, aulas, matrículas, asignaciones e instrumentos en tiempo real.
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
  const [asignaciones, setAsignaciones] = useState<ReadonlyArray<AsignacionDocenteAula>>([]);
  const [instrumentos, setInstrumentos] = useState<ReadonlyArray<InstrumentoResumen>>([]);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Formulario rápido para crear instrumento
  const [mostrarNuevoIns, setMostrarNuevoIns] = useState(false);
  const [nuevoInsNombre, setNuevoInsNombre] = useState('');
  const [nuevoInsMotor, setNuevoInsMotor] = useState<TipoMotor>('ITEMS');

  const raw = clienteSupabase as unknown as ClienteRaw | undefined;

  const recargarTodo = useCallback(async (): Promise<void> => {
    if (raw === undefined) return;
    const [rPer, rNiv, rGra, rAre, rAul, rMat, rEst, rPerfiles, rAsig, rIns] = await Promise.all([
      raw.from('periodos').select('*').eq('institucion_id', institucionId),
      raw.from('niveles').select('*').eq('institucion_id', institucionId),
      raw.from('grados').select('*').eq('institucion_id', institucionId),
      raw.from('areas').select('*').eq('institucion_id', institucionId),
      raw.from('aulas').select('*').eq('institucion_id', institucionId),
      raw.from('matriculas').select('*').eq('institucion_id', institucionId),
      raw.from('estudiantes').select('*').eq('institucion_id', institucionId),
      raw.from('perfiles_usuario').select('*'),
      raw.from('docentes_aulas').select('*').eq('institucion_id', institucionId),
      raw.from('instrumentos').select('*').eq('institucion_id', institucionId),
    ]);

    setPeriodos(
      (rPer.data ?? []).map((p) => ({
        id: String(p.id) as PeriodoId,
        institucionId,
        nombre: String(p.nombre),
        archivado: Boolean(p.archivado),
      })),
    );
    setNiveles(
      (rNiv.data ?? []).map((n) => ({
        id: String(n.id) as NivelId,
        institucionId,
        nombre: String(n.nombre),
        orden: Number(n.orden ?? 1),
        archivado: Boolean(n.archivado),
      })),
    );
    setGrados(
      (rGra.data ?? []).map((g) => ({
        id: String(g.id) as GradoId,
        institucionId,
        nivelId: String(g.nivel_id) as NivelId,
        nombre: String(g.nombre),
        orden: Number(g.orden ?? 1),
        archivado: Boolean(g.archivado),
      })),
    );
    setAreas(
      (rAre.data ?? []).map((a) => ({
        id: String(a.id) as AreaId,
        institucionId,
        nombre: String(a.nombre),
        archivado: Boolean(a.archivado),
      })),
    );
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
            estudianteId: String(m.estudiante_id) as MatriculaConEstudiante['matricula']['estudianteId'],
            ordenLista: Number(m.orden_lista ?? 1),
            estado: m.estado === 'RETIRADO' ? 'RETIRADO' : 'ACTIVO',
            fechaRetiro: m.fecha_retiro === null || m.fecha_retiro === undefined ? null : String(m.fecha_retiro),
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

    setAsignaciones(
      (rAsig.data ?? []).map((a) => ({
        id: String(a.id),
        institucionId,
        aulaId: String(a.aula_id) as AulaId,
        docenteId: String(a.docente_id) as UsuarioId,
        areaId: a.area_id === null || a.area_id === undefined ? null : (String(a.area_id) as AreaId),
      })),
    );

    setInstrumentos(
      (rIns.data ?? []).map((ins) => ({
        id: String(ins.id) as InstrumentoId,
        institucionId,
        periodoId: String(ins.periodo_id) as PeriodoId,
        nivelId: String(ins.nivel_id) as NivelId,
        areaId: String(ins.area_id) as AreaId,
        gradosIds: [],
        nombre: String(ins.nombre),
        tipoMotor: (ins.tipo_motor === 'RUBRICA_CRITERIOS' ? 'RUBRICA_CRITERIOS' : 'ITEMS') as TipoMotor,
        permiteParcial: Boolean(ins.permite_parcial),
        pesoParcialCent: Math.round(Number(ins.peso_parcial ?? 0) * 100),
        umbralCriticoCent: Math.round(Number(ins.umbral_critico ?? 50) * 100),
        estado: (ins.estado === 'PUBLICADO' || ins.estado === 'CERRADO' ? ins.estado : 'BORRADOR') as EstadoInstrumento,
        versionEstructura: Number(ins.version_estructura ?? 1),
        instrumentoOrigenId: null,
      })),
    );
  }, [raw, institucionId]);

  useEffect(() => {
    void recargarTodo();
  }, [recargarTodo]);

  const ejecutarAccion = async (fn: () => Promise<{ error: { message: string } | null }>, exito: string): Promise<void> => {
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
    const per = periodos[0];
    const niv = niveles[0];
    const are = areas[0];
    if (per === undefined || niv === undefined || are === undefined) {
      setError('Primero cree al menos un Periodo, un Nivel y un Área en Catálogos.');
      return;
    }
    void ejecutarAccion(
      () =>
        raw
          .from('instrumentos')
          .insert({
            institucion_id: institucionId,
            periodo_id: per.id,
            nivel_id: niv.id,
            area_id: are.id,
            nombre: nuevoInsNombre.trim(),
            tipo_motor: nuevoInsMotor,
            permite_parcial: nuevoInsMotor === 'ITEMS',
            peso_parcial: 0,
            umbral_critico: 50,
          })
          .select('*')
          .single(),
      'Instrumento creado en BORRADOR.',
    ).then(() => {
      setNuevoInsNombre('');
      setMostrarNuevoIns(false);
    });
  };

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
              () => raw.from('periodos').insert({ institucion_id: institucionId, nombre }).select('*').single(),
              `Periodo "${nombre}" creado.`,
            );
          }}
          onArchivarPeriodo={(id) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () => raw.from('periodos').update({ archivado: true }).eq('id', id) as unknown as Promise<{ error: { message: string } | null }>,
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
            void ejecutarAccion(
              () =>
                raw
                  .from('grados')
                  .insert({ institucion_id: institucionId, nivel_id: nivelId, nombre, orden: grados.length + 1 })
                  .select('*')
                  .single(),
              `Grado "${nombre}" creado.`,
            );
          }}
          onCrearArea={(nombre) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () => raw.from('areas').insert({ institucion_id: institucionId, nombre }).select('*').single(),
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
                  .insert({ institucion_id: institucionId, periodo_id: periodoId, grado_id: gradoId, seccion })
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
              const ordenLista = matriculas.filter((m) => m.matricula.aulaId === aulaId).length + 1;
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
                  .eq('id', matriculaId) as unknown as Promise<{ error: { message: string } | null }>,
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
          asignaciones={asignaciones}
          onInvitarUsuario={({ email, rol }: { readonly email: string; readonly rol: RolUsuario }) => {
            setMensaje(
              `Para invitar a ${email} (${rol}), ejecute la Edge Function invitar-usuario o cree el usuario en Supabase Auth.`,
            );
          }}
          onAsignarDocente={({ aulaId, docenteId, areaId }) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () =>
                raw
                  .from('docentes_aulas')
                  .insert({ institucion_id: institucionId, aula_id: aulaId, docente_id: docenteId, area_id: areaId })
                  .select('*')
                  .single(),
              'Docente asignado al aula.',
            );
          }}
          onRetirarAsignacion={(asigId) => {
            if (raw === undefined) return;
            void ejecutarAccion(
              () => raw.from('docentes_aulas').delete().eq('id', asigId) as unknown as Promise<{ error: { message: string } | null }>,
              'Asignación retirada.',
            );
          }}
        />
      )}

      {ruta === '/admin/instrumentos' && (
        <div className="space-y-4">
          <InstrumentosPage
            instrumentos={instrumentos}
            onSeleccionar={(id) => setMensaje(`Instrumento seleccionado: ${id}`)}
            onCrearNuevo={() => setMostrarNuevoIns((v) => !v)}
          />
          {mostrarNuevoIns && (
            <form onSubmit={manejarCrearInstrumento} className="flex flex-wrap gap-2 rounded-xl border bg-white p-4">
              <input
                aria-label="Nombre del instrumento"
                value={nuevoInsNombre}
                onChange={(e) => setNuevoInsNombre(e.target.value)}
                placeholder="Ej. Evaluación Diagnóstica 1.°"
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
            </form>
          )}
        </div>
      )}

      {ruta === '/admin/comparativo' && (
        <ComparativoPage
          titulo={`Comparativo institucional — ${institucionNombre}`}
          comparativoSecciones={null}
          comparativoGrupos={null}
        />
      )}

      {ruta === '/admin/consolidados' && (
        <ConsolidadosPage
          periodos={periodos.map((p) => ({ id: p.id, nombre: p.nombre }))}
          niveles={niveles.map((n) => ({ id: n.id, nombre: n.nombre }))}
          areas={areas.map((a) => ({ id: a.id, nombre: a.nombre }))}
          grados={grados.map((g) => ({ id: g.id, nombre: g.nombre }))}
          registros={[]}
        />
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
              <p className="mt-1 text-lg font-bold text-slate-900">{instrumentos.length} configurados</p>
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
