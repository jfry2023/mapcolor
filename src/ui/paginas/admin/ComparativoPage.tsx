import {
  formatearCent,
  type ResultadoComparativoGrupos,
  type ResultadoComparativoSecciones,
} from '../../../motor';

export interface PropsComparativoPage {
  readonly titulo: string;
  readonly comparativoSecciones: ResultadoComparativoSecciones | null;
  readonly comparativoGrupos?: ResultadoComparativoGrupos | null;
  readonly onExportarExcel?: () => void;
  readonly onExportarPdf?: () => void;
}

/**
 * Panel ADMIN de comparativo lado a lado entre secciones (con Total Grado pooled)
 * y comparativo entre grados/niveles separando escalas incompatibles (RF-11.3, RF-11.7, CL-34).
 */
export function ComparativoPage({
  titulo,
  comparativoSecciones,
  comparativoGrupos = null,
  onExportarExcel,
  onExportarPdf,
}: PropsComparativoPage): JSX.Element {
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-900">{titulo}</h1>
        <div className="flex flex-wrap gap-2">
          {onExportarExcel !== undefined && (
            <button
              type="button"
              onClick={onExportarExcel}
              className="rounded-lg bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white"
            >
              Exportar comparativo Excel
            </button>
          )}
          {onExportarPdf !== undefined && (
            <button
              type="button"
              onClick={onExportarPdf}
              className="rounded-lg border border-teal-700 bg-white px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-50"
            >
              Exportar comparativo PDF
            </button>
          )}
        </div>
      </div>

      {comparativoSecciones !== null && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-sm">
            <thead className="bg-slate-50 text-xs text-slate-700">
              <tr>
                <th scope="col" className="px-3 py-2 text-left">
                  Nivel de logro
                </th>
                {comparativoSecciones.secciones.map((sec) => (
                  <th key={sec.aulaId} scope="col" className="px-3 py-2 text-center">
                    {sec.etiqueta}
                  </th>
                ))}
                <th scope="col" className="bg-teal-50 px-3 py-2 text-center font-bold text-teal-900">
                  Total Grado
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {comparativoSecciones.tablaNiveles.map((fila) => (
                <tr key={fila.nivelId}>
                  <th scope="row" className="px-3 py-2 text-left font-medium text-slate-900">
                    {fila.nombre}
                  </th>
                  {fila.porSeccion.map((celda) => (
                    <td key={celda.aulaId} className="px-3 py-2 text-center font-mono text-xs">
                      {celda.porcentajeCent === null
                        ? 'Sin datos'
                        : `${celda.cantidad} (${formatearCent(celda.porcentajeCent)}%)`}
                    </td>
                  ))}
                  <td className="bg-teal-50 px-3 py-2 text-center font-mono text-xs font-bold text-teal-900">
                    {fila.totalGrado.porcentajeCent === null
                      ? 'Sin datos'
                      : `${fila.totalGrado.cantidad} (${formatearCent(fila.totalGrado.porcentajeCent)}%)`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {comparativoGrupos !== null && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">Comparativo entre grados / niveles</h2>
          {!comparativoGrupos.escalasCompatibles && (
            <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">
              Escalas incompatibles entre los grupos comparados: las distribuciones de niveles se muestran por separado y se compara el % de logro normalizado.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {comparativoGrupos.grupos.map((g) => (
              <div key={g.etiqueta} className="rounded-lg border border-slate-200 p-3 text-sm">
                <h3 className="font-semibold text-slate-900">{g.etiqueta}</h3>
                <p className="text-xs text-slate-600">
                  Logro normalizado promedio:{' '}
                  {g.logroNormalizadoPromedioCent === null
                    ? 'Sin datos'
                    : `${formatearCent(g.logroNormalizadoPromedioCent)}%`}
                </p>
                <ul className="mt-2 space-y-1 text-xs text-slate-700">
                  {g.distribucionNiveles.map((d) => (
                    <li key={d.nivelId}>
                      {d.nombre}: {d.cantidad} (
                      {d.porcentajeCent === null ? 'Sin datos' : `${formatearCent(d.porcentajeCent)}%`})
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}
