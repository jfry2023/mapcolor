import { useState, type MouseEvent } from 'react';
import { PanelAdminConectado, type RutaAdmin } from '../paginas/admin/PanelAdminConectado';
import { InvitacionesPendientesPage } from '../paginas/auth/InvitacionesPendientesPage';
import { LoginPage } from '../paginas/auth/LoginPage';
import { SeleccionInstitucionPage } from '../paginas/auth/SeleccionInstitucionPage';
import { useSesion } from './ProveedorSesion';

export interface PropsRouterApp {
  readonly rutaInicial?: string;
}

const ENLACES_ADMIN: ReadonlyArray<{ readonly ruta: RutaAdmin; readonly etiqueta: string }> = [
  { ruta: '/', etiqueta: 'Inicio' },
  { ruta: '/admin/catalogos', etiqueta: 'Catálogos' },
  { ruta: '/admin/aulas', etiqueta: 'Aulas y Matrículas' },
  { ruta: '/admin/usuarios', etiqueta: 'Usuarios' },
  { ruta: '/admin/instrumentos', etiqueta: 'Instrumentos' },
  { ruta: '/admin/comparativo', etiqueta: 'Comparativo' },
  { ruta: '/admin/consolidados', etiqueta: 'Consolidados' },
];

/**
 * Router SPA y guardas de rol (ADMIN vs DOCENTE) con flujo de invitaciones pendientes
 * y selección de colegio activo (RF-1.1, RF-1.5, RF-1.9, RF-11.5).
 */
export function RouterApp({ rutaInicial = '/' }: PropsRouterApp): JSX.Element {
  const {
    estado,
    rolActivo,
    clienteSupabase,
    onIniciarSesion,
    onSeleccionarInstitucion,
    onAceptarInvitacion,
    onCerrarSesion,
  } = useSesion();

  const [rutaActual, setRutaActual] = useState<string>(rutaInicial);

  const navegar = (nuevaRuta: RutaAdmin): void => {
    setRutaActual(nuevaRuta);
    if (typeof window !== 'undefined' && window.history?.pushState !== undefined) {
      window.history.pushState({}, '', nuevaRuta);
    }
  };

  if (!estado.autenticado) {
    return (
      <LoginPage
        {...(onIniciarSesion !== undefined ? { onIniciarSesion } : {})}
      />
    );
  }

  const activas = estado.membresias.filter((m) => m.estado === 'ACTIVA');
  const pendientes = estado.membresias.filter((m) => m.estado === 'PENDIENTE');

  if (activas.length === 0) {
    if (pendientes.length > 0) {
      return (
        <InvitacionesPendientesPage
          invitaciones={pendientes}
          instituciones={estado.instituciones}
          {...(onAceptarInvitacion !== undefined ? { onAceptarInvitacion } : {})}
        />
      );
    }

    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-6">
          <h1 className="text-lg font-bold text-amber-900">Cuenta sin membresía activa</h1>
          <p className="mt-2 text-sm text-amber-800">
            Solicite al Director de su institución educativa que lo invite o active su cuenta.
          </p>
        </section>
      </main>
    );
  }

  if (estado.institucionActivaId === null || rolActivo === null) {
    return (
      <SeleccionInstitucionPage
        membresiasActivas={activas}
        instituciones={estado.instituciones}
        onSeleccionar={(id) => onSeleccionarInstitucion?.(id)}
      />
    );
  }

  const instActiva = estado.instituciones.find((i) => i.id === estado.institucionActivaId);
  const nombreInst = instActiva?.nombre ?? estado.institucionActivaId;

  if (rolActivo === 'DOCENTE') {
    // Un DOCENTE nunca ve enlaces ni vistas /admin/* (RF-11.5)
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="flex items-center justify-between border-b bg-white px-4 py-3">
          <span className="font-bold text-teal-800">Mapcolor · Panel Docente ({nombreInst})</span>
          <button
            type="button"
            onClick={() => onCerrarSesion?.()}
            className="text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            Cerrar sesión
          </button>
        </header>
        <main className="mx-auto max-w-5xl p-4">
          <h1 className="text-lg font-semibold text-slate-900">Mis aulas asignadas</h1>
        </main>
      </div>
    );
  }

  const manejarClicEnlace = (e: MouseEvent<HTMLAnchorElement>, destino: RutaAdmin): void => {
    e.preventDefault();
    navegar(destino);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-white px-4 py-3">
        <span className="font-bold text-teal-800">
          Mapcolor · IE {nombreInst} (ADMIN)
        </span>
        <nav className="flex flex-wrap items-center gap-3 text-sm">
          {ENLACES_ADMIN.map((item) => (
            <a
              key={item.ruta}
              href={item.ruta}
              onClick={(e) => manejarClicEnlace(e, item.ruta)}
              className={
                rutaActual === item.ruta
                  ? 'rounded bg-teal-50 px-2 py-1 font-semibold text-teal-800'
                  : 'px-2 py-1 text-slate-700 hover:text-teal-700'
              }
            >
              {item.etiqueta}
            </a>
          ))}
          <button
            type="button"
            onClick={() => onCerrarSesion?.()}
            className="ml-2 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Cerrar sesión
          </button>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl p-4">
        <PanelAdminConectado
          ruta={rutaActual}
          institucionId={estado.institucionActivaId}
          institucionNombre={nombreInst}
          {...(clienteSupabase !== undefined ? { clienteSupabase } : {})}
          onNavegar={navegar}
        />
      </main>
    </div>
  );
}
