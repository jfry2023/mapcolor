import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  claveCelda,
  type AulaId,
  type CeldaRespuesta,
  type ClaveCelda,
  type ConfiguracionInstrumento,
  type EstadoInstrumento,
  type EvaluacionAulaId,
  type InstitucionId,
  type InstrumentoId,
  type ItemCriterioId,
  type MatriculaId,
  type MutacionId,
  type UsuarioId,
  type ValorCelda,
} from '../../../dominio';
import { exportarAulaExcel } from '../../../documentos/excel/exportarAulaExcel';
import { exportarAulaPdf } from '../../../documentos/pdf/exportarPdf';
import {
  calcularDiffPlantilla,
  type ResultadoDiffPlantilla,
} from '../../../documentos/plantilla/diffPlantilla';
import {
  generarPlantillaExcel,
  type EstudiantePlantilla,
} from '../../../documentos/plantilla/generarPlantilla';
import {
  validarPlantillaExcel,
  type ErrorValidacionPlantilla,
} from '../../../documentos/plantilla/validarPlantilla';
import { calcularMapaCalor } from '../../../motor';
import { claveRespuestaTriple, fusionarSnapshotRespuestas } from '../../../offline/cola/fusionarSnapshot';
import { ejecutarCicloSincronizacion } from '../../../offline/cola/motorSync';
import { registrarMutacionLocal } from '../../../offline/cola/registrarMutacion';
import type { RegistroRechazadaLocal } from '../../../offline/db/esquema';
import { obtenerBaseUsuarioInstitucion } from '../../../offline/db/gestorDb';
import { exportarRespaldoLocalJson } from '../../../offline/respaldoLocal';
import {
  cargarEvaluacionesYRespuestasInstitucion,
  cargarPaqueteInstrumentosInstitucion,
  construirMapaCeldas,
  mapearFilaRespuestaRemota,
  type ClienteLecturaRaw,
} from '../../../supabase/api/cargadorDatos';
import {
  crearAdaptadorSincronizacionSupabase,
  type AdaptadorSincronizacion,
  type SnapshotAulaRemoto,
} from '../../../supabase/api/sincronizacion';
import type { ClienteSupabaseTipado } from '../../../supabase/cliente';
import type { FilaMutacionRpc } from '../../../supabase/tipos.generados';
import { GraficoBarrasItems } from '../../componentes/Graficos/GraficoBarrasItems';
import { GraficoBarrasNiveles } from '../../componentes/Graficos/GraficoBarrasNiveles';
import { IndicadorSync } from '../../componentes/IndicadorSync/IndicadorSync';
import { SelectorRapido } from '../../componentes/MapaCalor/SelectorRapido';
import { useAtajosMatriz } from '../../hooks/useAtajosMatriz';
import {
  descargarArchivoNavegador,
  limpiarNombreArchivo,
} from '../../utilidades/descargaArchivos';
import { CargaPlantillaModal } from './CargaPlantillaModal';
import { MapaCalorAulaPage } from './MapaCalorAulaPage';
import { MisAulasPage, type ItemAulaDocente } from './MisAulasPage';
import { NoSincronizadosPage } from './NoSincronizadosPage';

export interface PropsPanelDocenteConectado {
  readonly usuarioId: UsuarioId;
  readonly usuarioEmail: string;
  readonly institucionId: InstitucionId;
  readonly institucionNombre: string;
  readonly clienteSupabase?: ClienteSupabaseTipado;
  readonly onCerrarSesion?: () => void;
}

interface ContextoEvaluacionDocente {
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly aulaId: AulaId;
  readonly etiquetaAula: string;
  readonly periodoNombre: string;
  readonly areaNombre: string;
  readonly instrumentoId: InstrumentoId;
  readonly instrumentoNombre: string;
  readonly estadoInstrumento: EstadoInstrumento;
  readonly versionEstructura: number;
  readonly config: ConfiguracionInstrumento;
  readonly estudiantes: ReadonlyArray<EstudiantePlantilla>;
}

interface MetaCatalogoEvaluacion {
  readonly etiquetaAula: string;
  readonly periodoNombre: string;
  readonly areaNombre: string;
  readonly instrumentoNombre: string;
  readonly estadoInstrumento: EstadoInstrumento;
}

interface ClienteSyncRaw extends ClienteLecturaRaw {
  rpc: (
    fn: 'aplicar_mutaciones',
    params: { readonly p_lote: ReadonlyArray<Record<string, unknown>> },
  ) => Promise<{
    readonly data: ReadonlyArray<FilaMutacionRpc> | null;
    readonly error: { readonly message: string } | null;
  }>;
}

function obtenerColumnasOrdenadas(config: ConfiguracionInstrumento): ReadonlyArray<ItemCriterioId> {
  if (config.tipoMotor === 'ITEMS') {
    return [...config.items].sort((a, b) => a.orden - b.orden).map((i) => i.id);
  }
  return [...config.criterios].sort((a, b) => a.orden - b.orden).map((c) => c.id);
}

/**
 * Panel completo Offline-First del rol DOCENTE (RF-1.3, RF-7, RF-8, RF-9, RF-10, RF-11.1..11.2, RF-12.1..12.2):
 * sincroniza aulas asignadas con IndexedDB aislada (`mapcolor_${usuarioId}_${institucionId}`),
 * captura táctil y por teclado con recálculo < 100 ms, cola idempotente hacia `aplicar_mutaciones`,
 * descarga/carga validada de plantilla Excel oficial y exportación a Excel coloreado y PDF.
 */
export function PanelDocenteConectado({
  usuarioId,
  usuarioEmail,
  institucionId,
  institucionNombre,
  clienteSupabase,
  onCerrarSesion,
}: PropsPanelDocenteConectado): JSX.Element {
  const [enLinea, setEnLinea] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  );
  const [vista, setVista] = useState<'AULAS' | 'MAPA' | 'NO_SINCRONIZADOS'>('AULAS');
  const [evaluaciones, setEvaluaciones] = useState<ReadonlyArray<ContextoEvaluacionDocente>>([]);
  const [evaluacionActivaId, setEvaluacionActivaId] = useState<EvaluacionAulaId | null>(null);
  const [celdasActivas, setCeldasActivas] = useState<ReadonlyMap<ClaveCelda, ValorCelda>>(
    new Map(),
  );
  const [celdaSeleccionada, setCeldaSeleccionada] = useState<{
    readonly matriculaId: MatriculaId;
    readonly itemCriterioId: ItemCriterioId;
  } | null>(null);

  const [pendientesSync, setPendientesSync] = useState(0);
  const [rechazadas, setRechazadas] = useState<ReadonlyArray<RegistroRechazadaLocal>>([]);
  const [alertaRelojAdelantado, setAlertaRelojAdelantado] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Estado modal de carga de plantilla Excel
  const [modalPlantillaAbierto, setModalPlantillaAbierto] = useState(false);
  const [vistaPreviaPlantilla, setVistaPreviaPlantilla] = useState<ResultadoDiffPlantilla | null>(
    null,
  );
  const [erroresPlantilla, setErroresPlantilla] = useState<
    ReadonlyArray<ErrorValidacionPlantilla>
  >([]);
  const inputArchivoRef = useRef<HTMLInputElement | null>(null);

  const db = useMemo(
    () => obtenerBaseUsuarioInstitucion(usuarioId, institucionId),
    [usuarioId, institucionId],
  );

  const raw = clienteSupabase as unknown as ClienteSyncRaw | undefined;

  const transporteSync: AdaptadorSincronizacion | null = useMemo(() => {
    if (raw === undefined) return null;
    return crearAdaptadorSincronizacionSupabase({
      rpc: (fn, params) => raw.rpc(fn, params),
      async descargarSnapshot(evaluacionId, desdeIso) {
        let consulta = raw
          .from('respuestas_estudiantes')
          .select('*')
          .eq('evaluacion_aula_id', evaluacionId);
        if (desdeIso !== null && typeof consulta.gt === 'function') {
          consulta = consulta.gt('actualizado_en', desdeIso);
        }
        const [rResp, rEv] = await Promise.all([
          consulta,
          raw.from('evaluaciones_aula').select('*').eq('id', evaluacionId),
        ]);
        if (rResp.error !== null) {
          return { data: null, error: { message: rResp.error.message } };
        }
        const ev = rEv.data?.[0];
        const instrumentoId = String(ev?.instrumento_id ?? '') as InstrumentoId;
        const snapshot: SnapshotAulaRemoto = {
          evaluacionAulaId: evaluacionId,
          instrumentoId,
          versionEstructura: 1,
          actualizadoHasta: new Date().toISOString(),
          respuestas: (rResp.data ?? []).map(mapearFilaRespuestaRemota),
        };
        return { data: snapshot, error: null };
      },
    });
  }, [raw]);

  const asegurarDispositivoId = useCallback(async (): Promise<string> => {
    const existente = await db.meta.get('dispositivoId');
    if (existente !== undefined && existente.valor.trim().length > 0) {
      return existente.valor;
    }
    const nuevo = `web-${crypto.randomUUID()}`;
    await db.meta.put({ clave: 'dispositivoId', valor: nuevo });
    return nuevo;
  }, [db]);

  const refrescarEstadoCola = useCallback(async (): Promise<void> => {
    try {
      const [cantOutbox, listaRechazadas, metaReloj] = await Promise.all([
        db.outbox.count(),
        db.rechazadas.toArray(),
        db.meta.get('alertaRelojAdelantado'),
      ]);
      setPendientesSync(cantOutbox);
      setRechazadas(listaRechazadas);
      setAlertaRelojAdelantado(metaReloj !== undefined && metaReloj.valor.length > 0);
    } catch {
      // Base cerrada o entorno de test sin actividad asíncrona pendiente
    }
  }, [db]);

  const cargarCeldasDeDexie = useCallback(
    async (evaluacionId: EvaluacionAulaId): Promise<void> => {
      const filas = await db.respuestas.where('evaluacionAulaId').equals(evaluacionId).toArray();
      setCeldasActivas(construirMapaCeldas(filas));
    },
    [db],
  );

  const cargarDesdeDexie = useCallback(async (): Promise<void> => {
    const [evsLocales, instsLocales, matsLocales, catsMeta] = await Promise.all([
      db.evaluaciones.toArray(),
      db.instrumentos.toArray(),
      db.matriculas.toArray(),
      db.catalogos.where('tipo').equals('aula').toArray(),
    ]);

    const instPorId = new Map(instsLocales.map((i) => [i.id, i]));
    const metaPorEv = new Map<string, MetaCatalogoEvaluacion>();
    for (const c of catsMeta) {
      try {
        metaPorEv.set(c.id, JSON.parse(c.datosJson) as MetaCatalogoEvaluacion);
      } catch {
        // Ignorar metadato corrupto
      }
    }

    const lista: ContextoEvaluacionDocente[] = [];
    for (const ev of evsLocales) {
      const regIns = instPorId.get(ev.instrumentoId);
      if (regIns === undefined) continue;
      const meta = metaPorEv.get(ev.id);
      const estudiantes = matsLocales
        .filter((m) => m.aulaId === ev.aulaId)
        .sort((a, b) => a.ordenLista - b.ordenLista)
        .map((m) => ({
          matriculaId: m.id,
          ordenLista: m.ordenLista,
          codigo: m.codigo,
          nombreCompleto: m.nombreCompleto,
          retirado: m.retirado,
        }));

      lista.push({
        evaluacionAulaId: ev.id,
        aulaId: ev.aulaId,
        etiquetaAula: meta?.etiquetaAula ?? `Aula ${ev.aulaId}`,
        periodoNombre: meta?.periodoNombre ?? '',
        areaNombre: meta?.areaNombre ?? '',
        instrumentoId: ev.instrumentoId,
        instrumentoNombre: meta?.instrumentoNombre ?? String(ev.instrumentoId),
        estadoInstrumento: meta?.estadoInstrumento ?? 'PUBLICADO',
        versionEstructura: regIns.versionEstructura,
        config: regIns.configuracion,
        estudiantes,
      });
    }

    setEvaluaciones(lista);
  }, [db]);

  const sincronizarAulasConServidor = useCallback(async (): Promise<void> => {
    await refrescarEstadoCola();
    if (raw === undefined || !enLinea) {
      await cargarDesdeDexie();
      return;
    }

    try {
      const [rPer, rGra, rAre, rAul, paqueteIns, paqueteEv] = await Promise.all([
        raw.from('periodos').select('*').eq('institucion_id', institucionId),
        raw.from('grados').select('*').eq('institucion_id', institucionId),
        raw.from('areas').select('*').eq('institucion_id', institucionId),
        raw.from('aulas').select('*').eq('institucion_id', institucionId),
        cargarPaqueteInstrumentosInstitucion(raw, institucionId),
        cargarEvaluacionesYRespuestasInstitucion(raw, institucionId),
      ]);

      const perPorId = new Map((rPer.data ?? []).map((p) => [String(p.id), String(p.nombre)]));
      const graPorId = new Map((rGra.data ?? []).map((g) => [String(g.id), String(g.nombre)]));
      const arePorId = new Map((rAre.data ?? []).map((a) => [String(a.id), String(a.nombre)]));
      const aulPorId = new Map((rAul.data ?? []).map((a) => [String(a.id), a]));
      const resumenInsPorId = new Map(paqueteIns.resumenes.map((r) => [r.id, r]));

      const outboxActual = await db.outbox.toArray();
      const clavesOutbox = new Set(
        outboxActual.map((o) =>
          claveRespuestaTriple(o.evaluacionAulaId, o.matriculaId, o.itemCriterioId),
        ),
      );

      await db.transaction(
        'rw',
        [db.instrumentos, db.matriculas, db.evaluaciones, db.respuestas, db.catalogos],
        async () => {
          for (const resIns of paqueteIns.resumenes) {
            const cfg = paqueteIns.configuracionesPorId.get(resIns.id);
            if (cfg === undefined) continue;
            await db.instrumentos.put({
              id: resIns.id,
              areaId: resIns.areaId,
              versionEstructura: resIns.versionEstructura,
              configuracion: cfg,
            });
          }

          for (const [, ests] of paqueteEv.estudiantesPorAula) {
            for (const est of ests) {
              await db.matriculas.put({
                id: est.matriculaId,
                aulaId: est.aulaId,
                ordenLista: est.ordenLista,
                codigo: est.codigo,
                nombreCompleto: est.nombreCompleto,
                retirado: est.retirado,
              });
            }
          }

          const ahoraIso = new Date().toISOString();
          for (const ev of paqueteEv.evaluaciones) {
            const aulaRow = aulPorId.get(ev.aulaId);
            const gradoNombre = aulaRow !== undefined ? (graPorId.get(String(aulaRow.grado_id)) ?? '') : '';
            const seccion = aulaRow !== undefined ? String(aulaRow.seccion ?? '') : '';
            const periodoNombre =
              aulaRow !== undefined ? (perPorId.get(String(aulaRow.periodo_id)) ?? '') : '';
            const resIns = resumenInsPorId.get(ev.instrumentoId);
            const areaNombre = resIns !== undefined ? (arePorId.get(resIns.areaId) ?? '') : '';

            const meta: MetaCatalogoEvaluacion = {
              etiquetaAula: `${gradoNombre} ${seccion}`.trim() || `Aula ${seccion}`,
              periodoNombre,
              areaNombre,
              instrumentoNombre: resIns?.nombre ?? 'Instrumento',
              estadoInstrumento: resIns?.estado ?? 'PUBLICADO',
            };

            await db.catalogos.put({
              tipo: 'aula',
              id: ev.id,
              datosJson: JSON.stringify(meta),
            });

            await db.evaluaciones.put({
              id: ev.id,
              aulaId: ev.aulaId,
              instrumentoId: ev.instrumentoId,
              ultimoPullRespuestasEn: ahoraIso,
            });

            const locales = await db.respuestas
              .where('evaluacionAulaId')
              .equals(ev.id)
              .toArray();
            const remotas: ReadonlyArray<CeldaRespuesta> =
              paqueteEv.respuestasPorEvaluacion.get(ev.id) ?? [];
            const fusion = fusionarSnapshotRespuestas(locales, remotas, clavesOutbox);
            if (fusion.actualizadas.length > 0) {
              await db.respuestas.bulkPut([...fusion.actualizadas]);
            }
          }
        },
      );

      await cargarDesdeDexie();
      await refrescarEstadoCola();
    } catch {
      await cargarDesdeDexie();
    }
  }, [raw, enLinea, institucionId, db, cargarDesdeDexie, refrescarEstadoCola]);

  const dispararSincronizacionCola = useCallback(async (): Promise<void> => {
    if (transporteSync === null || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      await refrescarEstadoCola();
      return;
    }
    const res = await ejecutarCicloSincronizacion(db, transporteSync);
    if (res.ok && res.valor.relojAdelantado === 0) {
      await db.meta.delete('alertaRelojAdelantado');
    }
    await refrescarEstadoCola();
    if (evaluacionActivaId !== null) {
      await cargarCeldasDeDexie(evaluacionActivaId);
    }
  }, [transporteSync, db, refrescarEstadoCola, evaluacionActivaId, cargarCeldasDeDexie]);

  useEffect(() => {
    void sincronizarAulasConServidor();
  }, [sincronizarAulasConServidor]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const alConectar = (): void => {
      setEnLinea(true);
      void dispararSincronizacionCola().then(() => sincronizarAulasConServidor());
    };
    const alDesconectar = (): void => {
      setEnLinea(false);
    };
    window.addEventListener('online', alConectar);
    window.addEventListener('offline', alDesconectar);
    return () => {
      window.removeEventListener('online', alConectar);
      window.removeEventListener('offline', alDesconectar);
    };
  }, [dispararSincronizacionCola, sincronizarAulasConServidor]);

  const evaluacionActiva = useMemo(
    () => evaluaciones.find((e) => e.evaluacionAulaId === evaluacionActivaId) ?? null,
    [evaluaciones, evaluacionActivaId],
  );

  const soloLecturaActiva =
    evaluacionActiva !== null && evaluacionActiva.estadoInstrumento !== 'PUBLICADO';

  const resultadoMapa = useMemo(() => {
    if (evaluacionActiva === null) return null;
    const res = calcularMapaCalor({
      config: evaluacionActiva.config,
      estudiantes: evaluacionActiva.estudiantes.map((e) => ({
        matriculaId: e.matriculaId,
        retirado: e.retirado,
      })),
      celdas: celdasActivas,
    });
    return res.ok ? res.valor : null;
  }, [evaluacionActiva, celdasActivas]);

  const aplicarCambioCelda = useCallback(
    async (
      matriculaId: MatriculaId,
      itemCriterioId: ItemCriterioId,
      valor: ValorCelda,
    ): Promise<void> => {
      if (evaluacionActiva === null || soloLecturaActiva) return;
      setError(null);

      // Actualización optimista inmediata en memoria (< 100 ms)
      setCeldasActivas((prev) => {
        const copia = new Map(prev);
        copia.set(claveCelda(matriculaId, itemCriterioId), valor);
        return copia;
      });

      const dispositivoId = await asegurarDispositivoId();
      const resLocal = await registrarMutacionLocal(db, {
        evaluacionAulaId: evaluacionActiva.evaluacionAulaId,
        matriculaId,
        itemCriterioId,
        valor,
        dispositivoId,
        usuarioId,
      });

      if (!resLocal.ok) {
        setError(resLocal.error.mensaje);
        return;
      }

      await refrescarEstadoCola();
      if (enLinea) {
        void dispararSincronizacionCola();
      }
    },
    [
      evaluacionActiva,
      soloLecturaActiva,
      asegurarDispositivoId,
      db,
      usuarioId,
      refrescarEstadoCola,
      enLinea,
      dispararSincronizacionCola,
    ],
  );

  const manejarAtajo = useAtajosMatriz(
    evaluacionActiva?.config ?? {
      instrumentoId: '' as InstrumentoId,
      tipoMotor: 'ITEMS',
      permiteParcial: false,
      pesoParcialCent: 0,
      umbralCriticoCent: 5000,
      agrupadores: [],
      valores: [],
      items: [],
      niveles: [],
    },
    soloLecturaActiva,
    (accion) => {
      if (evaluacionActiva === null || celdaSeleccionada === null) return;
      const activos = evaluacionActiva.estudiantes.filter((e) => !e.retirado);
      const cols = obtenerColumnasOrdenadas(evaluacionActiva.config);
      if (activos.length === 0 || cols.length === 0) return;

      if (accion.tipo === 'VALOR') {
        void aplicarCambioCelda(
          celdaSeleccionada.matriculaId,
          celdaSeleccionada.itemCriterioId,
          accion.valor,
        );
        return;
      }

      const fIdx = Math.max(
        0,
        activos.findIndex((e) => e.matriculaId === celdaSeleccionada.matriculaId),
      );
      const cIdx = Math.max(
        0,
        cols.findIndex((id) => id === celdaSeleccionada.itemCriterioId),
      );
      const nuevaFila = activos[Math.min(activos.length - 1, Math.max(0, fIdx + accion.dFila))];
      const nuevaCol = cols[Math.min(cols.length - 1, Math.max(0, cIdx + accion.dCol))];
      if (nuevaFila !== undefined && nuevaCol !== undefined) {
        setCeldaSeleccionada({
          matriculaId: nuevaFila.matriculaId,
          itemCriterioId: nuevaCol,
        });
      }
    },
  );

  const manejarDescargarPlantilla = async (): Promise<void> => {
    if (evaluacionActiva === null) return;
    setError(null);
    const bytes = await generarPlantillaExcel({
      institucionId,
      institucionNombre,
      aulaId: evaluacionActiva.aulaId,
      aulaEtiqueta: evaluacionActiva.etiquetaAula,
      areaNombre: evaluacionActiva.areaNombre,
      instrumentoNombre: evaluacionActiva.instrumentoNombre,
      evaluacionAulaId: evaluacionActiva.evaluacionAulaId,
      versionEstructura: evaluacionActiva.versionEstructura,
      generadoPor: usuarioId,
      config: evaluacionActiva.config,
      estudiantes: evaluacionActiva.estudiantes,
      celdas: celdasActivas,
    });
    const nombre = `Plantilla_${limpiarNombreArchivo(evaluacionActiva.etiquetaAula)}_${limpiarNombreArchivo(evaluacionActiva.instrumentoNombre)}.xlsx`;
    descargarArchivoNavegador(
      bytes,
      nombre,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    setMensaje('Plantilla Excel oficial descargada.');
  };

  const manejarSeleccionArchivoPlantilla = async (
    e: ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (archivo === undefined || evaluacionActiva === null) return;

    const buffer = await archivo.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const validacion = await validarPlantillaExcel(bytes, archivo.name, {
      institucionId,
      aulaId: evaluacionActiva.aulaId,
      evaluacionAulaId: evaluacionActiva.evaluacionAulaId,
      instrumentoId: evaluacionActiva.instrumentoId,
      versionEstructuraVigente: evaluacionActiva.versionEstructura,
      instrumentoPublicado: evaluacionActiva.estadoInstrumento === 'PUBLICADO',
      config: evaluacionActiva.config,
      estudiantesActuales: evaluacionActiva.estudiantes,
    });

    if (!validacion.ok) {
      setErroresPlantilla(validacion.error);
      setVistaPreviaPlantilla(null);
      setModalPlantillaAbierto(true);
      return;
    }

    const diff = calcularDiffPlantilla(celdasActivas, validacion.valor.celdasLeidas);
    setErroresPlantilla([]);
    setVistaPreviaPlantilla(diff);
    setModalPlantillaAbierto(true);
  };

  const manejarConfirmarCargaPlantilla = async (): Promise<void> => {
    if (evaluacionActiva === null || vistaPreviaPlantilla === null) return;
    const cambios = [...vistaPreviaPlantilla.nuevas, ...vistaPreviaPlantilla.modificadas];
    const dispositivoId = await asegurarDispositivoId();

    const nuevoMapa = new Map(celdasActivas);
    for (const c of cambios) {
      nuevoMapa.set(claveCelda(c.matriculaId, c.itemCriterioId), c.valor);
      await registrarMutacionLocal(db, {
        evaluacionAulaId: evaluacionActiva.evaluacionAulaId,
        matriculaId: c.matriculaId,
        itemCriterioId: c.itemCriterioId,
        valor: c.valor,
        dispositivoId,
        usuarioId,
      });
    }
    setCeldasActivas(nuevoMapa);
    setModalPlantillaAbierto(false);
    setVistaPreviaPlantilla(null);
    setMensaje(`${cambios.length} respuestas importadas desde la plantilla Excel oficial.`);

    await refrescarEstadoCola();
    if (enLinea) {
      void dispararSincronizacionCola();
    }
  };

  const manejarExportarExcel = async (): Promise<void> => {
    if (evaluacionActiva === null || resultadoMapa === null) return;
    const bytes = await exportarAulaExcel({
      institucionNombre,
      aulaEtiqueta: evaluacionActiva.etiquetaAula,
      areaNombre: evaluacionActiva.areaNombre,
      instrumentoNombre: evaluacionActiva.instrumentoNombre,
      pendientesSync,
      config: evaluacionActiva.config,
      estudiantes: evaluacionActiva.estudiantes,
      celdas: celdasActivas,
      resultado: resultadoMapa,
    });
    descargarArchivoNavegador(
      bytes,
      `MapaCalor_${limpiarNombreArchivo(evaluacionActiva.etiquetaAula)}_${limpiarNombreArchivo(evaluacionActiva.instrumentoNombre)}.xlsx`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
  };

  const manejarExportarPdf = (): void => {
    if (evaluacionActiva === null || resultadoMapa === null) return;
    const bytes = exportarAulaPdf({
      institucionNombre,
      periodoNombre: evaluacionActiva.periodoNombre || 'Actual',
      aulaEtiqueta: evaluacionActiva.etiquetaAula,
      areaNombre: evaluacionActiva.areaNombre,
      instrumentoNombre: evaluacionActiva.instrumentoNombre,
      docenteNombre: usuarioEmail,
      pendientesSync,
      config: evaluacionActiva.config,
      estudiantes: evaluacionActiva.estudiantes,
      celdas: celdasActivas,
      resultado: resultadoMapa,
    });
    descargarArchivoNavegador(
      bytes,
      `Reporte_${limpiarNombreArchivo(evaluacionActiva.etiquetaAula)}_${limpiarNombreArchivo(evaluacionActiva.instrumentoNombre)}.pdf`,
      'application/pdf',
    );
  };

  const itemsAulasUi: ReadonlyArray<ItemAulaDocente> = evaluaciones.map((ev) => ({
    aulaId: ev.aulaId,
    evaluacionAulaId: ev.evaluacionAulaId,
    etiquetaAula: `${ev.etiquetaAula}${ev.areaNombre.length > 0 ? ` · ${ev.areaNombre}` : ''}`,
    instrumentoNombre: `${ev.instrumentoNombre} (${ev.estadoInstrumento})`,
    descargadaOffline: true,
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-teal-800">
            Mapcolor · Panel Docente ({institucionNombre})
          </span>
          {vista !== 'AULAS' && (
            <button
              type="button"
              onClick={() => setVista('AULAS')}
              className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              ← Mis aulas
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <IndicadorSync
            enLinea={enLinea}
            pendientes={pendientesSync}
            rechazadas={rechazadas.length}
            alertaRelojAdelantado={alertaRelojAdelantado}
            onAbrirBandeja={() => setVista('NO_SINCRONIZADOS')}
          />
          {pendientesSync > 0 && enLinea && (
            <button
              type="button"
              onClick={() => void dispararSincronizacionCola()}
              className="rounded bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Sincronizar ahora
            </button>
          )}
          <button
            type="button"
            onClick={() => onCerrarSesion?.()}
            className="text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            Cerrar sesión
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 p-4">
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

        {vista === 'AULAS' && (
          <div className="space-y-4">
            <MisAulasPage
              enLinea={enLinea}
              aulas={itemsAulasUi}
              onAbrirAula={({ evaluacionAulaId, descargarSnapshot }) => {
                setEvaluacionActivaId(evaluacionAulaId);
                setCeldaSeleccionada(null);
                setVista('MAPA');
                void (async () => {
                  if (descargarSnapshot) {
                    await sincronizarAulasConServidor();
                  }
                  await cargarCeldasDeDexie(evaluacionAulaId);
                })();
              }}
            />
            {itemsAulasUi.length === 0 && (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
                Aún no tiene evaluaciones publicadas en aulas asignadas. Solicite al Director que le asigne un aula y publique el instrumento correspondiente.
              </p>
            )}
          </div>
        )}

        {vista === 'NO_SINCRONIZADOS' && (
          <NoSincronizadosPage
            rechazadas={rechazadas}
            onExportarJson={() => {
              void exportarRespaldoLocalJson(db, { usuarioId, institucionId }).then((json) => {
                descargarArchivoNavegador(
                  json,
                  `Respaldo_Local_Mapcolor_${limpiarNombreArchivo(institucionNombre)}.json`,
                  'application/json',
                );
              });
            }}
            onDescartar={(mutId: MutacionId) => {
              void db.rechazadas.delete(mutId).then(() => refrescarEstadoCola());
            }}
          />
        )}

        {vista === 'MAPA' && evaluacionActiva !== null && resultadoMapa !== null && (
          <div
            className="space-y-6"
            onKeyDown={(e) => {
              if (celdaSeleccionada !== null) {
                manejarAtajo(e.key);
              }
            }}
          >
            {/* Barra de herramientas Excel / PDF */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void manejarDescargarPlantilla()}
                  className="rounded-lg border border-teal-700 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                >
                  Descargar plantilla Excel
                </button>

                {!soloLecturaActiva && (
                  <>
                    <input
                      ref={inputArchivoRef}
                      type="file"
                      accept=".xlsx"
                      aria-label="Seleccionar archivo de plantilla Excel"
                      onChange={(e) => void manejarSeleccionArchivoPlantilla(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => inputArchivoRef.current?.click()}
                      className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      Subir plantilla Excel
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void manejarExportarExcel()}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Exportar Excel coloreado
                </button>
                <button
                  type="button"
                  onClick={manejarExportarPdf}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Exportar PDF
                </button>
              </div>
            </div>

            {modalPlantillaAbierto && (
              <CargaPlantillaModal
                vistaPrevia={vistaPreviaPlantilla}
                errores={erroresPlantilla}
                onConfirmar={() => void manejarConfirmarCargaPlantilla()}
                onCancelar={() => {
                  setModalPlantillaAbierto(false);
                  setVistaPreviaPlantilla(null);
                  setErroresPlantilla([]);
                }}
              />
            )}

            {/* Selector rápido activo al pulsar una celda */}
            {celdaSeleccionada !== null && !soloLecturaActiva && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SelectorRapido
                  config={evaluacionActiva.config}
                  matriculaId={celdaSeleccionada.matriculaId}
                  itemCriterioId={celdaSeleccionada.itemCriterioId}
                  onSeleccionar={(valor) => {
                    void aplicarCambioCelda(
                      celdaSeleccionada.matriculaId,
                      celdaSeleccionada.itemCriterioId,
                      valor,
                    );
                  }}
                />
                <button
                  type="button"
                  onClick={() => setCeldaSeleccionada(null)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Cerrar selector
                </button>
              </div>
            )}

            <MapaCalorAulaPage
              tituloAula={`${evaluacionActiva.etiquetaAula} · ${evaluacionActiva.areaNombre} — ${evaluacionActiva.instrumentoNombre}`}
              config={evaluacionActiva.config}
              estudiantes={evaluacionActiva.estudiantes}
              celdas={celdasActivas}
              resultado={resultadoMapa}
              soloLectura={soloLecturaActiva}
              onClicCelda={(matriculaId, itemCriterioId) => {
                setCeldaSeleccionada({ matriculaId, itemCriterioId });
              }}
            />

            <div className="grid gap-4 lg:grid-cols-2">
              <GraficoBarrasNiveles resumen={resultadoMapa.resumenAula} />
              <GraficoBarrasItems
                items={resultadoMapa.porItem}
                umbralCriticoCent={evaluacionActiva.config.umbralCriticoCent}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
