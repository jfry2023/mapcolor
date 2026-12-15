import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  crearItemCriterioId,
  crearNivelLogroId,
  desempaquetarO,
  type EstadisticaItem,
  type ResumenAula,
} from '../../src/dominio';
import { GraficoBarrasItems } from '../../src/ui/componentes/Graficos/GraficoBarrasItems';
import { GraficoBarrasNiveles } from '../../src/ui/componentes/Graficos/GraficoBarrasNiveles';

afterEach(() => {
  cleanup();
});

describe('T34 — Gráficos SVG del aula: Niveles de Logro e Ítems críticos (RF-11.1, RF-11.2, RF-11.6, CL-9, CL-22)', () => {
  it('renderiza estado "Sin datos" cuando no hay evaluados y barras SVG con colores de la escala cuando hay datos (CL-9)', () => {
    const vacio: ResumenAula = {
      totalActivos: 5,
      completos: 0,
      incompletos: 0,
      sinEvaluar: 5,
      retirados: 0,
      sinDatos: true,
      distribucionNiveles: [],
      itemsCriticosIds: [],
    };

    const { rerender } = render(<GraficoBarrasNiveles resumen={vacio} />);
    expect(screen.getByText(/sin datos/i)).toBeTruthy();

    const conDatos: ResumenAula = {
      ...vacio,
      completos: 5,
      sinEvaluar: 0,
      sinDatos: false,
      distribucionNiveles: [
        {
          nivelId: desempaquetarO(crearNivelLogroId('n1'), '' as never),
          nombre: 'Inicio',
          abreviatura: 'I',
          color: '#EF4444',
          cantidad: 2,
          porcentajeCent: 4000,
        },
        {
          nivelId: desempaquetarO(crearNivelLogroId('n2'), '' as never),
          nombre: 'Logrado',
          abreviatura: 'L',
          color: '#22C55E',
          cantidad: 3,
          porcentajeCent: 6000,
        },
      ],
    };

    rerender(<GraficoBarrasNiveles resumen={conDatos} />);
    expect(screen.getByRole('img', { name: /niveles de logro/i })).toBeTruthy();
    expect(screen.getByText('Inicio')).toBeTruthy();
    expect(screen.getByText('Logrado')).toBeTruthy();
  });

  it('resalta ítems críticos y permite alternar orden de menor a mayor desempeño (RF-11.2, CL-22)', () => {
    const items: EstadisticaItem[] = [
      {
        itemCriterioId: desempaquetarO(crearItemCriterioId('p1'), '' as never),
        codigo: 'P1',
        agrupadorId: null,
        registradas: 10,
        vacias: 0,
        logroNormalizadoCent: 8000,
        promedioLiteralCent: null,
        critico: false,
      },
      {
        itemCriterioId: desempaquetarO(crearItemCriterioId('p2'), '' as never),
        codigo: 'P2',
        agrupadorId: null,
        registradas: 10,
        vacias: 0,
        logroNormalizadoCent: 3000,
        promedioLiteralCent: null,
        critico: true,
      },
    ];

    render(<GraficoBarrasItems items={items} umbralCriticoCent={5000} />);

    const barrasIniciales = screen.getAllByTestId('barra-item');
    expect(barrasIniciales[0]?.getAttribute('data-codigo')).toBe('P1');

    fireEvent.click(screen.getByRole('checkbox', { name: /ordenar de menor a mayor/i }));
    const barrasOrdenadas = screen.getAllByTestId('barra-item');
    expect(barrasOrdenadas[0]?.getAttribute('data-codigo')).toBe('P2');
    expect(barrasOrdenadas[0]?.getAttribute('data-critico')).toBe('true');
  });
});
