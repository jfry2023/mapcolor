import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crearInstitucionId,
  crearUsuarioId,
  desempaquetarO,
  type Institucion,
  type Membresia,
} from '../../src/dominio';
import { ProveedorSesion } from '../../src/ui/app/ProveedorSesion';
import { RouterApp } from '../../src/ui/app/RouterApp';

const usr = desempaquetarO(crearUsuarioId('usr-1'), '' as never);
const instA = desempaquetarO(crearInstitucionId('inst-a'), '' as never);
const instB = desempaquetarO(crearInstitucionId('inst-b'), '' as never);

const instituciones: Institucion[] = [
  { id: instA, nombre: 'IE 1001 San Martín', codigoModular: '0123456', activo: true },
  { id: instB, nombre: 'IE 2002 Santa Rosa', codigoModular: '0654321', activo: true },
];

afterEach(() => {
  cleanup();
});

describe('T26 — Router, guardas de rol (ADMIN vs DOCENTE), Login y Selección de Colegio (RF-1.1, RF-1.5, RF-1.9, RF-11.5)', () => {
  it('muestra aviso de contacto cuando el usuario no tiene membresías activas ni invitaciones (RF-1.5)', () => {
    render(
      <ProveedorSesion
        estado={{
          autenticado: true,
          usuarioId: usr,
          email: 'nuevo@ie.pe',
          membresias: [],
          instituciones: [],
          institucionActivaId: null,
        }}
      >
        <RouterApp rutaInicial="/admin/catalogos" />
      </ProveedorSesion>,
    );

    expect(screen.getByText(/sin membresía activa/i)).toBeTruthy();
    expect(screen.getByText(/director/i)).toBeTruthy();
  });

  it('muestra invitaciones PENDIENTE y permite aceptarlas (CL-33)', () => {
    const onAceptar = vi.fn();
    const pendientes: Membresia[] = [
      { id: 'm-pend', institucionId: instA, usuarioId: usr, rol: 'DOCENTE', estado: 'PENDIENTE' },
    ];

    render(
      <ProveedorSesion
        estado={{
          autenticado: true,
          usuarioId: usr,
          email: 'doc@ie.pe',
          membresias: pendientes,
          instituciones,
          institucionActivaId: null,
        }}
        onAceptarInvitacion={onAceptar}
      >
        <RouterApp rutaInicial="/" />
      </ProveedorSesion>,
    );

    expect(screen.getByText(/invitaciones pendientes/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /aceptar invitación/i }));
    expect(onAceptar).toHaveBeenCalledWith('m-pend');
  });

  it('permite elegir institución en multi-colegio y bloquea rutas /admin/* al rol DOCENTE (RF-1.9, RF-11.5)', () => {
    const onSeleccionar = vi.fn();
    const membresiasMulti: Membresia[] = [
      { id: 'm1', institucionId: instA, usuarioId: usr, rol: 'DOCENTE', estado: 'ACTIVA' },
      { id: 'm2', institucionId: instB, usuarioId: usr, rol: 'ADMIN', estado: 'ACTIVA' },
    ];

    const { rerender } = render(
      <ProveedorSesion
        estado={{
          autenticado: true,
          usuarioId: usr,
          email: 'multi@ie.pe',
          membresias: membresiasMulti,
          instituciones,
          institucionActivaId: null,
        }}
        onSeleccionarInstitucion={onSeleccionar}
      >
        <RouterApp rutaInicial="/" />
      </ProveedorSesion>,
    );

    fireEvent.click(screen.getByRole('button', { name: /IE 1001 San Martín/i }));
    expect(onSeleccionar).toHaveBeenCalledWith(instA);

    // Con instA activa (rol DOCENTE), intentar entrar a /admin/catalogos no expone panel ni enlaces /admin/*
    rerender(
      <ProveedorSesion
        estado={{
          autenticado: true,
          usuarioId: usr,
          email: 'multi@ie.pe',
          membresias: membresiasMulti,
          instituciones,
          institucionActivaId: instA,
        }}
        onSeleccionarInstitucion={onSeleccionar}
      >
        <RouterApp rutaInicial="/admin/catalogos" />
      </ProveedorSesion>,
    );

    expect(screen.queryByRole('link', { name: /catálogos/i })).toBeNull();
    expect(screen.getByText(/panel docente/i)).toBeTruthy();
  });
});
