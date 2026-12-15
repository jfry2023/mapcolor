import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crearEscalaId,
  crearNivelLogroId,
  desempaquetarO,
  type NivelLogro,
} from '../../src/dominio';
import { EditorEscala } from '../../src/ui/componentes/EditorEscala/EditorEscala';

const escId = desempaquetarO(crearEscalaId('esc-1'), '' as never);

const nivelesIniciales: NivelLogro[] = [
  {
    id: desempaquetarO(crearNivelLogroId('n1'), '' as never),
    escalaId: escId,
    orden: 1,
    nombre: 'Inicio',
    abreviatura: 'I',
    color: '#EF4444',
    limiteInferiorCent: 0,
    limiteSuperiorCent: 1100,
  },
  {
    id: desempaquetarO(crearNivelLogroId('n2'), '' as never),
    escalaId: escId,
    orden: 2,
    nombre: 'Proceso',
    abreviatura: 'P',
    color: '#FACC15',
    limiteInferiorCent: 1100,
    limiteSuperiorCent: 1500,
  },
  {
    id: desempaquetarO(crearNivelLogroId('n3'), '' as never),
    escalaId: escId,
    orden: 3,
    nombre: 'Logrado',
    abreviatura: 'L',
    color: '#22C55E',
    limiteInferiorCent: 1500,
    limiteSuperiorCent: 1800,
  },
];

afterEach(() => {
  cleanup();
});

describe('T29 — EditorEscala con validación en vivo de cortes MINEDU (RF-4.1..4.7, CL-1, CL-2)', () => {
  it('muestra notación [mín, máx] y (mín, máx], bloquea guardado en solapamiento/hueco y permite guardar cuando es válida', () => {
    const onGuardar = vi.fn();

    render(
      <EditorEscala
        dominio={{ minCent: 0, maxCent: 1800 }}
        nivelesIniciales={nivelesIniciales}
        onGuardar={onGuardar}
      />,
    );

    expect(screen.getByText(/\[0\.00, 11\.00\]/)).toBeTruthy();
    expect(screen.getByText(/\(11\.00, 15\.00\]/)).toBeTruthy();

    const btnGuardar = screen.getByRole('button', { name: /guardar escala/i }) as HTMLButtonElement;
    expect(btnGuardar.disabled).toBe(false);

    // Introducir solapamiento (CL-1): Logrado inferior 14.00 cuando Proceso termina en 15.00
    const inputInfLogrado = screen.getByLabelText(/límite inferior logrado/i);
    fireEvent.change(inputInfLogrado, { target: { value: '14' } });

    expect(btnGuardar.disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/solap/i);

    // Introducir hueco (CL-2): Logrado inferior 16.00
    fireEvent.change(inputInfLogrado, { target: { value: '16' } });
    expect(btnGuardar.disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/hueco/i);

    // Corregir a 15.00 y guardar
    fireEvent.change(inputInfLogrado, { target: { value: '15' } });
    expect(btnGuardar.disabled).toBe(false);
    fireEvent.click(btnGuardar);
    expect(onGuardar).toHaveBeenCalledTimes(1);
  });
});
