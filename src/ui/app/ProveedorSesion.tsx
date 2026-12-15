import { createContext, useContext, type ReactNode } from 'react';
import type { Institucion, InstitucionId, Membresia, RolUsuario, UsuarioId } from '../../dominio';
import type { ClienteSupabaseTipado } from '../../supabase/cliente';

export interface EstadoSesionApp {
  readonly autenticado: boolean;
  readonly usuarioId: UsuarioId | null;
  readonly email: string | null;
  readonly membresias: ReadonlyArray<Membresia>;
  readonly instituciones: ReadonlyArray<Institucion>;
  readonly institucionActivaId: InstitucionId | null;
}

export interface ContextoSesionValor {
  readonly estado: EstadoSesionApp;
  readonly rolActivo: RolUsuario | null;
  readonly clienteSupabase?: ClienteSupabaseTipado;
  readonly onIniciarSesion?: (email: string, password: string) => void;
  readonly onSeleccionarInstitucion?: (institucionId: InstitucionId) => void;
  readonly onAceptarInvitacion?: (membresiaId: string) => void;
  readonly onCerrarSesion?: () => void;
}

const ContextoSesion = createContext<ContextoSesionValor | null>(null);

export interface PropsProveedorSesion {
  readonly estado: EstadoSesionApp;
  readonly clienteSupabase?: ClienteSupabaseTipado;
  readonly onIniciarSesion?: (email: string, password: string) => void;
  readonly onSeleccionarInstitucion?: (institucionId: InstitucionId) => void;
  readonly onAceptarInvitacion?: (membresiaId: string) => void;
  readonly onCerrarSesion?: () => void;
  readonly children: ReactNode;
}

export function ProveedorSesion({
  estado,
  clienteSupabase,
  onIniciarSesion,
  onSeleccionarInstitucion,
  onAceptarInvitacion,
  onCerrarSesion,
  children,
}: PropsProveedorSesion): JSX.Element {
  const membresiaActiva =
    estado.institucionActivaId === null
      ? undefined
      : estado.membresias.find(
          (m) => m.institucionId === estado.institucionActivaId && m.estado === 'ACTIVA',
        );

  const valor: ContextoSesionValor = {
    estado,
    rolActivo: membresiaActiva?.rol ?? null,
    ...(clienteSupabase !== undefined ? { clienteSupabase } : {}),
    ...(onIniciarSesion !== undefined ? { onIniciarSesion } : {}),
    ...(onSeleccionarInstitucion !== undefined ? { onSeleccionarInstitucion } : {}),
    ...(onAceptarInvitacion !== undefined ? { onAceptarInvitacion } : {}),
    ...(onCerrarSesion !== undefined ? { onCerrarSesion } : {}),
  };

  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>;
}

export function useSesion(): ContextoSesionValor {
  const ctx = useContext(ContextoSesion);
  if (ctx === null) {
    throw new Error('useSesion debe usarse dentro de ProveedorSesion.');
  }
  return ctx;
}
