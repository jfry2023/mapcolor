import { useState } from 'react';
import type { EstadisticaItem } from '../../../dominio';
import {
  calcularGeometriaBarras,
  construirSerieItems,
  formatearCent,
} from '../../../motor';

export interface PropsGraficoBarrasItems {
  readonly items: ReadonlyArray<EstadisticaItem>;
  readonly umbralCriticoCent: number;
  readonly ancho?: number;
  readonly alto?: number;
}

/**
 * Gráfico de barras SVG por Pregunta/Criterio con resaltado de ítems críticos y orden ascendente opcional (RF-11.2, CL-22).
 */
export function GraficoBarrasItems({
  items,
  umbralCriticoCent,
  ancho = 640,
  alto = 280,
}: PropsGraficoBarrasItems): JSX.Element {
  const [ordenarAscendente, setOrdenarAscendente] = useState(false);

  const serie = construirSerieItems(items, {
    ordenarAscendente,
    umbralCriticoCent,
  });

  if (serie.sinDatos) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold text-slate-900">Desempeño por Pregunta / Criterio</h2>
        <p className="mt-2 text-sm text-slate-500">Sin datos registrados para graficar.</p>
      </section>
    );
  }

  const geom = calcularGeometriaBarras(serie, ancho, alto);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-slate-900">Desempeño por Pregunta / Criterio</h2>
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={ordenarAscendente}
            onChange={(e) => setOrdenarAscendente(e.target.checked)}
          />
          Ordenar de menor a mayor
        </label>
      </div>

      <svg
        role="img"
        aria-label="Gráfico de barras por Pregunta o Criterio"
        viewBox={`0 0 ${geom.anchoTotal} ${geom.altoTotal}`}
        className="mt-3 w-full max-w-2xl"
      >
        {geom.lineaUmbralY !== null && (
          <line
            x1={geom.areaGrafico.x}
            x2={geom.areaGrafico.x + geom.areaGrafico.ancho}
            y1={geom.lineaUmbralY}
            y2={geom.lineaUmbralY}
            stroke="#DC2626"
            strokeDasharray="4 4"
            strokeWidth={1.5}
          />
        )}

        {geom.rectangulos.map((rect) => (
          <g key={rect.id}>
            <rect
              data-testid="barra-item"
              data-codigo={rect.etiqueta}
              data-critico={String(rect.resaltado)}
              x={rect.x}
              y={rect.y}
              width={rect.ancho}
              height={rect.alto}
              fill={rect.color}
              rx={3}
            />
            <text
              x={rect.x + rect.ancho / 2}
              y={Math.max(12, rect.y - 4)}
              textAnchor="middle"
              fontSize="10"
              fill="#0f172a"
            >
              {formatearCent(rect.valorCent)}%
            </text>
            <text
              x={rect.x + rect.ancho / 2}
              y={geom.altoTotal - 8}
              textAnchor="middle"
              fontSize="10"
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
