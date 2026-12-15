import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { err, ok, type Result } from '../dominio';
import type { Database } from './tipos.generados';

export interface ConfigSupabasePublica {
  readonly url: string;
  readonly anonKey: string;
}

export interface ErrorConfigSupabase {
  readonly codigo: 'CONFIG_SUPABASE_INCOMPLETA';
  readonly mensaje: string;
}

/**
 * Lee únicamente las variables públicas autorizadas por RNF-5 (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY).
 * Nunca expone ni acepta la clave service_role en el frontend.
 */
export function leerConfigSupabase(
  env: Readonly<Record<string, string | undefined>>,
): Result<ConfigSupabasePublica, ErrorConfigSupabase> {
  const url = env.VITE_SUPABASE_URL?.trim();
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return err({
      codigo: 'CONFIG_SUPABASE_INCOMPLETA',
      mensaje: 'Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en la configuración pública.',
    });
  }

  return ok({ url, anonKey });
}

export type ClienteSupabaseTipado = SupabaseClient<Database>;

/** Crea el cliente tipado de Supabase con la configuración pública validada. */
export function crearClienteSupabase(config: ConfigSupabasePublica): ClienteSupabaseTipado {
  return createClient<Database>(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}
