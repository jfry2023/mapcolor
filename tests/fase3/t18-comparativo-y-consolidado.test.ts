import { describe, expect, it } from 'vitest';
import {
  claveCelda,
  crearAreaId,
  crearAulaId,
  crearEscalaId,
  crearGradoId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearNivelId,
  crearNivelLogroId,
  crearPeriodoId,
  desempaquetarO,
  esErr,
  esOk,
  type ClaveCelda,
  type ConfiguracionInstrumentoItems,
  type ValorCelda,
} from '../../src/dominio';
import { compararGrupos, compararSecciones } from '../../src/motor/comparativo';
import { consolidarEvaluaciones } from '../../src/motor/consolidado';
import { calcularMapaCalor } from '../../src/motor/mapaCalor';

function crearConfigBase(idStr: string, nivelesCant: 2 | 3): ConfiguracionInstrumentoItems {
  const insId = desempaquetarO(crearInstrumentoId(idStr), '' as never);
  const escId = desempaquetarO(crearEscalaId(`esc-${idStr}`), '' as never);
  const p1 = desempaquetarO(crearItemCriterioId(`${idStr}-p1`), '' as never);
  const p2 = desempaquetarO(crearItemCriterioId(`${idStr}-p2`), '' as never);

  const niveles =
    nivelesCant === 2
      ? [
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n1`), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 100 },
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n2`), '' as never), escalaId: escId, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 100, limiteSuperiorCent: 200 },
        ]
      : [
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n1`), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 100 },
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n2`), '' as never), escalaId: escId, orden: 2, nombre: 'Proceso', abreviatura: 'P', color: '#FACC15', limiteInferiorCent: 100, limiteSuperiorCent: 150 },
          { id: desempaquetarO(crearNivelLogroId(`${idStr}-n3`), '' as never), escalaId: escId, orden: 3, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 150, limiteSuperiorCent: 200 },
        ];

  return {
    instrumentoId: insId,
    tipoMotor: 'ITEMS',
    permiteParcial: false,
    pesoParcialCent: 0,
    umbralCriticoCent: 5000,
    agrupadores: [],
    valores: [
      { valor: 'CORRECTA', etiqueta: 'Adecuadas', simbolo: '√', aliasCaptura: 'C', color: '#00B050' },
      { valor: 'INCORRECTA', etiqueta: 'Inadecuadas', simbolo: 'x', aliasCaptura: 'X', color: '#FF0000' },
      { valor: 'OMITIDA', etiqueta: 'Omitidas', simbolo: '−', aliasCaptura: '-', color: '#9CA3AF' },
    ],
    items: [
      { id: p1, agrupadorId: null, codigo: 'P1', descripcion: 'P1', puntajeMaximoCent: 100, orden: 1 },
      { id: p2, agrupadorId: null, codigo: 'P2', descripcion: 'P2', puntajeMaximoCent: 100, orden: 2 },
    ],
    niveles,
  };
}

describe('T18 — Comparativo entre secciones/grados y consolidados ADMIN (RF-11.3, RF-11.4, RF-11.7, CL-34)', () => {
  it('compararSecciones calcula Total Grado agrupado (pooled) y brecha por ítem entre 1.° A y 1.° B (RF-11.3)', () => {
    const config = crearConfigBase('mat1', 2);
    const p1 = config.items[0]!.id;
    const p2 = config.items[1]!.id;

    // 1.° A: 3 estudiantes, todos en Inicio (0 correctas)
    const estA = [1, 2, 3].map((n) => ({
      matriculaId: desempaquetarO(crearMatriculaId(`a-${n}`), '' as never),
      retirado: false,
    }));
    const celdasA = new Map<ClaveCelda, ValorCelda>();
    for (const e of estA) {
      celdasA.set(claveCelda(e.matriculaId, p1), { tipo: 'ITEM', valor: 'INCORRECTA' });
      celdasA.set(claveCelda(e.matriculaId, p2), { tipo: 'ITEM', valor: 'INCORRECTA' });
    }

    // 1.° B: 1 estudiante en Logrado (2 correctas)
    const estB = [{ matriculaId: desempaquetarO(crearMatriculaId('b-1'), '' as never), retirado: false }];
    const celdasB = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(estB[0]!.matriculaId, p1), { tipo: 'ITEM', valor: 'CORRECTA' }],
      [claveCelda(estB[0]!.matriculaId, p2), { tipo: 'ITEM', valor: 'CORRECTA' }],
    ]);

    const comp = compararSecciones(config, [
      { aulaId: desempaquetarO(crearAulaId('1a'), '' as never), etiqueta: '1.° A', estudiantes: estA, celdas: celdasA },
      { aulaId: desempaquetarO(crearAulaId('1b'), '' as never), etiqueta: '1.° B', estudiantes: estB, celdas: celdasB },
    ]);

    expect(esOk(comp)).toBe(true);
    if (!esOk(comp)) return;

    // Total grado pooled: 3 Inicio / 4 = 75.00 % (NO promedio de 100% y 0% = 50%!)
    const filaInicio = comp.valor.tablaNiveles.find((f) => f.abreviatura === 'I');
    expect(filaInicio?.totalGrado.cantidad).toBe(3);
    expect(filaInicio?.totalGrado.porcentajeCent).toBe(7500);
    expect(comp.valor.tablaItems).toHaveLength(2);
    expect(comp.valor.tablaItems[0]?.totalGradoLogroCent).toBe(2500); // 1/4 = 25%
  });

  it('compararGrupos separa distribuciones cuando las escalas son incompatibles (RF-11.7, CL-34) y consolidarEvaluaciones filtra correctamente (RF-11.4)', () => {
    const cfg2 = crearConfigBase('g1', 2);
    const cfg3 = crearConfigBase('g6', 3);

    const m1 = desempaquetarO(crearMatriculaId('g1-m1'), '' as never);
    const m6 = desempaquetarO(crearMatriculaId('g6-m1'), '' as never);

    const r1 = calcularMapaCalor({
      config: cfg2,
      estudiantes: [{ matriculaId: m1, retirado: false }],
      celdas: new Map<ClaveCelda, ValorCelda>([
        [claveCelda(m1, cfg2.items[0]!.id), { tipo: 'ITEM', valor: 'CORRECTA' }],
        [claveCelda(m1, cfg2.items[1]!.id), { tipo: 'ITEM', valor: 'INCORRECTA' }],
      ]),
    });
    const r6 = calcularMapaCalor({
      config: cfg3,
      estudiantes: [{ matriculaId: m6, retirado: false }],
      celdas: new Map<ClaveCelda, ValorCelda>([
        [claveCelda(m6, cfg3.items[0]!.id), { tipo: 'ITEM', valor: 'CORRECTA' }],
        [claveCelda(m6, cfg3.items[1]!.id), { tipo: 'ITEM', valor: 'CORRECTA' }],
      ]),
    });

    expect(esOk(r1) && esOk(r6)).toBe(true);
    if (!esOk(r1) || !esOk(r6)) return;

    const compGrupos = compararGrupos([
      { etiqueta: '1.° Primaria', niveles: cfg2.niveles, resultado: r1.valor },
      { etiqueta: '6.° Primaria', niveles: cfg3.niveles, resultado: r6.valor },
    ]);

    expect(compGrupos.escalasCompatibles).toBe(false);
    expect(compGrupos.grupos[0]?.logroNormalizadoPromedioCent).toBe(5000);
    expect(compGrupos.grupos[1]?.logroNormalizadoPromedioCent).toBe(10000);

    const per2026 = desempaquetarO(crearPeriodoId('2026'), '' as never);
    const nivPrim = desempaquetarO(crearNivelId('prim'), '' as never);
    const areaMat = desempaquetarO(crearAreaId('mat'), '' as never);
    const gra1 = desempaquetarO(crearGradoId('1'), '' as never);
    const gra6 = desempaquetarO(crearGradoId('6'), '' as never);

    const cons = consolidarEvaluaciones(
      { periodoId: per2026, gradoId: gra1 },
      [
        {
          periodoId: per2026,
          nivelId: nivPrim,
          areaId: areaMat,
          gradoId: gra1,
          instrumentoId: cfg2.instrumentoId,
          aulaId: desempaquetarO(crearAulaId('a1'), '' as never),
          etiquetaAula: '1.° A',
          resultado: r1.valor,
        },
        {
          periodoId: per2026,
          nivelId: nivPrim,
          areaId: areaMat,
          gradoId: gra6,
          instrumentoId: cfg3.instrumentoId,
          aulaId: desempaquetarO(crearAulaId('a6'), '' as never),
          etiquetaAula: '6.° A',
          resultado: r6.valor,
        },
      ],
    );

    expect(cons).toHaveLength(1);
    expect(cons[0]?.etiquetaAula).toBe('1.° A');

    // Filtros adicionales en consolidarEvaluaciones y edge cases de compararGrupos/compararSecciones
    const aula1 = desempaquetarO(crearAulaId('a1'), '' as never);
    const areaOtra = desempaquetarO(crearAreaId('com'), '' as never);
    const nivSec = desempaquetarO(crearNivelId('sec'), '' as never);
    const registro = {
      periodoId: per2026,
      nivelId: nivPrim,
      areaId: areaMat,
      gradoId: gra1,
      instrumentoId: cfg2.instrumentoId,
      aulaId: aula1,
      etiquetaAula: '1.° A',
      resultado: r1.valor,
    };
    expect(consolidarEvaluaciones({ nivelId: nivSec }, [registro])).toHaveLength(0);
    expect(consolidarEvaluaciones({ areaId: areaOtra }, [registro])).toHaveLength(0);
    expect(consolidarEvaluaciones({ instrumentoId: cfg3.instrumentoId }, [registro])).toHaveLength(0);
    expect(consolidarEvaluaciones({ aulaId: desempaquetarO(crearAulaId('otra'), '' as never) }, [registro])).toHaveLength(0);

    expect(compararGrupos([]).escalasCompatibles).toBe(true);
    const rErr = compararSecciones({ ...cfg2, niveles: [cfg2.niveles[0]!] }, [
      { aulaId: aula1, etiqueta: '1.° A', estudiantes: [], celdas: new Map() },
    ]);
    expect(esErr(rErr)).toBe(true);
  });
});
