/**
 * Configuración E2E Playwright para Mapcolor (T40: offline-to-online, plantilla y paridad).
 * Ejecutar con `npx playwright test` cuando el entorno disponga de navegadores Playwright.
 */
export default {
  testDir: './tests/e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
  },
};
