# Plan de Tareas Atómicas (TDD): Mapcolor Core

| Campo | Valor |
|---|---|
| Feature | `001-mapcolor-core` |
| Especificación | [`spec.md`](./spec.md) v1.3 (`RF-1` a `RF-12`, `RNF-1` a `RNF-12`, `CL-1` a `CL-35`) |
| Plan técnico | [`plan.md`](./plan.md) v1.3 |
| Constitución | [`docs/constitution.md`](../../docs/constitution.md) |
| Total de tareas | **40 tareas atómicas** (`< 30 min` cada una), ordenadas estrictamente por dependencia |

## Protocolo de Ejecución Obligatorio (`AGENTS.md` + Constitución §6)

1. Implementar **UNA sola tarea a la vez** en orden estricto de dependencias.
2. **Ciclo TDD**: escribir primero la prueba automatizada (ver que falle), implementar el código mínimo necesario sin `any` ni valores pedagógicos quemados, y pasar todas las pruebas.
3. Verificar siempre antes de cerrar la tarea: `npm run test` y `npx tsc --noEmit && npm run lint` en verde (y `supabase test db` en tareas SQL/RLS).
4. Marcar `[x]` en este archivo y **detenerse** para revisión.

---

## Fase 1 — Scaffolding, PWA Base, Tests y Contratos de Dominio

- [x] **T1 — Inicializar proyecto React 18 + TypeScript `strict` + Vite + Tailwind CSS**
  - **Depende de:** ninguna
  - **Cubre:** `RNF-1`, `RNF-11`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/ui/estilos/index.css`
  - **Hecho cuando:** `tsconfig.json` tiene `"strict": true`, `"noUncheckedIndexedAccess": true` y `"exactOptionalPropertyTypes": true`, y tanto `npx tsc --noEmit` como `npm run build` terminan con código `0`.

- [x] **T2 — Configurar Vitest (`fake-indexeddb`, cobertura `≥ 90 %`) y ESLint con fronteras de capas**
  - **Depende de:** `T1`
  - **Cubre:** `RNF-1`, `RNF-9`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `vitest.config.ts`, `eslint.config.js`, `src/__tests__/arquitectura.smoke.test.ts`
  - **Hecho cuando:** `npm run lint` falla si se introduce `any` o si `src/motor/` importa React/Supabase/Dexie, y `npm run test` ejecuta el test humo en verde.

- [x] **T3 — Configurar PWA con Service Worker (`injectManifest`) y reglas Cloudflare Pages**
  - **Depende de:** `T2`
  - **Cubre:** `RF-8.1`, `RNF-3`, `RNF-5`, `RNF-12`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/offline/sw/service-worker.ts`, `public/manifest.webmanifest`, `public/_headers`, `public/_redirects`, `src/offline/__tests__/sw-config.test.ts`
  - **Hecho cuando:** `npm run build` genera el manifiesto PWA y el Service Worker con precache de assets (excluyendo rutas `*.supabase.co`), y `_headers` / `_redirects` configuran `no-cache` para `sw.js` y fallback SPA `200`.

- [x] **T4 — Definir contratos puros, IDs con marca y tipo `Result<T, E>` en `src/dominio/`**
  - **Depende de:** `T2`
  - **Cubre:** `RF-1.1`, `RF-3.1`, `RF-4.1`, `RF-5.1`, `RF-6.1`, `RNF-1`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/dominio/ids.ts`, `src/dominio/resultado.ts`, `src/dominio/catalogos.ts`, `src/dominio/instrumento.ts`, `src/dominio/escala.ts`, `src/dominio/respuesta.ts`, `src/dominio/reportes.ts`, `src/dominio/__tests__/resultado.test.ts`
  - **Hecho cuando:** `src/dominio/` no tiene ninguna dependencia externa, sus helpers `ok`/`err` pasan pruebas unitarias y `npx tsc --noEmit && npm run lint` están en verde.

---

## Fase 2 — Migraciones SQL en Supabase, Políticas RLS, Triggers y RPCs

- [x] **T5 — Crear migración SQL de estructura institucional, usuarios, aulas y matrículas**
  - **Depende de:** `T4`
  - **Cubre:** `RF-1.1`, `RF-1.8`, `RF-2.1`, `RF-2.2`, `RF-2.3`, `RF-2.4`, `RF-2.5`, `RNF-6`, `CL-35`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `supabase/config.toml`, `supabase/migrations/0001_estructura_institucional.sql`, `supabase/tests/01_estructura.test.sql`
  - **Hecho cuando:** la migración crea los enums base y las tablas `instituciones`, `perfiles_usuario`, `usuarios_roles`, `periodos`, `niveles`, `grados`, `areas`, `aulas`, `docentes_aulas`, `estudiantes` (`codigo` opcional) y `matriculas` con claves foráneas compuestas `(institucion_id, id)`, y `supabase test db` pasa validando unicidad de aula y rechazo de FKs cruzadas entre colegios.

- [x] **T6 — Crear migración SQL de instrumentos, escalas, evaluaciones, respuestas e idempotencia**
  - **Depende de:** `T5`
  - **Cubre:** `RF-3.1`, `RF-3.2`, `RF-3.3`, `RF-3.4`, `RF-3.9`, `RF-3.10`, `RF-4.1`, `RF-6.1`, `RF-8.4`, `RNF-6`, `RNF-10`, `CL-24`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `supabase/migrations/0002_instrumentos_y_respuestas.sql`, `supabase/tests/02_instrumentos_checks.test.sql`
  - **Hecho cuando:** existen las tablas `instrumentos` (`tipo_motor`, `permite_parcial`, `peso_parcial NUMERIC(4,2) DEFAULT 0 CHECK (0 <= peso_parcial < 1)`, `umbral_critico DEFAULT 50.00`), `instrumentos_grados`, `agrupadores` (1 nivel plano), `items_criterios`, `valores_item`, `valores_rubrica`, `escalas_logro`, `niveles_logro`, `evaluaciones_aula`, `respuestas_estudiantes` (`client_mutation_id`), `mutaciones_aplicadas` y `auditoria`, y pgTAP confirma que se rechazan `peso_parcial >= 1` y símbolos/alias duplicados (`CL-24`).

- [x] **T7 — Implementar funciones auxiliares SQL para aislamiento multi-tenant y `(aula + área)` en RLS**
  - **Depende de:** `T6`
  - **Cubre:** `RF-1.2`, `RF-1.3`, `RF-1.8`, `RF-1.9`, `RF-1.10`, `RNF-6`
  - **Modelo recomendado:** `Claude Opus`
  - **Archivos:** `supabase/migrations/0003_funciones_rls.sql`, `supabase/tests/03_funciones_rls.test.sql`
  - **Hecho cuando:** las funciones `institucion_activa_jwt`, `es_miembro_activo`, `es_admin`, `es_docente`, `docente_tiene_aula`, `docente_tiene_evaluacion`, `evaluacion_abierta` y `matricula_pertenece_evaluacion` están creadas con `SECURITY DEFINER SET search_path = ''` y pasan tests pgTAP con JWTs simulados de distintos colegios y áreas.

- [x] **T8 — Aplicar políticas RLS estrictas (`ENABLE` + `FORCE`) en las 22 tablas para `ADMIN` y `DOCENTE`**
  - **Depende de:** `T7`
  - **Cubre:** `RF-1.2`, `RF-1.3`, `RF-1.4`, `RF-1.5`, `RF-1.6`, `RF-1.8`, `RF-1.10`, `RF-2.8`, `RF-7.7`, `RF-11.5`, `RNF-6`, `CL-20`, `CL-33`
  - **Modelo recomendado:** `Claude Opus`
  - **Archivos:** `supabase/migrations/0004_politicas_rls.sql`, `supabase/tests/04_politicas_rls.test.sql`
  - **Hecho cuando:** `supabase test db` demuestra que `anon` no lee nada, un `ADMIN` del colegio X ve `0` filas del colegio Y (`CL-20`), un `DOCENTE` solo lee/escribe su `(aula + área)` y pierde acceso al instante tras revocar `docentes_aulas` (`RF-1.6`), un `DOCENTE` no puede modificar instrumentos/escalas (`RF-1.4`) y un `ADMIN` es rechazado al intentar `INSERT/UPDATE` en `respuestas_estudiantes` (`RF-7.7`).

- [x] **T9 — Crear triggers de bloqueo estructural desde `PUBLICADO`, último `ADMIN` y auditoría**
  - **Depende de:** `T8`
  - **Cubre:** `RF-2.9`, `RF-3.5`, `RF-3.6`, `RF-3.7`, `RF-4.7`, `CL-15`, `CL-27`, `CL-31`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `supabase/migrations/0005_triggers_integridad_auditoria.sql`, `supabase/tests/05_triggers.test.sql`
  - **Hecho cuando:** pgTAP verifica que no se puede desactivar al último `ADMIN` activo (`CL-27`), que al salir de `BORRADOR` se bloquean cambios en ítems/puntajes/`permite_parcial`/pesos de rúbrica y `DELETE` físico incluso con `0` respuestas (`CL-31`), que cambiar el dominio en `BORRADOR` marca `escalas_logro.invalida = true` (`RF-4.7`) y que cambios en escala/umbral/`peso_parcial` quedan grabados en `auditoria` (`CL-15`).

- [x] **T10 — Implementar RPCs de sesión multi-colegio, ciclo de vida de instrumentos y reportes `ADMIN`**
  - **Depende de:** `T9`
  - **Cubre:** `RF-1.9`, `RF-2.7`, `RF-3.5`, `RF-3.6`, `RF-3.8`, `RF-4.4`, `RF-4.5`, `RF-4.6`, `RF-4.7`, `RF-7.8`, `RF-11.3`, `RF-11.4`, `RF-11.5`, `RF-11.7`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `supabase/migrations/0006_rpc_gestion_y_reportes.sql`, `supabase/tests/06_rpc_gestion.test.sql`
  - **Hecho cuando:** `seleccionar_institucion_activa`, `aceptar_invitacion`, `publicar_instrumento` (validando continuidad de escala y creando `evaluaciones_aula`), `duplicar_instrumento`, `cerrar_instrumento`, `reabrir_instrumento` (exigiendo motivo) y `obtener_comparativo_admin` / `obtener_consolidado_admin` (lanzando `insufficient_privilege` a `DOCENTE`) pasan su suite pgTAP.

- [x] **T11 — Implementar RPC de SyncQueue `aplicar_mutaciones` (idempotencia, guardia de reloj y LWW)**
  - **Depende de:** `T10`
  - **Cubre:** `RF-2.5`, `RF-8.4`, `RF-8.6`, `RF-8.7`, `CL-8`, `CL-11`, `CL-12`, `CL-13`, `CL-14`, `CL-29`
  - **Modelo recomendado:** `Claude Opus`
  - **Archivos:** `supabase/migrations/0007_rpc_aplicar_mutaciones.sql`, `supabase/tests/07_aplicar_mutaciones.test.sql`
  - **Hecho cuando:** pgTAP comprueba que reenviar el mismo `client_mutation_id` devuelve `DUPLICADA` sin alterar datos (`CL-11`), una marca `> now() + 5 min` devuelve `RELOJ_ADELANTADO` sin marcarse aplicada (`CL-12`), conflictos en la misma celda aplican LWW auditando la perdedora, un estudiante pasado a `RETIRADO` guarda histórico (`CL-29`) y permisos/cierres inválidos devuelven `RECHAZADA` con motivo exacto (`CL-13`, `CL-14`).

- [x] **T12 — Crear semillas editables de escalas MINEDU/CNEB y Edge Functions de aprovisionamiento e invitación**
  - **Depende de:** `T10`
  - **Cubre:** `RF-2.6`, `RF-2.7`, `RF-4.2`, `S-4`, `CL-33`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `supabase/plantillas/semillas_institucion.sql`, `supabase/seed.sql`, `supabase/functions/aprovisionar-institucion/index.ts`, `supabase/functions/invitar-usuario/index.ts`
  - **Hecho cuando:** `aprovisionar-institucion` crea una institución con su primer `ADMIN` activo y siembra plantillas editables (Motor A 3/4 niveles, Motor B 3 letras `C..A` y 4 letras `C..AD`, umbral `50 %`), e `invitar-usuario` registra membresías en `PENDIENTE` sin revelar si el correo existe en otro colegio (`CL-33`).

---

## Fase 3 — Motor Analítico Puro (`src/motor/`)

- [x] **T13 — Implementar aritmética entera en centésimas/diezmilésimas y redondeo mitad hacia arriba**
  - **Depende de:** `T4`
  - **Cubre:** `RNF-10`, `CL-30`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/motor/__tests__/decimal.test.ts`, `src/motor/decimal.ts`
  - **Hecho cuando:** `aCent`, `divRedondeada` y `formatearCent` convierten y dividen enteros sin coma flotante intermedia, resolviendo `5/3 -> 167 ('1.67')` y `2.505 -> 251 ('2.51')` con `100 %` de tests unitarios en verde.

- [x] **T14 — Implementar validador de rangos continuos, clasificador MINEDU (`≤`) y compatibilidad de escalas**
  - **Depende de:** `T13`
  - **Cubre:** `RF-4.1`, `RF-4.3`, `RF-4.4`, `RF-4.5`, `RF-4.6`, `RF-4.7`, `RF-11.7`, `CL-1`, `CL-2`, `CL-3`, `CL-4`, `CL-23`, `CL-30`, `CL-34`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/motor/__tests__/escalas.test.ts`, `src/motor/__tests__/fixtures/rangos-paridad.json`, `src/motor/escalas/validarRangos.ts`, `src/motor/escalas/clasificarNivel.ts`, `src/motor/escalas/compatibilidad.ts`
  - **Hecho cuando:** `validarRangos` rechaza solapamientos (`CL-1`), huecos (`CL-2`) y dominios degenerados (`CL-23`), `clasificarNivel` aplica `[mín, máx]` al primer nivel y `(mín, máx]` a los siguientes (`2.50` en `(1.50, 2.50] -> Proceso`, `7` en `(6, 7] -> Logrado`, `CL-3`, `CL-4`), y pasan las pruebas por propiedades con `fast-check`.

- [x] **T15 — Implementar Motor A (`motorItems.ts`) con `peso_parcial`, `permite_parcial`, conteos y agrupadores**
  - **Depende de:** `T14`
  - **Cubre:** `RF-3.3`, `RF-5.1`, `RF-5.2`, `RF-5.3`, `RF-5.4`, `RF-5.5`, `RF-5.6`, `RF-5.7`, `CL-5`, `CL-6`, `CL-7`, `CL-8`, `CL-10`, `CL-22`, `CL-26`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/motor/__tests__/motorItems.test.ts`, `src/motor/motorItems.ts`
  - **Hecho cuando:** calcula conteos por estudiante (`Adecuadas`, `Parciales`, `Inadecuadas`, `Omitidas`), puntaje ponderado con `peso_parcial` (`0`, `0.50`, etc.), rechaza `PARCIAL` si `permite_parcial = false` (`CL-8`), diferencia `OMITIDA` de vacía (`CL-7`), maneja `SIN_EVALUAR`/`INCOMPLETO`/`RETIRADO`, agrupa por Competencia/Tipo de texto (`CL-26`) y marca ítems críticos con comparación estricta `< umbral` (`CL-22`).

- [x] **T16 — Implementar Motor B (`motorRubrica.ts`) con escala literal dinámica y `% de logro normalizado`**
  - **Depende de:** `T14`
  - **Cubre:** `RF-6.1`, `RF-6.2`, `RF-6.3`, `RF-6.4`, `RF-6.5`, `RF-6.6`, `RF-6.7`, `CL-5`, `CL-6`, `CL-10`, `CL-19`, `CL-22`, `CL-23`, `CL-26`, `CL-30`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/motor/__tests__/motorRubrica.test.ts`, `src/motor/motorRubrica.ts`
  - **Hecho cuando:** calcula conteos por letra, promedio por estudiante y por Capacidad (tanto en rúbricas de 3 letras `C=1..A=3` como de 4 letras `C=1..AD=4` y pesos no consecutivos `0, 2, 3, 5`, `CL-19`), normaliza el `% de logro` de cada criterio con promedio equivalente y clasifica sin contradicción visual (`CL-30`).

- [x] **T17 — Implementar fachada común `calcularMapaCalor()` y `resumenAula` con benchmark `< 100 ms`**
  - **Depende de:** `T15`, `T16`
  - **Cubre:** `RF-5.7`, `RF-6.7`, `RF-7.2`, `RNF-2`, `RNF-9`, `CL-5`, `CL-6`, `CL-9`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/motor/__tests__/mapaCalor.test.ts`, `src/motor/motor.ts`, `src/motor/resumenAula.ts`, `src/motor/mapaCalor.ts`
  - **Hecho cuando:** `calcularMapaCalor` unifica Motor A y Motor B, excluye `SIN_EVALUAR`, `INCOMPLETO` y `RETIRADO` del denominador porcentual de niveles devolviendo `SIN_DATOS` si `completos = 0` (`CL-9`), y procesa `45 estudiantes × 60 ítems` en `< 25 ms` en Vitest con cobertura de `src/motor/` `≥ 90 %`.

- [x] **T18 — Implementar agregador comparativo (`1.° A vs. 1.° B`, grados/niveles) y consolidados para `ADMIN`**
  - **Depende de:** `T17`
  - **Cubre:** `RF-11.3`, `RF-11.4`, `RF-11.6`, `RF-11.7`, `CL-34`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/motor/__tests__/comparativoConsolidado.test.ts`, `src/motor/comparativo.ts`, `src/motor/consolidado.ts`
  - **Hecho cuando:** `compararSecciones` calcula resultados lado a lado y el total agrupado (*pooled*) del grado, `compararGrupos` separa distribuciones cuando las escalas son incompatibles (`CL-34`) y `consolidarEvaluaciones` filtra por periodo, nivel, área, grado e instrumento sin mezclar escalas distintas.

- [x] **T19 — Implementar generador puro de series y geometría vectorial de barras (`graficos.ts`)**
  - **Depende de:** `T17`
  - **Cubre:** `RF-11.1`, `RF-11.2`, `RF-11.6`, `RF-12.4`, `CL-9`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/motor/__tests__/graficos.test.ts`, `src/motor/graficos.ts`
  - **Hecho cuando:** genera series y coordenadas vectoriales deterministas para el gráfico de Niveles de Logro y el gráfico por Pregunta/Criterio/Agrupador (con ordenamiento de menor a mayor logro, línea de umbral crítico y estado vacío `"Sin datos"`).

---

## Fase 4 — Capa Offline-First (`IndexedDB + SyncQueue`) y Transporte

- [x] **T20 — Configurar cliente tipado Supabase y adaptador de transporte de sincronización**
  - **Depende de:** `T11`
  - **Cubre:** `RF-1.1`, `RF-8.3`, `RF-8.9`, `RNF-1`, `RNF-5`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/supabase/tipos.generados.ts`, `src/supabase/cliente.ts`, `src/supabase/api/sincronizacion.ts`, `src/supabase/__tests__/sincronizacion.api.test.ts`
  - **Hecho cuando:** `cliente.ts` expone el cliente tipado usando únicamente `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`, y `sincronizacion.ts` encapsula `descargarSnapshotAula` e invocación de `aplicar_mutaciones` tras una interfaz inyectable testeada con mocks.

- [x] **T21 — Implementar esquema IndexedDB Dexie aislado por `(usuario_id, institucion_id)` y monitor de cuota**
  - **Depende de:** `T4`
  - **Cubre:** `RF-1.7`, `RF-8.2`, `RF-8.9`, `RNF-8`, `CL-18`, `CL-21`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/offline/__tests__/gestorDb.test.ts`, `src/offline/db/esquema.ts`, `src/offline/db/gestorDb.ts`, `src/offline/db/repositorios/index.ts`, `src/offline/almacenamiento.ts`
  - **Hecho cuando:** `gestorDb` abre instancias físicamente separadas `mapcolor_${usuarioId}_${institucionId}` sin mezclar datos al cambiar de colegio (`CL-21`), y `almacenamiento.ts` detecta falta de cuota o indisponibilidad de IndexedDB devolviendo error tipado (`CL-18`).

- [x] **T22 — Implementar escritura transaccional y compactación de SyncQueue (`registrarMutacion.ts`)**
  - **Depende de:** `T21`
  - **Cubre:** `RF-8.2`, `RNF-9`, `CL-18`
  - **Modelo recomendado:** `Claude Opus`
  - **Archivos:** `src/offline/__tests__/registrarMutacion.test.ts`, `src/offline/cola/registrarMutacion.ts`
  - **Hecho cuando:** cada cambio escribe atómicamente en `respuestas` y `outbox` con `client_mutation_id` (UUID v4), compacta ediciones repetidas sobre una celda `PENDIENTE` sin tocar entradas `EN_VUELO`, y bloquea sin pérdida silenciosa ante `QuotaExceededError` (`CL-18`).

- [x] **T23 — Implementar algoritmos puros de SyncQueue: `backoff` exponencial con jitter y `fusionarSnapshot`**
  - **Depende de:** `T21`
  - **Cubre:** `RF-3.7`, `RF-8.8`, `RF-8.9`, `RNF-9`
  - **Modelo recomendado:** `Claude Opus`
  - **Archivos:** `src/offline/__tests__/backoffYFusion.test.ts`, `src/offline/cola/backoff.ts`, `src/offline/cola/fusionarSnapshot.ts`
  - **Hecho cuando:** `calcularBackoffMs` respeta el tope de `300 s` con jitter y `fusionarSnapshot` actualiza respuestas e instrumento desde el servidor preservando intacta cualquier celda que tenga mutaciones locales en `outbox`.

- [x] **T24 — Implementar orquestador SyncQueue (`motorSync.ts`) y respaldo/cierre seguro (`respaldoLocal.ts`)**
  - **Depende de:** `T20`, `T22`, `T23`
  - **Cubre:** `RF-8.3`, `RF-8.4`, `RF-8.5`, `RF-8.6`, `RF-8.7`, `RF-8.8`, `RF-8.9`, `RF-8.10`, `RNF-8`, `RNF-9`, `CL-11`, `CL-12`, `CL-13`, `CL-14`, `CL-29`, `CL-32`
  - **Modelo recomendado:** `Claude Opus`
  - **Archivos:** `src/offline/__tests__/motorSync.test.ts`, `src/offline/cola/motorSync.ts`, `src/offline/respaldoLocal.ts`
  - **Hecho cuando:** `motorSync` coordina lotes con exclusión entre pestañas, limpia `APLICADA`/`DUPLICADA`/`DESCARTADA_LWW`, conserva en cola y alerta ante `RELOJ_ADELANTADO` (`CL-12`), mueve `RECHAZADA` a la bandeja `"No sincronizados"` (`CL-13`, `CL-14`), reintenta ante fallos de red y supera `≥ 90 %` de cobertura en `src/offline/`.

---

## Fase 5 — Autenticación, Control de Acceso (`ADMIN` vs `DOCENTE`) y CRUD Administrativo

- [x] **T25 — Implementar servicio de Auth, sesión offline, selección de institución activa e invitaciones**
  - **Depende de:** `T20`, `T24`
  - **Cubre:** `RF-1.1`, `RF-1.5`, `RF-1.7`, `RF-1.9`, `RF-2.7`, `RF-2.8`, `RF-8.10`, `CL-21`, `CL-32`, `CL-33`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/supabase/__tests__/auth.test.ts`, `src/supabase/auth.ts`, `src/supabase/api/usuarios.ts`
  - **Hecho cuando:** permite iniciar sesión online, reanudar sesión válida sin red (`RF-1.7`), invocar `seleccionar_institucion_activa` seguido de `refreshSession()` (`RF-1.9`), aceptar invitaciones `PENDIENTE` (`CL-33`) y cerrar sesión de inmediato preservando la BD IndexedDB del usuario saliente (`CL-32`).

- [x] **T26 — Construir router, guardas de rol (`ADMIN`/`DOCENTE`) y pantallas de Login y Selección de Colegio**
  - **Depende de:** `T25`
  - **Cubre:** `RF-1.1`, `RF-1.5`, `RF-1.7`, `RF-1.9`, `RF-2.7`, `RF-11.5`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/ui/__tests__/guardasRol.test.tsx`, `src/ui/app/ProveedorSesion.tsx`, `src/ui/app/RouterApp.tsx`, `src/ui/paginas/auth/LoginPage.tsx`, `src/ui/paginas/auth/SeleccionInstitucionPage.tsx`, `src/ui/paginas/auth/InvitacionesPendientesPage.tsx`
  - **Hecho cuando:** un usuario sin membresía activa ve el aviso de contacto o sus invitaciones `PENDIENTE` (`RF-1.5`), un usuario multi-colegio puede elegir y cambiar de institución, y un `DOCENTE` no tiene acceso ni enlaces a rutas `/admin/*` (`RF-11.5`).

- [x] **T27 — Implementar API y pantalla `ADMIN` de Catálogos (periodos, niveles, grados y áreas)**
  - **Depende de:** `T26`
  - **Cubre:** `RF-2.1`, `RNF-11`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/supabase/api/estructura.ts`, `src/ui/paginas/admin/CatalogosPage.tsx`, `src/ui/__tests__/CatalogosPage.test.tsx`
  - **Hecho cuando:** el `ADMIN` puede crear, editar y archivar periodos, niveles, grados y áreas 100 % dinámicos en español CNEB sin constantes fijas en el código.

- [x] **T28 — Implementar pantallas `ADMIN` de Aulas, Estudiantes/Matrículas y Usuarios/Asignaciones**
  - **Depende de:** `T27`
  - **Cubre:** `RF-1.6`, `RF-2.2`, `RF-2.3`, `RF-2.4`, `RF-2.5`, `RF-2.7`, `RF-2.8`, `RF-2.9`, `CL-27`, `CL-35`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/ui/paginas/admin/AulasMatriculasPage.tsx`, `src/ui/paginas/admin/UsuariosPage.tsx`, `src/ui/__tests__/AulasUsuarios.test.tsx`
  - **Hecho cuando:** el `ADMIN` gestiona aulas (mostrando error claro ante duplicadas, `RF-2.4`), matricula o pasa estudiantes a `RETIRADO` con `código` opcional (`CL-35`), invita usuarios y asigna/retira docentes por aula general o por área específica (`RF-2.3`).

- [x] **T29 — Construir componente `EditorEscala` con validación en vivo de cortes MINEDU (`≤`)**
  - **Depende de:** `T14`, `T26`
  - **Cubre:** `RF-4.1`, `RF-4.2`, `RF-4.3`, `RF-4.4`, `RF-4.5`, `RF-4.6`, `RF-4.7`, `CL-1`, `CL-2`, `CL-23`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/ui/__tests__/EditorEscala.test.tsx`, `src/ui/componentes/EditorEscala/EditorEscala.tsx`
  - **Hecho cuando:** permite cargar plantillas sembradas (3 o 4 niveles), editar nombres/colores/límites a 2 decimales con notación `[mín, máx]` y `(mín, máx]`, y bloquea el guardado resaltando exactamente los niveles con hueco o solapamiento (`CL-1`, `CL-2`).

- [x] **T30 — Implementar CRUD `ADMIN` de Instrumentos (Motor A y B), agrupadores, criterios, umbrales y publicación**
  - **Depende de:** `T28`, `T29`
  - **Cubre:** `RF-1.4`, `RF-3.1`, `RF-3.2`, `RF-3.3`, `RF-3.4`, `RF-3.5`, `RF-3.6`, `RF-3.7`, `RF-3.8`, `RF-3.9`, `RF-3.10`, `RF-6.1`, `CL-8`, `CL-15`, `CL-24`, `CL-31`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/supabase/api/instrumentos.ts`, `src/ui/paginas/admin/InstrumentosPage.tsx`, `src/ui/paginas/admin/EditorInstrumentoPage.tsx`, `src/ui/__tests__/EditorInstrumento.test.tsx`
  - **Hecho cuando:** el `ADMIN` configura instrumentos Motor A (`permite_parcial`, `peso_parcial` en `[0, 0.99]`, etiquetas/símbolos/alias sin duplicados) y Motor B (letras y pesos), agrupadores planos, `umbral_critico`, publica/cierra/reabre (con motivo) y ve bloqueada la estructura tras publicar con botón *"Duplicar como nueva versión"* (`CL-31`).

---

## Fase 6 — Interfaz Interactiva del Mapa de Calor y Panel de Gráficos / Reportes

- [x] **T31 — Construir `IndicadorSync`, listado `MisAulasPage` con descarga offline y bandeja `NoSincronizadosPage`**
  - **Depende de:** `T24`, `T26`
  - **Cubre:** `RF-1.3`, `RF-8.5`, `RF-8.7`, `RF-8.9`, `RF-8.10`, `CL-12`, `CL-13`, `CL-14`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/ui/layouts/AppLayout.tsx`, `src/ui/componentes/IndicadorSync/IndicadorSync.tsx`, `src/ui/paginas/docente/MisAulasPage.tsx`, `src/ui/paginas/docente/NoSincronizadosPage.tsx`, `src/ui/__tests__/IndicadorSyncYBandeja.test.tsx`
  - **Hecho cuando:** al abrir un aula con red descarga su snapshot a IndexedDB (`RF-8.9`), la barra muestra estado de conexión, cantidad pendiente/rechazada y alerta si hay `RELOJ_ADELANTADO`, y la bandeja permite exportar a JSON o descartar con confirmación las mutaciones rechazadas (`RF-8.7`).

- [x] **T32 — Construir matriz responsiva del Mapa de Calor (`≥ 360 px`, tableta y PC) con resúmenes**
  - **Depende de:** `T17`, `T31`
  - **Cubre:** `RF-2.5`, `RF-7.1`, `RF-7.2`, `RF-7.5`, `RF-7.6`, `RF-7.7`, `RF-7.8`, `RNF-2`, `RNF-11`, `CL-5`, `CL-6`, `CL-26`, `CL-35`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/ui/componentes/MapaCalor/MatrizInteractiva.tsx`, `src/ui/componentes/MapaCalor/ResumenEstudiante.tsx`, `src/ui/componentes/MapaCalor/PieEstadisticasItems.tsx`, `src/ui/componentes/MapaCalor/TarjetasResumenAula.tsx`, `src/ui/paginas/docente/MapaCalorAulaPage.tsx`, `src/ui/__tests__/MatrizInteractiva.test.tsx`
  - **Hecho cuando:** renderiza columna de estudiantes y encabezados de agrupadores fijos (`sticky`), celdas coloreadas con símbolo/letra visible (WCAG 2.1 AA, `RF-7.6`), conteos por estudiante (`Adecuadas/Parciales/Inadecuadas/Omitidas` o letras), diferenciación de `RETIRADO`/`INCOMPLETO`/`SIN_EVALUAR`, resumen de aula y pie por ítem/agrupador.

- [x] **T33 — Implementar `SelectorRapido` táctil, navegación por teclado/alias y modo solo lectura (`< 100 ms`)**
  - **Depende de:** `T22`, `T32`
  - **Cubre:** `RF-5.1`, `RF-6.1`, `RF-7.3`, `RF-7.4`, `RF-7.7`, `RF-7.8`, `RNF-2`, `RNF-11`, `CL-8`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/ui/componentes/MapaCalor/SelectorRapido.tsx`, `src/ui/hooks/useAtajosMatriz.ts`, `src/ui/hooks/useMapaCalor.ts`, `src/ui/__tests__/InteraccionMapaCalor.test.tsx`
  - **Hecho cuando:** al tocar una celda o usar flechas + tecla de alias se encola en IndexedDB y se recalcula la matriz en `< 100 ms` (ocultando `Parcial` si `permite_parcial = false`, `CL-8`), y queda estrictamente en solo lectura si el rol es `ADMIN` o el instrumento está `CERRADO` (`RF-7.7`, `RF-7.8`).

- [x] **T34 — Construir panel de gráficos SVG del aula (Niveles de Logro e Ítems/Agrupadores críticos)**
  - **Depende de:** `T19`, `T32`
  - **Cubre:** `RF-11.1`, `RF-11.2`, `RF-11.6`, `RNF-11`, `CL-9`, `CL-22`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/ui/componentes/Graficos/GraficoBarrasNiveles.tsx`, `src/ui/componentes/Graficos/GraficoBarrasItems.tsx`, `src/ui/__tests__/GraficosAula.test.tsx`
  - **Hecho cuando:** ambos gráficos renderizan la geometría de `src/motor/graficos.ts` con etiquetas accesibles ARIA, colores de la escala, resaltado de críticos, interruptor para ordenar de menor a mayor desempeño y estado `"Sin datos"` cuando no hay evaluados (`CL-9`).

- [x] **T35 — Construir paneles `ADMIN` de Comparativo (`1.° A vs. 1.° B`, grados/niveles) y Consolidados**
  - **Depende de:** `T18`, `T30`, `T34`
  - **Cubre:** `RF-11.3`, `RF-11.4`, `RF-11.5`, `RF-11.6`, `RF-11.7`, `CL-34`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/supabase/api/reportesAdmin.ts`, `src/ui/paginas/admin/ComparativoPage.tsx`, `src/ui/paginas/admin/ConsolidadosPage.tsx`, `src/ui/__tests__/ComparativoConsolidados.test.tsx`
  - **Hecho cuando:** el `ADMIN` visualiza comparativos lado a lado entre secciones con total del grado, comparativos entre grados/niveles (separando escalas incompatibles, `CL-34`) y consolidados filtrables por periodo, nivel, área, grado e instrumento.

---

## Fase 7 — Plantilla Excel Oficial, Exportadores Excel/PDF y Verificación E2E

- [x] **T36 — Implementar firma SHA-256 y generador de plantilla Excel oficial con hoja oculta `_mapcolor_meta`**
  - **Depende de:** `T17`, `T21`
  - **Cubre:** `RF-9.1`, `RF-9.2`, `RF-9.3`, `RF-9.4`, `CL-8`, `CL-35`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/documentos/__tests__/generarPlantilla.test.ts`, `src/documentos/plantilla/contratoPlantilla.ts`, `src/documentos/plantilla/firma.ts`, `src/documentos/plantilla/generarPlantilla.ts`
  - **Hecho cuando:** genera un `.xlsx` válido (online y offline desde IndexedDB) con estudiantes activos (`código` opcional), columnas agrupadas, listas desplegables desde `_listas` (`veryHidden`, omitiendo `Parcial` si `permite_parcial = false`), protección de encabezados y hoja `_mapcolor_meta` (`veryHidden`) con firma `SHA-256`.

- [x] **T37 — Implementar lector, validador estricto, `diffPlantilla` y modal de carga con vista previa**
  - **Depende de:** `T22`, `T33`, `T36`
  - **Cubre:** `RF-10.1`, `RF-10.2`, `RF-10.3`, `RF-10.4`, `RF-10.5`, `RF-10.6`, `RNF-7`, `RNF-9`, `CL-16`, `CL-17`, `CL-25`, `CL-28`, `CL-35`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/documentos/__tests__/validarPlantilla.test.ts`, `src/documentos/plantilla/normalizarSimbolo.ts`, `src/documentos/plantilla/leerPlantilla.ts`, `src/documentos/plantilla/validarPlantilla.ts`, `src/documentos/plantilla/diffPlantilla.ts`, `src/ui/paginas/docente/CargaPlantillaModal.tsx`
  - **Hecho cuando:** rechaza archivos `> 5 MB`, no oficiales, con firma/versión inválida, columnas/filas alteradas o estudiantes `RETIRADO` listando todos los errores (`CL-16`, `CL-17`), normaliza equivalentes (`-`/`−`, `x`/`×`, `CL-25`), trata celdas vacías como `"sin cambios"` (`CL-28`), muestra vista previa y al confirmar encola mutaciones en `outbox` (`≥ 90 %` cobertura en validador).

- [x] **T38 — Implementar exportadores Excel coloreados (aula individual y libro multi-pestaña para `ADMIN`)**
  - **Depende de:** `T18`, `T35`
  - **Cubre:** `RF-12.1`, `RF-12.3`, `RF-12.4`, `RF-12.5`, `CL-35`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/documentos/__tests__/exportarExcel.test.ts`, `src/documentos/excel/exportarAulaExcel.ts`, `src/documentos/excel/exportarGradoExcel.ts`
  - **Hecho cuando:** exporta el `.xlsx` del aula con colores de mapa de calor, conteos por estudiante, resúmenes e indicador de pendientes offline (`RF-12.5`), exporta para `ADMIN` el libro con `Comparativo` + una pestaña por sección (`1.° A`, `1.° B`), y los tests verifican igualdad celda a celda contra `calcularMapaCalor`.

- [x] **T39 — Implementar exportador PDF A4 horizontal con tabla y gráficos vectoriales en Web Worker**
  - **Depende de:** `T19`, `T36`, `T38`
  - **Cubre:** `RF-12.2`, `RF-12.3`, `RF-12.4`, `RF-12.5`, `RNF-3`, `RNF-4`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `src/documentos/__tests__/exportarPdf.test.ts`, `src/documentos/pdf/dibujarBarrasPdf.ts`, `src/documentos/pdf/exportarPdf.ts`, `src/documentos/worker/documentos.worker.ts`, `src/ui/hooks/useDocumentosWorker.ts`
  - **Hecho cuando:** genera en un Web Worker (`< 5 s` sin bloquear el hilo principal) el PDF de aula y de comparativo/consolidado con fuente `NotoSans` (`√, ●, x, −`), membrete institucional, gráficos vectoriales idénticos a `graficos.ts`, tabla de críticos y mapa de calor paginado con carga diferida de `ExcelJS`/`jsPDF`.

- [x] **T40 — Ejecutar suite E2E Playwright (offline-to-online, plantilla y paridad) y auditoría PWA/Lighthouse**
  - **Depende de:** `T3`, `T37`, `T39`
  - **Cubre:** `RF-8.1`, `RF-8.3`, `RF-9.4`, `RF-10.5`, `RF-12.4`, `RF-12.5`, `RNF-3`, `RNF-5`, `RNF-11`, `RNF-12`, DoD `1` a `10`
  - **Modelo recomendado:** `Gemini`
  - **Archivos:** `playwright.config.ts`, `tests/e2e/offline-sync.spec.ts`, `tests/e2e/plantilla-y-exportacion.spec.ts`
  - **Hecho cuando:** Playwright pasa el escenario completo (docente marca sin red → recarga la PWA offline → reconecta → datos exactos en Supabase sin duplicados, validación de plantilla y paridad pantalla/Excel/PDF), `npm run test`, `npx tsc --noEmit`, `npm run lint` y `npm run build` están en verde y Lighthouse alcanza `≥ 90` en PWA, rendimiento y accesibilidad.

---

## Matriz Rápida de Cobertura `RF-1 .. RF-12` y Enrutamiento de Modelos

| Requisito | Tareas que lo implementan y verifican |
|---|---|
| **RF-1** (Auth, 2 roles, RLS multi-colegio y `aula+área`) | `T4`, `T5`, `T7`, `T8`, `T10`, `T20`, `T21`, `T25`, `T26`, `T28`, `T30`, `T31` |
| **RF-2** (Catálogos, aulas, estudiantes, invitaciones) | `T5`, `T8`, `T9`, `T10`, `T11`, `T12`, `T25`, `T26`, `T27`, `T28`, `T32` |
| **RF-3** (Instrumentos Motor A/B, `peso_parcial`, bloqueo) | `T4`, `T6`, `T9`, `T10`, `T15`, `T23`, `T30` |
| **RF-4** (Escalas de logro continuas y cortes MINEDU `≤`) | `T4`, `T6`, `T9`, `T10`, `T12`, `T14`, `T29` |
| **RF-5** (Motor A: ítems, conteos por alumno y críticos) | `T4`, `T15`, `T17`, `T33` |
| **RF-6** (Motor B: rúbrica, promedio y `% normalizado`) | `T4`, `T6`, `T16`, `T17`, `T30`, `T33` |
| **RF-7** (Mapa de calor responsivo, táctil/teclado, lectura) | `T8`, `T10`, `T17`, `T32`, `T33` |
| **RF-8** (PWA Offline-First, IndexedDB y SyncQueue) | `T3`, `T6`, `T11`, `T20`, `T21`, `T22`, `T23`, `T24`, `T25`, `T31`, `T40` |
| **RF-9** (Descarga de plantilla Excel oficial firmada) | `T36`, `T40` |
| **RF-10** (Carga validada, vista previa y encolado) | `T37`, `T40` |
| **RF-11** (Gráficos de aula, comparativos y consolidados) | `T8`, `T10`, `T14`, `T18`, `T19`, `T26`, `T34`, `T35` |
| **RF-12** (Exportación Excel coloreado/multi-hoja y PDF) | `T19`, `T38`, `T39`, `T40` |

* **Tareas con `Gemini` (34 tareas):** `T1–T6`, `T9–T10`, `T12–T21`, `T25–T40`.
* **Tareas con `Claude Opus` — exclusivamente RLS y SyncQueue (6 tareas):** `T7`, `T8` (RLS) y `T11`, `T22`, `T23`, `T24` (SyncQueue servidor y cliente).
