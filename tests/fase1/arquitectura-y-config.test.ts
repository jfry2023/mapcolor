import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const RAIZ = resolve(__dirname, '../..');

function leerJsonSinComentarios(rutaRelativa: string): Record<string, unknown> {
  const contenido = readFileSync(resolve(RAIZ, rutaRelativa), 'utf-8');
  const limpio = contenido.replace(/^\s*\/\/.*$/gm, '');
  return JSON.parse(limpio) as Record<string, unknown>;
}

describe('T1 y T2 — Configuración estricta TypeScript, scripts, ESLint y Vitest (RNF-1, RNF-9, RNF-11)', () => {
  it('tsconfig.json activa strict, noUncheckedIndexedAccess y exactOptionalPropertyTypes (RNF-1)', () => {
    const tsconfig = leerJsonSinComentarios('tsconfig.json');
    const compilerOptions = tsconfig['compilerOptions'] as Record<string, unknown> | undefined;
    expect(compilerOptions).toBeDefined();
    expect(compilerOptions?.['strict']).toBe(true);
    expect(compilerOptions?.['noUncheckedIndexedAccess']).toBe(true);
    expect(compilerOptions?.['exactOptionalPropertyTypes']).toBe(true);
  });

  it('package.json define los comandos oficiales dev, build, test y lint', () => {
    const pkg = leerJsonSinComentarios('package.json');
    const scripts = pkg['scripts'] as Record<string, unknown> | undefined;
    expect(scripts?.['dev']).toBeTypeOf('string');
    expect(scripts?.['build']).toBeTypeOf('string');
    expect(scripts?.['test']).toBeTypeOf('string');
    expect(scripts?.['lint']).toBeTypeOf('string');
  });

  it('index.html declara idioma español de Perú es-PE (RNF-11)', () => {
    const html = readFileSync(resolve(RAIZ, 'index.html'), 'utf-8');
    expect(html).toContain('lang="es-PE"');
  });

  it('eslint.config.js prohíbe explicit any y protege las fronteras de capas en tiempo real (RNF-1)', async () => {
    const rutaEslint = resolve(RAIZ, 'eslint.config.js');
    expect(existsSync(rutaEslint)).toBe(true);
    const contenido = readFileSync(rutaEslint, 'utf-8');
    expect(contenido).toContain('no-explicit-any');
    expect(contenido).toContain('boundaries/element-types');

    const eslint = new ESLint({ cwd: RAIZ });

    const [resAny] = await eslint.lintText('export const x: any = 1;\n', {
      filePath: resolve(RAIZ, 'src/motor/pruebaAny.ts'),
    });
    expect(resAny?.messages.some((m) => m.ruleId === '@typescript-eslint/no-explicit-any')).toBe(
      true,
    );

    const [resFrontera] = await eslint.lintText(
      "import { AppBase } from '../ui/app/AppBase';\nexport const ref = AppBase;\n",
      { filePath: resolve(RAIZ, 'src/motor/pruebaFrontera.ts') },
    );
    expect(resFrontera?.messages.some((m) => m.ruleId === 'boundaries/element-types')).toBe(true);

    const [resExterno] = await eslint.lintText(
      "import { useState } from 'react';\nexport const ref = useState;\n",
      { filePath: resolve(RAIZ, 'src/motor/pruebaReact.ts') },
    );
    expect(resExterno?.messages.some((m) => m.ruleId === 'no-restricted-imports')).toBe(true);
  });

  it('vitest.config.ts exige umbral de cobertura >= 90 % y fake-indexeddb disponible (RNF-9)', () => {
    const rutaVitest = resolve(RAIZ, 'vitest.config.ts');
    expect(existsSync(rutaVitest)).toBe(true);
    const contenido = readFileSync(rutaVitest, 'utf-8');
    expect(contenido).toContain('90');
    expect(globalThis.indexedDB).toBeDefined();
  });
});
