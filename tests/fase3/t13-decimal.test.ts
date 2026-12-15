import { describe, expect, it } from 'vitest';
import { aCent, divRedondeada, formatearCent } from '../../src/motor/decimal';

describe('T13 — Aritmética entera en centésimas y redondeo mitad hacia arriba (RNF-10, CL-30)', () => {
  it('convierte números decimales a centésimas enteras sin deriva binaria', () => {
    expect(aCent(0)).toBe(0);
    expect(aCent(0.1) + aCent(0.2)).toBe(30);
    expect(aCent(0.5)).toBe(50);
    expect(aCent(1.665)).toBe(167);
    expect(aCent(2.505)).toBe(251);
    expect(aCent(100)).toBe(10000);
  });

  it('divide enteros con redondeo mitad hacia arriba (half-up) sin coma flotante intermedia', () => {
    expect(divRedondeada(500, 3)).toBe(167); // 5/3 = 1.6666... -> 1.67 (CL-30)
    expect(divRedondeada(400, 3)).toBe(133); // 4/3 = 1.3333... -> 1.33
    expect(divRedondeada(2505, 10)).toBe(251); // mitad hacia arriba
    expect(divRedondeada(1, 2)).toBe(1);
    expect(divRedondeada(0, 7)).toBe(0);
    expect(divRedondeada(1500, 6)).toBe(250); // 15/6 = 2.50 exacto
  });

  it('lanza error si el denominador es menor o igual a cero o si los operandos no son válidos', () => {
    expect(() => divRedondeada(10, 0)).toThrow();
    expect(() => divRedondeada(10, -2)).toThrow();
    expect(() => divRedondeada(1.5, 2)).toThrow();
    expect(() => aCent(Number.NaN)).toThrow();
    expect(() => aCent(Number.POSITIVE_INFINITY)).toThrow();
    expect(aCent(-1.25)).toBe(-125);
    expect(divRedondeada(-500, 3)).toBe(-167);
  });

  it('formatea centésimas a texto con exactamente 2 decimales', () => {
    expect(formatearCent(0)).toBe('0.00');
    expect(formatearCent(5)).toBe('0.05');
    expect(formatearCent(167)).toBe('1.67');
    expect(formatearCent(250)).toBe('2.50');
    expect(formatearCent(10000)).toBe('100.00');
    expect(formatearCent(-125)).toBe('-1.25');
  });
});
