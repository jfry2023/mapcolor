import type { NivelLogro } from '../../dominio';

/**
 * Determina si dos escalas de logro son compatibles para consolidados/comparativos
 * entre grados o niveles distintos (RF-11.7, CL-34):
 * misma cantidad de niveles y mismas abreviaturas normalizadas en orden.
 */
export function sonEscalasCompatibles(
  a: ReadonlyArray<NivelLogro>,
  b: ReadonlyArray<NivelLogro>,
): boolean {
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }

  const ordA = [...a].sort((x, y) => x.orden - y.orden);
  const ordB = [...b].sort((x, y) => x.orden - y.orden);

  return ordA.every(
    (nivelA, idx) =>
      nivelA.abreviatura.trim().toUpperCase() === ordB[idx]!.abreviatura.trim().toUpperCase(),
  );
}
