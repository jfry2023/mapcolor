import { describe, expect, it, vi } from 'vitest';
import {
  crearInstitucionId,
  crearUsuarioId,
  desempaquetarO,
  esErr,
  esOk,
} from '../../src/dominio';
import {
  crearServicioAuth,
  type ClienteAuthSupabase,
  type RepositorioSesionLocal,
} from '../../src/supabase/auth';

const usr1 = desempaquetarO(crearUsuarioId('usr-1'), '' as never);
const inst1 = desempaquetarO(crearInstitucionId('inst-1'), '' as never);
const inst2 = desempaquetarO(crearInstitucionId('inst-2'), '' as never);

describe('T25 — Servicio de Auth, sesión offline, selección de colegio e invitaciones (RF-1.1, RF-1.5, RF-1.7, RF-1.9, RF-8.10, CL-21, CL-32, CL-33)', () => {
  it('inicia sesión online, reanuda sesión offline y selecciona institución activa refrescando JWT (RF-1.7, RF-1.9)', async () => {
    let sesionGuardada: { usuarioId: typeof usr1; institucionActivaId: typeof inst1 | null } | null = null;
    const repoLocal: RepositorioSesionLocal = {
      guardarSesion: vi.fn(async (s) => {
        sesionGuardada = { usuarioId: s.usuarioId, institucionActivaId: s.institucionActivaId };
      }),
      leerSesion: vi.fn(async () =>
        sesionGuardada === null
          ? null
          : { ...sesionGuardada, actualizadoEn: '2026-03-10T10:00:00.000Z' },
      ),
      limpiarSesionSegura: vi.fn(async () => {
        sesionGuardada = null;
      }),
    };

    const cliente: ClienteAuthSupabase = {
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { usuarioId: usr1, email: 'docente@ie.edu.pe' },
        error: null,
      }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      refreshSession: vi.fn().mockResolvedValue({ error: null }),
      rpcSeleccionarInstitucion: vi.fn().mockResolvedValue({ error: null }),
      rpcAceptarInvitacion: vi.fn().mockResolvedValue({ error: null }),
    };

    const auth = crearServicioAuth(cliente, repoLocal);

    const loginRes = await auth.iniciarSesion('docente@ie.edu.pe', 'secreto123');
    expect(esOk(loginRes)).toBe(true);
    expect(repoLocal.guardarSesion).toHaveBeenCalledTimes(1);

    // Reanudar offline sin llamar a Supabase
    const offlineRes = await auth.reanudarSesionOffline();
    expect(esOk(offlineRes)).toBe(true);
    if (esOk(offlineRes)) {
      expect(offlineRes.valor?.usuarioId).toBe(usr1);
    }

    // Seleccionar institución activa -> invoca RPC + refreshSession() (RF-1.9)
    const selRes = await auth.seleccionarInstitucionActiva(usr1, inst2);
    expect(esOk(selRes)).toBe(true);
    expect(cliente.rpcSeleccionarInstitucion).toHaveBeenCalledWith(inst2);
    expect(cliente.refreshSession).toHaveBeenCalledTimes(1);

    // Aceptar invitación pendiente (CL-33)
    const acepRes = await auth.aceptarInvitacion('memb-pend-1');
    expect(esOk(acepRes)).toBe(true);
    expect(cliente.rpcAceptarInvitacion).toHaveBeenCalledWith('memb-pend-1');

    // Cerrar sesión seguro (limpia sesión local sin destruir BD aislada del usuario, CL-32)
    await auth.cerrarSesion();
    expect(repoLocal.limpiarSesionSegura).toHaveBeenCalledTimes(1);
    const trasCierre = await auth.reanudarSesionOffline();
    expect(esOk(trasCierre) && trasCierre.valor).toBeNull();
  });

  it('devuelve error tipado cuando fallan credenciales o la selección de colegio', async () => {
    const repoLocal: RepositorioSesionLocal = {
      guardarSesion: vi.fn(),
      leerSesion: vi.fn().mockResolvedValue(null),
      limpiarSesionSegura: vi.fn(),
    };
    const cliente: ClienteAuthSupabase = {
      signInWithPassword: vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Invalid login credentials' },
      }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      refreshSession: vi.fn().mockResolvedValue({ error: null }),
      rpcSeleccionarInstitucion: vi.fn().mockResolvedValue({ error: { message: 'Sin membresía' } }),
      rpcAceptarInvitacion: vi.fn().mockResolvedValue({ error: { message: 'Expirada' } }),
    };

    const auth = crearServicioAuth(cliente, repoLocal);
    expect(esErr(await auth.iniciarSesion('x@ie.pe', 'mal'))).toBe(true);
    expect(esErr(await auth.seleccionarInstitucionActiva(usr1, inst1))).toBe(true);
    expect(esErr(await auth.aceptarInvitacion('memb-x'))).toBe(true);
  });
});
