import { describe, expect, it } from 'vitest';
import {
  claveCelda,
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
  type ConfiguracionInstrumentoRubrica,
  type ValorCelda,
} from '../../src/dominio';
import { calcularMapaCalor } from '../../src/motor/mapaCalor';

describe('T17 — Fachada calcularMapaCalor(), resumenAula y rendimiento < 100 ms (RF-5.7, RF-6.7, RF-7.2, RNF-2, CL-9)', () => {
  it('excluye SIN_EVALUAR, INCOMPLETO y RETIRADO del denominador y devuelve sinDatos=true cuando completos=0 (CL-9)', () => {
    const insId = desempaquetarO(crearInstrumentoId('ins-1'), '' as never);
    const escId = desempaquetarO(crearEscalaId('esc-1'), '' as never);
    const p1 = desempaquetarO(crearItemCriterioId('p1'), '' as never);
    const p2 = desempaquetarO(crearItemCriterioId('p2'), '' as never);
    const m1 = desempaquetarO(crearMatriculaId('m1'), '' as never);
    const m2 = desempaquetarO(crearMatriculaId('m2'), '' as never);
    const m3 = desempaquetarO(crearMatriculaId('m3'), '' as never);

    const config: ConfiguracionInstrumentoItems = {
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
      niveles: [
        { id: desempaquetarO(crearNivelLogroId('n1'), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 100 },
        { id: desempaquetarO(crearNivelLogroId('n2'), '' as never), escalaId: escId, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 100, limiteSuperiorCent: 200 },
      ],
    };

    // Aula en blanco (como hoja 6 (2) de Matemática 6.°): sinDatos = true, sin 100% Inicio (CL-5, CL-9)
    const resVacio = calcularMapaCalor({
      config,
      estudiantes: [
        { matriculaId: m1, retirado: false },
        { matriculaId: m2, retirado: false },
        { matriculaId: m3, retirado: true },
      ],
      celdas: new Map(),
    });

    expect(esOk(resVacio)).toBe(true);
    if (esOk(resVacio)) {
      expect(resVacio.valor.resumenAula.sinDatos).toBe(true);
      expect(resVacio.valor.resumenAula.sinEvaluar).toBe(2);
      expect(resVacio.valor.resumenAula.retirados).toBe(1);
      expect(resVacio.valor.resumenAula.distribucionNiveles.every((d) => d.porcentajeCent === null)).toBe(true);
    }
  });

  it('procesa 45 estudiantes × 60 preguntas (2700 celdas) en < 100 ms y es invariante al orden (RNF-2)', () => {
    const insId = desempaquetarO(crearInstrumentoId('ins-bench'), '' as never);
    const escId = desempaquetarO(crearEscalaId('esc-bench'), '' as never);

    const items = Array.from({ length: 60 }, (_, idx) => ({
      id: desempaquetarO(crearItemCriterioId(`p-${idx + 1}`), '' as never),
      agrupadorId: null,
      codigo: `P${idx + 1}`,
      descripcion: `Pregunta ${idx + 1}`,
      puntajeMaximoCent: 100,
      orden: idx + 1,
    }));

    const config: ConfiguracionInstrumentoItems = {
      instrumentoId: insId,
      tipoMotor: 'ITEMS',
      permiteParcial: true,
      pesoParcialCent: 50,
      umbralCriticoCent: 5000,
      agrupadores: [],
      valores: [
        { valor: 'CORRECTA', etiqueta: 'Adecuadas', simbolo: '√', aliasCaptura: 'C', color: '#00B050' },
        { valor: 'PARCIAL', etiqueta: 'Parciales', simbolo: '●', aliasCaptura: 'P', color: '#FACC15' },
        { valor: 'INCORRECTA', etiqueta: 'Inadecuadas', simbolo: 'x', aliasCaptura: 'X', color: '#FF0000' },
        { valor: 'OMITIDA', etiqueta: 'Omitidas', simbolo: '−', aliasCaptura: '-', color: '#9CA3AF' },
      ],
      items,
      niveles: [
        { id: desempaquetarO(crearNivelLogroId('nb1'), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 3000 },
        { id: desempaquetarO(crearNivelLogroId('nb2'), '' as never), escalaId: escId, orden: 2, nombre: 'Proceso', abreviatura: 'P', color: '#FACC15', limiteInferiorCent: 3000, limiteSuperiorCent: 4800 },
        { id: desempaquetarO(crearNivelLogroId('nb3'), '' as never), escalaId: escId, orden: 3, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 4800, limiteSuperiorCent: 6000 },
      ],
    };

    const estudiantes = Array.from({ length: 45 }, (_, e) => ({
      matriculaId: desempaquetarO(crearMatriculaId(`est-${e + 1}`), '' as never),
      retirado: false,
    }));

    const celdas = new Map<ClaveCelda, ValorCelda>();
    const secuencia = ['CORRECTA', 'PARCIAL', 'INCORRECTA', 'OMITIDA'] as const;
    for (let e = 0; e < estudiantes.length; e++) {
      for (let i = 0; i < items.length; i++) {
        celdas.set(claveCelda(estudiantes[e]!.matriculaId, items[i]!.id), {
          tipo: 'ITEM',
          valor: secuencia[(e + i) % 4]!,
        });
      }
    }

    const inicio = performance.now();
    const res1 = calcularMapaCalor({ config, estudiantes, celdas });
    const duracionMs = performance.now() - inicio;

    const res2 = calcularMapaCalor({ config, estudiantes: [...estudiantes].reverse(), celdas });

    expect(esOk(res1) && esOk(res2)).toBe(true);
    expect(duracionMs).toBeLessThan(100);
    if (esOk(res1) && esOk(res2)) {
      expect(res1.valor.resumenAula).toEqual(res2.valor.resumenAula);
      expect(res1.valor.porItem).toEqual(res2.valor.porItem);
    }
  });

  it('soporta Motor B completo en calcularMapaCalor y propaga errores de escala/celda e INCOMPLETO', () => {
    const insId = desempaquetarO(crearInstrumentoId('ins-rub'), '' as never);
    const escId = desempaquetarO(crearEscalaId('esc-rub'), '' as never);
    const c1 = desempaquetarO(crearItemCriterioId('c1'), '' as never);
    const c2 = desempaquetarO(crearItemCriterioId('c2'), '' as never);
    const vC = desempaquetarO(crearValorRubricaId('vc'), '' as never);
    const vA = desempaquetarO(crearValorRubricaId('va'), '' as never);
    const m1 = desempaquetarO(crearMatriculaId('m1'), '' as never);
    const m2 = desempaquetarO(crearMatriculaId('m2'), '' as never);

    const configRub: ConfiguracionInstrumentoRubrica = {
      instrumentoId: insId,
      tipoMotor: 'RUBRICA_CRITERIOS',
      umbralCriticoCent: 5000,
      agrupadores: [],
      criterios: [
        { id: c1, agrupadorId: null, codigo: 'C1', descripcion: 'C1', orden: 1 },
        { id: c2, agrupadorId: null, codigo: 'C2', descripcion: 'C2', orden: 2 },
      ],
      valores: [
        { id: vC, codigo: 'C', etiqueta: 'Inicio', pesoCent: 100, color: '#EF4444', orden: 1 },
        { id: vA, codigo: 'A', etiqueta: 'Logrado', pesoCent: 300, color: '#22C55E', orden: 2 },
      ],
      niveles: [
        { id: desempaquetarO(crearNivelLogroId('nr1'), '' as never), escalaId: escId, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 100, limiteSuperiorCent: 200 },
        { id: desempaquetarO(crearNivelLogroId('nr2'), '' as never), escalaId: escId, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 200, limiteSuperiorCent: 300 },
      ],
    };

    const resRub = calcularMapaCalor({
      config: configRub,
      estudiantes: [
        { matriculaId: m1, retirado: false },
        { matriculaId: m2, retirado: false },
      ],
      celdas: new Map<ClaveCelda, ValorCelda>([
        [claveCelda(m1, c1), { tipo: 'RUBRICA', valorRubricaId: vA }],
        [claveCelda(m1, c2), { tipo: 'RUBRICA', valorRubricaId: vA }],
        [claveCelda(m2, c1), { tipo: 'RUBRICA', valorRubricaId: vC }], // incompleto
      ]),
    });

    expect(esOk(resRub)).toBe(true);
    if (esOk(resRub)) {
      expect(resRub.valor.resumenAula.completos).toBe(1);
      expect(resRub.valor.resumenAula.incompletos).toBe(1);
      expect(resRub.valor.resumenAula.sinDatos).toBe(false);
    }

    const resEscalaInvalida = calcularMapaCalor({
      config: { ...configRub, niveles: [configRub.niveles[0]!] },
      estudiantes: [],
      celdas: new Map(),
    });
    expect(esErr(resEscalaInvalida) && resEscalaInvalida.error.codigo).toBe('ESCALA_INVALIDA');

    const resDeg = calcularMapaCalor({
      config: { ...configRub, valores: [configRub.valores[0]!] },
      estudiantes: [],
      celdas: new Map(),
    });
    expect(esErr(resDeg) && resDeg.error.codigo).toBe('ESCALA_LITERAL_DEGENERADA');
  });
});
