import type { Institucion, InstitucionId, Membresia } from '../../../dominio';

export interface PropsSeleccionInstitucionPage {
  readonly membresiasActivas: ReadonlyArray<Membresia>;
  readonly instituciones: ReadonlyArray<Institucion>;
  readonly onSeleccionar: (institucionId: InstitucionId) => void;
}

export function SeleccionInstitucionPage({
  membresiasActivas,
  instituciones,
  onSeleccionar,
}: PropsSeleccionInstitucionPage): JSX.Element {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Seleccione su institución educativa</h1>
        <p className="mt-1 text-sm text-slate-600">
          Elija el colegio con el que trabajará en esta sesión.
        </p>
        <ul className="mt-4 space-y-2">
          {membresiasActivas.map((m) => {
            const inst = instituciones.find((i) => i.id === m.institucionId);
            const nombre = inst?.nombre ?? m.institucionId;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => onSeleccionar(m.institucionId)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-left hover:border-teal-500 hover:bg-teal-50"
                >
                  <span className="font-medium text-slate-900">{nombre}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    {m.rol}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
