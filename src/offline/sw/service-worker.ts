/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
  type PrecacheEntry,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { esUrlApiExcluidaDeCacheSw } from './politicaCacheSw';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
clientsClaim();

const manejadorSpa = createHandlerBoundToURL('/index.html');
const rutaNavegacion = new NavigationRoute(manejadorSpa, {
  denylist: [/^\/auth\/v1/, /^\/rest\/v1/, /^\/functions\/v1/],
});

registerRoute(({ request, url }) => {
  if (esUrlApiExcluidaDeCacheSw(url)) {
    return false;
  }
  return request.mode === 'navigate';
}, rutaNavegacion.handler);

interface MensajeControlSw {
  readonly tipo?: string;
}

self.addEventListener('message', (evento: ExtendableMessageEvent) => {
  const datos = evento.data as MensajeControlSw | null;
  if (datos?.tipo === 'ACTIVAR_NUEVA_VERSION') {
    void self.skipWaiting();
  }
});
