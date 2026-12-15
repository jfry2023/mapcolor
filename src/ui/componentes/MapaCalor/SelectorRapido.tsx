import type {
  ConfiguracionInstrumento,
  ItemCriterioId,
  MatriculaId,
  ValorCelda,
} from '../../../dominio';

export interface PropsSelectorRapido {
  readonly config: ConfiguracionInstrumento;
  readonly matriculaId: MatriculaId;
  readonly itemCriterioId: ItemCriterioId;
  readonly onSeleccionar: (valor: ValorCelda) => void;
}

/**
 * Selector táctil rápido con símbolos/letras configurados y opción limpiar.
 * Omite PARCIAL cuando `permiteParcial = false` (RF-5.1, RF-6.1, RF-7.3, CL-8).
 */
export function SelectorRapido({ config, onSeleccionar }: PropsSelectorRapido): JSX.Element {
  return (
    <div
      role="group"
      aria-label="Selector rápido de respuesta"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-md"
    >
      {config.tipoMotor === 'ITEMS'
        ? config.valores
            .filter((v) => config.permiteParcial || v.valor !== 'PARCIAL')
            .map((v) => (
              <button
                key={v.valor}
                type="button"
                onClick={() => onSeleccionar({ tipo: 'ITEM', valor: v.valor })}
                className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold text-slate-900"
                style={{ backgroundColor: `${v.color}33`, borderColor: v.color }}
              >
                <span>{v.simbolo}</span>
                <span>{v.etiqueta}</span>
              </button>
            ))
        : [...config.valores]
            .sort((a, b) => a.orden - b.orden)
            .map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onSeleccionar({ tipo: 'RUBRICA', valorRubricaId: v.id })}
                className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold text-slate-900"
                style={{ backgroundColor: `${v.color}33`, borderColor: v.color }}
              >
                <span>{v.codigo}</span>
                <span>{v.etiqueta}</span>
              </button>
            ))}

      <button
        type="button"
        onClick={() => onSeleccionar({ tipo: 'VACIA' })}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
      >
        Limpiar
      </button>
    </div>
  );
}
