import type { Institucion, Membresia } from '../../../dominio';

export interface PropsInvitacionesPendientesPage {
  readonly invitaciones: ReadonlyArray<Membresia>;
  readonly instituciones: ReadonlyArray<Institucion>;
  readonly onAceptarInvitacion?: (membresiaId: string) => void;
}

export function InvitacionesPendientesPage({
  invitaciones,
  instituciones,
  onAceptarInvitacion,
}: PropsInvitacionesPendientesPage): JSX.Element {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Invitaciones pendientes</h1>
        <p className="mt-1 text-sm text-slate-600">
          Acepte una invitación para activar su acceso a la institución educativa.
        </p>
        <ul className="mt-4 space-y-3">
          {invitaciones.map((inv) => {
            const inst = instituciones.find((i) => i.id === inv.institucionId);
            return (
              <li
                key={inv.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
              >
                <div>
                  <p className="font-medium text-slate-900">{inst?.nombre ?? inv.institucionId}</p>
                  <p className="text-xs text-slate-600">Rol asignado: {inv.rol}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onAceptarInvitacion?.(inv.id)}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Aceptar invitación
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
