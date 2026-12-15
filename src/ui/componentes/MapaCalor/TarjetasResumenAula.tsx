import type { ResumenAula } from '../../../dominio';
import { formatearCent } from '../../../motor';

export interface PropsTarjetasResumenAula {
  readonly resumen: ResumenAula;
}

export function TarjetasResumenAula({ resumen }: PropsTarjetasResumenAula): JSX.Element {
  return (
    <section aria-label="Resumen del aula" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {resumen.distribucionNiveles.map((nivel) => (
        <div
          key={nivel.nivelId}
          className="rounded-xl border border-slate-200 bg-white p-3"
          style={{ borderLeftWidth: 4, borderLeftColor: nivel.color }}
        >
          <p className="text-xs font-semibold text-slate-600">{nivel.nombre}</p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            {nivel.cantidad}{' '}
            <span className="text-xs font-normal text-slate-600">
              ({nivel.porcentajeCent === null ? 'Sin datos' : `${formatearCent(nivel.porcentajeCent)}%`})
            </span>
          </p>
        </div>
      ))}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
        <p>Evaluados completos: {resumen.completos}</p>
        <p>Incompletos: {resumen.incompletos}</p>
        <p>Sin evaluar: {resumen.sinEvaluar}</p>
        <p>Retirados: {resumen.retirados}</p>
      </div>
    </section>
  );
}
