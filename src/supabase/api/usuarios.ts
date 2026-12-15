import {
  err,
  ok,
  type AreaId,
  type AsignacionDocenteAula,
  type AulaId,
  type EstadoMembresia,
  type InstitucionId,
  type Membresia,
  type Result,
  type RolUsuario,
  type UsuarioId,
} from '../../dominio';
import type { ClienteTablasSupabase } from './estructura';

export interface SolicitudInvitarUsuario {
  readonly institucionId: InstitucionId;
  readonly email: string;
  readonly rol: RolUsuario;
}

export interface SolicitudAsignarDocente {
  readonly institucionId: InstitucionId;
  readonly aulaId: AulaId;
  readonly docenteId: UsuarioId;
  readonly areaId: AreaId | null;
}

export interface ErrorApiUsuarios {
  readonly codigo: 'ERROR_API_USUARIOS';
  readonly mensaje: string;
}

export interface ApiUsuarios {
  listarMembresias(
    institucionId: InstitucionId,
  ): Promise<Result<ReadonlyArray<Membresia>, ErrorApiUsuarios>>;
  invitarUsuario(
    solicitud: SolicitudInvitarUsuario,
  ): Promise<Result<Membresia, ErrorApiUsuarios>>;
  asignarDocenteAula(
    solicitud: SolicitudAsignarDocente,
  ): Promise<Result<AsignacionDocenteAula, ErrorApiUsuarios>>;
  retirarAsignacionDocente(asignacionId: string): Promise<Result<void, ErrorApiUsuarios>>;
}

function aMembresia(r: Record<string, unknown>): Membresia {
  return {
    id: String(r.id),
    institucionId: String(r.institucion_id) as InstitucionId,
    usuarioId: String(r.usuario_id) as UsuarioId,
    rol: (r.rol === 'ADMIN' ? 'ADMIN' : 'DOCENTE') as RolUsuario,
    estado: (r.estado === 'ACTIVA' || r.estado === 'INACTIVA' ? r.estado : 'PENDIENTE') as EstadoMembresia,
  };
}

function aAsignacion(r: Record<string, unknown>): AsignacionDocenteAula {
  return {
    id: String(r.id),
    institucionId: String(r.institucion_id) as InstitucionId,
    aulaId: String(r.aula_id) as AulaId,
    docenteId: String(r.docente_id) as UsuarioId,
    areaId: r.area_id === null || r.area_id === undefined ? null : (String(r.area_id) as AreaId),
  };
}

/** Implementación concreta de ApiUsuarios sobre Supabase PostgreSQL (B1). */
export function crearApiUsuariosSupabase(cliente: ClienteTablasSupabase): ApiUsuarios {
  return {
    async listarMembresias(institucionId) {
      const { data, error } = await cliente
        .from('usuarios_roles')
        .select('*')
        .eq('institucion_id', institucionId);
      if (error !== null) return err({ codigo: 'ERROR_API_USUARIOS', mensaje: error.message });
      return ok((data ?? []).map(aMembresia));
    },

    async invitarUsuario(solicitud) {
      const { data, error } = await cliente
        .from('usuarios_roles')
        .insert({
          institucion_id: solicitud.institucionId,
          email_invitado: solicitud.email,
          rol: solicitud.rol,
          estado: 'PENDIENTE',
        })
        .select('*')
        .single();
      if (error !== null || data === null) {
        return err({
          codigo: 'ERROR_API_USUARIOS',
          mensaje: error?.message ?? 'No se pudo invitar al usuario.',
        });
      }
      return ok(aMembresia(data));
    },

    async asignarDocenteAula(solicitud) {
      const { data, error } = await cliente
        .from('docentes_aulas')
        .insert({
          institucion_id: solicitud.institucionId,
          aula_id: solicitud.aulaId,
          docente_id: solicitud.docenteId,
          area_id: solicitud.areaId,
        })
        .select('*')
        .single();
      if (error !== null || data === null) {
        return err({
          codigo: 'ERROR_API_USUARIOS',
          mensaje: error?.message ?? 'No se pudo asignar el docente al aula.',
        });
      }
      return ok(aAsignacion(data));
    },

    async retirarAsignacionDocente(asignacionId) {
      const { error } = await cliente.from('docentes_aulas').delete().eq('id', asignacionId);
      if (error !== null) return err({ codigo: 'ERROR_API_USUARIOS', mensaje: error.message });
      return ok(undefined);
    },
  };
}
