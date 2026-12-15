export interface DatosPrimerAdmin {
  readonly usuarioId: string;
  readonly email: string;
  readonly nombres: string;
  readonly apellidos: string;
}

export interface SolicitudAprovisionamiento {
  readonly secretoRecibido: string;
  readonly secretoEsperado: string;
  readonly nombreInstitucion: string;
  readonly codigoModular: string | null;
  readonly primerAdmin: DatosPrimerAdmin;
}

export interface DependenciasAprovisionamiento {
  readonly ejecutarTransaccionAprovisionamiento: (entrada: {
    readonly nombreInstitucion: string;
    readonly codigoModular: string | null;
    readonly primerAdmin: DatosPrimerAdmin;
  }) => Promise<{ readonly institucionId: string }>;
}

export type ErrorAprovisionamiento =
  | 'SECRETO_OPERADOR_INVALIDO'
  | 'DATOS_INSTITUCION_INVALIDOS';

export type ResultadoAprovisionamiento =
  | { readonly ok: true; readonly valor: { readonly institucionId: string } }
  | { readonly ok: false; readonly error: ErrorAprovisionamiento };

function comparacionTiempoConstante(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function procesarAprovisionamientoInstitucion(
  solicitud: SolicitudAprovisionamiento,
  deps: DependenciasAprovisionamiento,
): Promise<ResultadoAprovisionamiento> {
  if (!comparacionTiempoConstante(solicitud.secretoRecibido, solicitud.secretoEsperado)) {
    return { ok: false, error: 'SECRETO_OPERADOR_INVALIDO' };
  }

  const nombre = solicitud.nombreInstitucion.trim();
  const email = solicitud.primerAdmin.email.trim().toLowerCase();
  const nombres = solicitud.primerAdmin.nombres.trim();
  const apellidos = solicitud.primerAdmin.apellidos.trim();

  if (nombre.length === 0 || !email.includes('@') || nombres.length === 0 || apellidos.length === 0) {
    return { ok: false, error: 'DATOS_INSTITUCION_INVALIDOS' };
  }

  const creado = await deps.ejecutarTransaccionAprovisionamiento({
    nombreInstitucion: nombre,
    codigoModular: solicitud.codigoModular?.trim() || null,
    primerAdmin: {
      usuarioId: solicitud.primerAdmin.usuarioId,
      email,
      nombres,
      apellidos,
    },
  });

  return { ok: true, valor: { institucionId: creado.institucionId } };
}
