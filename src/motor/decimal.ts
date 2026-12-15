/**
 * Aritmética entera en centésimas (2 decimales) con redondeo mitad hacia arriba (half-up).
 * Evita deriva de coma flotante IEEE-754 en puntajes, promedios y porcentajes (RNF-10, CL-30).
 */

/** Convierte un número decimal finito a centésimas enteras sin deriva binaria. */
export function aCent(valor: number): number {
  if (!Number.isFinite(valor)) {
    throw new RangeError(`Valor decimal no finito: ${String(valor)}`);
  }
  const signo = valor < 0 ? -1 : 1;
  const abs = Math.abs(valor);
  const resultado = signo * Math.floor(abs * 100 + 0.5 + 1e-9);
  return resultado === 0 ? 0 : resultado;
}

/**
 * Divide dos enteros con redondeo mitad hacia arriba (half-up) sin coma flotante intermedia.
 * Lanza RangeError si el denominador es menor o igual a cero o si los operandos no son enteros.
 */
export function divRedondeada(numerador: number, denominador: number): number {
  if (!Number.isInteger(numerador) || !Number.isInteger(denominador)) {
    throw new RangeError('divRedondeada requiere operandos enteros.');
  }
  if (denominador <= 0) {
    throw new RangeError(`El denominador debe ser mayor que cero (recibido: ${denominador}).`);
  }
  const signo = numerador < 0 ? -1 : 1;
  const absNum = Math.abs(numerador);
  const cociente = Math.trunc(absNum / denominador);
  const resto = absNum % denominador;
  const ajuste = resto * 2 >= denominador ? 1 : 0;
  const resultado = signo * (cociente + ajuste);
  return resultado === 0 ? 0 : resultado;
}

/** Formatea centésimas enteras a cadena con exactamente 2 decimales (ej. 167 -> "1.67"). */
export function formatearCent(cent: number): string {
  const enteroCent = Math.trunc(cent);
  const signo = enteroCent < 0 ? '-' : '';
  const abs = Math.abs(enteroCent);
  const entero = Math.trunc(abs / 100);
  const decimales = abs % 100;
  return `${signo}${entero}.${String(decimales).padStart(2, '0')}`;
}
