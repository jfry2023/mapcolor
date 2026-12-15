import type { InstrumentoId, InstrumentoResumen } from '../../../dominio';

export interface PropsInstrumentosPage {
  readonly instrumentos: ReadonlyArray<InstrumentoResumen>;
  readonly onSeleccionar: (instrumentoId: InstrumentoId) => void;
  readonly onCrearNuevo: () => void;
}

export function InstrumentosPage({
  instrumentos,
  onSeleccionar,
  onCrearNuevo,
}: PropsInstrumentosPage): JSX.Element {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">Instrumentos de evaluación</h1>
        <button
          type="button"
          onClick={onCrearNuevo}
          className="rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white"
        >
          Nuevo instrumento
        </button>
      </div>
      <ul className="divide-y rounded-xl border bg-white">
        {instrumentos.map((ins) => (
          <li key={ins.id} className="flex items-center justify-between p-4 text-sm">
            <div>
              <p className="font-semibold text-slate-900">{ins.nombre}</p>
              <p className="text-xs text-slate-600">
                Motor: {ins.tipoMotor} · Estado: {ins.estado} · v{ins.versionEstructura}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSeleccionar(ins.id)}
              className="rounded border px-3 py-1 text-xs font-medium text-teal-700"
            >
              Configurar
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
