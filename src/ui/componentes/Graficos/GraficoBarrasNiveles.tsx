import type { ResumenAula } from '../../../dominio';
import {
  calcularGeometriaBarras,
  construirSerieNivelesLogro,
  formatearCent,
} from '../../../motor';

export interface PropsGraficoBarrasNiveles {
  readonly resumen: ResumenAula;
  readonly ancho?: number;
  readonly alto?: number;
}

/**
 * Gráfico de barras SVG de Niveles de Logro del aula usando la geometría pura de src/motor/graficos.ts (RF-11.1, CL-9).
 */
export function GraficoBarrasNiveles({
  resumen,
  ancho = 560,
  alto = 260,
}: PropsGraficoBarrasNiveles): JSX.Element {
  const serie = construirSerieNivelesLogro(resumen);

  if (serie.sinDatos) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-900">Niveles de Logro del aula</h2>
        <p className="mt-2 text-sm text-slate-500">Sin datos evaluados completos para graficar.</p>
      </section>
    );
  }

  const geom = calcularGeometriaBarras(serie, ancho, alto);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-semibold text-slate-900">Niveles de Logro del aula</h2>
      <svg
        role="img"
        aria-label="Gráfico de barras de Niveles de Logro del aula"
        viewBox={`0 0 ${geom.anchoTotal} ${geom.altoTotal}`}
        className="mt-3 w-full max-w-xl"
      >
        {geom.rectangulos.map((rect) => (
          <g key={rect.id}>
            <rect
              x={rect.x}
              y={rect.y}
              width={rect.ancho}
              height={rect.alto}
              fill={rect.color}
              rx={4}
            />
            <text
              x={rect.x + rect.ancho / 2}
              y={Math.max(12, rect.y - 4)}
              textAnchor="middle"
              fontSize="11"
              fill="#0f172a"
            >
              {formatearCent(rect.valorCent)}%
            </text>
            <text
              x={rect.x + rect.ancho / 2}
              y={geom.altoTotal - 8}
              textAnchor="middle"
              fontSize="11"
              fill="#334155"
            >
              {rect.etiqueta}
            </text>
          </g>
        ))}
      </svg>
    </section>
  );
}
