export interface PropsIndicadorSync {
  readonly enLinea: boolean;
  readonly pendientes: number;
  readonly rechazadas: number;
  readonly alertaRelojAdelantado: boolean;
  readonly onAbrirBandeja?: () => void;
}

/**
 * Barra de estado de conexión, mutaciones pendientes/rechazadas y alerta de reloj adelantado (RF-8.5, CL-12).
 */
export function IndicadorSync({
  enLinea,
  pendientes,
  rechazadas,
  alertaRelojAdelantado,
  onAbrirBandeja,
}: PropsIndicadorSync): JSX.Element {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
        <span
          className={
            enLinea
              ? 'font-semibold text-emerald-700'
              : 'font-semibold text-amber-700'
          }
        >
          {enLinea ? 'En línea' : 'Sin conexión (modo offline)'}
        </span>
        <span className="text-slate-700">{pendientes} pendientes</span>
        {rechazadas > 0 && (
          <button
            type="button"
            onClick={onAbrirBandeja}
            className="rounded bg-red-100 px-2 py-0.5 font-semibold text-red-800 hover:bg-red-200"
          >
            {rechazadas} no sincronizados
          </button>
        )}
      </div>

      {alertaRelojAdelantado && (
        <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          El reloj de este dispositivo está adelantado respecto al servidor. Corrija la fecha y hora para sincronizar.
        </div>
      )}
    </div>
  );
}
