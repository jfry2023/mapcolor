// Edge Function Supabase (Deno runtime): invitar-usuario (RF-2.7, CL-33)
import { procesarInvitacionUsuario, type RolInvitado } from './handler.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response> | Response): void;
};

interface CuerpoInvitacion {
  readonly email?: string;
  readonly rol?: RolInvitado;
  readonly institucionId?: string;
  readonly nombres?: string;
  readonly apellidos?: string;
  readonly passwordTemporal?: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

function derivarNombresDeEmail(email: string): { readonly nombres: string; readonly apellidos: string } {
  const local = (email.split('@')[0] ?? 'docente').replace(/[._-]+/g, ' ').trim();
  const partes = local.split(/\s+/).filter((p) => p.length > 0);
  const capitalizar = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  if (partes.length >= 2) {
    return {
      nombres: capitalizar(partes[0] ?? 'Usuario'),
      apellidos: partes.slice(1).map(capitalizar).join(' '),
    };
  }
  return {
    nombres: capitalizar(partes[0] ?? 'Usuario'),
    apellidos: 'Invitado',
  };
}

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

  const authHeader = req.headers.get('Authorization') ?? '';
  let cuerpo: CuerpoInvitacion = {};
  try {
    cuerpo = (await req.json()) as CuerpoInvitacion;
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'DATOS_INVITACION_INVALIDOS' }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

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
        const resp = await fetch(
          `${supabaseUrl}/rest/v1/usuarios_roles?select=institucion_id,rol,estado`,
          {
            headers: { apikey: anonKey, Authorization: authHeader },
          },
        );
        if (!resp.ok) {
          return { esAdmin: false, institucionId: null };
        }
        const filas = (await resp.json()) as ReadonlyArray<{
          institucion_id: string;
          rol: string;
          estado: string;
        }>;
        const activa =
          cuerpo.institucionId !== undefined && cuerpo.institucionId.trim().length > 0
            ? filas.find(
                (f) =>
                  f.institucion_id === cuerpo.institucionId &&
                  f.rol === 'ADMIN' &&
                  f.estado === 'ACTIVA',
              )
            : filas.find((f) => f.rol === 'ADMIN' && f.estado === 'ACTIVA');
        return { esAdmin: Boolean(activa), institucionId: activa?.institucion_id ?? null };
      },

      asegurarUsuarioYMembresiaPendiente: async (entrada) => {
        const headersAdmin: Record<string, string> = {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        };

        let usuarioId: string | null = null;

        // 1. Verificar si ya existe perfil por correo
        const qEmail = encodeURIComponent(entrada.emailInvitado);
        const rPerfilPrevio = await fetch(
          `${supabaseUrl}/rest/v1/perfiles_usuario?select=id&email=ilike.${qEmail}&limit=1`,
          { headers: headersAdmin },
        );
        if (rPerfilPrevio.ok) {
          const perfiles = (await rPerfilPrevio.json()) as ReadonlyArray<{ id?: string }>;
          if (perfiles[0]?.id !== undefined) {
            usuarioId = perfiles[0].id;
          }
        }

        // 2. Si no tiene perfil aún, invitar por correo (o crear con contraseña temporal si se indicó)
        if (usuarioId === null) {
          if (cuerpo.passwordTemporal !== undefined && cuerpo.passwordTemporal.trim().length >= 8) {
            const rCrear = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
              method: 'POST',
              headers: headersAdmin,
              body: JSON.stringify({
                email: entrada.emailInvitado,
                password: cuerpo.passwordTemporal.trim(),
                email_confirm: true,
              }),
            });
            const creado = (await rCrear.json()) as { id?: string };
            if (creado.id !== undefined) {
              usuarioId = creado.id;
            }
          } else {
            const respInv = await fetch(`${supabaseUrl}/auth/v1/invite`, {
              method: 'POST',
              headers: headersAdmin,
              body: JSON.stringify({ email: entrada.emailInvitado }),
            });
            const invitado = (await respInv.json()) as { id?: string };
            if (invitado.id !== undefined) {
              usuarioId = invitado.id;
            }
          }
        }

        // 3. Respaldo si el usuario ya existía en auth.users pero aún no en perfiles_usuario
        if (usuarioId === null) {
          const rLista = await fetch(`${supabaseUrl}/auth/v1/admin/users?per_page=200`, {
            headers: headersAdmin,
          });
          if (rLista.ok) {
            const datosLista = (await rLista.json()) as {
              users?: ReadonlyArray<{ id?: string; email?: string }>;
            };
            const hallado = (datosLista.users ?? []).find(
              (u) => (u.email ?? '').toLowerCase() === entrada.emailInvitado,
            );
            if (hallado?.id !== undefined) {
              usuarioId = hallado.id;
            }
          }
        }

        if (usuarioId !== null) {
          const derivados = derivarNombresDeEmail(entrada.emailInvitado);
          const nombres = (cuerpo.nombres ?? '').trim() || derivados.nombres;
          const apellidos = (cuerpo.apellidos ?? '').trim() || derivados.apellidos;

          // Asegurar fila en perfiles_usuario (requerido por FK de usuarios_roles)
          await fetch(`${supabaseUrl}/rest/v1/perfiles_usuario`, {
            method: 'POST',
            headers: {
              ...headersAdmin,
              Prefer: 'resolution=ignore-duplicates',
            },
            body: JSON.stringify({
              id: usuarioId,
              email: entrada.emailInvitado,
              nombres,
              apellidos,
            }),
          });

          const estadoInicial =
            cuerpo.passwordTemporal !== undefined && cuerpo.passwordTemporal.trim().length >= 8
              ? 'ACTIVA'
              : 'PENDIENTE';

          await fetch(`${supabaseUrl}/rest/v1/usuarios_roles`, {
            method: 'POST',
            headers: {
              ...headersAdmin,
              Prefer: 'resolution=ignore-duplicates',
            },
            body: JSON.stringify({
              institucion_id: entrada.institucionId,
              usuario_id: usuarioId,
              rol: entrada.rol,
              estado: estadoInicial,
            }),
          });

          return { estadoMembresia: estadoInicial };
        }

        return { estadoMembresia: 'PENDIENTE' };
      },
    },
  );

  if (!resultado.ok) {
    const status = resultado.error === 'PERMISO_DENEGADO' ? 403 : 400;
    return new Response(JSON.stringify(resultado), { status, headers: CORS_HEADERS });
  }

  return new Response(JSON.stringify(resultado.valor), { status: 200, headers: CORS_HEADERS });
});
