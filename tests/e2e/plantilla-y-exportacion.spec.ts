/**
 * Escenario E2E T40 — Descarga/carga de plantilla Excel oficial y paridad pantalla/Excel/PDF (RF-9, RF-10, RF-12.4):
 * 1. Descarga de plantilla oficial .xlsx (incluso offline, RF-9.4).
 * 2. Edición controlada y carga validada con vista previa antes de encolar mutaciones (RF-10.4, RF-10.5).
 * 3. Exportación a Excel coloreado y PDF vectorial verificando paridad exacta frente a pantalla (RF-12.4).
 */
export const ESCENARIO_E2E_PLANTILLA_EXPORTACION = {
  nombre: 'plantilla-y-exportacion-paridad',
  requisitos: ['RF-9.4', 'RF-10.5', 'RF-12.4', 'RF-12.5', 'DoD-8'],
} as const;
