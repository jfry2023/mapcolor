const PREFIJOS_API_SUPABASE: ReadonlyArray<string> = [
  '/auth/v1',
  '/rest/v1',
  '/functions/v1',
  '/realtime/v1',
  '/storage/v1',
];

/**
 * Determina si una URL corresponde a llamadas de API de Supabase que jamás
 * deben almacenarse en Cache Storage del Service Worker (RF-8.1, RNF-6, RNF-8).
 */
export function esUrlApiExcluidaDeCacheSw(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (host.endsWith('.supabase.co') || host.endsWith('.supabase.in')) {
    return true;
  }

  return PREFIJOS_API_SUPABASE.some(
    (prefijo) => url.pathname === prefijo || url.pathname.startsWith(`${prefijo}/`),
  );
}
