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
  type ConfiguracionInstrumentoRubrica,
  type ValorCelda,
} from '../../src/dominio';
import {
  calcularCriterioRubrica,
  calcularEstudianteRubrica,
  dominioMotorRubrica,
  promedioEquivalenteUmbralCent,
} from '../../src/motor/motorRubrica';

const id = {
  ins: desempaquetarO(crearInstrumentoId('ins-esc6'), '' as never),
  esc: desempaquetarO(crearEscalaId('esc-esc6'), '' as never),
  cap1: desempaquetarO(crearAgrupadorId('cap-1'), '' as never),
  cap2: desempaquetarO(crearAgrupadorId('cap-2'), '' as never),
  cap3: desempaquetarO(crearAgrupadorId('cap-3'), '' as never),
  c1: desempaquetarO(crearItemCriterioId('c1'), '' as never),
  c2: desempaquetarO(crearItemCriterioId('c2'), '' as never),
  c3: desempaquetarO(crearItemCriterioId('c3'), '' as never),
  c4: desempaquetarO(crearItemCriterioId('c4'), '' as never),
  c5: desempaquetarO(crearItemCriterioId('c5'), '' as never),
  c6: desempaquetarO(crearItemCriterioId('c6'), '' as never),
  vC: desempaquetarO(crearValorRubricaId('v-c'), '' as never),
  vB: desempaquetarO(crearValorRubricaId('v-b'), '' as never),
  vA: desempaquetarO(crearValorRubricaId('v-a'), '' as never),
  vAD: desempaquetarO(crearValorRubricaId('v-ad'), '' as never),
  mCristian: desempaquetarO(crearMatriculaId('m-cris'), '' as never),
  mWilhelm: desempaquetarO(crearMatriculaId('m-wil'), '' as never),
  mIncomp: desempaquetarO(crearMatriculaId('m-inc'), '' as never),
  nl1: desempaquetarO(crearNivelLogroId('nl-1'), '' as never),
  nl2: desempaquetarO(crearNivelLogroId('nl-2'), '' as never),
  nl3: desempaquetarO(crearNivelLogroId('nl-3'), '' as never),
};

const configEscritura6: ConfiguracionInstrumentoRubrica = {
  instrumentoId: id.ins,
  tipoMotor: 'RUBRICA_CRITERIOS',
  umbralCriticoCent: 5000, // 50 % -> equivale a 2.00 en escala 1..3
  agrupadores: [
    { id: id.cap1, tipo: 'Capacidad', nombre: 'Adecúa el texto', orden: 1 },
    { id: id.cap2, tipo: 'Capacidad', nombre: 'Organiza ideas', orden: 2 },
    { id: id.cap3, tipo: 'Capacidad', nombre: 'Convenciones', orden: 3 },
  ],
  criterios: [
    { id: id.c1, agrupadorId: id.cap1, codigo: 'C1', descripcion: 'Adecuación', orden: 1 },
    { id: id.c2, agrupadorId: id.cap1, codigo: 'C2', descripcion: 'Registro', orden: 2 },
    { id: id.c3, agrupadorId: id.cap2, codigo: 'C3', descripcion: 'Coherencia', orden: 3 },
    { id: id.c4, agrupadorId: id.cap2, codigo: 'C4', descripcion: 'Cohesión', orden: 4 },
    { id: id.c5, agrupadorId: id.cap3, codigo: 'C5', descripcion: 'Puntuación', orden: 5 },
    { id: id.c6, agrupadorId: id.cap3, codigo: 'C6', descripcion: 'Ortografía', orden: 6 },
  ],
  valores: [
    { id: id.vC, codigo: 'C', etiqueta: 'Inadecuadas', pesoCent: 100, color: '#FF0000', orden: 1 },
    { id: id.vB, codigo: 'B', etiqueta: 'Parciales', pesoCent: 200, color: '#FFFF00', orden: 2 },
    { id: id.vA, codigo: 'A', etiqueta: 'Adecuadas', pesoCent: 300, color: '#00B050', orden: 3 },
  ],
  niveles: [
    { id: id.nl1, escalaId: id.esc, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 100, limiteSuperiorCent: 150 },
    { id: id.nl2, escalaId: id.esc, orden: 2, nombre: 'Proceso', abreviatura: 'P', color: '#FACC15', limiteInferiorCent: 150, limiteSuperiorCent: 250 },
    { id: id.nl3, escalaId: id.esc, orden: 3, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 250, limiteSuperiorCent: 300 },
  ],
};

describe('T16 — Motor B por Rúbrica/Criterios (RF-6, CL-5, CL-6, CL-10, CL-19, CL-22, CL-23, CL-30)', () => {
  it('replica con exactitud Escritura 6.° MINEDU: 2.50 -> Proceso y 2.67 (16/6) -> Logrado (RF-6.1..6.3, CL-3, CL-30)', () => {
    const dom = dominioMotorRubrica(configEscritura6);
    expect(esOk(dom) && dom.valor).toEqual({ minCent: 100, maxCent: 300 });
    expect(promedioEquivalenteUmbralCent(configEscritura6)).toBe(200); // 50% en 1..3 = 2.00

    const celdas = new Map<ClaveCelda, ValorCelda>([
      // Cristian: B, B, A, A, A, B -> suma 15 -> promedio 2.50 -> Proceso
      [claveCelda(id.mCristian, id.c1), { tipo: 'RUBRICA', valorRubricaId: id.vB }],
      [claveCelda(id.mCristian, id.c2), { tipo: 'RUBRICA', valorRubricaId: id.vB }],
      [claveCelda(id.mCristian, id.c3), { tipo: 'RUBRICA', valorRubricaId: id.vA }],
      [claveCelda(id.mCristian, id.c4), { tipo: 'RUBRICA', valorRubricaId: id.vA }],
      [claveCelda(id.mCristian, id.c5), { tipo: 'RUBRICA', valorRubricaId: id.vA }],
      [claveCelda(id.mCristian, id.c6), { tipo: 'RUBRICA', valorRubricaId: id.vB }],
      // Wilhelm: A, B, A, A, A, B -> suma 16 -> promedio 2.67 -> Logrado
      [claveCelda(id.mWilhelm, id.c1), { tipo: 'RUBRICA', valorRubricaId: id.vA }],
      [claveCelda(id.mWilhelm, id.c2), { tipo: 'RUBRICA', valorRubricaId: id.vB }],
      [claveCelda(id.mWilhelm, id.c3), { tipo: 'RUBRICA', valorRubricaId: id.vA }],
      [claveCelda(id.mWilhelm, id.c4), { tipo: 'RUBRICA', valorRubricaId: id.vA }],
      [claveCelda(id.mWilhelm, id.c5), { tipo: 'RUBRICA', valorRubricaId: id.vA }],
      [claveCelda(id.mWilhelm, id.c6), { tipo: 'RUBRICA', valorRubricaId: id.vB }],
    ]);

    const rCris = calcularEstudianteRubrica({ matriculaId: id.mCristian, retirado: false }, celdas, configEscritura6);
    expect(esOk(rCris)).toBe(true);
    if (esOk(rCris)) {
      expect(rCris.valor.promedioCent).toBe(250);
      expect(rCris.valor.nivel?.nombre).toBe('Proceso');
      expect(rCris.valor.conteosPorLetra[id.vA]).toBe(3);
      expect(rCris.valor.conteosPorLetra[id.vB]).toBe(3);
      expect(rCris.valor.porAgrupador).toHaveLength(3);
    }

    const rWil = calcularEstudianteRubrica({ matriculaId: id.mWilhelm, retirado: false }, celdas, configEscritura6);
    expect(esOk(rWil) && rWil.valor.promedioCent).toBe(267);
    expect(esOk(rWil) && rWil.valor.nivel?.nombre).toBe('Logrado');

    // Estadística de criterio C2 (ambos B=2.00 -> logro normalizado 50.00% exacto -> NO crítico, CL-22)
    const estC2 = calcularCriterioRubrica(
      configEscritura6.criterios[1]!,
      [
        { matriculaId: id.mCristian, retirado: false },
        { matriculaId: id.mWilhelm, retirado: false },
      ],
      celdas,
      configEscritura6,
    );
    expect(esOk(estC2) && estC2.valor.promedioLiteralCent).toBe(200);
    expect(esOk(estC2) && estC2.valor.logroNormalizadoCent).toBe(5000);
    expect(esOk(estC2) && estC2.valor.critico).toBe(false);
  });

  it('soporta pesos no consecutivos (0, 2, 3, 5) (CL-19) y rechaza escala literal degenerada (CL-23)', () => {
    const configNoConsec: ConfiguracionInstrumentoRubrica = {
      ...configEscritura6,
      criterios: [configEscritura6.criterios[0]!],
      valores: [
        { id: id.vC, codigo: 'C', etiqueta: 'Bajo', pesoCent: 0, color: '#FF0000', orden: 1 },
        { id: id.vB, codigo: 'B', etiqueta: 'Medio', pesoCent: 200, color: '#FFFF00', orden: 2 },
        { id: id.vA, codigo: 'A', etiqueta: 'Alto', pesoCent: 300, color: '#22C55E', orden: 3 },
        { id: id.vAD, codigo: 'AD', etiqueta: 'Top', pesoCent: 500, color: '#3B82F6', orden: 4 },
      ],
      niveles: [
        { id: id.nl1, escalaId: id.esc, orden: 1, nombre: 'Inicio', abreviatura: 'I', color: '#EF4444', limiteInferiorCent: 0, limiteSuperiorCent: 250 },
        { id: id.nl2, escalaId: id.esc, orden: 2, nombre: 'Logrado', abreviatura: 'L', color: '#22C55E', limiteInferiorCent: 250, limiteSuperiorCent: 500 },
      ],
    };

    expect(promedioEquivalenteUmbralCent(configNoConsec)).toBe(250);
    const celdas = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(id.mIncomp, id.c1), { tipo: 'RUBRICA', valorRubricaId: id.vB }], // peso 2.00 -> 40.00% < 50% -> crítico
    ]);

    const est = calcularCriterioRubrica(
      configNoConsec.criterios[0]!,
      [{ matriculaId: id.mIncomp, retirado: false }],
      celdas,
      configNoConsec,
    );
    expect(esOk(est) && est.valor.logroNormalizadoCent).toBe(4000);
    expect(esOk(est) && est.valor.critico).toBe(true);

    // CL-23: pesos iguales
    const degenerada: ConfiguracionInstrumentoRubrica = {
      ...configEscritura6,
      valores: [{ id: id.vC, codigo: 'C', etiqueta: 'Único', pesoCent: 200, color: '#FF0000', orden: 1 }],
    };
    const rDeg = dominioMotorRubrica(degenerada);
    expect(esErr(rDeg) && rDeg.error.codigo).toBe('ESCALA_LITERAL_DEGENERADA');
    expect(promedioEquivalenteUmbralCent(degenerada)).toBeNull();

    const degeneradaDosIguales: ConfiguracionInstrumentoRubrica = {
      ...configEscritura6,
      valores: [
        { id: id.vC, codigo: 'C', etiqueta: 'Igual 1', pesoCent: 200, color: '#FF0000', orden: 1 },
        { id: id.vB, codigo: 'B', etiqueta: 'Igual 2', pesoCent: 200, color: '#FFFF00', orden: 2 },
      ],
    };
    expect(esErr(dominioMotorRubrica(degeneradaDosIguales))).toBe(true);
    expect(
      esErr(calcularEstudianteRubrica({ matriculaId: id.mIncomp, retirado: false }, new Map(), degenerada)),
    ).toBe(true);
    expect(
      esErr(
        calcularCriterioRubrica(
          degenerada.criterios[0]!,
          [{ matriculaId: id.mIncomp, retirado: false }],
          new Map(),
          degenerada,
        ),
      ),
    ).toBe(true);
  });

  it('maneja RETIRADO, SIN_EVALUAR, INCOMPLETO, agrupador null, criterio vacío y errores de celda en Motor B', () => {
    const configConNull: ConfiguracionInstrumentoRubrica = {
      ...configEscritura6,
      criterios: [
        configEscritura6.criterios[0]!,
        { id: id.c2, agrupadorId: null, codigo: 'C2', descripcion: 'Sin cap', orden: 2 },
      ],
    };

    const rRet = calcularEstudianteRubrica(
      { matriculaId: id.mIncomp, retirado: true },
      new Map(),
      configConNull,
    );
    expect(esOk(rRet) && rRet.valor.estado).toBe('RETIRADO');

    const rSin = calcularEstudianteRubrica(
      { matriculaId: id.mIncomp, retirado: false },
      new Map([[claveCelda(id.mIncomp, id.c1), { tipo: 'VACIA' }]]),
      configConNull,
    );
    expect(esOk(rSin) && rSin.valor.estado).toBe('SIN_EVALUAR');

    const rInc = calcularEstudianteRubrica(
      { matriculaId: id.mIncomp, retirado: false },
      new Map([[claveCelda(id.mIncomp, id.c1), { tipo: 'RUBRICA', valorRubricaId: id.vA }]]),
      configConNull,
    );
    expect(esOk(rInc) && rInc.valor.estado).toBe('INCOMPLETO');

    const celdasIncompat = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(id.mIncomp, id.c1), { tipo: 'ITEM', valor: 'CORRECTA' }],
    ]);
    const rIncomp = calcularEstudianteRubrica(
      { matriculaId: id.mIncomp, retirado: false },
      celdasIncompat,
      configConNull,
    );
    expect(esErr(rIncomp) && rIncomp.error.codigo).toBe('VALOR_CELDA_INCOMPATIBLE');
    const rCritIncomp = calcularCriterioRubrica(
      configConNull.criterios[0]!,
      [{ matriculaId: id.mIncomp, retirado: false }],
      celdasIncompat,
      configConNull,
    );
    expect(esErr(rCritIncomp) && rCritIncomp.error.codigo).toBe('VALOR_CELDA_INCOMPATIBLE');

    const celdasDesc = new Map<ClaveCelda, ValorCelda>([
      [claveCelda(id.mIncomp, id.c1), { tipo: 'RUBRICA', valorRubricaId: id.vAD }],
    ]);
    const rDesc = calcularEstudianteRubrica(
      { matriculaId: id.mIncomp, retirado: false },
      celdasDesc,
      configConNull,
    );
    expect(esErr(rDesc) && rDesc.error.codigo).toBe('VALOR_RUBRICA_DESCONOCIDO');
    const rCritDesc = calcularCriterioRubrica(
      configConNull.criterios[0]!,
      [{ matriculaId: id.mIncomp, retirado: false }],
      celdasDesc,
      configConNull,
    );
    expect(esErr(rCritDesc) && rCritDesc.error.codigo).toBe('VALOR_RUBRICA_DESCONOCIDO');

    const rCritVacio = calcularCriterioRubrica(
      configConNull.criterios[0]!,
      [
        { matriculaId: id.mIncomp, retirado: false },
        { matriculaId: id.mCristian, retirado: true },
      ],
      new Map(),
      configConNull,
    );
    expect(esOk(rCritVacio) && rCritVacio.valor.promedioLiteralCent).toBeNull();
    expect(esOk(rCritVacio) && rCritVacio.valor.vacias).toBe(1);
  });
});
