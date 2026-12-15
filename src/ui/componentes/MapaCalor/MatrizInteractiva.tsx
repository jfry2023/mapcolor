import {
  claveCelda,
  type AgrupadorId,
  type ClaveCelda,
  type ConfiguracionInstrumento,
  type ItemCriterioId,
  type MatriculaId,
  type ResultadoMapaCalor,
  type ValorCelda,
} from '../../../dominio';
import { PieEstadisticasItems } from './PieEstadisticasItems';
import { ResumenEstudiante } from './ResumenEstudiante';

export interface FilaEstudianteUi {
  readonly matriculaId: MatriculaId;
  readonly ordenLista: number;
  readonly codigo: string | null;
  readonly nombreCompleto: string;
  readonly retirado: boolean;
}

export interface PropsMatrizInteractiva {
  readonly config: ConfiguracionInstrumento;
  readonly estudiantes: ReadonlyArray<FilaEstudianteUi>;
  readonly celdas: ReadonlyMap<ClaveCelda, ValorCelda>;
  readonly resultado: ResultadoMapaCalor;
  readonly soloLectura: boolean;
  readonly onClicCelda?: (matriculaId: MatriculaId, itemCriterioId: ItemCriterioId) => void;
}

interface ColumnaMatriz {
  readonly id: ItemCriterioId;
  readonly codigo: string;
  readonly agrupadorId: AgrupadorId | null;
}

function obtenerColumnas(config: ConfiguracionInstrumento): ReadonlyArray<ColumnaMatriz> {
  if (config.tipoMotor === 'ITEMS') {
    return [...config.items]
      .sort((a, b) => a.orden - b.orden)
      .map((it) => ({ id: it.id, codigo: it.codigo, agrupadorId: it.agrupadorId }));
  }
  return [...config.criterios]
    .sort((a, b) => a.orden - b.orden)
    .map((cr) => ({ id: cr.id, codigo: cr.codigo, agrupadorId: cr.agrupadorId }));
}

function presentarCelda(
  celda: ValorCelda | undefined,
  config: ConfiguracionInstrumento,
): { readonly texto: string; readonly color: string | null } {
  if (celda === undefined || celda.tipo === 'VACIA') {
    return { texto: '', color: null };
  }
  if (config.tipoMotor === 'ITEMS' && celda.tipo === 'ITEM') {
    const cfg = config.valores.find((v) => v.valor === celda.valor);
    return { texto: cfg?.simbolo ?? celda.valor, color: cfg?.color ?? null };
  }
  if (config.tipoMotor === 'RUBRICA_CRITERIOS' && celda.tipo === 'RUBRICA') {
    const cfg = config.valores.find((v) => v.id === celda.valorRubricaId);
    return { texto: cfg?.codigo ?? '?', color: cfg?.color ?? null };
  }
  return { texto: '', color: null };
}

/**
 * Matriz interactiva responsiva (≥ 360 px) con columna de estudiantes y encabezados de agrupadores sticky (RF-7.1..7.6).
 */
export function MatrizInteractiva({
  config,
  estudiantes,
  celdas,
  resultado,
  soloLectura,
  onClicCelda,
}: PropsMatrizInteractiva): JSX.Element {
  const columnas = obtenerColumnas(config);
  const resPorMat = new Map(resultado.porEstudiante.map((r) => [r.matriculaId, r]));

  // Agrupar columnas consecutivas bajo su agrupador para la fila de encabezados
  const gruposEncabezado: Array<{ readonly nombre: string; readonly colSpan: number }> = [];
  for (const col of columnas) {
    const nombreAgr =
      col.agrupadorId === null
        ? 'Sin agrupador'
        : (config.agrupadores.find((a) => a.id === col.agrupadorId)?.nombre ?? 'Agrupador');
    const ultimo = gruposEncabezado[gruposEncabezado.length - 1];
    if (ultimo !== undefined && ultimo.nombre === nombreAgr) {
      gruposEncabezado[gruposEncabezado.length - 1] = {
        nombre: ultimo.nombre,
        colSpan: ultimo.colSpan + 1,
      };
    } else {
      gruposEncabezado.push({ nombre: nombreAgr, colSpan: 1 });
    }
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full border-collapse text-sm">
        <thead className="sticky top-0 z-20 bg-slate-50 text-xs text-slate-700">
          <tr>
            <th scope="col" className="sticky left-0 z-30 bg-slate-50 px-2 py-2 text-left">
              Estudiante
            </th>
            {gruposEncabezado.map((g, idx) => (
              <th
                key={`${g.nombre}-${idx}`}
                colSpan={g.colSpan}
                className="border-x border-slate-200 px-2 py-1.5 text-center font-semibold"
              >
                {g.nombre}
              </th>
            ))}
            <th scope="col" colSpan={3} className="px-2 py-1.5 text-center font-semibold">
              Resumen
            </th>
          </tr>
          <tr className="border-t border-slate-200">
            <th scope="col" className="sticky left-0 z-30 bg-slate-50 px-2 py-1 text-left">
              N.° · Apellidos y nombres
            </th>
            {columnas.map((col) => (
              <th key={col.id} scope="col" className="px-2 py-1 text-center font-mono">
                {col.codigo}
              </th>
            ))}
            <th scope="col" className="px-2 py-1 text-center">
              Conteos
            </th>
            <th scope="col" className="px-2 py-1 text-center">
              {config.tipoMotor === 'ITEMS' ? 'Puntaje' : 'Promedio'}
            </th>
            <th scope="col" className="px-2 py-1 text-center">
              Nivel
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-200">
          {estudiantes.map((est) => {
            const resEst = resPorMat.get(est.matriculaId);
            return (
              <tr key={est.matriculaId}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 whitespace-nowrap bg-white px-2 py-1.5 text-left font-medium text-slate-900"
                >
                  <span className="mr-1 text-xs text-slate-500">{est.ordenLista}.</span>
                  <span>{est.nombreCompleto}</span>
                </th>
                {columnas.map((col) => {
                  const celda = celdas.get(claveCelda(est.matriculaId, col.id));
                  const pres = presentarCelda(celda, config);
                  return (
                    <td
                      key={col.id}
                      className="border-x border-slate-100 p-0.5 text-center"
                      style={
                        pres.color !== null
                          ? { backgroundColor: `${pres.color}33` }
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        disabled={soloLectura || est.retirado}
                        aria-label={`${est.nombreCompleto} ${col.codigo}`}
                        onClick={() => onClicCelda?.(est.matriculaId, col.id)}
                        className="h-8 w-8 rounded font-bold text-slate-900 disabled:cursor-default"
                      >
                        {pres.texto}
                      </button>
                    </td>
                  );
                })}
                {resEst !== undefined && <ResumenEstudiante resultado={resEst} />}
              </tr>
            );
          })}
        </tbody>

        <PieEstadisticasItems items={resultado.porItem} />
      </table>
    </div>
  );
}
