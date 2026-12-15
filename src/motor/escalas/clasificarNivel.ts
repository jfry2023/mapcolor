import type { NivelLogro } from '../../dominio';

function estaOrdenado(niveles: ReadonlyArray<NivelLogro>): boolean {
  for (let i = 1; i < niveles.length; i++) {
    if (niveles[i]!.orden < niveles[i - 1]!.orden) {
      return false;
    }
  }
  return true;
}

/**
 * Clasifica un valor en centésimas (ya redondeado) contra los niveles de logro
 * aplicando la regla MINEDU:
 * - Nivel 0 (primero): [limiteInferiorCent, limiteSuperiorCent]
 * - Niveles i >= 1: (limiteInferiorCent, limiteSuperiorCent]
 */
export function clasificarNivel(
  valorCent: number,
  niveles: ReadonlyArray<NivelLogro>,
): NivelLogro | null {
  if (niveles.length === 0) {
    return null;
  }

  const ordenados = estaOrdenado(niveles)
    ? niveles
    : [...niveles].sort((a, b) => a.orden - b.orden);

  for (let i = 0; i < ordenados.length; i++) {
    const nivel = ordenados[i]!;
    if (i === 0) {
      if (valorCent >= nivel.limiteInferiorCent && valorCent <= nivel.limiteSuperiorCent) {
        return nivel;
      }
    } else if (valorCent > nivel.limiteInferiorCent && valorCent <= nivel.limiteSuperiorCent) {
      return nivel;
    }
  }

  return null;
}
