import { describe, expect, it } from 'vitest';
import {
  claveCelda,
  crearAgrupadorId,
  crearEscalaId,
  crearInstrumentoId,
  crearItemCriterioId,
  crearMatriculaId,
  crearNivelLogroId,
  crearValorRubricaId,
  desempaquetarO,
  esErr,
  esOk,
  type ClaveCelda,
  type ConfiguracionInstrumentoItems,
  type ValorCelda,
} from '../../src/dominio';
import {
  calcularEstudianteItems,
  calcularItemPreguntas,
  dominioMotorItems,
} from '../../src/motor/motorItems';

const id = {
  ins: desempaquetarO(crearInstrumentoId('ins-mat'), '' as never),
  esc: desempaquetarO(crearEscalaId('esc-mat'), '' as never),
  agr1: desempaquetarO(crearAgrupadorId('agr-cant'), '' as never),
  p1: desempaquetarO(crearItemCriterioId('p1'), '' as never),
  p2: desempaquetarO(crearItemCriterioId('p2'), '' as never),
  p3: desempaquetarO(crearItemCriterioId('p3'), '' as never),
  p4: desempaquetarO(crearItemCriterioId('p4'), '' as never),
  m1: desempaquetarO(crearMatriculaId('m1'), '' as never),
  m2: desempaquetarO(crearMatriculaId('m2'), '' as never),
  m3: desempaquetarO(crearMatriculaId('m3'), '' as never),
  mRet: desempaquetarO(crearMatriculaId('mRet'), '' as never),
  nl1: desempaquetarO(crearNivelLogroId('nl1'), '' as never),
  nl2: desempaquetarO(crearNivelLogroId('nl2'), '' as never),
  nl3: desempaquetarO(crearNivelLogroId('nl3'), '' as never),
};

function crearConfigItems(
  permiteParcial: boolean,
  pesoParcialCent: number,
): ConfiguracionInstrumentoItems {
  return {
    instrumentoId: id.ins,
    tipoMotor: 'ITEMS',
    permiteParcial,
    pesoParcialCent,
    umbralCriticoCent: 5000, // 50.00 %
    agrupadores: [{ id: id.agr1, tipo: 'Competencia', nombre: 'Cantidad', orden: 1 }],
    valores: [
      { valor: 'CORRECTA', etiqueta: 'Adecuadas', simbolo: '√', aliasCaptura: 'C', color: '#00B050' },
      { valor: 'PARCIAL', etiqueta: 'Parciales', simbolo: '●', aliasCaptura: 'P', color: '#FACC15' },
      { valor: 'INCORRECTA', etiqueta: 'Inadecuadas', simbolo: 'x', aliasCaptura: 'X', color: '#FF0000' },
      { valor: 'OMITIDA', etiqueta: 'Omitidas', simbolo: '−', aliasCaptura: '-', color: '#9CA3AF' },
    ],
    items: [
      { id: id.p1, agrupadorId: id.agr1, codigo: 'P1', descripcion: 'Preg 1', puntajeMaximoCent: 100, orden: 1 },
      { id: id.p2, agrupadorId: id.agr1, codigo: 'P2', descripcion: 'Preg 2', puntajeMaximoCent: 100, orden: 2 },
      { id: id.p3, agrupadorId: null, codigo: 'P3', descripcion: 'Preg 3 sin agrupador', puntajeMaximoCent: 100, orden: 3 },
      { id: id.p4, agrupadorId: null, codigo: 'P4', descripcion: 'Preg 4 sin agrupador', puntajeMaximoCent: 100, orden: 4 },
    ],
    niveles: [
      { id: id.nl1, escalaId: id.esc, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 200 },
      { id: id.nl2, escalaId: id.esc, orden: 2, nombre: 'Proceso', abreviatura: 'P', color: '#FACC15', limiteInferiorCent: 200, limiteSuperiorCent: 300 },
      { id: id.nl3, escalaId: id.esc, orden: 3, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 300, limiteSuperiorCent: 400 },
    ],
  };
}

describe('T15 — Motor A por Ítems/Preguntas (RF-3.3, RF-5, CL-5..CL-8, CL-10, CL-22, CL-26)', () => {
  it('calcula conteos por valor, puntaje ponderado con peso_parcial=0.50 y agrupadores incluyendo Sin agrupador (CL-7, CL-26)', () => {
    const config = crearConfigItems(true, 50);
    expect(dominioMotorItems(config)).toEqual({ minCent: 0, maxCent: 400 });

    const celdas = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(id.m1, id.p1), { tipo: 'ITEM', valor: 'CORRECTA' }],   // 1.00
      [claveCelda(id.m1, id.p2), { tipo: 'ITEM', valor: 'PARCIAL' }],    // 0.50
      [claveCelda(id.m1, id.p3), { tipo: 'ITEM', valor: 'CORRECTA' }],   // 1.00
      [claveCelda(id.m1, id.p4), { tipo: 'ITEM', valor: 'OMITIDA' }],    // 0.00 (registrada, CL-7)
    ]);

    const res = calcularEstudianteItems({ matriculaId: id.m1, retirado: false }, celdas, config);
    expect(esOk(res)).toBe(true);
    if (!esOk(res)) return;

    expect(res.valor.estado).toBe('COMPLETO');
    expect(res.valor.conteosPorValor).toEqual({
      CORRECTA: 2,
      PARCIAL: 1,
      INCORRECTA: 0,
      OMITIDA: 1,
    });
    expect(res.valor.puntajeCent).toBe(250); // 2.50
    expect(res.valor.porcentajeCent).toBe(6250); // 62.50 %
    expect(res.valor.nivel?.nombre).toBe('Proceso'); // (2.00, 3.00]
    expect(res.valor.porAgrupador).toHaveLength(2); // agr1 + null (Sin agrupador)
    expect(res.valor.porAgrupador[0]?.valorCent).toBe(150);
    expect(res.valor.porAgrupador[1]?.agrupadorId).toBeNull();
  });

  it('con peso_parcial = 0 cuenta PARCIAL separado de INCORRECTA; con permite_parcial = false rechaza PARCIAL (CL-8)', () => {
    const configPesoCero = crearConfigItems(true, 0);
    const celdas = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(id.m1, id.p1), { tipo: 'ITEM', valor: 'PARCIAL' }],
      [claveCelda(id.m1, id.p2), { tipo: 'ITEM', valor: 'INCORRECTA' }],
      [claveCelda(id.m1, id.p3), { tipo: 'ITEM', valor: 'CORRECTA' }],
      [claveCelda(id.m1, id.p4), { tipo: 'ITEM', valor: 'CORRECTA' }],
    ]);

    const r0 = calcularEstudianteItems({ matriculaId: id.m1, retirado: false }, celdas, configPesoCero);
    expect(esOk(r0) && r0.valor.puntajeCent).toBe(200);
    expect(esOk(r0) && r0.valor.conteosPorValor.PARCIAL).toBe(1);
    expect(esOk(r0) && r0.valor.conteosPorValor.INCORRECTA).toBe(1);

    const configSinParcial = crearConfigItems(false, 0);
    const rRechazo = calcularEstudianteItems(
      { matriculaId: id.m1, retirado: false },
      celdas,
      configSinParcial,
    );
    expect(esErr(rRechazo) && rRechazo.error.codigo).toBe('VALOR_PARCIAL_DESHABILITADO');
  });

  it('maneja SIN_EVALUAR (CL-5), INCOMPLETO (CL-6), RETIRADO (RF-2.5), ítem vacío (CL-10) y umbral crítico estricto < (CL-22)', () => {
    const config = crearConfigItems(true, 50);
    const celdas = new Map<ClaveCelda, ValorCelda>([
      // m1 incompleto: responde solo p1=CORRECTA, p2=INCORRECTA
      [claveCelda(id.m1, id.p1), { tipo: 'ITEM', valor: 'CORRECTA' }],
      [claveCelda(id.m1, id.p2), { tipo: 'ITEM', valor: 'INCORRECTA' }],
      // m2 incompleto: p1=INCORRECTA -> p1 tiene 1 correcta + 1 incorrecta = 50.00% exacto (NO crítico, CL-22)
      [claveCelda(id.m2, id.p1), { tipo: 'ITEM', valor: 'INCORRECTA' }],
      // mRet retirado con CORRECTA en p2 (no debe contar en p2!)
      [claveCelda(id.mRet, id.p2), { tipo: 'ITEM', valor: 'CORRECTA' }],
    ]);

    const rSin = calcularEstudianteItems({ matriculaId: id.m3, retirado: false }, celdas, config);
    expect(esOk(rSin) && rSin.valor.estado).toBe('SIN_EVALUAR');
    expect(esOk(rSin) && rSin.valor.nivel).toBeNull();

    const rInc = calcularEstudianteItems({ matriculaId: id.m1, retirado: false }, celdas, config);
    expect(esOk(rInc) && rInc.valor.estado).toBe('INCOMPLETO');
    expect(esOk(rInc) && rInc.valor.nivel).toBeNull();
    expect(esOk(rInc) && rInc.valor.registradas).toBe(2);

    const rRet = calcularEstudianteItems({ matriculaId: id.mRet, retirado: true }, celdas, config);
    expect(esOk(rRet) && rRet.valor.estado).toBe('RETIRADO');

    const estudiantes = [
      { matriculaId: id.m1, retirado: false },
      { matriculaId: id.m2, retirado: false },
      { matriculaId: id.m3, retirado: false },
      { matriculaId: id.mRet, retirado: true },
    ];

    const estP1 = calcularItemPreguntas(config.items[0]!, estudiantes, celdas, config);
    expect(esOk(estP1)).toBe(true);
    if (esOk(estP1)) {
      expect(estP1.valor.registradas).toBe(2);
      expect(estP1.valor.logroNormalizadoCent).toBe(5000); // 50.00 % exacto
      expect(estP1.valor.critico).toBe(false); // estricto < 50% (CL-22)
    }

    const estP2 = calcularItemPreguntas(config.items[1]!, estudiantes, celdas, config);
    expect(esOk(estP2) && estP2.valor.registradas).toBe(1); // mRet excluido
    expect(esOk(estP2) && estP2.valor.logroNormalizadoCent).toBe(0);
    expect(esOk(estP2) && estP2.valor.critico).toBe(true);

    const estP4 = calcularItemPreguntas(config.items[3]!, estudiantes, celdas, config);
    expect(esOk(estP4) && estP4.valor.registradas).toBe(0);
    expect(esOk(estP4) && estP4.valor.logroNormalizadoCent).toBeNull(); // CL-10
    expect(esOk(estP4) && estP4.valor.critico).toBe(false);
  });

  it('valida peso_parcial fuera de rango, celdas incompatibles y PARCIAL deshabilitado en ítems', () => {
    const configPesoInvalido = crearConfigItems(true, 100);
    const rEstPeso = calcularEstudianteItems(
      { matriculaId: id.m1, retirado: false },
      new Map(),
      configPesoInvalido,
    );
    expect(esErr(rEstPeso) && rEstPeso.error.codigo).toBe('PESO_PARCIAL_INVALIDO');

    const rItemPeso = calcularItemPreguntas(
      configPesoInvalido.items[0]!,
      [{ matriculaId: id.m1, retirado: false }],
      new Map(),
      configPesoInvalido,
    );
    expect(esErr(rItemPeso) && rItemPeso.error.codigo).toBe('PESO_PARCIAL_INVALIDO');

    const configValida = crearConfigItems(false, 0);
    const vRub = desempaquetarO(crearValorRubricaId('v-rub'), '' as never);
    const celdasIncompat = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(id.m1, id.p1), { tipo: 'RUBRICA', valorRubricaId: vRub }],
    ]);
    const rIncompEst = calcularEstudianteItems(
      { matriculaId: id.m1, retirado: false },
      celdasIncompat,
      configValida,
    );
    expect(esErr(rIncompEst) && rIncompEst.error.codigo).toBe('VALOR_CELDA_INCOMPATIBLE');

    const rIncompItem = calcularItemPreguntas(
      configValida.items[0]!,
      [{ matriculaId: id.m1, retirado: false }],
      celdasIncompat,
      configValida,
    );
    expect(esErr(rIncompItem) && rIncompItem.error.codigo).toBe('VALOR_CELDA_INCOMPATIBLE');

    const celdasParcial = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(id.m1, id.p1), { tipo: 'ITEM', valor: 'PARCIAL' }],
    ]);
    const rParcialItem = calcularItemPreguntas(
      configValida.items[0]!,
      [{ matriculaId: id.m1, retirado: false }],
      celdasParcial,
      configValida,
    );
    expect(esErr(rParcialItem) && rParcialItem.error.codigo).toBe('VALOR_PARCIAL_DESHABILITADO');
  });
});
