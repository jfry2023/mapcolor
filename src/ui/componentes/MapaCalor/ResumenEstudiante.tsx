import type { ResultadoEstudiante } from '../../../dominio';
import { formatearCent } from '../../../motor';

export interface PropsResumenEstudiante {
  readonly resultado: ResultadoEstudiante;
}

export function ResumenEstudiante({ resultado }: PropsResumenEstudiante): JSX.Element {
  if (resultado.estado === 'RETIRADO') {
    return (
      <td colSpan={3} className="bg-slate-100 px-2 py-1 text-center text-xs font-semibold text-slate-600">
        RETIRADO
      </td>
    );
  }

  if (resultado.estado === 'SIN_EVALUAR') {
    return (
      <td colSpan={3} className="bg-slate-50 px-2 py-1 text-center text-xs text-slate-500">
        SIN EVALUAR
      </td>
    );
  }

  const valorPrincipal =
    resultado.tipoMotor === 'ITEMS'
      ? resultado.puntajeCent !== null
        ? formatearCent(resultado.puntajeCent)
        : '—'
      : resultado.promedioCent !== null
        ? formatearCent(resultado.promedioCent)
        : '—';

  const resumenConteos =
    resultado.tipoMotor === 'ITEMS'
      ? `√${resultado.conteosPorValor.CORRECTA} ●${resultado.conteosPorValor.PARCIAL} x${resultado.conteosPorValor.INCORRECTA} −${resultado.conteosPorValor.OMITIDA}`
      : `${resultado.registradas}/${resultado.total}`;

  return (
    <>
      <td className="whitespace-nowrap px-2 py-1 text-center font-mono text-xs text-slate-700">
        {resumenConteos}
      </td>
      <td className="whitespace-nowrap px-2 py-1 text-center font-mono text-xs font-semibold text-slate-900">
        {valorPrincipal}
      </td>
      <td
        className="whitespace-nowrap px-2 py-1 text-center text-xs font-semibold"
        style={
          resultado.nivel !== null
            ? { backgroundColor: `${resultado.nivel.color}22`, color: '#0f172a' }
            : undefined
        }
      >
        {resultado.estado === 'INCOMPLETO'
          ? `INCOMPLETO (${resultado.registradas}/${resultado.total})`
          : (resultado.nivel?.nombre ?? '—')}
      </td>
    </>
  );
}
