// Edge Function Supabase (Deno runtime): invitar-usuario (RF-2.7, CL-33)
import { procesarInvitacionUsuario, type RolInvitado } from './handler.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response> | Response): void;
};

interface CuerpoInvitacion {
  readonly email?: string;
  readonly rol?: RolInvitado;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'METODO_NO_PERMITIDO' }), { status: 405 });
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const cuerpo = (await req.json()) as CuerpoInvitacion;
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const resultado = await procesarInvitacionUsuario(
    {
      emailInvitado: cuerpo.email ?? '',
      rol: cuerpo.rol ?? 'DOCENTE',
    },
    {
      verificarAdminInstitucionActiva: async () => {
        const resp = await fetch(`${supabaseUrl}/rest/v1/usuarios_roles?select=institucion_id,rol,estado`, {
          headers: { apikey: anonKey, Authorization: authHeader },
        });
        const filas = (await resp.json()) as ReadonlyArray<{
          institucion_id: string;
          rol: string;
          estado: string;
        }>;
        const activa = filas.find((f) => f.rol === 'ADMIN' && f.estado === 'ACTIVA');
        return { esAdmin: Boolean(activa), institucionId: activa?.institucion_id ?? null };
      },
      asegurarUsuarioYMembresiaPendiente: async (entrada) => {
        const respInv = await fetch(`${supabaseUrl}/auth/v1/invite`, {
          method: 'POST',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email: entrada.emailInvitado }),
        });
        const usuario = (await respInv.json()) as { id?: string };

        if (usuario.id) {
          await fetch(`${supabaseUrl}/rest/v1/usuarios_roles`, {
            method: 'POST',
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`,
              'Content-Type': 'application/json',
              Prefer: 'resolution=ignore-duplicates',
            },
            body: JSON.stringify({
              institucion_id: entrada.institucionId,
              usuario_id: usuario.id,
              rol: entrada.rol,
              estado: 'PENDIENTE',
            }),
          });
        }
        return { estadoMembresia: 'PENDIENTE' };
      },
    },
  );

  if (!resultado.ok) {
    const status = resultado.error === 'PERMISO_DENEGADO' ? 403 : 400;
    return new Response(JSON.stringify(resultado), { status });
  }

  return new Response(JSON.stringify(resultado.valor), { status: 200 });
});
