import type {
  ClaveCelda,
  ConfiguracionInstrumento,
  ItemCriterioId,
  MatriculaId,
  ResultadoMapaCalor,
  ValorCelda,
} from '../../../dominio';
import {
  MatrizInteractiva,
  type FilaEstudianteUi,
} from '../../componentes/MapaCalor/MatrizInteractiva';
import { TarjetasResumenAula } from '../../componentes/MapaCalor/TarjetasResumenAula';

export interface PropsMapaCalorAulaPage {
  readonly tituloAula: string;
  readonly config: ConfiguracionInstrumento;
  readonly estudiantes: ReadonlyArray<FilaEstudianteUi>;
  readonly celdas: ReadonlyMap<ClaveCelda, ValorCelda>;
  readonly resultado: ResultadoMapaCalor;
  readonly soloLectura: boolean;
  readonly onClicCelda?: (matriculaId: MatriculaId, itemCriterioId: ItemCriterioId) => void;
}

export function MapaCalorAulaPage({
  tituloAula,
  config,
  estudiantes,
  celdas,
  resultado,
  soloLectura,
  onClicCelda,
}: PropsMapaCalorAulaPage): JSX.Element {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-900">{tituloAula}</h1>
        {soloLectura && (
          <span className="rounded bg-slate-200 px-2 py-1 text-xs font-semibold text-slate-700">
            Solo lectura
          </span>
        )}
      </div>

      <TarjetasResumenAula resumen={resultado.resumenAula} />

      <MatrizInteractiva
        config={config}
        estudiantes={estudiantes}
        celdas={celdas}
        resultado={resultado}
        soloLectura={soloLectura}
        {...(onClicCelda !== undefined ? { onClicCelda } : {})}
      />
    </section>
  );
}
