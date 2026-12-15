import type { EstadisticaItem } from '../../../dominio';
import { formatearCent } from '../../../motor';

export interface PropsPieEstadisticasItems {
  readonly items: ReadonlyArray<EstadisticaItem>;
}

export function PieEstadisticasItems({ items }: PropsPieEstadisticasItems): JSX.Element {
  return (
    <tfoot className="bg-slate-100 text-xs font-semibold text-slate-800">
      <tr>
        <th scope="row" className="sticky left-0 z-10 bg-slate-100 px-2 py-2 text-left">
          % Logro por ítem
        </th>
        {items.map((item) => (
          <td
            key={item.itemCriterioId}
            className={
              item.critico
                ? 'bg-red-100 px-2 py-2 text-center text-red-900'
                : 'px-2 py-2 text-center'
            }
          >
            {item.logroNormalizadoCent === null
              ? '—'
              : `${formatearCent(item.logroNormalizadoCent)}%`}
          </td>
        ))}
        <td colSpan={3} />
      </tr>
    </tfoot>
  );
}
