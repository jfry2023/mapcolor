import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  crearEscalaId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearNivelLogroId,
  desempaquetarO,
  type ConfiguracionInstrumentoItems,
} from '../../src/dominio';
import { SelectorRapido } from '../../src/ui/componentes/MapaCalor/SelectorRapido';
import { resolverAtajoTeclado } from '../../src/ui/hooks/useAtajosMatriz';
import { esSoloLecturaMapaCalor } from '../../src/ui/hooks/useMapaCalor';

afterEach(() => {
  cleanup();
});

const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);
const escId = desempaquetarO(crearEscalaId('esc-1'), '' as never);

const configSinParcial: ConfiguracionInstrumentoItems = {
  instrumentoId: insId,
  tipoMotor: 'ITEMS',
  permiteParcial: false,
  pesoParcialCent: 0,
  umbralCriticoCent: 5000,
  agrupadores: [],
  valores: [
    { valor: 'CORRECTA', etiqueta: 'Adecuadas', simbolo: '√', aliasCaptura: 'C', color: '#00B050' },
    { valor: 'PARCIAL', etiqueta: 'Parciales', simbolo: '●', aliasCaptura: 'P', color: '#FACC15' },
    { valor: 'INCORRECTA', etiqueta: 'Inadecuadas', simbolo: 'x', aliasCaptura: 'X', color: '#FF0000' },
    { valor: 'OMITIDA', etiqueta: 'Omitidas', simbolo: '−', aliasCaptura: '-', color: '#9CA3AF' },
  ],
  items: [
    {
      id: desempaquetarO(crearItemCriterioId('p1'), '' as never),
      agrupadorId: null,
      codigo: 'P1',
      descripcion: 'P1',
      puntajeMaximoCent: 100,
      orden: 1,
    },
  ],
  niveles: [
    { id: desempaquetarO(crearNivelLogroId('n1'), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 50 },
    { id: desempaquetarO(crearNivelLogroId('n2'), '' as never), escalaId: escId, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 50, limiteSuperiorCent: 100 },
  ],
};

describe('T33 — SelectorRapido táctil, atajos de teclado/alias y modo solo lectura (RF-5.1, RF-7.3, RF-7.4, RF-7.7, RF-7.8, CL-8)', () => {
  it('oculta Parcial cuando permite_parcial = false y emite selección de valor o vacía (CL-8)', () => {
    const onSeleccionar = vi.fn();

    render(
      <SelectorRapido
        config={configSinParcial}
        matriculaId={desempaquetarO(crearMatriculaId('m1'), '' as never)}
        itemCriterioId={configSinParcial.items[0]!.id}
        onSeleccionar={onSeleccionar}
      />,
    );

    expect(screen.queryByRole('button', { name: /Parciales/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /√ Adecuadas/i }));
    expect(onSeleccionar).toHaveBeenCalledWith({ tipo: 'ITEM', valor: 'CORRECTA' });

    fireEvent.click(screen.getByRole('button', { name: /Limpiar/i }));
    expect(onSeleccionar).toHaveBeenCalledWith({ tipo: 'VACIA' });
  });

  it('resuelve atajos de teclado por alias y flechas de navegación ignorando PARCIAL si está deshabilitado (RF-7.4)', () => {
    expect(resolverAtajoTeclado('c', configSinParcial)).toEqual({
      tipo: 'VALOR',
      valor: { tipo: 'ITEM', valor: 'CORRECTA' },
    });
    expect(resolverAtajoTeclado('p', configSinParcial)).toBeNull();
    expect(resolverAtajoTeclado('ArrowRight', configSinParcial)).toEqual({
      tipo: 'MOVER',
      dFila: 0,
      dCol: 1,
    });
    expect(resolverAtajoTeclado('Backspace', configSinParcial)).toEqual({
      tipo: 'VALOR',
      valor: { tipo: 'VACIA' },
    });
  });

  it('impone solo lectura estricta para rol ADMIN o instrumento CERRADO (RF-7.7, RF-7.8)', () => {
    expect(esSoloLecturaMapaCalor('ADMIN', 'PUBLICADO')).toBe(true);
    expect(esSoloLecturaMapaCalor('DOCENTE', 'CERRADO')).toBe(true);
    expect(esSoloLecturaMapaCalor('DOCENTE', 'BORRADOR')).toBe(true);
    expect(esSoloLecturaMapaCalor('DOCENTE', 'PUBLICADO')).toBe(false);
  });
});
