import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crearAreaId,
  crearInstrumentoId,
  crearInstitucionId,
  crearNivelId,
  crearPeriodoId,
  desempaquetarO,
  type InstrumentoResumen,
  type ValorItemConfig,
} from '../../src/dominio';
import { EditorInstrumentoPage } from '../../src/ui/paginas/admin/EditorInstrumentoPage';

const inst = desempaquetarO(crearInstitucionId('inst-1'), '' as never);
const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);

const instrumentoBorrador: InstrumentoResumen = {
  id: insId,
  institucionId: inst,
  periodoId: desempaquetarO(crearPeriodoId('p-2026'), '' as never),
  nivelId: desempaquetarO(crearNivelId('n-prim'), '' as never),
  areaId: desempaquetarO(crearAreaId('ar-mat'), '' as never),
  gradosIds: [],
  nombre: 'Diagnóstica Matemática 1.°',
  tipoMotor: 'ITEMS',
  permiteParcial: true,
  pesoParcialCent: 50,
  umbralCriticoCent: 5000,
  estado: 'BORRADOR',
  versionEstructura: 1,
  instrumentoOrigenId: null,
};

const valoresIniciales: ValorItemConfig[] = [
  { valor: 'CORRECTA', etiqueta: 'Adecuadas', simbolo: '√', aliasCaptura: 'C', color: '#00B050' },
  { valor: 'PARCIAL', etiqueta: 'Parciales', simbolo: '●', aliasCaptura: 'P', color: '#FACC15' },
  { valor: 'INCORRECTA', etiqueta: 'Inadecuadas', simbolo: 'x', aliasCaptura: 'X', color: '#FF0000' },
  { valor: 'OMITIDA', etiqueta: 'Omitidas', simbolo: '−', aliasCaptura: '-', color: '#9CA3AF' },
];

afterEach(() => {
  cleanup();
});

describe('T30 — CRUD ADMIN de Instrumentos, validación de símbolos/alias y bloqueo estructural post-publicación (RF-3.3..3.10, CL-15, CL-31)', () => {
  it('impide guardar en BORRADOR si hay símbolos o alias duplicados o peso_parcial fuera de [0, 0.99] (RF-3.3, RF-3.10)', () => {
    const onGuardar = vi.fn();
    render(
      <EditorInstrumentoPage
        instrumento={instrumentoBorrador}
        valoresItem={valoresIniciales}
        onGuardar={onGuardar}
        onPublicar={vi.fn()}
        onDuplicarVersion={vi.fn()}
        onReabrir={vi.fn()}
      />,
    );

    // Peso parcial fuera de rango (1.00)
    fireEvent.change(screen.getByLabelText(/peso parcial/i), { target: { value: '1.00' } });
    expect((screen.getByRole('button', { name: /guardar instrumento/i }) as HTMLButtonElement).disabled).toBe(true);

    // Corregir peso parcial a 0.50, pero duplicar alias 'C' en Parciales
    fireEvent.change(screen.getByLabelText(/peso parcial/i), { target: { value: '0.50' } });
    fireEvent.change(screen.getByLabelText(/alias parciales/i), { target: { value: 'C' } });
    expect(screen.getByRole('alert').textContent).toMatch(/duplicad/i);
    expect((screen.getByRole('button', { name: /guardar instrumento/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('bloquea edición estructural tras publicar, ofrece Duplicar como nueva versión (CL-31) y exige motivo al reabrir (CL-15)', () => {
    const onDuplicar = vi.fn();
    const onReabrir = vi.fn();

    render(
      <EditorInstrumentoPage
        instrumento={{ ...instrumentoBorrador, estado: 'CERRADO' }}
        valoresItem={valoresIniciales}
        onGuardar={vi.fn()}
        onPublicar={vi.fn()}
        onDuplicarVersion={onDuplicar}
        onReabrir={onReabrir}
      />,
    );

    expect((screen.getByLabelText(/peso parcial/i) as HTMLInputElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /duplicar como nueva versión/i }));
    expect(onDuplicar).toHaveBeenCalledWith(insId);

    // Reabrir exige motivo no vacío (CL-15)
    const btnReabrir = screen.getByRole('button', { name: /reabrir instrumento/i }) as HTMLButtonElement;
    expect(btnReabrir.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/motivo de reapertura/i), {
      target: { value: 'Corrección de fecha límite de registro' },
    });
    expect(btnReabrir.disabled).toBe(false);
    fireEvent.click(btnReabrir);
    expect(onReabrir).toHaveBeenCalledWith(insId, 'Corrección de fecha límite de registro');
  });
});
