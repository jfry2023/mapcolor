import {
  claveCelda,
  err,
  ok,
  type AgrupadorId,
  type ClaveCelda,
  type ConfiguracionInstrumentoRubrica,
  type CriterioRubrica,
  type DominioEscalaCent,
  type EstadoEvaluacionEstudiante,
  type EstadisticaItem,
  type ItemCriterioId,
  type MatriculaId,
  type Result,
  type ResultadoEstudianteRubrica,
  type ResumenAgrupadorEstudiante,
  type ValorCelda,
  type ValorRubrica,
  type ValorRubricaId,
} from '../dominio';
import { divRedondeada } from './decimal';
import { clasificarNivel } from './escalas/clasificarNivel';
import type { EstudianteCalculo } from './motorItems';

export type ErrorMotorRubrica =
  | { readonly codigo: 'ESCALA_LITERAL_DEGENERADA' }
  | {
      readonly codigo: 'VALOR_RUBRICA_DESCONOCIDO';
      readonly matriculaId: MatriculaId;
      readonly itemCriterioId: ItemCriterioId;
      readonly valorRubricaId: ValorRubricaId;
    }
  | {
      readonly codigo: 'VALOR_CELDA_INCOMPATIBLE';
      readonly matriculaId: MatriculaId;
      readonly itemCriterioId: ItemCriterioId;
    };

/**
 * Calcula el dominio [min(pesoCent), max(pesoCent)] de la escala literal del Motor B.
 * Rechaza escalas con menos de 2 letras o con minCent >= maxCent (CL-23).
 */
export function dominioMotorRubrica(
  config: ConfiguracionInstrumentoRubrica,
): Result<DominioEscalaCent, ErrorMotorRubrica> {
  if (config.valores.length < 2) {
    return err({ codigo: 'ESCALA_LITERAL_DEGENERADA' });
  }

  let minCent = Number.POSITIVE_INFINITY;
  let maxCent = Number.NEGATIVE_INFINITY;
  for (const valor of config.valores) {
    if (valor.pesoCent < minCent) minCent = valor.pesoCent;
    if (valor.pesoCent > maxCent) maxCent = valor.pesoCent;
  }

  if (minCent >= maxCent) {
    return err({ codigo: 'ESCALA_LITERAL_DEGENERADA' });
  }

  return ok({ minCent, maxCent });
}

/**
 * Convierte el umbral crítico porcentual (en centésimas de %, ej. 5000 = 50.00%)
 * al promedio literal equivalente en la escala del instrumento.
 */
export function promedioEquivalenteUmbralCent(
  config: ConfiguracionInstrumentoRubrica,
): number | null {
  const dom = dominioMotorRubrica(config);
  if (!dom.ok) {
    return null;
  }
  const rango = dom.valor.maxCent - dom.valor.minCent;
  return dom.valor.minCent + divRedondeada(config.umbralCriticoCent * rango, 10000);
}

interface AcumuladorAgrupadorRubrica {
  sumaPesosCent: number;
  registradas: number;
  total: number;
}

function construirOrdenAgrupadoresRubrica(
  config: ConfiguracionInstrumentoRubrica,
): ReadonlyArray<AgrupadorId | null> {
  const ordenados = [...config.agrupadores]
    .sort((a, b) => a.orden - b.orden)
    .map<AgrupadorId | null>((a) => a.id);

  const tieneSinAgrupador = config.criterios.some((c) => c.agrupadorId === null);
  if (tieneSinAgrupador) {
    ordenados.push(null);
  }
  return ordenados;
}

function normalizarLogroRubricaCent(
  sumaPesosCent: number,
  registradas: number,
  minCent: number,
  maxCent: number,
): number {
  const numerador = (sumaPesosCent - minCent * registradas) * 10000;
  const denominador = (maxCent - minCent) * registradas;
  return divRedondeada(numerador, denominador);
}

/**
 * Calcula conteos por letra, promedio redondeado (half-up), logro normalizado %,
 * nivel de logro y desglose por agrupador para un estudiante en Motor B.
 */
export function calcularEstudianteRubrica(
  estudiante: EstudianteCalculo,
  celdas: ReadonlyMap<ClaveCelda, ValorCelda>,
  config: ConfiguracionInstrumentoRubrica,
): Result<ResultadoEstudianteRubrica, ErrorMotorRubrica> {
  const dom = dominioMotorRubrica(config);
  if (!dom.ok) {
    return dom;
  }
  const { minCent, maxCent } = dom.valor;

  const valorPorId = new Map<ValorRubricaId, ValorRubrica>();
  const conteosPorLetra: Record<ValorRubricaId, number> = {} as Record<ValorRubricaId, number>;
  for (const v of config.valores) {
    valorPorId.set(v.id, v);
    conteosPorLetra[v.id] = 0;
  }

  const ordenAgrupadores = construirOrdenAgrupadoresRubrica(config);
  const acumPorAgr = new Map<AgrupadorId | null, AcumuladorAgrupadorRubrica>();
  for (const agrId of ordenAgrupadores) {
    acumPorAgr.set(agrId, { sumaPesosCent: 0, registradas: 0, total: 0 });
  }

  for (const criterio of config.criterios) {
    const acum = acumPorAgr.get(criterio.agrupadorId);
    if (acum !== undefined) {
      acum.total += 1;
    }
  }

  const total = config.criterios.length;

  if (estudiante.retirado) {
    const porAgrupador: ResumenAgrupadorEstudiante[] = ordenAgrupadores.map((agrupadorId) => {
      const acum = acumPorAgr.get(agrupadorId);
      return {
        agrupadorId,
        valorCent: null,
        logroNormalizadoCent: null,
        registradas: 0,
        total: acum?.total ?? 0,
        provisional: false,
      };
    });

    return ok({
      tipoMotor: 'RUBRICA_CRITERIOS',
      matriculaId: estudiante.matriculaId,
      estado: 'RETIRADO',
      conteosPorLetra,
      promedioCent: null,
      logroNormalizadoCent: null,
      registradas: 0,
      total,
      nivel: null,
      porAgrupador,
    });
  }

  let sumaPesosCent = 0;
  let registradas = 0;

  for (const criterio of config.criterios) {
    const celda = celdas.get(claveCelda(estudiante.matriculaId, criterio.id));
    if (celda === undefined || celda.tipo === 'VACIA') {
      continue;
    }
    if (celda.tipo !== 'RUBRICA') {
      return err({
        codigo: 'VALOR_CELDA_INCOMPATIBLE',
        matriculaId: estudiante.matriculaId,
        itemCriterioId: criterio.id,
      });
    }

    const valorRub = valorPorId.get(celda.valorRubricaId);
    if (valorRub === undefined) {
      return err({
        codigo: 'VALOR_RUBRICA_DESCONOCIDO',
        matriculaId: estudiante.matriculaId,
        itemCriterioId: criterio.id,
        valorRubricaId: celda.valorRubricaId,
      });
    }

    conteosPorLetra[valorRub.id] = (conteosPorLetra[valorRub.id] ?? 0) + 1;
    registradas += 1;
    sumaPesosCent += valorRub.pesoCent;

    const acum = acumPorAgr.get(criterio.agrupadorId);
    if (acum !== undefined) {
      acum.registradas += 1;
      acum.sumaPesosCent += valorRub.pesoCent;
    }
  }

  const estado: EstadoEvaluacionEstudiante =
    registradas === 0 ? 'SIN_EVALUAR' : registradas < total ? 'INCOMPLETO' : 'COMPLETO';

  const promedioCent = registradas === 0 ? null : divRedondeada(sumaPesosCent, registradas);
  const logroNormalizadoCent =
    registradas === 0
      ? null
      : normalizarLogroRubricaCent(sumaPesosCent, registradas, minCent, maxCent);
  const nivel =
    estado === 'COMPLETO' && promedioCent !== null
      ? clasificarNivel(promedioCent, config.niveles)
      : null;

  const porAgrupador: ResumenAgrupadorEstudiante[] = ordenAgrupadores.map((agrupadorId) => {
    const acum = acumPorAgr.get(agrupadorId)!;
    const valorCent =
      acum.registradas === 0 ? null : divRedondeada(acum.sumaPesosCent, acum.registradas);
    const logroAgrCent =
      acum.registradas === 0
        ? null
        : normalizarLogroRubricaCent(acum.sumaPesosCent, acum.registradas, minCent, maxCent);
    return {
      agrupadorId,
      valorCent,
      logroNormalizadoCent: logroAgrCent,
      registradas: acum.registradas,
      total: acum.total,
      provisional: acum.registradas > 0 && acum.registradas < acum.total,
    };
  });

  return ok({
    tipoMotor: 'RUBRICA_CRITERIOS',
    matriculaId: estudiante.matriculaId,
    estado,
    conteosPorLetra,
    promedioCent,
    logroNormalizadoCent,
    registradas,
    total,
    nivel,
    porAgrupador,
  });
}

/**
 * Calcula las estadísticas del aula para un criterio del Motor B.
 * Excluye estudiantes retirados y compara logroNormalizadoCent < umbralCriticoCent (CL-22).
 */
export function calcularCriterioRubrica(
  criterio: CriterioRubrica,
  estudiantes: ReadonlyArray<EstudianteCalculo>,
  celdas: ReadonlyMap<ClaveCelda, ValorCelda>,
  config: ConfiguracionInstrumentoRubrica,
): Result<EstadisticaItem, ErrorMotorRubrica> {
  const dom = dominioMotorRubrica(config);
  if (!dom.ok) {
    return dom;
  }
  const { minCent, maxCent } = dom.valor;

  const valorPorId = new Map<ValorRubricaId, ValorRubrica>();
  for (const v of config.valores) {
    valorPorId.set(v.id, v);
  }

  let registradas = 0;
  let vacias = 0;
  let sumaPesosCent = 0;

  for (const estudiante of estudiantes) {
    if (estudiante.retirado) {
      continue;
    }

    const celda = celdas.get(claveCelda(estudiante.matriculaId, criterio.id));
    if (celda === undefined || celda.tipo === 'VACIA') {
      vacias += 1;
      continue;
    }
    if (celda.tipo !== 'RUBRICA') {
      return err({
        codigo: 'VALOR_CELDA_INCOMPATIBLE',
        matriculaId: estudiante.matriculaId,
        itemCriterioId: criterio.id,
      });
    }

    const valorRub = valorPorId.get(celda.valorRubricaId);
    if (valorRub === undefined) {
      return err({
        codigo: 'VALOR_RUBRICA_DESCONOCIDO',
        matriculaId: estudiante.matriculaId,
        itemCriterioId: criterio.id,
        valorRubricaId: celda.valorRubricaId,
      });
    }

    registradas += 1;
    sumaPesosCent += valorRub.pesoCent;
  }

  const promedioLiteralCent =
    registradas === 0 ? null : divRedondeada(sumaPesosCent, registradas);
  const logroNormalizadoCent =
    registradas === 0
      ? null
      : normalizarLogroRubricaCent(sumaPesosCent, registradas, minCent, maxCent);
  const critico = logroNormalizadoCent !== null && logroNormalizadoCent < config.umbralCriticoCent;

  return ok({
    itemCriterioId: criterio.id,
    codigo: criterio.codigo,
    agrupadorId: criterio.agrupadorId,
    registradas,
    vacias,
    logroNormalizadoCent,
    promedioLiteralCent,
    critico,
  });
}
