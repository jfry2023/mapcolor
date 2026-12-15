export type RolInvitado = 'ADMIN' | 'DOCENTE';

export interface SolicitudInvitacionUsuario {
  readonly emailInvitado: string;
  readonly rol: RolInvitado;
}

export interface DependenciasInvitacionUsuario {
  readonly verificarAdminInstitucionActiva: () => Promise<{
    readonly esAdmin: boolean;
    readonly institucionId: string | null;
  }>;
  readonly asegurarUsuarioYMembresiaPendiente: (entrada: {
    readonly institucionId: string;
    readonly emailInvitado: string;
    readonly rol: RolInvitado;
  }) => Promise<{ readonly estadoMembresia: 'PENDIENTE' | 'ACTIVA' }>;
}

export type ErrorInvitacionUsuario = 'PERMISO_DENEGADO' | 'DATOS_INVITACION_INVALIDOS';

export type ResultadoInvitacionUsuario =
  | { readonly ok: true; readonly valor: { readonly estado: 'INVITACION_REGISTRADA' } }
  | { readonly ok: false; readonly error: ErrorInvitacionUsuario };

/**
 * Crea una membresía en estado PENDIENTE sin revelar jamás si el correo
 * ya existe o trabaja en otra institución (RF-2.7, CL-33).
 */
export async function procesarInvitacionUsuario(
  solicitud: SolicitudInvitacionUsuario,
  deps: DependenciasInvitacionUsuario,
): Promise<ResultadoInvitacionUsuario> {
  const email = solicitud.emailInvitado.trim().toLowerCase();
  if (
    !email.includes('@') ||
    (solicitud.rol !== 'ADMIN' && solicitud.rol !== 'DOCENTE')
  ) {
    return { ok: false, error: 'DATOS_INVITACION_INVALIDOS' };
  }

  const sesion = await deps.verificarAdminInstitucionActiva();
  if (!sesion.esAdmin || !sesion.institucionId) {
    return { ok: false, error: 'PERMISO_DENEGADO' };
  }

  await deps.asegurarUsuarioYMembresiaPendiente({
    institucionId: sesion.institucionId,
    emailInvitado: email,
    rol: solicitud.rol,
  });

  return {
    ok: true,
    valor: { estado: 'INVITACION_REGISTRADA' },
  };
}
