import {
  err,
  ok,
  type ClaveCelda,
  type ConfiguracionInstrumento,
  type ErrorValidacionRango,
  type EstadisticaItem,
  type Result,
  type ResultadoEstudiante,
  type ResultadoMapaCalor,
  type ValorCelda,
} from '../dominio';
import { validarRangos } from './escalas/validarRangos';
import {
  calcularEstudianteItems,
  calcularItemPreguntas,
  dominioMotorItems,
  type ErrorMotorItems,
  type EstudianteCalculo,
} from './motorItems';
import {
  calcularCriterioRubrica,
  calcularEstudianteRubrica,
  dominioMotorRubrica,
  type ErrorMotorRubrica,
} from './motorRubrica';
import { calcularResumenAula } from './resumenAula';

export interface EntradaMapaCalor {
  readonly config: ConfiguracionInstrumento;
  readonly estudiantes: ReadonlyArray<EstudianteCalculo>;
  readonly celdas: ReadonlyMap<ClaveCelda, ValorCelda>;
}

export type ErrorMotorMapaCalor =
  | { readonly codigo: 'ESCALA_INVALIDA'; readonly errores: ReadonlyArray<ErrorValidacionRango> }
  | ErrorMotorItems
  | ErrorMotorRubrica;

/**
 * Fachada pura que calcula el mapa de calor completo (porEstudiante, porItem, resumenAula)
 * para cualquier instrumento (Motor A o Motor B) sin dependencias externas.
 */
export function calcularMapaCalor(
  entrada: EntradaMapaCalor,
): Result<ResultadoMapaCalor, ErrorMotorMapaCalor> {
  const { config, estudiantes, celdas } = entrada;

  if (config.tipoMotor === 'ITEMS') {
    const dominio = dominioMotorItems(config);
    const validacion = validarRangos(config.niveles, dominio);
    if (!validacion.ok) {
      return err({ codigo: 'ESCALA_INVALIDA', errores: validacion.error });
    }

    const porEstudiante: ResultadoEstudiante[] = [];
    for (const est of estudiantes) {
      const resEst = calcularEstudianteItems(est, celdas, config);
      if (!resEst.ok) {
        return resEst;
      }
      porEstudiante.push(resEst.valor);
    }

    const itemsOrdenados = [...config.items].sort((a, b) => a.orden - b.orden);
    const porItem: EstadisticaItem[] = [];
    for (const item of itemsOrdenados) {
      const resItem = calcularItemPreguntas(item, estudiantes, celdas, config);
      if (!resItem.ok) {
        return resItem;
      }
      porItem.push(resItem.valor);
    }

    const resumenAula = calcularResumenAula(porEstudiante, porItem, config.niveles);
    return ok({ porEstudiante, porItem, resumenAula });
  }

  const domRes = dominioMotorRubrica(config);
  if (!domRes.ok) {
    return domRes;
  }

  const validacion = validarRangos(config.niveles, domRes.valor);
  if (!validacion.ok) {
    return err({ codigo: 'ESCALA_INVALIDA', errores: validacion.error });
  }

  const porEstudiante: ResultadoEstudiante[] = [];
  for (const est of estudiantes) {
    const resEst = calcularEstudianteRubrica(est, celdas, config);
    if (!resEst.ok) {
      return resEst;
    }
    porEstudiante.push(resEst.valor);
  }

  const criteriosOrdenados = [...config.criterios].sort((a, b) => a.orden - b.orden);
  const porItem: EstadisticaItem[] = [];
  for (const criterio of criteriosOrdenados) {
    const resCrit = calcularCriterioRubrica(criterio, estudiantes, celdas, config);
    if (!resCrit.ok) {
      return resCrit;
    }
    porItem.push(resCrit.valor);
  }

  const resumenAula = calcularResumenAula(porEstudiante, porItem, config.niveles);
  return ok({ porEstudiante, porItem, resumenAula });
}
