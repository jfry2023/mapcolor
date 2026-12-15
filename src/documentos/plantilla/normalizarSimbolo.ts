import type { ConfiguracionInstrumento, ValorCelda } from '../../dominio';

function normalizarCaracteresEquivalentes(texto: string): string {
  return texto
    .trim()
    .replaceAll('×', 'x')
    .replaceAll('✕', 'x')
    .replaceAll('✖', 'x')
    .replaceAll('−', '-')
    .replaceAll('–', '-')
    .replaceAll('—', '-')
    .replaceAll('✓', '√')
    .toUpperCase();
}

/**
 * Normaliza texto de celda Excel (símbolo o alias, case-insensitive, equivalentes -/minus/em-dash y x/×)
 * devolviendo ValorCelda o null si no coincide con ningún valor habilitado (RF-10.1, CL-25).
 */
export function normalizarEntradaCelda(
  crudo: string,
  config: ConfiguracionInstrumento,
): ValorCelda | null {
  const limpio = crudo.trim();
  if (limpio.length === 0) {
    return { tipo: 'VACIA' };
  }

  const norm = normalizarCaracteresEquivalentes(limpio);

  if (config.tipoMotor === 'ITEMS') {
    for (const v of config.valores) {
      if (!config.permiteParcial && v.valor === 'PARCIAL') {
        continue;
      }
      if (
        normalizarCaracteresEquivalentes(v.simbolo) === norm ||
        normalizarCaracteresEquivalentes(v.aliasCaptura) === norm
      ) {
        return { tipo: 'ITEM', valor: v.valor };
      }
    }
    return null;
  }

  for (const v of config.valores) {
    if (normalizarCaracteresEquivalentes(v.codigo) === norm) {
      return { tipo: 'RUBRICA', valorRubricaId: v.id };
    }
  }
  return null;
}
