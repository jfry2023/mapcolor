/**
 * Retroceso exponencial con jitter para reintentos de SyncQueue (RF-8.8):
 * esperaMs(intentos) = min(1000 * 2^intentos, 300_000) * (0.8 + random * 0.4)
 */

export const BASE_BACKOFF_MS = 1000;
export const TOPE_BACKOFF_MS = 300_000;

export function calcularBackoffMs(
  intentos: number,
  aleatorio: () => number = Math.random,
): number {
  const n = Math.max(0, Math.trunc(intentos));
  const sinJitter = Math.min(BASE_BACKOFF_MS * 2 ** n, TOPE_BACKOFF_MS);
  const r = Math.max(0, Math.min(1, aleatorio()));
  const factorJitter = 0.8 + r * 0.4;
  return Math.round(sinJitter * factorJitter);
}
