// Edge Function Supabase (Deno runtime): aprovisionar-institucion (RF-2.6)
import { procesarAprovisionamientoInstitucion, type DatosPrimerAdmin } from './handler.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response> | Response): void;
};

interface CuerpoPeticionAprovisionar {
  readonly nombreInstitucion?: string;
  readonly codigoModular?: string | null;
  readonly primerAdmin?: DatosPrimerAdmin;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-operator-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METODO_NO_PERMITIDO' }), {
      status: 405,
      headers: CORS_HEADERS,
    });
  }

  const secretoEsperado = Deno.env.get('MAPCOLOR_OPERATOR_SECRET') ?? '';
  const secretoRecibido = req.headers.get('x-operator-secret') ?? '';
  const cuerpo = (await req.json()) as CuerpoPeticionAprovisionar;

  if (!cuerpo.primerAdmin || typeof cuerpo.nombreInstitucion !== 'string') {
    return new Response(JSON.stringify({ error: 'CUERPO_INVALIDO' }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const resultado = await procesarAprovisionamientoInstitucion(
    {
      secretoRecibido,
      secretoEsperado,
      nombreInstitucion: cuerpo.nombreInstitucion,
      codigoModular: cuerpo.codigoModular ?? null,
      primerAdmin: cuerpo.primerAdmin,
    },
    {
      ejecutarTransaccionAprovisionamiento: async (entrada) => {
        const headersAdmin: Record<string, string> = {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        };

        const respInst = await fetch(`${supabaseUrl}/rest/v1/instituciones`, {
          method: 'POST',
          headers: {
            ...headersAdmin,
            Prefer: 'return=representation',
          },
          body: JSON.stringify({
            nombre: entrada.nombreInstitucion,
            codigo_modular: entrada.codigoModular,
          }),
        });
        const filas = (await respInst.json()) as ReadonlyArray<{ id: string }>;
        const institucionId = filas[0]?.id ?? '';

        await fetch(`${supabaseUrl}/rest/v1/perfiles_usuario`, {
          method: 'POST',
          headers: {
            ...headersAdmin,
            Prefer: 'resolution=ignore-duplicates',
          },
          body: JSON.stringify({
            id: entrada.primerAdmin.usuarioId,
            email: entrada.primerAdmin.email,
            nombres: entrada.primerAdmin.nombres,
            apellidos: entrada.primerAdmin.apellidos,
          }),
        });

        await fetch(`${supabaseUrl}/rest/v1/usuarios_roles`, {
          method: 'POST',
          headers: headersAdmin,
          body: JSON.stringify({
            institucion_id: institucionId,
            usuario_id: entrada.primerAdmin.usuarioId,
            rol: 'ADMIN',
            estado: 'ACTIVA',
          }),
        });

        await fetch(`${supabaseUrl}/rest/v1/rpc/sembrar_plantillas_institucion`, {
          method: 'POST',
          headers: headersAdmin,
          body: JSON.stringify({ p_institucion_id: institucionId }),
        });

        return { institucionId };
      },
    },
  );

  if (!resultado.ok) {
    const status = resultado.error === 'SECRETO_OPERADOR_INVALIDO' ? 401 : 400;
    return new Response(JSON.stringify(resultado), { status, headers: CORS_HEADERS });
  }

  return new Response(JSON.stringify(resultado.valor), { status: 201, headers: CORS_HEADERS });
});
