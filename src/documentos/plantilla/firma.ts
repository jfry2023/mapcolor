import type { PayloadFirmaPlantilla } from './contratoPlantilla';

/**
 * Serializa de forma determinista el payload estructural y calcula su firma SHA-256 en hexadecimal (RF-9.2).
 */
export async function calcularFirmaPlantillaSha256(
  payload: PayloadFirmaPlantilla,
): Promise<string> {
  const canonico = JSON.stringify({
    formato_version: payload.formato_version,
    institucion_id: payload.institucion_id,
    aula_id: payload.aula_id,
    evaluacion_aula_id: payload.evaluacion_aula_id,
    instrumento_id: payload.instrumento_id,
    version_estructura: payload.version_estructura,
    tipo_motor: payload.tipo_motor,
    permite_parcial: payload.permite_parcial,
    columnas_json: payload.columnas_json,
    filas_json: payload.filas_json,
  });

  const datos = new TextEncoder().encode(canonico);
  const digest = await crypto.subtle.digest('SHA-256', datos);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
