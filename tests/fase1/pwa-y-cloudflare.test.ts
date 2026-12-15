import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { esUrlApiExcluidaDeCacheSw } from '../../src/offline/sw/politicaCacheSw';

const RAIZ = resolve(__dirname, '../..');

describe('T3 — PWA Offline-First y reglas Cloudflare Pages (RF-8.1, RNF-3, RNF-5, RNF-12)', () => {
  it('manifest.webmanifest es instalable como PWA standalone en español Perú (RF-8.1)', () => {
    const rutaManifest = resolve(RAIZ, 'public/manifest.webmanifest');
    expect(existsSync(rutaManifest)).toBe(true);
    const manifest = JSON.parse(readFileSync(rutaManifest, 'utf-8')) as {
      name?: string;
      short_name?: string;
      lang?: string;
      display?: string;
      start_url?: string;
      icons?: ReadonlyArray<{ sizes?: string; src?: string }>;
    };

    expect(manifest.name).toBe('Mapcolor');
    expect(manifest.short_name).toBe('Mapcolor');
    expect(manifest.lang).toBe('es-PE');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    const tamanos = (manifest.icons ?? []).map((icono) => icono.sizes);
    expect(tamanos).toContain('192x192');
    expect(tamanos).toContain('512x512');
  });

  it('public/_headers desactiva caché para sw.js y manifest.webmanifest en Cloudflare Pages (RNF-5)', () => {
    const headers = readFileSync(resolve(RAIZ, 'public/_headers'), 'utf-8');
    expect(headers).toContain('/sw.js');
    expect(headers).toContain('/manifest.webmanifest');
    expect(headers).toContain('no-cache');
    expect(headers).toContain('/assets/*');
    expect(headers).toContain('immutable');
  });

  it('public/_redirects configura fallback SPA 200 hacia /index.html (RNF-5)', () => {
    const redirects = readFileSync(resolve(RAIZ, 'public/_redirects'), 'utf-8');
    expect(redirects).toMatch(/\/\*\s+\/index\.html\s+200/);
  });

  it('el Service Worker usa precache Workbox y excluye estrictamente llamadas a Supabase Auth/REST/RPC (RF-8.1)', () => {
    const swCodigo = readFileSync(resolve(RAIZ, 'src/offline/sw/service-worker.ts'), 'utf-8');
    expect(swCodigo).toContain('__WB_MANIFEST');
    expect(swCodigo).toContain('precacheAndRoute');
    expect(swCodigo).toContain('NavigationRoute');

    expect(esUrlApiExcluidaDeCacheSw(new URL('https://xyzcompany.supabase.co/rest/v1/aulas'))).toBe(
      true,
    );
    expect(
      esUrlApiExcluidaDeCacheSw(
        new URL('https://xyzcompany.supabase.co/rest/v1/rpc/aplicar_mutaciones'),
      ),
    ).toBe(true);
    expect(esUrlApiExcluidaDeCacheSw(new URL('https://xyzcompany.supabase.co/auth/v1/token'))).toBe(
      true,
    );
    expect(
      esUrlApiExcluidaDeCacheSw(
        new URL('https://xyzcompany.supabase.co/functions/v1/invitar-usuario'),
      ),
    ).toBe(true);
    expect(esUrlApiExcluidaDeCacheSw(new URL('https://mapcolor.pages.dev/assets/app.js'))).toBe(
      false,
    );
  });
});
