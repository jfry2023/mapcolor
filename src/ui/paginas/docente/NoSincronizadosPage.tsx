import { useState } from 'react';
import type { MutacionId } from '../../../dominio';
import type { RegistroRechazadaLocal } from '../../../offline/db/esquema';

export interface PropsNoSincronizadosPage {
  readonly rechazadas: ReadonlyArray<RegistroRechazadaLocal>;
  readonly onExportarJson: () => void;
  readonly onDescartar: (clientMutationId: MutacionId) => void;
}

/**
 * Bandeja "No sincronizados" con motivo de rechazo, exportación JSON y descarte con confirmación (RF-8.7, CL-13, CL-14).
 */
export function NoSincronizadosPage({
  rechazadas,
  onExportarJson,
  onDescartar,
}: PropsNoSincronizadosPage): JSX.Element {
  const [confirmandoId, setConfirmandoId] = useState<MutacionId | null>(null);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-900">Registros no sincronizados</h1>
        <button
          type="button"
          onClick={onExportarJson}
          className="rounded-lg border border-teal-700 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50"
        >
          Exportar respaldo JSON
        </button>
      </div>

      {rechazadas.length === 0 ? (
        <p className="text-sm text-slate-600">No hay mutaciones rechazadas.</p>
      ) : (
        <ul className="divide-y rounded-xl border border-slate-200 bg-white">
          {rechazadas.map((reg) => (
            <li key={reg.clientMutationId} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <div>
                <p className="font-medium text-slate-900">
                  Motivo: <span className="font-mono text-red-700">{reg.motivo}</span>
                </p>
                <p className="text-xs text-slate-600">
                  Matrícula {reg.matriculaId} · Ítem {reg.itemCriterioId} · {reg.rechazadaEn}
                </p>
              </div>
              <div className="flex gap-2">
                {confirmandoId === reg.clientMutationId ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDescartar(reg.clientMutationId);
                      setConfirmandoId(null);
                    }}
                    className="rounded bg-red-700 px-3 py-1 text-xs font-semibold text-white"
                  >
                    Confirmar descarte
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmandoId(reg.clientMutationId)}
                    className="rounded border border-red-300 px-3 py-1 text-xs font-medium text-red-700"
                  >
                    Descartar
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
