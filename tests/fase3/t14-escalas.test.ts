import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  crearEscalaId,
  crearNivelLogroId,
  desempaquetarO,
  esErr,
  esOk,
  type NivelLogro,
} from '../../src/dominio';
import { divRedondeada } from '../../src/motor/decimal';
import { clasificarNivel } from '../../src/motor/escalas/clasificarNivel';
import { sonEscalasCompatibles } from '../../src/motor/escalas/compatibilidad';
import { validarRangos } from '../../src/motor/escalas/validarRangos';
import fixtureParidad from './fixtures/rangos-paridad.json';

function construirNivel(
  orden: number,
  nombre: string,
  abreviatura: string,
  infCent: number,
  supCent: number,
): NivelLogro {
  return {
    id: desempaquetarO(crearNivelLogroId(`nl-${orden}`), '' as never),
    escalaId: desempaquetarO(crearEscalaId('esc-1'), '' as never),
    orden,
    nombre,
    abreviatura,
    color: '#22C55E',
    limiteInferiorCent: infCent,
    limiteSuperiorCent: supCent,
  };
}

describe('T14 — Validador de rangos MINEDU, clasificador (≤) y compatibilidad (RF-4, RF-11.7, CL-1..4, CL-23, CL-30, CL-34)', () => {
  it('valida todos los casos válidos e inválidos del fixture de paridad SQL/TS', () => {
    for (const caso of fixtureParidad.casosValidos) {
      const niveles = caso.niveles.map((n) =>
        construirNivel(n.orden, n.nombre, n.abreviatura, n.infCent, n.supCent),
      );
      const res = validarRangos(niveles, caso.dominio);
      expect(esOk(res), caso.nombre).toBe(true);
    }

    for (const caso of fixtureParidad.casosInvalidos) {
      const niveles = caso.niveles.map((n) =>
        construirNivel(n.orden, n.nombre, n.abreviatura, n.infCent, n.supCent),
      );
      const res = validarRangos(niveles, caso.dominio);
      expect(esErr(res), caso.nombre).toBe(true);
      if (esErr(res)) {
        expect(res.error.some((e) => e.codigo === caso.errorEsperado)).toBe(true);
      }
    }
  });

  it('rechaza menos de 2 niveles, dominio degenerado (CL-23) y mínimo >= máximo', () => {
    const uno = [construirNivel(1, 'Único', 'U', 0, 100)];
    const r1 = validarRangos(uno, { minCent: 0, maxCent: 100 });
    expect(esErr(r1) && r1.error.some((e) => e.codigo === 'CANTIDAD_NIVELES_INSUFICIENTE')).toBe(
      true,
    );

    const dos = [
      construirNivel(1, 'A', 'A', 100, 100),
      construirNivel(2, 'B', 'B', 100, 100),
    ];
    const rDeg = validarRangos(dos, { minCent: 100, maxCent: 100 });
    expect(esErr(rDeg) && rDeg.error.some((e) => e.codigo === 'DOMINIO_DEGENERADO')).toBe(true);
  });

  it('clasifica con regla MINEDU [inf, sup] en nivel 1 y (inf, sup] en siguientes (CL-3, CL-4, CL-30)', () => {
    // Lectura 1.° B (7 preguntas): [0, 4], (4, 6], (6, 7]
    const lectura = [
      construirNivel(1, 'Inicio', 'I', 0, 400),
      construirNivel(2, 'Proceso', 'P', 400, 600),
      construirNivel(3, 'Logrado', 'L', 600, 700),
    ];
    expect(clasificarNivel(0, lectura)?.nombre).toBe('Inicio');
    expect(clasificarNivel(400, lectura)?.nombre).toBe('Inicio'); // <= 4
    expect(clasificarNivel(401, lectura)?.nombre).toBe('Proceso');
    expect(clasificarNivel(600, lectura)?.nombre).toBe('Proceso'); // <= 6
    expect(clasificarNivel(700, lectura)?.nombre).toBe('Logrado'); // 7/7 (CL-4)

    // Escritura 6.°: [1.00, 1.50], (1.50, 2.50], (2.50, 3.00]
    const escritura = [
      construirNivel(1, 'Inicio', 'I', 100, 150),
      construirNivel(2, 'Proceso', 'P', 150, 250),
      construirNivel(3, 'Logrado', 'L', 250, 300),
    ];
    expect(clasificarNivel(250, escritura)?.nombre).toBe('Proceso'); // 2.50 -> Proceso (CL-3)
    expect(clasificarNivel(267, escritura)?.nombre).toBe('Logrado');

    // CL-30: 5/3 redondeado a 167 frente a corte 166 -> Proceso
    const escalaPeriodica = [
      construirNivel(1, 'Inicio', 'I', 100, 166),
      construirNivel(2, 'Proceso', 'P', 166, 300),
    ];
    expect(clasificarNivel(divRedondeada(500, 3), escalaPeriodica)?.nombre).toBe('Proceso');
  });

  it('propiedad fast-check: toda partición válida cubre cada valor del dominio en exactamente un nivel', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),
        fc.array(fc.integer({ min: 1, max: 200 }), { minLength: 2, maxLength: 6 }),
        (minCent, anchos) => {
          let cursor = minCent;
          const niveles: NivelLogro[] = anchos.map((ancho, idx) => {
            const inf = cursor;
            const sup = cursor + ancho;
            cursor = sup;
            return construirNivel(idx + 1, `N${idx + 1}`, `N${idx + 1}`, inf, sup);
          });
          const maxCent = cursor;

          const validacion = validarRangos(niveles, { minCent, maxCent });
          expect(esOk(validacion)).toBe(true);

          // Verificar extremos y puntos intermedios
          const muestras = [minCent, maxCent, ...niveles.map((n) => n.limiteSuperiorCent)];
          for (const v of muestras) {
            const nivel = clasificarNivel(v, niveles);
            expect(nivel).not.toBeNull();
          }
        },
      ),
    );
  });

  it('determina compatibilidad de escalas para comparativos entre grados/niveles (RF-11.7, CL-34)', () => {
    const esc3A = [
      construirNivel(1, 'Inicio', 'I', 0, 400),
      construirNivel(2, 'Proceso', 'P', 400, 600),
      construirNivel(3, 'Logrado', 'L', 600, 700),
    ];
    const esc3B = [
      construirNivel(1, 'Inicio', 'i', 0, 1500),
      construirNivel(2, 'Proceso', 'p', 1500, 2400),
      construirNivel(3, 'Logrado', 'l', 2400, 2800),
    ];
    const esc4 = [
      ...esc3A,
      construirNivel(4, 'Destacado', 'AD', 700, 800),
    ];

    expect(sonEscalasCompatibles(esc3A, esc3B)).toBe(true);
    expect(sonEscalasCompatibles(esc3A, esc4)).toBe(false);
    expect(sonEscalasCompatibles([], [])).toBe(false);
  });

  it('detecta MIN_MAYOR_IGUAL_MAX, FUERA_DE_DOMINIO, HUECO_INICIAL, NIVELES_DESORDENADOS y bordes de clasificarNivel', () => {
    const rHuecoInicio = validarRangos(
      [
        construirNivel(1, 'A', 'A', 50, 100),
        construirNivel(2, 'B', 'B', 100, 200),
      ],
      { minCent: 0, maxCent: 200 },
    );
    expect(esErr(rHuecoInicio) && rHuecoInicio.error.some((e) => e.codigo === 'HUECO_INICIAL')).toBe(true);

    const rInvalidos = validarRangos(
      [
        construirNivel(1, 'A', 'A', 100, 100),
        construirNivel(1, 'B', 'B', 100, 300),
      ],
      { minCent: 0, maxCent: 200 },
    );
    expect(esErr(rInvalidos)).toBe(true);
    if (esErr(rInvalidos)) {
      const codigos = rInvalidos.error.map((e) => e.codigo);
      expect(codigos).toContain('MIN_MAYOR_IGUAL_MAX');
      expect(codigos).toContain('FUERA_DE_DOMINIO');
      expect(codigos).toContain('NIVELES_DESORDENADOS');
    }

    expect(clasificarNivel(100, [])).toBeNull();
    const desordenados = [
      construirNivel(2, 'Logrado', 'L', 100, 200),
      construirNivel(1, 'Inicio', 'I', 0, 100),
    ];
    expect(clasificarNivel(50, desordenados)?.nombre).toBe('Inicio');
    expect(clasificarNivel(250, desordenados)).toBeNull();
  });
});
