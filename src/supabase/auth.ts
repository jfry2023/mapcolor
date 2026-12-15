import { err, ok, type InstitucionId, type Result, type UsuarioId } from '../dominio';

export interface SesionCacheadaLocal {
  readonly usuarioId: UsuarioId;
  readonly institucionActivaId: InstitucionId | null;
  readonly actualizadoEn: string;
}

export interface RepositorioSesionLocal {
  guardarSesion(sesion: SesionCacheadaLocal): Promise<void>;
  leerSesion(): Promise<SesionCacheadaLocal | null>;
  limpiarSesionSegura(): Promise<void>;
}

export interface ClienteAuthSupabase {
  signInWithPassword(
    email: string,
    password: string,
  ): Promise<{
    readonly data: { readonly usuarioId: UsuarioId; readonly email: string } | null;
    readonly error: { readonly message: string } | null;
  }>;
  signOut(): Promise<{ readonly error: { readonly message: string } | null }>;
  refreshSession(): Promise<{ readonly error: { readonly message: string } | null }>;
  rpcSeleccionarInstitucion(
    institucionId: InstitucionId,
  ): Promise<{ readonly error: { readonly message: string } | null }>;
  rpcAceptarInvitacion(
    membresiaId: string,
  ): Promise<{ readonly error: { readonly message: string } | null }>;
}

export interface ErrorAuth {
  readonly codigo:
    | 'CREDENCIALES_INVALIDAS'
    | 'ERROR_SELECCION_INSTITUCION'
    | 'ERROR_ACEPTAR_INVITACION'
    | 'ERROR_SESION_LOCAL';
  readonly mensaje: string;
}

export interface ServicioAuth {
  iniciarSesion(
    email: string,
    password: string,
  ): Promise<Result<{ readonly usuarioId: UsuarioId; readonly email: string }, ErrorAuth>>;
  reanudarSesionOffline(): Promise<Result<SesionCacheadaLocal | null, ErrorAuth>>;
  seleccionarInstitucionActiva(
    usuarioId: UsuarioId,
    institucionId: InstitucionId,
  ): Promise<Result<void, ErrorAuth>>;
  aceptarInvitacion(membresiaId: string): Promise<Result<void, ErrorAuth>>;
  cerrarSesion(): Promise<void>;
}

/**
 * Servicio de autenticación online/offline, selección de institución activa con refreshSession()
 * y cierre seguro preservando bases IndexedDB aisladas por (usuario_id, institucion_id) (T25).
 */
export function crearServicioAuth(
  cliente: ClienteAuthSupabase,
  repoLocal: RepositorioSesionLocal,
): ServicioAuth {
  return {
    async iniciarSesion(email, password) {
      const { data, error } = await cliente.signInWithPassword(email, password);
      if (error !== null || data === null) {
        return err({
          codigo: 'CREDENCIALES_INVALIDAS',
          mensaje: error?.message ?? 'Correo o contraseña incorrectos.',
        });
      }

      await repoLocal.guardarSesion({
        usuarioId: data.usuarioId,
        institucionActivaId: null,
        actualizadoEn: new Date().toISOString(),
      });
      return ok(data);
    },

    async reanudarSesionOffline() {
      try {
        const sesion = await repoLocal.leerSesion();
        return ok(sesion);
      } catch (causa) {
        return err({
          codigo: 'ERROR_SESION_LOCAL',
          mensaje: causa instanceof Error ? causa.message : 'No se pudo leer la sesión local.',
        });
      }
    },

    async seleccionarInstitucionActiva(usuarioId, institucionId) {
      const rpcRes = await cliente.rpcSeleccionarInstitucion(institucionId);
      if (rpcRes.error !== null) {
        return err({
          codigo: 'ERROR_SELECCION_INSTITUCION',
          mensaje: rpcRes.error.message,
        });
      }

      const refRes = await cliente.refreshSession();
      if (refRes.error !== null) {
        return err({
          codigo: 'ERROR_SELECCION_INSTITUCION',
          mensaje: refRes.error.message,
        });
      }

      await repoLocal.guardarSesion({
        usuarioId,
        institucionActivaId: institucionId,
        actualizadoEn: new Date().toISOString(),
      });
      return ok(undefined);
    },

    async aceptarInvitacion(membresiaId) {
      const res = await cliente.rpcAceptarInvitacion(membresiaId);
      if (res.error !== null) {
        return err({
          codigo: 'ERROR_ACEPTAR_INVITACION',
          mensaje: res.error.message,
        });
      }
      return ok(undefined);
    },

    async cerrarSesion() {
      try {
        await cliente.signOut();
      } catch {
        // Cierre local inmediato aunque no haya red (RF-8.10)
      }
      await repoLocal.limpiarSesionSegura();
    },
  };
}
