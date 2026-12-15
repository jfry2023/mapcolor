import { useState, type FormEvent } from 'react';
import type {
  AreaCurricular,
  Grado,
  InstitucionId,
  NivelEducativo,
  NivelId,
  Periodo,
  PeriodoId,
} from '../../../dominio';

export interface PropsCatalogosPage {
  readonly institucionId: InstitucionId;
  readonly periodos: ReadonlyArray<Periodo>;
  readonly niveles: ReadonlyArray<NivelEducativo>;
  readonly grados: ReadonlyArray<Grado>;
  readonly areas: ReadonlyArray<AreaCurricular>;
  readonly onCrearPeriodo?: (nombre: string) => void;
  readonly onArchivarPeriodo?: (periodoId: PeriodoId) => void;
  readonly onCrearNivel?: (nombre: string) => void;
  readonly onCrearGrado?: (nivelId: NivelId, nombre: string) => void;
  readonly onCrearArea?: (nombre: string) => void;
}

/**
 * Pantalla ADMIN de catálogos institucionales 100 % dinámicos (RF-2.1, RNF-11).
 */
export function CatalogosPage({
  periodos,
  niveles,
  grados,
  areas,
  onCrearPeriodo,
  onArchivarPeriodo,
  onCrearNivel,
  onCrearGrado,
  onCrearArea,
}: PropsCatalogosPage): JSX.Element {
  const [nuevoPeriodo, setNuevoPeriodo] = useState('');
  const [nuevoNivel, setNuevoNivel] = useState('');
  const [nivelParaGrado, setNivelParaGrado] = useState<NivelId | ''>(niveles[0]?.id ?? '');
  const [nuevoGrado, setNuevoGrado] = useState('');
  const [nuevaArea, setNuevaArea] = useState('');

  const nivelEfectivo = nivelParaGrado !== '' ? nivelParaGrado : (niveles[0]?.id ?? '');

  const manejarCrearPeriodo = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const limpio = nuevoPeriodo.trim();
    if (limpio.length === 0) return;
    onCrearPeriodo?.(limpio);
    setNuevoPeriodo('');
  };

  const manejarCrearNivel = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const limpio = nuevoNivel.trim();
    if (limpio.length === 0) return;
    onCrearNivel?.(limpio);
    setNuevoNivel('');
  };

  const manejarCrearGrado = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const limpio = nuevoGrado.trim();
    if (limpio.length === 0 || nivelEfectivo === '') return;
    onCrearGrado?.(nivelEfectivo, limpio);
    setNuevoGrado('');
  };

  const manejarCrearArea = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const limpio = nuevaArea.trim();
    if (limpio.length === 0) return;
    onCrearArea?.(limpio);
    setNuevaArea('');
  };

  return (
    <section className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900">Catálogos institucionales</h1>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-800">Periodos académicos ({periodos.length})</h2>
        <form onSubmit={manejarCrearPeriodo} className="mt-2 flex gap-2">
          <label htmlFor="nuevo-periodo" className="sr-only">
            Nuevo periodo
          </label>
          <input
            id="nuevo-periodo"
            aria-label="Nuevo periodo"
            value={nuevoPeriodo}
            onChange={(e) => setNuevoPeriodo(e.target.value)}
            placeholder="Ej. 2026"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
          >
            Agregar periodo
          </button>
        </form>
        <ul className="mt-3 divide-y text-sm">
          {periodos.map((p) => (
            <li key={p.id} className="flex items-center justify-between py-1.5">
              <span className={p.archivado ? 'text-slate-400 line-through' : 'text-slate-800'}>
                {p.nombre}
              </span>
              {!p.archivado && (
                <button
                  type="button"
                  onClick={() => onArchivarPeriodo?.(p.id)}
                  className="text-xs text-amber-700 hover:underline"
                >
                  Archivar {p.nombre}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-800">Niveles educativos ({niveles.length})</h2>
        <form onSubmit={manejarCrearNivel} className="mt-2 flex gap-2">
          <input
            aria-label="Nuevo nivel educativo"
            value={nuevoNivel}
            onChange={(e) => setNuevoNivel(e.target.value)}
            placeholder="Ej. Primaria, Secundaria"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
          >
            Agregar nivel
          </button>
        </form>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {niveles.map((n) => (
            <li key={n.id} className="rounded-full bg-slate-100 px-3 py-1 text-slate-800">
              {n.nombre}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-800">Grados ({grados.length})</h2>
        <form onSubmit={manejarCrearGrado} className="mt-2 flex flex-wrap gap-2">
          <select
            aria-label="Nivel para el grado"
            value={nivelEfectivo}
            onChange={(e) => setNivelParaGrado(e.target.value as NivelId)}
            className="rounded border border-slate-300 px-2 py-1.5 text-sm"
          >
            {niveles.length === 0 ? (
              <option value="">Primero cree un nivel</option>
            ) : (
              niveles.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.nombre}
                </option>
              ))
            )}
          </select>
          <input
            aria-label="Nuevo grado"
            value={nuevoGrado}
            onChange={(e) => setNuevoGrado(e.target.value)}
            placeholder="Ej. 1.°, 2.°"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            disabled={niveles.length === 0}
            className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800 disabled:bg-slate-300"
          >
            Agregar grado
          </button>
        </form>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {grados.map((g) => {
            const niv = niveles.find((n) => n.id === g.nivelId);
            return (
              <li key={g.id} className="rounded-full bg-teal-50 px-3 py-1 text-teal-900">
                {g.nombre} {niv !== undefined ? `(${niv.nombre})` : ''}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-800">Áreas curriculares ({areas.length})</h2>
        <form onSubmit={manejarCrearArea} className="mt-2 flex gap-2">
          <input
            aria-label="Nueva área curricular"
            value={nuevaArea}
            onChange={(e) => setNuevaArea(e.target.value)}
            placeholder="Nombre del área"
            className="rounded border border-slate-300 px-3 py-1.5 text-sm"
          />
          <button
            type="submit"
            className="rounded bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
          >
            Agregar área
          </button>
        </form>
        <ul className="mt-3 flex flex-wrap gap-2 text-sm">
          {areas.map((a) => (
            <li key={a.id} className="rounded-full bg-slate-100 px-3 py-1 text-slate-800">
              {a.nombre}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
