import {
  ok,
  type AgrupadorId,
  type AulaId,
  type ClaveCelda,
  type ConfiguracionInstrumento,
  type ItemCriterioId,
  type NivelLogro,
  type NivelLogroId,
  type Result,
  type ResultadoMapaCalor,
  type ResumenSeccionComparada,
  type ValorCelda,
} from '../dominio';
import { divRedondeada } from './decimal';
import { sonEscalasCompatibles } from './escalas/compatibilidad';
import { calcularMapaCalor, type ErrorMotorMapaCalor } from './mapaCalor';
import type { EstudianteCalculo } from './motorItems';

export interface EntradaSeccionComparar {
  readonly aulaId: AulaId;
  readonly etiqueta: string;
  readonly estudiantes: ReadonlyArray<EstudianteCalculo>;
  readonly celdas: ReadonlyMap<ClaveCelda, ValorCelda>;
}

export interface CeldaNivelSeccion {
  readonly aulaId: AulaId;
  readonly etiqueta: string;
  readonly cantidad: number;
  readonly porcentajeCent: number | null;
}

export interface FilaComparativaNivel {
  readonly nivelId: NivelLogroId;
  readonly nombre: string;
  readonly abreviatura: string;
  readonly color: string;
  readonly porSeccion: ReadonlyArray<CeldaNivelSeccion>;
  readonly totalGrado: {
    readonly cantidad: number;
    readonly porcentajeCent: number | null;
  };
}

export interface CeldaItemSeccion {
  readonly aulaId: AulaId;
  readonly etiqueta: string;
  readonly logroNormalizadoCent: number | null;
  readonly critico: boolean;
}

export interface FilaComparativaItem {
  readonly itemCriterioId: ItemCriterioId;
  readonly codigo: string;
  readonly agrupadorId: AgrupadorId | null;
  readonly porSeccion: ReadonlyArray<CeldaItemSeccion>;
  readonly totalGradoLogroCent: number | null;
  readonly brechaCent: number | null;
}

export interface ResultadoComparativoSecciones {
  readonly secciones: ReadonlyArray<ResumenSeccionComparada>;
  readonly totalGrado: ResultadoMapaCalor;
  readonly tablaNiveles: ReadonlyArray<FilaComparativaNivel>;
  readonly tablaItems: ReadonlyArray<FilaComparativaItem>;
}

/**
 * Compara secciones que comparten el mismo instrumento (ej. 1.° A vs. 1.° B)
 * y calcula Total Grado agrupado (pooled) sobre todos los estudiantes, nunca promediando porcentajes (RF-11.3).
 */
export function compararSecciones(
  config: ConfiguracionInstrumento,
  secciones: ReadonlyArray<EntradaSeccionComparar>,
): Result<ResultadoComparativoSecciones, ErrorMotorMapaCalor> {
  const seccionesComparadas: ResumenSeccionComparada[] = [];
  const estudiantesAgrupados: EstudianteCalculo[] = [];
  const celdasAgrupadas = new Map<ClaveCelda, ValorCelda>();

  for (const seccion of secciones) {
    const res = calcularMapaCalor({
      config,
      estudiantes: seccion.estudiantes,
      celdas: seccion.celdas,
    });
    if (!res.ok) {
      return res;
    }
    seccionesComparadas.push({
      aulaId: seccion.aulaId,
      etiqueta: seccion.etiqueta,
      resultado: res.valor,
    });
    for (const est of seccion.estudiantes) {
      estudiantesAgrupados.push(est);
    }
    for (const [clave, valor] of seccion.celdas) {
      celdasAgrupadas.set(clave, valor);
    }
  }

  const totalGradoRes = calcularMapaCalor({
    config,
    estudiantes: estudiantesAgrupados,
    celdas: celdasAgrupadas,
  });
  if (!totalGradoRes.ok) {
    return totalGradoRes;
  }

  const totalGrado = totalGradoRes.valor;

  const tablaNiveles: FilaComparativaNivel[] = totalGrado.resumenAula.distribucionNiveles.map(
    (nivelTotal) => ({
      nivelId: nivelTotal.nivelId,
      nombre: nivelTotal.nombre,
      abreviatura: nivelTotal.abreviatura,
      color: nivelTotal.color,
      porSeccion: seccionesComparadas.map((sec) => {
        const dist = sec.resultado.resumenAula.distribucionNiveles.find(
          (d) => d.nivelId === nivelTotal.nivelId,
        );
        return {
          aulaId: sec.aulaId,
          etiqueta: sec.etiqueta,
          cantidad: dist?.cantidad ?? 0,
          porcentajeCent: dist?.porcentajeCent ?? null,
        };
      }),
      totalGrado: {
        cantidad: nivelTotal.cantidad,
        porcentajeCent: nivelTotal.porcentajeCent,
      },
    }),
  );

  const tablaItems: FilaComparativaItem[] = totalGrado.porItem.map((itemTotal) => {
    const porSeccion: CeldaItemSeccion[] = seccionesComparadas.map((sec) => {
      const est = sec.resultado.porItem.find((i) => i.itemCriterioId === itemTotal.itemCriterioId);
      return {
        aulaId: sec.aulaId,
        etiqueta: sec.etiqueta,
        logroNormalizadoCent: est?.logroNormalizadoCent ?? null,
        critico: est?.critico ?? false,
      };
    });

    const valoresValidos = porSeccion
      .map((s) => s.logroNormalizadoCent)
      .filter((v): v is number => v !== null);

    const brechaCent =
      valoresValidos.length >= 2
        ? Math.max(...valoresValidos) - Math.min(...valoresValidos)
        : null;

    return {
      itemCriterioId: itemTotal.itemCriterioId,
      codigo: itemTotal.codigo,
      agrupadorId: itemTotal.agrupadorId,
      porSeccion,
      totalGradoLogroCent: itemTotal.logroNormalizadoCent,
      brechaCent,
    };
  });

  return ok({
    secciones: seccionesComparadas,
    totalGrado,
    tablaNiveles,
    tablaItems,
  });
}

export interface EntradaGrupoComparar {
  readonly etiqueta: string;
  readonly niveles: ReadonlyArray<NivelLogro>;
  readonly resultado: ResultadoMapaCalor;
}

export interface ResumenGrupoComparado {
  readonly etiqueta: string;
  readonly completos: number;
  readonly sinDatos: boolean;
  readonly logroNormalizadoPromedioCent: number | null;
  readonly distribucionNiveles: ResultadoMapaCalor['resumenAula']['distribucionNiveles'];
}

export interface ResultadoComparativoGrupos {
  readonly escalasCompatibles: boolean;
  readonly grupos: ReadonlyArray<ResumenGrupoComparado>;
}

/**
 * Compara grupos con instrumentos potencialmente distintos (ej. 1.° vs 6.° Primaria).
 * Detecta compatibilidad de escalas y siempre expone el logro normalizado promedio (RF-11.7, CL-34).
 */
export function compararGrupos(
  grupos: ReadonlyArray<EntradaGrupoComparar>,
): ResultadoComparativoGrupos {
  const primero = grupos[0];
  const escalasCompatibles =
    primero === undefined
      ? true
      : grupos.slice(1).every((g) => sonEscalasCompatibles(primero.niveles, g.niveles));

  const resumenes: ResumenGrupoComparado[] = grupos.map((grupo) => {
    let sumaLogro = 0;
    let completos = 0;

    for (const est of grupo.resultado.porEstudiante) {
      if (est.estado !== 'COMPLETO') {
        continue;
      }
      const logro = est.tipoMotor === 'ITEMS' ? est.porcentajeCent : est.logroNormalizadoCent;
      if (logro !== null) {
        sumaLogro += logro;
        completos += 1;
      }
    }

    return {
      etiqueta: grupo.etiqueta,
      completos,
      sinDatos: completos === 0,
      logroNormalizadoPromedioCent: completos === 0 ? null : divRedondeada(sumaLogro, completos),
      distribucionNiveles: grupo.resultado.resumenAula.distribucionNiveles,
    };
  });

  return {
    escalasCompatibles,
    grupos: resumenes,
  };
}
