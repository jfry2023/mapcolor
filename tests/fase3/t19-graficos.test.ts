import { describe, expect, it } from 'vitest';
import {
  crearItemCriterioId,
  crearNivelLogroId,
  desempaquetarO,
  type EstadisticaItem,
  type ResumenAula,
} from '../../src/dominio';
import {
  calcularGeometriaBarras,
  construirSerieItems,
  construirSerieNivelesLogro,
} from '../../src/motor/graficos';

describe('T19 — Series y geometría vectorial pura de gráficos de barras (RF-11.1, RF-11.2, RF-11.6, RF-12.4, CL-9)', () => {
  it('genera serie de Niveles de Logro y estado vacío cuando no hay evaluados (CL-9)', () => {
    const resumenVacio: ResumenAula = {
      totalActivos: 10,
      completos: 0,
      incompletos: 0,
      sinEvaluar: 10,
      retirados: 0,
      sinDatos: true,
      distribucionNiveles: [
        {
          nivelId: desempaquetarO(crearNivelLogroId('n1'), '' as never),
          nombre: 'Inicio',
          abreviatura: 'I',
          color: '#EF4444',
          cantidad: 0,
          porcentajeCent: null,
        },
      ],
      itemsCriticosIds: [],
    };

    const serieVacia = construirSerieNivelesLogro(resumenVacio);
    expect(serieVacia.sinDatos).toBe(true);
    expect(serieVacia.barras).toHaveLength(0);

    const resumenConDatos: ResumenAula = {
      ...resumenVacio,
      completos: 10,
      sinEvaluar: 0,
      sinDatos: false,
      distribucionNiveles: [
        {
          nivelId: desempaquetarO(crearNivelLogroId('n1'), '' as never),
          nombre: 'Inicio',
          abreviatura: 'I',
          color: '#EF4444',
          cantidad: 4,
          porcentajeCent: 4000,
        },
        {
          nivelId: desempaquetarO(crearNivelLogroId('n2'), '' as never),
          nombre: 'Logrado',
          abreviatura: 'L',
          color: '#22C55E',
          cantidad: 6,
          porcentajeCent: 6000,
        },
      ],
    };

    const serie = construirSerieNivelesLogro(resumenConDatos);
    expect(serie.sinDatos).toBe(false);
    expect(serie.barras).toHaveLength(2);
    expect(serie.barras[0]?.valorCent).toBe(4000);
    expect(serie.barras[1]?.color).toBe('#22C55E');
  });

  it('ordena ítems de menor a mayor logro, resalta críticos y produce geometría determinista SVG/PDF', () => {
    const items: ReadonlyArray<EstadisticaItem> = [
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
        logroNormalizadoCent: 2000,
        promedioLiteralCent: null,
        critico: true,
      },
    ];

    const serie = construirSerieItems(items, { ordenarAscendente: true, umbralCriticoCent: 5000 });
    expect(serie.barras[0]?.etiqueta).toBe('P2');
    expect(serie.barras[0]?.resaltado).toBe(true);
    expect(serie.umbralCent).toBe(5000);

    const geom = calcularGeometriaBarras(serie, 600, 300);
    expect(geom.rectangulos).toHaveLength(2);
    expect(geom.lineaUmbralY).not.toBeNull();
    for (const r of geom.rectangulos) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.ancho).toBeGreaterThan(0);
      expect(r.alto).toBeGreaterThanOrEqual(0);
      expect(r.y + r.alto).toBeLessThanOrEqual(300);
    }

    // Serie sin datos y geometría vacía sin umbral
    const serieVaciaItems = construirSerieItems([
      {
        itemCriterioId: desempaquetarO(crearItemCriterioId('p-vacio'), '' as never),
        codigo: 'P0',
        agrupadorId: null,
        registradas: 0,
        vacias: 5,
        logroNormalizadoCent: null,
        promedioLiteralCent: null,
        critico: false,
      },
    ]);
    expect(serieVaciaItems.sinDatos).toBe(true);
    const geomVacia = calcularGeometriaBarras(serieVaciaItems, 400, 200);
    expect(geomVacia.rectangulos).toHaveLength(0);
    expect(geomVacia.lineaUmbralY).toBeNull();

    // Sin ordenar ascendente
    const serieSinOrdenar = construirSerieItems(items);
    expect(serieSinOrdenar.barras[0]?.etiqueta).toBe('P1');
  });
});
