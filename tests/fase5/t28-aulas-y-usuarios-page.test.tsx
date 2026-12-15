import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crearAreaId,
  crearAulaId,
  crearEstudianteId,
  crearGradoId,
  crearInstitucionId,
  crearMatriculaId,
  crearPeriodoId,
  crearUsuarioId,
  desempaquetarO,
} from '../../src/dominio';
import { AulasMatriculasPage } from '../../src/ui/paginas/admin/AulasMatriculasPage';
import { UsuariosPage } from '../../src/ui/paginas/admin/UsuariosPage';

const inst = desempaquetarO(crearInstitucionId('inst-1'), '' as never);
const per = desempaquetarO(crearPeriodoId('p-2026'), '' as never);
const gra = desempaquetarO(crearGradoId('g-1'), '' as never);
const aulaA = desempaquetarO(crearAulaId('a-1a'), '' as never);
const areaMat = desempaquetarO(crearAreaId('ar-mat'), '' as never);
const doc1 = desempaquetarO(crearUsuarioId('doc-1'), '' as never);

afterEach(() => {
  cleanup();
});

describe('T28 — Pantallas ADMIN de Aulas/Matrículas y Usuarios/Asignaciones (RF-1.6, RF-2.2..2.5, CL-27, CL-35)', () => {
  it('muestra error claro ante aula duplicada, matricula estudiante con código opcional y permite retiro (RF-2.4, RF-2.5, CL-35)', () => {
    const onCrearAula = vi.fn();
    const onMatricular = vi.fn();
    const onRetirar = vi.fn();

    render(
      <AulasMatriculasPage
        periodos={[{ id: per, institucionId: inst, nombre: '2026', archivado: false }]}
        grados={[
          {
            id: gra,
            institucionId: inst,
            nivelId: desempaquetarO(crearInstitucionId('n1') as never, '' as never),
            nombre: '1.°',
            orden: 1,
            archivado: false,
          },
        ]}
        aulas={[{ id: aulaA, institucionId: inst, periodoId: per, gradoId: gra, seccion: 'A', archivado: false }]}
        matriculas={[
          {
            matricula: {
              id: desempaquetarO(crearMatriculaId('m-1'), '' as never),
              institucionId: inst,
              aulaId: aulaA,
              estudianteId: desempaquetarO(crearEstudianteId('e-1'), '' as never),
              ordenLista: 1,
              estado: 'ACTIVO',
              fechaRetiro: null,
            },
            apellidos: 'Quispe Mamani',
            nombres: 'Ana',
            codigo: null,
          },
        ]}
        onCrearAula={onCrearAula}
        onMatricular={onMatricular}
        onRetirarMatricula={onRetirar}
      />,
    );

    // Intentar duplicar sección A en mismo periodo y grado -> error claro sin llamar onCrearAula
    fireEvent.change(screen.getByLabelText(/sección/i), { target: { value: 'a' } });
    fireEvent.click(screen.getByRole('button', { name: /crear aula/i }));
    expect(screen.getByRole('alert').textContent).toMatch(/ya existe/i);
    expect(onCrearAula).not.toHaveBeenCalled();

    // Matricular estudiante sin código (código opcional, CL-35)
    fireEvent.change(screen.getByLabelText(/apellidos/i), { target: { value: 'Flores Ruiz' } });
    fireEvent.change(screen.getByLabelText(/nombres/i), { target: { value: 'Luis' } });
    fireEvent.click(screen.getByRole('button', { name: /matricular estudiante/i }));
    expect(onMatricular).toHaveBeenCalledWith(
      expect.objectContaining({ apellidos: 'Flores Ruiz', nombres: 'Luis', codigo: null }),
    );

    // Retirar estudiante
    fireEvent.click(screen.getByRole('button', { name: /marcar retirado/i }));
    expect(onRetirar).toHaveBeenCalledTimes(1);
  });

  it('permite invitar usuarios y asignar/retirar docentes por aula general o por área específica (RF-2.3, RF-2.7)', () => {
    const onInvitar = vi.fn();
    const onAsignar = vi.fn();
    const onRetirarAsignacion = vi.fn();

    render(
      <UsuariosPage
        aulas={[{ id: aulaA, institucionId: inst, periodoId: per, gradoId: gra, seccion: 'A', archivado: false }]}
        areas={[{ id: areaMat, institucionId: inst, nombre: 'Matemática', archivado: false }]}
        docentes={[{ id: doc1, email: 'profe@ie.pe', nombres: 'María', apellidos: 'Pérez' }]}
        asignaciones={[
          { id: 'asig-1', institucionId: inst, aulaId: aulaA, docenteId: doc1, areaId: areaMat },
        ]}
        onInvitarUsuario={onInvitar}
        onAsignarDocente={onAsignar}
        onRetirarAsignacion={onRetirarAsignacion}
      />,
    );

    fireEvent.change(screen.getByLabelText(/correo del usuario/i), {
      target: { value: 'nuevo@ie.pe' },
    });
    fireEvent.click(screen.getByRole('button', { name: /enviar invitación/i }));
    expect(onInvitar).toHaveBeenCalledWith({ email: 'nuevo@ie.pe', rol: 'DOCENTE' });

    fireEvent.click(screen.getByRole('button', { name: /asignar docente/i }));
    expect(onAsignar).toHaveBeenCalledWith(
      expect.objectContaining({ aulaId: aulaA, docenteId: doc1 }),
    );

    fireEvent.click(screen.getByRole('button', { name: /quitar asignación/i }));
    expect(onRetirarAsignacion).toHaveBeenCalledWith('asig-1');
  });
});
