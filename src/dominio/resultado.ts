export interface Ok<T> {
  readonly ok: true;
  readonly valor: T;
}

export interface Err<E> {
  readonly ok: false;
  readonly error: E;
}

export type Result<T, E> = Ok<T> | Err<E>;

export function ok<T>(valor: T): Ok<T> {
  return { ok: true, valor };
}

export function err<E>(error: E): Err<E> {
  return { ok: false, error };
}

export function esOk<T, E>(resultado: Result<T, E>): resultado is Ok<T> {
  return resultado.ok;
}

export function esErr<T, E>(resultado: Result<T, E>): resultado is Err<E> {
  return !resultado.ok;
}

export function mapearOk<T, U, E>(
  resultado: Result<T, E>,
  transformar: (valor: T) => U,
): Result<U, E> {
  return resultado.ok ? ok(transformar(resultado.valor)) : resultado;
}

export function desempaquetarO<T, E>(resultado: Result<T, E>, porDefecto: T): T {
  return resultado.ok ? resultado.valor : porDefecto;
}
