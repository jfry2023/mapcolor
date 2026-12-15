import {
  claveCelda,
  err,
  ok,
  type AgrupadorId,
  type ClaveCelda,
  type ConfiguracionInstrumentoItems,
  type DominioEscalaCent,
  type EstadoEvaluacionEstudiante,
  type EstadisticaItem,
  type ItemCriterioId,
  type ItemPregunta,
  type MatriculaId,
  type Result,
  type ResultadoEstudianteItems,
  type ResumenAgrupadorEstudiante,
  type ValorCelda,
  type ValorItem,
} from '../dominio';
import { divRedondeada } from './decimal';
import { clasificarNivel } from './escalas/clasificarNivel';

export interface EstudianteCalculo {
  readonly matriculaId: MatriculaId;
  readonly retirado: boolean;
}

export type ErrorMotorItems =
  | {
      readonly codigo: 'VALOR_PARCIAL_DESHABILITADO';
      readonly matriculaId: MatriculaId;
      readonly itemCriterioId: ItemCriterioId;
    }
  | {
      readonly codigo: 'VALOR_CELDA_INCOMPATIBLE';
      readonly matriculaId: MatriculaId;
      readonly itemCriterioId: ItemCriterioId;
    }
  | { readonly codigo: 'PESO_PARCIAL_INVALIDO'; readonly pesoParcialCent: number };

/** Devuelve el dominio teórico [0, suma(puntajeMaximoCent)] del Motor A. */
export function dominioMotorItems(config: ConfiguracionInstrumentoItems): DominioEscalaCent {
  let maxCent = 0;
  for (const item of config.items) {
    maxCent += item.puntajeMaximoCent;
  }
  return { minCent: 0, maxCent };
}

function pesoDeValorItemCent(valor: ValorItem, pesoParcialCent: number): number {
  switch (valor) {
    case 'CORRECTA':
      return 100;
    case 'PARCIAL':
      return pesoParcialCent;
    case 'INCORRECTA':
    case 'OMITIDA':
      return 0;
  }
}

interface AcumuladorAgrupadorItems {
  sumaDm: number;
  maxCentTotal: number;
  registradas: number;
  total: number;
}

function construirOrdenAgrupadores(
  config: ConfiguracionInstrumentoItems,
): ReadonlyArray<AgrupadorId | null> {
  const ordenados = [...config.agrupadores]
    .sort((a, b) => a.orden - b.orden)
    .map<AgrupadorId | null>((a) => a.id);

  const tieneSinAgrupador = config.items.some((item) => item.agrupadorId === null);
  if (tieneSinAgrupador) {
    ordenados.push(null);
  }
  return ordenados;
}

/**
 * Calcula conteos por valor, puntaje ponderado con peso_parcial configurable,
 * porcentaje, nivel de logro y desglose por agrupador para un estudiante en Motor A.
 */
export function calcularEstudianteItems(
  estudiante: EstudianteCalculo,
  celdas: ReadonlyMap<ClaveCelda, ValorCelda>,
  config: ConfiguracionInstrumentoItems,
): Result<ResultadoEstudianteItems, ErrorMotorItems> {
  if (config.pesoParcialCent < 0 || config.pesoParcialCent > 99) {
    return err({ codigo: 'PESO_PARCIAL_INVALIDO', pesoParcialCent: config.pesoParcialCent });
  }

  const conteos: Record<ValorItem, number> = {
    CORRECTA: 0,
    PARCIAL: 0,
    INCORRECTA: 0,
    OMITIDA: 0,
  };

  const ordenAgrupadores = construirOrdenAgrupadores(config);
  const acumPorAgr = new Map<AgrupadorId | null, AcumuladorAgrupadorItems>();
  for (const agrId of ordenAgrupadores) {
    acumPorAgr.set(agrId, { sumaDm: 0, maxCentTotal: 0, registradas: 0, total: 0 });
  }

  let maxCentTotal = 0;
  for (const item of config.items) {
    maxCentTotal += item.puntajeMaximoCent;
    const acum = acumPorAgr.get(item.agrupadorId);
    if (acum !== undefined) {
      acum.total += 1;
      acum.maxCentTotal += item.puntajeMaximoCent;
    }
  }

  const total = config.items.length;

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
      tipoMotor: 'ITEMS',
      matriculaId: estudiante.matriculaId,
      estado: 'RETIRADO',
      conteosPorValor: conteos,
      puntajeCent: null,
      porcentajeCent: null,
      registradas: 0,
      total,
      nivel: null,
      porAgrupador,
    });
  }

  let sumaDm = 0;
  let registradas = 0;

  for (const item of config.items) {
    const celda = celdas.get(claveCelda(estudiante.matriculaId, item.id));
    if (celda === undefined || celda.tipo === 'VACIA') {
      continue;
    }
    if (celda.tipo !== 'ITEM') {
      return err({
        codigo: 'VALOR_CELDA_INCOMPATIBLE',
        matriculaId: estudiante.matriculaId,
        itemCriterioId: item.id,
      });
    }
    if (celda.valor === 'PARCIAL' && !config.permiteParcial) {
      return err({
        codigo: 'VALOR_PARCIAL_DESHABILITADO',
        matriculaId: estudiante.matriculaId,
        itemCriterioId: item.id,
      });
    }

    const pesoCent = pesoDeValorItemCent(celda.valor, config.pesoParcialCent);
    const creditoDm = item.puntajeMaximoCent * pesoCent;

    conteos[celda.valor] += 1;
    registradas += 1;
    sumaDm += creditoDm;

    const acum = acumPorAgr.get(item.agrupadorId);
    if (acum !== undefined) {
      acum.registradas += 1;
      acum.sumaDm += creditoDm;
    }
  }

  const estado: EstadoEvaluacionEstudiante =
    registradas === 0 ? 'SIN_EVALUAR' : registradas < total ? 'INCOMPLETO' : 'COMPLETO';

  const puntajeCent = registradas === 0 ? null : divRedondeada(sumaDm, 100);
  const porcentajeCent =
    registradas === 0 || maxCentTotal <= 0 ? null : divRedondeada(sumaDm * 100, maxCentTotal);
  const nivel =
    estado === 'COMPLETO' && puntajeCent !== null
      ? clasificarNivel(puntajeCent, config.niveles)
      : null;

  const porAgrupador: ResumenAgrupadorEstudiante[] = ordenAgrupadores.map((agrupadorId) => {
    const acum = acumPorAgr.get(agrupadorId)!;
    const valorCent = acum.registradas === 0 ? null : divRedondeada(acum.sumaDm, 100);
    const logroNormalizadoCent =
      acum.registradas === 0 || acum.maxCentTotal <= 0
        ? null
        : divRedondeada(acum.sumaDm * 100, acum.maxCentTotal);
    return {
      agrupadorId,
      valorCent,
      logroNormalizadoCent,
      registradas: acum.registradas,
      total: acum.total,
      provisional: acum.registradas > 0 && acum.registradas < acum.total,
    };
  });

  return ok({
    tipoMotor: 'ITEMS',
    matriculaId: estudiante.matriculaId,
    estado,
    conteosPorValor: conteos,
    puntajeCent,
    porcentajeCent,
    registradas,
    total,
    nivel,
    porAgrupador,
  });
}

/**
 * Calcula las estadísticas del aula para una pregunta del Motor A.
 * Excluye estudiantes retirados y aplica umbral crítico estricto (< umbralCriticoCent).
 */
export function calcularItemPreguntas(
  item: ItemPregunta,
  estudiantes: ReadonlyArray<EstudianteCalculo>,
  celdas: ReadonlyMap<ClaveCelda, ValorCelda>,
  config: ConfiguracionInstrumentoItems,
): Result<EstadisticaItem, ErrorMotorItems> {
  if (config.pesoParcialCent < 0 || config.pesoParcialCent > 99) {
    return err({ codigo: 'PESO_PARCIAL_INVALIDO', pesoParcialCent: config.pesoParcialCent });
  }

  let registradas = 0;
  let vacias = 0;
  let sumaPesoCent = 0;

  for (const estudiante of estudiantes) {
    if (estudiante.retirado) {
      continue;
    }

    const celda = celdas.get(claveCelda(estudiante.matriculaId, item.id));
    if (celda === undefined || celda.tipo === 'VACIA') {
      vacias += 1;
      continue;
    }
    if (celda.tipo !== 'ITEM') {
      return err({
        codigo: 'VALOR_CELDA_INCOMPATIBLE',
        matriculaId: estudiante.matriculaId,
        itemCriterioId: item.id,
      });
    }
    if (celda.valor === 'PARCIAL' && !config.permiteParcial) {
      return err({
        codigo: 'VALOR_PARCIAL_DESHABILITADO',
        matriculaId: estudiante.matriculaId,
        itemCriterioId: item.id,
      });
    }

    registradas += 1;
    sumaPesoCent += pesoDeValorItemCent(celda.valor, config.pesoParcialCent);
  }

  const logroNormalizadoCent =
    registradas === 0 ? null : divRedondeada(sumaPesoCent * 100, registradas);
  const critico = logroNormalizadoCent !== null && logroNormalizadoCent < config.umbralCriticoCent;

  return ok({
    itemCriterioId: item.id,
    codigo: item.codigo,
    agrupadorId: item.agrupadorId,
    registradas,
    vacias,
    logroNormalizadoCent,
    promedioLiteralCent: null,
    critico,
  });
}
