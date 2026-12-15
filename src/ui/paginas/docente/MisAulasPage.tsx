import type { AulaId, EvaluacionAulaId } from '../../../dominio';

export interface ItemAulaDocente {
  readonly aulaId: AulaId;
  readonly evaluacionAulaId: EvaluacionAulaId;
  readonly etiquetaAula: string;
  readonly instrumentoNombre: string;
  readonly descargadaOffline: boolean;
}

export interface PropsMisAulasPage {
  readonly enLinea: boolean;
  readonly aulas: ReadonlyArray<ItemAulaDocente>;
  readonly onAbrirAula: (entrada: {
    readonly aulaId: AulaId;
    readonly evaluacionAulaId: EvaluacionAulaId;
    readonly descargarSnapshot: boolean;
  }) => void;
}

/**
 * Listado de aulas asignadas al docente; al abrir con conexión dispara descarga a IndexedDB (RF-1.3, RF-8.9).
 */
export function MisAulasPage({ enLinea, aulas, onAbrirAula }: PropsMisAulasPage): JSX.Element {
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Mis aulas asignadas</h1>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {aulas.map((aula) => (
          <li
            key={aula.evaluacionAulaId}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
          >
            <div>
              <h2 className="font-semibold text-slate-900">{aula.etiquetaAula}</h2>
              <p className="text-xs text-slate-600">{aula.instrumentoNombre}</p>
              <p className="mt-1 text-xs text-slate-500">
                {aula.descargadaOffline ? 'Disponible sin conexión' : 'Pendiente de descarga offline'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onAbrirAula({
                  aulaId: aula.aulaId,
                  evaluacionAulaId: aula.evaluacionAulaId,
                  descargarSnapshot: enLinea,
                })
              }
              className="mt-3 rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Abrir {aula.etiquetaAula}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
