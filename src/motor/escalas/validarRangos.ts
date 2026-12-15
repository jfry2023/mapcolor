import {
  err,
  ok,
  type DominioEscalaCent,
  type ErrorValidacionRango,
  type NivelLogro,
  type Result,
} from '../../dominio';

/**
 * Valida que los niveles de logro formen una partición continua sin huecos ni solapamientos
 * del dominio [minCent, maxCent], usando la regla MINEDU:
 * - Nivel 1: [inf_0, sup_0]
 * - Niveles i >= 1: (inf_i, sup_i]
 */
export function validarRangos(
  niveles: ReadonlyArray<NivelLogro>,
  dominio: DominioEscalaCent,
): Result<ReadonlyArray<NivelLogro>, ReadonlyArray<ErrorValidacionRango>> {
  const errores: ErrorValidacionRango[] = [];

  if (dominio.minCent >= dominio.maxCent) {
    errores.push({
      codigo: 'DOMINIO_DEGENERADO',
      minCent: dominio.minCent,
      maxCent: dominio.maxCent,
    });
  }

  if (niveles.length < 2) {
    errores.push({ codigo: 'CANTIDAD_NIVELES_INSUFICIENTE' });
  }

  const ordenados = [...niveles].sort((a, b) => a.orden - b.orden);

  for (const nivel of ordenados) {
    if (nivel.limiteInferiorCent >= nivel.limiteSuperiorCent) {
      errores.push({ codigo: 'MIN_MAYOR_IGUAL_MAX', nivelId: nivel.id });
    }
    if (
      nivel.limiteInferiorCent < dominio.minCent ||
      nivel.limiteSuperiorCent > dominio.maxCent
    ) {
      errores.push({ codigo: 'FUERA_DE_DOMINIO', nivelId: nivel.id });
    }
  }

  const primero = ordenados[0];
  const ultimo = ordenados[ordenados.length - 1];

  if (primero !== undefined && primero.limiteInferiorCent !== dominio.minCent) {
    errores.push({
      codigo: 'HUECO_INICIAL',
      esperadoCent: dominio.minCent,
      actualCent: primero.limiteInferiorCent,
    });
  }

  if (ultimo !== undefined && ultimo.limiteSuperiorCent !== dominio.maxCent) {
    errores.push({
      codigo: 'HUECO_FINAL',
      actualCent: ultimo.limiteSuperiorCent,
      esperadoCent: dominio.maxCent,
    });
  }

  for (let i = 0; i < ordenados.length - 1; i++) {
    const actual = ordenados[i]!;
    const siguiente = ordenados[i + 1]!;

    if (siguiente.orden <= actual.orden) {
      errores.push({
        codigo: 'NIVELES_DESORDENADOS',
        nivelAnteriorId: actual.id,
        nivelSiguienteId: siguiente.id,
      });
    }

    if (siguiente.limiteInferiorCent < actual.limiteSuperiorCent) {
      errores.push({
        codigo: 'RANGOS_SOLAPADOS',
        nivelAnteriorId: actual.id,
        nivelSiguienteId: siguiente.id,
      });
    } else if (siguiente.limiteInferiorCent > actual.limiteSuperiorCent) {
      errores.push({
        codigo: 'HUECO_ENTRE_NIVELES',
        desdeCent: actual.limiteSuperiorCent,
        hastaCent: siguiente.limiteInferiorCent,
      });
    }
  }

  if (errores.length > 0) {
    return err(errores);
  }

  return ok(ordenados);
}
