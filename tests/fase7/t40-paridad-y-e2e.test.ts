import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = resolve(process.cwd());

describe('T40 — Configuración E2E Playwright (offline-to-online, plantilla y paridad) y artefactos PWA', () => {
  it('incluye playwright.config.ts y specs E2E para flujo offline-sync y plantilla/exportación', () => {
    const cfgPath = resolve(RAIZ, 'playwright.config.ts');
    const syncSpec = resolve(RAIZ, 'tests/e2e/offline-sync.spec.ts');
    const expSpec = resolve(RAIZ, 'tests/e2e/plantilla-y-exportacion.spec.ts');

    expect(existsSync(cfgPath)).toBe(true);
    expect(existsSync(syncSpec)).toBe(true);
    expect(existsSync(expSpec)).toBe(true);

    expect(readFileSync(syncSpec, 'utf8')).toContain('offline');
    expect(readFileSync(expSpec, 'utf8')).toContain('plantilla');
  });
});
