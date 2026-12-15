import type { ResultadoDiffPlantilla } from '../../../documentos/plantilla/diffPlantilla';
import type { ErrorValidacionPlantilla } from '../../../documentos/plantilla/validarPlantilla';

export interface PropsCargaPlantillaModal {
  readonly vistaPrevia: ResultadoDiffPlantilla | null;
  readonly errores: ReadonlyArray<ErrorValidacionPlantilla>;
  readonly onConfirmar: () => void;
  readonly onCancelar: () => void;
}

/**
 * Modal de vista previa de carga de plantilla oficial antes de encolar mutaciones (RF-10.3..10.5).
 */
export function CargaPlantillaModal({
  vistaPrevia,
  errores,
  onConfirmar,
  onCancelar,
}: PropsCargaPlantillaModal): JSX.Element {
  const hayCambios =
    vistaPrevia !== null &&
    vistaPrevia.nuevas.length + vistaPrevia.modificadas.length > 0;

  return (
    <section
      role="dialog"
      aria-label="Vista previa de carga de plantilla"
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-lg"
    >
      <h2 className="text-lg font-bold text-slate-900">Carga de plantilla Excel oficial</h2>

      {errores.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">Se rechazó la carga completa por los siguientes errores:</p>
          <ul className="mt-1 list-disc pl-5">
            {errores.map((e, idx) => (
              <li key={`${e.codigo}-${idx}`}>{e.mensaje}</li>
            ))}
          </ul>
        </div>
      )}

      {vistaPrevia !== null && errores.length === 0 && (
        <div className="space-y-1 rounded-lg bg-slate-50 p-4 text-sm text-slate-800">
          <p>{vistaPrevia.nuevas.length} nuevas respuestas</p>
          <p>{vistaPrevia.modificadas.length} respuestas modificadas</p>
          <p>{vistaPrevia.ignoradasEnBlanco} en blanco ignoradas (conservan valor previo)</p>
          <p>{vistaPrevia.sinCambios} sin cambios</p>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancelar}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={errores.length > 0 || !hayCambios}
          onClick={onConfirmar}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-300"
        >
          Confirmar carga
        </button>
      </div>
    </section>
  );
}
