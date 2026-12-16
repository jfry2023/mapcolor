import { useMemo, useState } from 'react';
import type { AreaId, AulaId, GradoId, InstrumentoId, NivelId, PeriodoId } from '../../../dominio';
import {
  consolidarEvaluaciones,
  type FiltroConsolidado,
  type RegistroEvaluacionConsolidado,
} from '../../../motor';

export interface OpcionFiltro<T extends string> {
  readonly id: T;
  readonly nombre: string;
}

export interface PropsConsolidadosPage {
  readonly periodos: ReadonlyArray<OpcionFiltro<PeriodoId>>;
  readonly niveles: ReadonlyArray<OpcionFiltro<NivelId>>;
  readonly areas: ReadonlyArray<OpcionFiltro<AreaId>>;
  readonly grados: ReadonlyArray<OpcionFiltro<GradoId>>;
  readonly registros: ReadonlyArray<RegistroEvaluacionConsolidado>;
  readonly onVerMapaCalor?: (entrada: {
    readonly aulaId: AulaId;
    readonly instrumentoId: InstrumentoId;
  }) => void;
}

/**
 * Panel ADMIN de consolidados filtrables por periodo, nivel, área y grado (RF-11.4, RF-11.6).
 */
export function ConsolidadosPage({
  periodos,
  niveles,
  areas,
  grados,
  registros,
  onVerMapaCalor,
}: PropsConsolidadosPage): JSX.Element {
  const [periodoId, setPeriodoId] = useState<PeriodoId | ''>('');
  const [nivelId, setNivelId] = useState<NivelId | ''>('');
  const [areaId, setAreaId] = useState<AreaId | ''>('');
  const [gradoId, setGradoId] = useState<GradoId | ''>('');

  const filtrados = useMemo(() => {
    const filtro: FiltroConsolidado = {
      ...(periodoId !== '' ? { periodoId } : {}),
      ...(nivelId !== '' ? { nivelId } : {}),
      ...(areaId !== '' ? { areaId } : {}),
      ...(gradoId !== '' ? { gradoId } : {}),
    };
    return consolidarEvaluaciones(filtro, registros);
  }, [periodoId, nivelId, areaId, gradoId, registros]);

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Consolidados institucionales</h1>

      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm">
        <select
          aria-label="Filtrar por periodo"
          value={periodoId}
          onChange={(e) => setPeriodoId(e.target.value as PeriodoId | '')}
          className="rounded border px-2 py-1"
        >
          <option value="">Todos los periodos</option>
          {periodos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por nivel"
          value={nivelId}
          onChange={(e) => setNivelId(e.target.value as NivelId | '')}
          className="rounded border px-2 py-1"
        >
          <option value="">Todos los niveles</option>
          {niveles.map((n) => (
            <option key={n.id} value={n.id}>
              {n.nombre}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por área"
          value={areaId}
          onChange={(e) => setAreaId(e.target.value as AreaId | '')}
          className="rounded border px-2 py-1"
        >
          <option value="">Todas las áreas</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por grado"
          value={gradoId}
          onChange={(e) => setGradoId(e.target.value as GradoId | '')}
          className="rounded border px-2 py-1"
        >
          <option value="">Todos los grados</option>
          {grados.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nombre}
            </option>
          ))}
        </select>
      </div>

      <ul className="divide-y rounded-xl border border-slate-200 bg-white">
        {filtrados.map((reg) => (
          <li
            key={`${reg.aulaId}-${reg.instrumentoId}`}
            className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
          >
            <div>
              <span className="font-semibold text-slate-900">{reg.etiquetaAula}</span>
              <p className="text-xs text-slate-600">
                Evaluados completos: {reg.resultado.resumenAula.completos} /{' '}
                {reg.resultado.resumenAula.totalActivos} · Incompletos:{' '}
                {reg.resultado.resumenAula.incompletos} · Sin evaluar:{' '}
                {reg.resultado.resumenAula.sinEvaluar}
              </p>
            </div>
            {onVerMapaCalor !== undefined && (
              <button
                type="button"
                onClick={() =>
                  onVerMapaCalor({ aulaId: reg.aulaId, instrumentoId: reg.instrumentoId })
                }
                className="rounded-lg border border-teal-700 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
              >
                Ver mapa de calor (solo lectura)
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
