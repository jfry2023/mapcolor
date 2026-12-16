import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Institucion, InstitucionId, Membresia, RolUsuario, EstadoMembresia, UsuarioId } from '../../dominio';
import { obtenerBaseSesionLocal } from '../../offline/db/gestorDb';
import { cerrarSesionLocalSegura } from '../../offline/respaldoLocal';
import { crearServicioAuth, type ClienteAuthSupabase, type RepositorioSesionLocal } from '../../supabase/auth';
import { crearClienteSupabase, leerConfigSupabase } from '../../supabase/cliente';
import { ProveedorSesion, type EstadoSesionApp } from './ProveedorSesion';
import { RouterApp } from './RouterApp';

const ESTADO_SESION_INICIAL: EstadoSesionApp = {
  autenticado: false,
  usuarioId: null,
  email: null,
  membresias: [],
  instituciones: [],
  institucionActivaId: null,
};

function crearRepoSesionLocalDexie(): RepositorioSesionLocal {
  return {
    async guardarSesion(sesion) {
      const db = obtenerBaseSesionLocal();
      await db.sesion.put({ clave: 'activa', ...sesion });
    },
    async leerSesion() {
      const db = obtenerBaseSesionLocal();
      const reg = await db.sesion.get('activa');
      if (reg === undefined) return null;
      return {
        usuarioId: reg.usuarioId,
        institucionActivaId: reg.institucionActivaId,
        actualizadoEn: reg.actualizadoEn,
      };
    },
    async limpiarSesionSegura() {
      await cerrarSesionLocalSegura();
    },
  };
}

/**
 * Componente raíz de Mapcolor conectado a Supabase Auth, IndexedDB aislada y RouterApp.
 */
export function App(): JSX.Element {
  const [estado, setEstado] = useState<EstadoSesionApp>(ESTADO_SESION_INICIAL);
  const [errorGlobal, setErrorGlobal] = useState<string | null>(null);

  const { supaCliente, servicioAuth, avisoConfig } = useMemo(() => {
    const cfg = leerConfigSupabase(import.meta.env as Readonly<Record<string, string | undefined>>);
    if (!cfg.ok) {
      return { supaCliente: null, servicioAuth: null, avisoConfig: cfg.error.mensaje };
    }

    const supa = crearClienteSupabase(cfg.valor);
    const clienteAuth: ClienteAuthSupabase = {
      async signInWithPassword(email, password) {
        const res = await supa.auth.signInWithPassword({ email, password });
        if (res.error !== null || res.data.user === null) {
          return { data: null, error: { message: res.error?.message ?? 'Error al iniciar sesión.' } };
        }
        return {
          data: {
            usuarioId: res.data.user.id as UsuarioId,
            email: res.data.user.email ?? email,
          },
          error: null,
        };
      },
      async signOut() {
        const res = await supa.auth.signOut();
        return { error: res.error !== null ? { message: res.error.message } : null };
      },
      async refreshSession() {
        const res = await supa.auth.refreshSession();
        return { error: res.error !== null ? { message: res.error.message } : null };
      },
      async rpcSeleccionarInstitucion(institucionId) {
        const res = await (supa as unknown as {
          rpc: (fn: string, params: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
        }).rpc('seleccionar_institucion_activa', { p_institucion_id: institucionId });
        return { error: res.error !== null ? { message: res.error.message } : null };
      },
      async rpcAceptarInvitacion(membresiaId) {
        const res = await (supa as unknown as {
          rpc: (fn: string, params: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
        }).rpc('aceptar_invitacion', { p_membresia_id: membresiaId });
        return { error: res.error !== null ? { message: res.error.message } : null };
      },
    };

    return {
      supaCliente: supa,
      servicioAuth: crearServicioAuth(clienteAuth, crearRepoSesionLocalDexie()),
      avisoConfig: null,
    };
  }, []);

  const cargarContextoUsuario = useCallback(async (usuarioId: UsuarioId, email: string): Promise<void> => {
    if (supaCliente === null) return;
    const clienteRaw = supaCliente as unknown as {
      from: (tabla: string) => {
        select: (cols: string) => Promise<{ data: ReadonlyArray<Record<string, unknown>> | null; error: { message: string } | null }>;
      };
    };

    const [resRoles, resInsts] = await Promise.all([
      clienteRaw.from('usuarios_roles').select('id, institucion_id, usuario_id, rol, estado'),
      clienteRaw.from('instituciones').select('id, nombre, codigo_modular, activo'),
    ]);

    if (resRoles.error !== null) {
      setErrorGlobal(resRoles.error.message);
      return;
    }

    const membresias: Membresia[] = (resRoles.data ?? []).map((r) => ({
      id: String(r.id),
      institucionId: String(r.institucion_id) as InstitucionId,
      usuarioId: String(r.usuario_id) as UsuarioId,
      rol: (r.rol === 'ADMIN' ? 'ADMIN' : 'DOCENTE') as RolUsuario,
      estado: (r.estado === 'ACTIVA' || r.estado === 'INACTIVA' ? r.estado : 'PENDIENTE') as EstadoMembresia,
    }));

    const instituciones: Institucion[] = (resInsts.data ?? []).map((i) => ({
      id: String(i.id) as InstitucionId,
      nombre: String(i.nombre),
      codigoModular: i.codigo_modular === null || i.codigo_modular === undefined ? null : String(i.codigo_modular),
      activo: Boolean(i.activo),
    }));

    const activas = membresias.filter((m) => m.estado === 'ACTIVA');
    let institucionActivaId: InstitucionId | null = null;
    if (activas.length === 1 && servicioAuth !== null) {
      const unica = activas[0]!;
      const sel = await servicioAuth.seleccionarInstitucionActiva(usuarioId, unica.institucionId);
      if (sel.ok) {
        institucionActivaId = unica.institucionId;
      }
    }

    setEstado({
      autenticado: true,
      usuarioId,
      email,
      membresias,
      instituciones,
      institucionActivaId,
    });
  }, [supaCliente, servicioAuth]);

  useEffect(() => {
    if (supaCliente === null) return;
    void supaCliente.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (user !== undefined) {
        void cargarContextoUsuario(user.id as UsuarioId, user.email ?? '');
      }
    });
  }, [supaCliente, cargarContextoUsuario]);

  const manejarIniciarSesion = (email: string, password: string): void => {
    if (servicioAuth === null) {
      setErrorGlobal('Supabase no está configurado en el entorno.');
      return;
    }
    setErrorGlobal(null);
    void servicioAuth.iniciarSesion(email, password).then((res) => {
      if (!res.ok) {
        setErrorGlobal(res.error.mensaje);
        return;
      }
      void cargarContextoUsuario(res.valor.usuarioId, res.valor.email);
    });
  };

  const manejarSeleccionInstitucion = (institucionId: InstitucionId): void => {
    if (servicioAuth !== null && estado.usuarioId !== null) {
      void servicioAuth.seleccionarInstitucionActiva(estado.usuarioId, institucionId).then((res) => {
        if (!res.ok) {
          setErrorGlobal(res.error.mensaje);
          return;
        }
        setEstado((prev) => ({ ...prev, institucionActivaId: institucionId }));
      });
      return;
    }
    setEstado((prev) => ({ ...prev, institucionActivaId: institucionId }));
  };

  const manejarAceptarInvitacion = (membresiaId: string): void => {
    if (servicioAuth === null) return;
    void servicioAuth.aceptarInvitacion(membresiaId).then((res) => {
      if (!res.ok) {
        setErrorGlobal(res.error.mensaje);
        return;
      }
      if (estado.usuarioId !== null) {
        void cargarContextoUsuario(estado.usuarioId, estado.email ?? '');
      }
    });
  };

  const manejarCerrarSesion = (): void => {
    if (servicioAuth !== null) {
      void servicioAuth.cerrarSesion();
    } else {
      void cerrarSesionLocalSegura();
    }
    setEstado(ESTADO_SESION_INICIAL);
  };

  return (
    <ProveedorSesion
      estado={estado}
      {...(supaCliente !== null ? { clienteSupabase: supaCliente } : {})}
      onIniciarSesion={manejarIniciarSesion}
      onSeleccionarInstitucion={manejarSeleccionInstitucion}
      onAceptarInvitacion={manejarAceptarInvitacion}
      onCerrarSesion={manejarCerrarSesion}
    >
      {avisoConfig !== null && (
        <div
          role="status"
          className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900"
        >
          Modo sin conexión a Supabase configurado ({avisoConfig})
        </div>
      )}
      {errorGlobal !== null && (
        <div
          role="alert"
          className="border-b border-red-200 bg-red-50 px-4 py-2 text-center text-xs text-red-800"
        >
          {errorGlobal}
        </div>
      )}
      <RouterApp rutaInicial={typeof window !== 'undefined' ? window.location.pathname : '/'} />
    </ProveedorSesion>
  );
}
