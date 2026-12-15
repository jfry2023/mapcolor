import type { EstadisticaItem, ResumenAula } from '../dominio';

export interface BarraSerie {
  readonly id: string;
  readonly etiqueta: string;
  readonly abreviatura: string;
  readonly valorCent: number;
  readonly cantidad: number;
  readonly color: string;
  readonly resaltado: boolean;
}

export interface SerieGraficoBarras {
  readonly titulo: string;
  readonly sinDatos: boolean;
  readonly umbralCent: number | null;
  readonly barras: ReadonlyArray<BarraSerie>;
}

export interface OpcionesSerieItems {
  readonly ordenarAscendente?: boolean;
  readonly umbralCriticoCent?: number;
  readonly colorNormal?: string;
  readonly colorCritico?: string;
}

export interface RectanguloBarra {
  readonly id: string;
  readonly etiqueta: string;
  readonly valorCent: number;
  readonly color: string;
  readonly resaltado: boolean;
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
}

export interface GeometriaBarras {
  readonly anchoTotal: number;
  readonly altoTotal: number;
  readonly areaGrafico: {
    readonly x: number;
    readonly y: number;
    readonly ancho: number;
    readonly alto: number;
  };
  readonly lineaUmbralY: number | null;
  readonly rectangulos: ReadonlyArray<RectanguloBarra>;
}

const COLOR_NORMAL_DEFECTO = '#3B82F6';
const COLOR_CRITICO_DEFECTO = '#EF4444';

/**
 * Construye la serie pura del gráfico de barras de Niveles de Logro del aula (RF-11.1, CL-9).
 */
export function construirSerieNivelesLogro(resumen: ResumenAula): SerieGraficoBarras {
  if (resumen.sinDatos) {
    return {
      titulo: 'Niveles de Logro',
      sinDatos: true,
      umbralCent: null,
      barras: [],
    };
  }

  return {
    titulo: 'Niveles de Logro',
    sinDatos: false,
    umbralCent: null,
    barras: resumen.distribucionNiveles.map((nivel) => ({
      id: nivel.nivelId,
      etiqueta: nivel.nombre,
      abreviatura: nivel.abreviatura,
      valorCent: nivel.porcentajeCent ?? 0,
      cantidad: nivel.cantidad,
      color: nivel.color,
      resaltado: false,
    })),
  };
}

/**
 * Construye la serie pura del gráfico de barras por Pregunta/Criterio resaltando ítems críticos (RF-11.2, RF-11.6).
 */
export function construirSerieItems(
  items: ReadonlyArray<EstadisticaItem>,
  opciones?: OpcionesSerieItems,
): SerieGraficoBarras {
  const colorNormal = opciones?.colorNormal ?? COLOR_NORMAL_DEFECTO;
  const colorCritico = opciones?.colorCritico ?? COLOR_CRITICO_DEFECTO;
  const umbralCent = opciones?.umbralCriticoCent ?? null;

  const conDatos = items.some((it) => it.logroNormalizadoCent !== null);
  if (!conDatos) {
    return {
      titulo: 'Logro por Pregunta / Criterio',
      sinDatos: true,
      umbralCent,
      barras: [],
    };
  }

  const lista = opciones?.ordenarAscendente
    ? [...items].sort((a, b) => {
        const va = a.logroNormalizadoCent ?? -1;
        const vb = b.logroNormalizadoCent ?? -1;
        if (va !== vb) return va - vb;
        return a.codigo.localeCompare(b.codigo);
      })
    : items;

  return {
    titulo: 'Logro por Pregunta / Criterio',
    sinDatos: false,
    umbralCent,
    barras: lista.map((it) => ({
      id: it.itemCriterioId,
      etiqueta: it.codigo,
      abreviatura: it.codigo,
      valorCent: it.logroNormalizadoCent ?? 0,
      cantidad: it.registradas,
      color: it.critico ? colorCritico : colorNormal,
      resaltado: it.critico,
    })),
  };
}

/**
 * Calcula geometría vectorial determinista (reutilizable idénticamente en SVG y PDF, RF-12.4).
 */
export function calcularGeometriaBarras(
  serie: SerieGraficoBarras,
  ancho: number,
  alto: number,
): GeometriaBarras {
  const anchoTotal = Math.max(1, Math.round(ancho));
  const altoTotal = Math.max(1, Math.round(alto));

  const margenIzq = Math.min(40, Math.floor(anchoTotal * 0.12));
  const margenDer = Math.min(16, Math.floor(anchoTotal * 0.05));
  const margenSup = Math.min(16, Math.floor(altoTotal * 0.08));
  const margenInf = Math.min(32, Math.floor(altoTotal * 0.15));

  const areaAncho = Math.max(1, anchoTotal - margenIzq - margenDer);
  const areaAlto = Math.max(1, altoTotal - margenSup - margenInf);

  const lineaUmbralY =
    serie.umbralCent === null
      ? null
      : Math.round(
          margenSup + areaAlto * (1 - Math.max(0, Math.min(10000, serie.umbralCent)) / 10000),
        );

  const n = serie.barras.length;
  if (n === 0) {
    return {
      anchoTotal,
      altoTotal,
      areaGrafico: { x: margenIzq, y: margenSup, ancho: areaAncho, alto: areaAlto },
      lineaUmbralY,
      rectangulos: [],
    };
  }

  const paso = areaAncho / n;
  const anchoBarra = Math.max(1, Math.floor(paso * 0.7));

  const rectangulos: RectanguloBarra[] = serie.barras.map((barra, idx) => {
    const x = Math.max(0, Math.round(margenIzq + idx * paso + (paso - anchoBarra) / 2));
    const ratio = Math.max(0, Math.min(10000, barra.valorCent)) / 10000;
    const altoBarra = Math.max(0, Math.round(areaAlto * ratio));
    const y = Math.max(0, margenSup + areaAlto - altoBarra);

    return {
      id: barra.id,
      etiqueta: barra.etiqueta,
      valorCent: barra.valorCent,
      color: barra.color,
      resaltado: barra.resaltado,
      x,
      y,
      ancho: anchoBarra,
      alto: altoBarra,
    };
  });

  return {
    anchoTotal,
    altoTotal,
    areaGrafico: { x: margenIzq, y: margenSup, ancho: areaAncho, alto: areaAlto },
    lineaUmbralY,
    rectangulos,
  };
}
