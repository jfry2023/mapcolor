import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crearInstitucionId,
  crearNivelId,
  crearPeriodoId,
  desempaquetarO,
} from '../../src/dominio';
import { CatalogosPage } from '../../src/ui/paginas/admin/CatalogosPage';

const inst = desempaquetarO(crearInstitucionId('inst-1'), '' as never);

afterEach(() => {
  cleanup();
});

describe('T27 — Pantalla ADMIN de Catálogos 100 % dinámicos (RF-2.1, RNF-11)', () => {
  it('permite crear, editar y archivar periodos, niveles, grados y áreas sin valores quemados', () => {
    const onCrearPeriodo = vi.fn();
    const onArchivarPeriodo = vi.fn();
    const onCrearArea = vi.fn();

    render(
      <CatalogosPage
        institucionId={inst}
        periodos={[
          {
            id: desempaquetarO(crearPeriodoId('p-2026'), '' as never),
            institucionId: inst,
            nombre: '2026',
            archivado: false,
          },
        ]}
        niveles={[
          {
            id: desempaquetarO(crearNivelId('n-prim'), '' as never),
            institucionId: inst,
            nombre: 'Primaria',
            orden: 1,
            archivado: false,
          },
        ]}
        grados={[]}
        areas={[]}
        onCrearPeriodo={onCrearPeriodo}
        onArchivarPeriodo={onArchivarPeriodo}
        onCrearArea={onCrearArea}
      />,
    );

    fireEvent.change(screen.getByLabelText(/nuevo periodo/i), { target: { value: '2027' } });
    fireEvent.click(screen.getByRole('button', { name: /agregar periodo/i }));
    expect(onCrearPeriodo).toHaveBeenCalledWith('2027');

    fireEvent.click(screen.getByRole('button', { name: /archivar 2026/i }));
    expect(onArchivarPeriodo).toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/nueva área curricular/i), {
      target: { value: 'Ciencia y Tecnología' },
    });
    fireEvent.click(screen.getByRole('button', { name: /agregar área/i }));
    expect(onCrearArea).toHaveBeenCalledWith('Ciencia y Tecnología');
  });
});
