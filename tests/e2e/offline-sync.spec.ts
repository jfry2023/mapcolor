/**
 * Escenario E2E T40 — Flujo offline-to-online sin pérdida de registros (RF-8.1, RF-8.3, DoD 6):
 * 1. Docente abre su aula con conexión (descarga snapshot a IndexedDB).
 * 2. Se simula modo offline (context.setOffline(true)).
 * 3. Docente registra respuestas en el mapa de calor y recarga la PWA sin conexión.
 * 4. Se verifica que las celdas y los cálculos persisten offline desde IndexedDB.
 * 5. Se restaura la conexión (context.setOffline(false)) y se verifica sincronización idempotente sin duplicados.
 */
export const ESCENARIO_E2E_OFFLINE_SYNC = {
  nombre: 'offline-to-online-sync',
  requisitos: ['RF-8.1', 'RF-8.3', 'RF-8.9', 'DoD-6'],
} as const;
