import type { ClaveCelda, ItemCriterioId, MatriculaId, ValorCelda } from '../../dominio';

export interface CambioCeldaPlantilla {
  readonly matriculaId: MatriculaId;
  readonly itemCriterioId: ItemCriterioId;
  readonly valor: ValorCelda;
}

export interface ResultadoDiffPlantilla {
  readonly nuevas: ReadonlyArray<CambioCeldaPlantilla>;
  readonly modificadas: ReadonlyArray<CambioCeldaPlantilla>;
  readonly ignoradasEnBlanco: number;
  readonly sinCambios: number;
}

function sonIgualesValorCelda(a: ValorCelda | undefined, b: ValorCelda): boolean {
  if (a === undefined) return b.tipo === 'VACIA';
  if (a.tipo !== b.tipo) return false;
  if (a.tipo === 'ITEM' && b.tipo === 'ITEM') return a.valor === b.valor;
  if (a.tipo === 'RUBRICA' && b.tipo === 'RUBRICA') return a.valorRubricaId === b.valorRubricaId;
  return true;
}

/**
 * Calcula las diferencias entre el estado actual y la plantilla Excel validada.
 * Regla RF-10.4 / CL-28: una celda vacía en Excel NUNCA borra una respuesta existente.
 */
export function calcularDiffPlantilla(
  celdasActuales: ReadonlyMap<ClaveCelda, ValorCelda>,
  celdasExcel: ReadonlyMap<ClaveCelda, ValorCelda>,
): ResultadoDiffPlantilla {
  const nuevas: CambioCeldaPlantilla[] = [];
  const modificadas: CambioCeldaPlantilla[] = [];
  let ignoradasEnBlanco = 0;
  let sinCambios = 0;

  for (const [clave, valorExcel] of celdasExcel) {
    const actual = celdasActuales.get(clave);
    const [matStr, itemStr] = clave.split('::');
    const matriculaId = matStr as MatriculaId;
    const itemCriterioId = itemStr as ItemCriterioId;

    if (valorExcel.tipo === 'VACIA') {
      if (actual !== undefined && actual.tipo !== 'VACIA') {
        ignoradasEnBlanco += 1;
      } else {
        sinCambios += 1;
      }
      continue;
    }

    if (actual === undefined || actual.tipo === 'VACIA') {
      nuevas.push({ matriculaId, itemCriterioId, valor: valorExcel });
    } else if (sonIgualesValorCelda(actual, valorExcel)) {
      sinCambios += 1;
    } else {
      modificadas.push({ matriculaId, itemCriterioId, valor: valorExcel });
    }
  }

  return { nuevas, modificadas, ignoradasEnBlanco, sinCambios };
}
