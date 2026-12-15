# Plan Técnico de Implementación: Mapcolor Core

| Campo | Valor |
|---|---|
| Feature | `001-mapcolor-core` |
| Versión | 1.3 |
| Especificación base | [`spec.md`](./spec.md) v1.3 (`RF-1` a `RF-12`, `RNF-1` a `RNF-12`, `CL-1` a `CL-35`) |
| Constitución | [`docs/constitution.md`](../../docs/constitution.md) |
| Estado | Aprobado para generación de `tasks.md` |
| Fecha | 2026-12-14 |

> Este documento define **cómo** se construye lo especificado en `spec.md` respetando los 6 principios de `docs/constitution.md`. No contiene código de implementación: documenta arquitectura de capas, esquema PostgreSQL + RLS, firmas de contratos, pseudocódigo algorítmico, decisiones técnicas con alternativas descartadas y matriz de pruebas por `RF-x`.

---

## 0. Verificación Constitucional

| Principio | Cumplimiento en este plan | Sección |
|---|---|---|
| **§1 Stack Inmutable** | React 18 + TypeScript (`strict: true`) + Vite en Cloudflare Pages; Supabase (Auth, PostgreSQL, RLS, Edge Functions); Service Worker (Workbox) + IndexedDB (Dexie); ExcelJS (`.xlsx`) y jsPDF (PDF). | §1, §2, §4, §5 |
| **§2 Agnóstico al Nivel, Área y Escala** | Niveles, áreas, grados, preguntas, criterios, agrupadores, etiquetas/símbolos, pesos, escalas de logro y umbral crítico viven 100 % en base de datos; las plantillas iniciales se siembran como datos SQL al aprovisionar cada institución. | §2.3, §2.6, §3 |
| **§3 Offline-First en el Aula** | Escritura local transaccional en IndexedDB (`respuestas` + `outbox`) con `client_mutation_id` (UUID v4) y sincronización automática idempotente con retroceso exponencial. | §4 |
| **§4 Seguridad y Privilegios (RBAC + RLS)** | Exactamente 2 roles por institución (`ADMIN`, `DOCENTE`); `institucion_activa_id` fijado en JWT; FKs compuestas `(institucion_id, id)`; RLS forzado por rol y `(aula + área)`; `ADMIN` estrictamente solo lectura en respuestas. | §2.3–§2.6 |
| **§5 Motor Analítico Puro y Trazable** | `src/motor/` contiene únicamente funciones puras deterministas en punto fijo entero, sin dependencias de React, red ni almacenamiento, compartidas por UI, Excel y PDF. | §1.1, §3, §5 |
| **§6 Disciplina SDD y Test-First** | Cada módulo y suite de pruebas mapea explícitamente a `RF-1..RF-12` y `CL-1..CL-35` para ejecución TDD tarea por tarea en `tasks.md`. | §6.2, §7 |

---

## 1. Arquitectura y Estructura de Carpetas (`React + TypeScript strict`)

### 1.1 Separación de capas y regla de dependencias

```mermaid
flowchart TD
  UI["src/ui/ (React responsivo móvil/tableta/PC)"] --> MOTOR["src/motor/ (Funciones analíticas puras)"]
  UI --> OFFLINE["src/offline/ (IndexedDB + Cola Sync + Service Worker)"]
  UI --> DOCS["src/documentos/ (Plantilla/Exportación Excel y PDF)"]
  UI --> SUPA["src/supabase/ (Cliente tipado, Auth y RPC)"]
  DOCS --> MOTOR
  OFFLINE --> SUPA
  MOTOR --> DOM["src/dominio/ (Tipos estrictos, Ids marcados y Result)"]
  DOCS --> DOM
  OFFLINE --> DOM
  SUPA --> DOM
```

**Fronteras verificadas automáticamente en lint (`eslint-plugin-boundaries` + `@typescript-eslint/no-explicit-any: "error"`):**

| Capa | Puede importar | Prohibido importar |
|---|---|---|
| `src/dominio/` | Nada | Todo |
| `src/motor/` | `src/dominio/` | React, Dexie, Supabase, ExcelJS, jsPDF, DOM, `Date.now()`, `Math.random()` |
| `src/supabase/` | `src/dominio/` | React, Dexie, ExcelJS, jsPDF |
| `src/offline/` | `src/dominio/`, `src/supabase/` | React, `src/motor/`, ExcelJS, jsPDF |
| `src/documentos/` | `src/dominio/`, `src/motor/` | React, Supabase, Dexie |
| `src/ui/` | Todas las capas | — |

### 1.2 Árbol completo del repositorio

```text
Mapa_Calor/
├── AGENTS.md
├── docs/
│   └── constitution.md
├── specs/
│   └── 001-mapcolor-core/
│       ├── spec.md
│       ├── plan.md
│       └── tasks.md
├── index.html
├── package.json
├── tsconfig.json                      # strict: true, noUncheckedIndexedAccess, exactOptionalPropertyTypes
├── vite.config.ts                     # vite-plugin-pwa (injectManifest) + code-splitting
├── eslint.config.js                   # prohibido any + fronteras de arquitectura
├── vitest.config.ts                   # entorno unitario + fake-indexeddb + cobertura >= 90%
├── playwright.config.ts               # pruebas E2E offline/online y exportación
├── public/
│   ├── _headers                       # Cloudflare Pages: sw.js y manifest sin caché; assets immutable
│   ├── _redirects                     # SPA fallback: /* /index.html 200
│   ├── manifest.webmanifest
│   ├── icons/
│   └── fonts/                         # NotoSans-Regular/Bold.ttf (glifos √ ● x − y tildes para PDF)
├── src/
│   ├── main.tsx
│   ├── dominio/                       # Contratos puros sin dependencias externas
│   │   ├── ids.ts                     # Branded IDs: InstitucionId, PeriodoId, AulaId, InstrumentoId, MatriculaId...
│   │   ├── catalogos.ts               # Institucion, Periodo, Nivel, Grado, Area, Aula, PerfilUsuario, Membresia
│   │   ├── instrumento.ts             # TipoMotor, EstadoInstrumento, Instrumento, Agrupador, ItemCriterio, ValorItemConfig, ValorRubrica
│   │   ├── escala.ts                  # EscalaLogro, NivelLogro
│   │   ├── respuesta.ts               # ValorItem, CeldaRespuesta, MutacionRespuesta, MotivoRechazo
│   │   ├── reportes.ts                # ResultadoEstudiante, EstadisticaItem, ResumenAula, ResultadoComparativo
│   │   └── resultado.ts               # Result<T, E> y uniones discriminadas de error
│   ├── motor/                         # Motor analítico puro (RF-4, RF-5, RF-6, RF-11)
│   │   ├── decimal.ts                 # Punto fijo entero (centésimas/diezmilésimas) y divRedondeadaMitadArriba
│   │   ├── escalas/
│   │   │   ├── validarRangos.ts       # Validador continuo sin huecos ni solapamientos (RF-4.3 a RF-4.7)
│   │   │   ├── clasificarNivel.ts     # Regla MINEDU: [min, max] nivel 1 y (min, max] niveles siguientes
│   │   │   └── compatibilidad.ts      # sonEscalasCompatibles(a, b) para comparativos multi-grado (RF-11.7)
│   │   ├── motorItems.ts              # Motor A: conteo ponderado con peso_parcial y permite_parcial (RF-5)
│   │   ├── motorRubrica.ts            # Motor B: promedio C=1..AD=4 (o 3 letras) y % normalizado (RF-6)
│   │   ├── motor.ts                   # Interfaz común Motor<C> y fábrica por tipo_motor (RF-6.7)
│   │   ├── resumenAula.ts             # Distribución por nivel, SIN_EVALUAR, INCOMPLETO, RETIRADO e ítems críticos
│   │   ├── mapaCalor.ts               # Punto de entrada único calcularMapaCalor()
│   │   ├── comparativo.ts             # compararSecciones() (RF-11.3) y compararGrupos() grados/niveles (RF-11.7)
│   │   ├── consolidado.ts             # consolidarEvaluaciones() filtrable para ADMIN (RF-11.4)
│   │   ├── graficos.ts                # Series y geometría vectorial de barras reutilizada en SVG y PDF (RF-11.6)
│   │   └── __tests__/                 # Suites unitarias y de propiedades (fast-check)
│   ├── offline/                       # Capa Offline-First (RF-8)
│   │   ├── db/
│   │   │   ├── esquema.ts             # Definición Dexie versionada (stores e índices compuestos)
│   │   │   ├── gestorDb.ts            # Apertura aislada mapcolor_{usuarioId}_{institucionId} (CL-21, CL-32)
│   │   │   └── repositorios/          # catalogoRepo, instrumentosRepo, matriculasRepo, respuestasRepo, outboxRepo
│   │   ├── cola/
│   │   │   ├── registrarMutacion.ts   # Escritura transaccional + compactación por celda en outbox (RF-8.2)
│   │   │   ├── motorSync.ts           # Ciclo push/pull con Web Locks, manejo de RELOJ_ADELANTADO y rechazos
│   │   │   ├── backoff.ts             # Retroceso exponencial con jitter (puro, RF-8.8)
│   │   │   └── fusionarSnapshot.ts    # Fusión incremental servidor->local respetando celdas pendientes (puro)
│   │   ├── almacenamiento.ts          # storage.persist(), estimate(), bloqueo preventivo QuotaExceeded (CL-18)
│   │   ├── respaldoLocal.ts           # Exportación JSON de pendientes al cerrar sesión en PC compartida (RF-8.10)
│   │   ├── sw/
│   │   │   └── service-worker.ts      # Workbox precache del app shell + chunks diferidos + Background Sync
│   │   └── __tests__/
│   ├── supabase/                      # Cliente Supabase, Auth y adaptadores RPC (RF-1, RF-2, RF-3)
│   │   ├── cliente.ts                 # Instancia tipada con Database generada
│   │   ├── tipos.generados.ts         # Tipos generados desde el esquema PostgreSQL
│   │   ├── auth.ts                    # Login, membresías, seleccionarInstitucionActiva, cierre seguro (RF-1)
│   │   └── api/
│   │       ├── estructura.ts          # Periodos, niveles, grados, áreas, aulas, estudiantes, docentes_aulas
│   │       ├── usuarios.ts            # Invitaciones PENDIENTE, aceptación, activación/rol
│   │       ├── instrumentos.ts        # CRUD borrador, publicar, cerrar, reabrir, duplicar, escalas
│   │       ├── sincronizacion.ts      # descargarSnapshotAula, aplicarMutaciones (RPC)
│   │       └── reportesAdmin.ts       # obtenerComparativoAdmin, obtenerConsolidadoAdmin (RPC exclusivos ADMIN)
│   ├── documentos/                    # Módulo Excel y PDF (RF-9, RF-10, RF-12)
│   │   ├── plantilla/
│   │   │   ├── contratoPlantilla.ts   # Nombres de hojas, filas fijas y versión de formato
│   │   │   ├── normalizarSimbolo.ts   # Puro: equivalencias (-/—, x/×, mayúsculas, alias, CL-25)
│   │   │   ├── firma.ts               # Canonical JSON + SHA-256 vía WebCrypto (RF-9.2)
│   │   │   ├── generarPlantilla.ts    # ExcelJS: hoja Respuestas + _listas + _mapcolor_meta (veryHidden)
│   │   │   ├── leerPlantilla.ts       # ExcelJS -> objeto plano PlantillaLeida (sin fórmulas ni macros, RNF-7)
│   │   │   ├── validarPlantilla.ts    # Puro: acumula todos los errores con hoja, fila, columna y motivo (RF-10)
│   │   │   └── diffPlantilla.ts       # Puro: nuevas, modificadas, ignoradasEnBlanco, sinCambios (RF-10.4)
│   │   ├── excel/
│   │   │   ├── exportarAulaExcel.ts   # Mapa de calor coloreado + resúmenes + conteos por estudiante (RF-12.1)
│   │   │   └── exportarGradoExcel.ts  # Libro multi-pestaña ADMIN: Comparativo + hoja por sección (RF-12.3)
│   │   ├── pdf/
│   │   │   ├── exportarPdf.ts         # jsPDF + jspdf-autotable con corte horizontal de columnas (RF-12.2)
│   │   │   └── dibujarBarrasPdf.ts    # Render vectorial de la geometría de src/motor/graficos.ts
│   │   ├── worker/
│   │   │   └── documentos.worker.ts   # Ejecución pesada fuera del hilo principal (< 5 s sin bloquear UI, RNF-4)
│   │   └── __tests__/
│   └── ui/                            # Interfaz responsiva (celular >= 360px, tableta, PC)
│       ├── app/                       # Router, proveedores de sesión/institución, guardas de ruta por rol
│       ├── layouts/                   # Barra superior con IndicadorSync y selector de institución
│       ├── paginas/
│       │   ├── auth/                  # LoginPage, SeleccionInstitucionPage, InvitacionesPendientesPage
│       │   ├── docente/               # MisAulasPage, MapaCalorAulaPage, CargaPlantillaModal, NoSincronizadosPage
│       │   └── admin/                 # CatalogosPage, AulasMatriculasPage, UsuariosPage, InstrumentosPage,
│       │                              # EditorInstrumentoPage, ComparativoPage, ConsolidadosPage
│       ├── componentes/
│       │   ├── MapaCalor/             # MatrizInteractiva (sticky), CeldaValor, SelectorRapido, ResumenEstudiante,
│       │   │                          # PieEstadisticasItems, TarjetasResumenAula
│       │   ├── Graficos/              # GraficoBarrasNiveles, GraficoBarrasItems (SVG accesible WCAG AA)
│       │   ├── EditorEscala/          # Editor de intervalos MINEDU con validación en vivo
│       │   └── IndicadorSync/         # Estado online/offline, contador pendientes/rechazadas y alerta de reloj
│       ├── hooks/                     # useMapaCalor, useMotorSync, useAtajosMatriz, useDocumentosWorker
│       └── estilos/                   # Tailwind CSS + variables de tema UI (colores pedagógicos vienen de BD)
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   ├── 0001_tipos_y_esquema.sql
│   │   ├── 0002_funciones_rls.sql
│   │   ├── 0003_politicas_rls.sql
│   │   ├── 0004_triggers_integridad_y_auditoria.sql
│   │   └── 0005_rpc_negocio_y_sync.sql
│   ├── plantillas/
│   │   └── semillas_institucion.sql   # Plantillas iniciales editables (3/4 niveles, 3/4 letras, símbolos Motor A)
│   ├── seed.sql                       # Semilla local de desarrollo
│   ├── functions/
│   │   ├── aprovisionar-institucion/  # RF-2.6 (alta de colegio + primer ADMIN + semillas)
│   │   └── invitar-usuario/           # RF-2.7 (crea membresía PENDIENTE sin filtrar otros tenants)
│   └── tests/                         # Suites pgTAP de RLS, triggers y RPC
└── tests/
    └── e2e/                           # Playwright: flujo offline completo, plantilla Excel, paridad Excel/PDF
```

---

## 2. Esquema Relacional en Supabase PostgreSQL y Políticas RLS

### 2.1 Diagrama Entidad-Relación

```mermaid
erDiagram
  instituciones ||--o{ usuarios_roles : "membresías (ADMIN | DOCENTE)"
  perfiles_usuario ||--o{ usuarios_roles : "usuario_id"
  instituciones ||--o{ periodos : ""
  instituciones ||--o{ niveles : ""
  niveles ||--o{ grados : ""
  instituciones ||--o{ areas : ""
  periodos ||--o{ aulas : ""
  grados ||--o{ aulas : ""
  aulas ||--o{ docentes_aulas : ""
  perfiles_usuario ||--o{ docentes_aulas : "docente_id"
  areas |o--o{ docentes_aulas : "área opcional"
  instituciones ||--o{ estudiantes : ""
  estudiantes ||--o{ matriculas : ""
  aulas ||--o{ matriculas : ""
  instrumentos ||--o{ instrumentos_grados : ""
  instrumentos ||--o{ agrupadores : "1 nivel plano"
  agrupadores |o--o{ items_criterios : ""
  instrumentos ||--o{ items_criterios : ""
  instrumentos ||--o{ valores_item : "solo ITEMS"
  instrumentos ||--o{ valores_rubrica : "solo RUBRICA_CRITERIOS"
  instrumentos ||--|| escalas_logro : "escala propia"
  escalas_logro ||--o{ niveles_logro : ""
  instrumentos ||--o{ evaluaciones_aula : ""
  aulas ||--o{ evaluaciones_aula : ""
  evaluaciones_aula ||--o{ respuestas_estudiantes : ""
  matriculas ||--o{ respuestas_estudiantes : ""
  items_criterios ||--o{ respuestas_estudiantes : ""
  valores_rubrica |o--o{ respuestas_estudiantes : ""
```

### 2.2 Tipos enumerados de sistema

| Enum PostgreSQL | Valores | Propósito |
|---|---|---|
| `rol_usuario` | `'ADMIN'`, `'DOCENTE'` | Exactamente los 2 roles del dominio (`RF-1.1`). |
| `estado_membresia` | `'PENDIENTE'`, `'ACTIVA'`, `'INACTIVA'` | Ciclo de invitación con aceptación explícita (`RF-2.7`, `RF-2.8`). |
| `tipo_motor` | `'ITEMS'`, `'RUBRICA_CRITERIOS'` | Selección entre Motor A y Motor B (`RF-3.1`). |
| `estado_instrumento` | `'BORRADOR'`, `'PUBLICADO'`, `'CERRADO'` | Ciclo de vida del instrumento (`RF-3.5`). |
| `valor_item` | `'CORRECTA'`, `'PARCIAL'`, `'INCORRECTA'`, `'OMITIDA'` | Semántica fija de las 4 respuestas del Motor A (`S-6`). |
| `estado_matricula` | `'ACTIVO'`, `'RETIRADO'` | Estado del estudiante en el aula (`RF-2.2`, `RF-2.5`). |

*(Ningún nombre de nivel educativo, área curricular, letra de rúbrica ni nivel de logro es un `enum`, cumpliendo Constitución §2).*

### 2.3 Definición de tablas e integridad multi-institución

**Reglas globales de esquema (`RNF-6`, `RNF-10`):**
1. Clave primaria `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`, marcas `creado_en TIMESTAMPTZ NOT NULL DEFAULT now()` y `actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()`.
2. Toda tabla perteneciente a un colegio incluye `institucion_id UUID NOT NULL` y una restricción `UNIQUE (institucion_id, id)` para habilitar **claves foráneas compuestas `(institucion_id, <entidad>_id)`** en todas las tablas hijas, haciendo físicamente imposible enlazar registros entre instituciones distintas (*Cross-Tenant FK Injection*).
3. Todas las columnas decimales configurables usan escala exacta de **2 decimales** (`NUMERIC(*, 2)`).

| Tabla | Columnas principales | Restricciones, FKs compuestas e índices |
|---|---|---|
| **`instituciones`** | `id`, `nombre TEXT NOT NULL`, `codigo_modular TEXT`, `activo BOOLEAN NOT NULL DEFAULT true` | `UNIQUE (codigo_modular)`. Unidad de aislamiento (*tenant*). |
| **`perfiles_usuario`** | `id UUID PK REFERENCES auth.users(id) ON DELETE CASCADE`, `email TEXT NOT NULL`, `nombres TEXT NOT NULL`, `apellidos TEXT NOT NULL` | Perfil global del usuario autenticado; solo editable por su propio titular (`RF-2.8`). |
| **`usuarios_roles`** | `id`, `institucion_id`, `usuario_id UUID NOT NULL REFERENCES perfiles_usuario(id)`, `rol rol_usuario NOT NULL`, `estado estado_membresia NOT NULL DEFAULT 'PENDIENTE'` | `UNIQUE (institucion_id, usuario_id)` (**un único rol por institución**, `RF-1.1`). Índice `(usuario_id) WHERE estado = 'ACTIVA'`. |
| **`periodos`** | `id`, `institucion_id`, `nombre TEXT NOT NULL` (ej. `'2026'`), `fecha_inicio DATE`, `fecha_fin DATE`, `archivado BOOLEAN DEFAULT false` | `UNIQUE (institucion_id, nombre)`, `UNIQUE (institucion_id, id)`. |
| **`niveles`** | `id`, `institucion_id`, `nombre TEXT NOT NULL` (Primaria, Secundaria…), `orden INT NOT NULL`, `archivado BOOLEAN DEFAULT false` | `UNIQUE (institucion_id, nombre)`, `UNIQUE (institucion_id, id)`. |
| **`grados`** | `id`, `institucion_id`, `nivel_id UUID NOT NULL`, `nombre TEXT NOT NULL` (ej. `'1.°'`), `orden INT NOT NULL`, `archivado BOOLEAN DEFAULT false` | FK `(institucion_id, nivel_id) → niveles`; `UNIQUE (nivel_id, nombre)`, `UNIQUE (institucion_id, id)`. |
| **`areas`** | `id`, `institucion_id`, `nombre TEXT NOT NULL`, `archivado BOOLEAN DEFAULT false` | `UNIQUE (institucion_id, nombre)`, `UNIQUE (institucion_id, id)`. |
| **`aulas`** | `id`, `institucion_id`, `periodo_id UUID NOT NULL`, `grado_id UUID NOT NULL`, `seccion TEXT NOT NULL`, `archivado BOOLEAN DEFAULT false` | FKs compuestas a `periodos` y `grados`; `UNIQUE (institucion_id, periodo_id, grado_id, seccion)` (`RF-2.4`). |
| **`docentes_aulas`** | `id`, `institucion_id`, `aula_id UUID NOT NULL`, `docente_id UUID NOT NULL REFERENCES perfiles_usuario(id)`, `area_id UUID NULL` | FKs compuestas a `aulas` y `areas`; `UNIQUE NULLS NOT DISTINCT (aula_id, docente_id, area_id)`. `area_id IS NULL` = todas las áreas del aula (Primaria); con valor = área específica (Secundaria, `RF-2.3`). |
| **`estudiantes`** | `id`, `institucion_id`, `codigo TEXT NULL`, `apellidos TEXT NOT NULL`, `nombres TEXT NOT NULL` | Índice único parcial `UNIQUE (institucion_id, codigo) WHERE codigo IS NOT NULL` (`codigo` opcional, `RF-2.2`, `CL-35`). |
| **`matriculas`** | `id`, `institucion_id`, `aula_id UUID NOT NULL`, `estudiante_id UUID NOT NULL`, `orden_lista INT NOT NULL`, `estado estado_matricula NOT NULL DEFAULT 'ACTIVO'`, `fecha_retiro TIMESTAMPTZ NULL` | FKs compuestas a `aulas` y `estudiantes`; `UNIQUE (aula_id, estudiante_id)`. Conserva respuestas al pasar a `RETIRADO` (`RF-2.5`). |
| **`instrumentos`** | `id`, `institucion_id`, `periodo_id`, `nivel_id`, `area_id`, `nombre TEXT NOT NULL`, `tipo_motor tipo_motor NOT NULL`, `permite_parcial BOOLEAN NOT NULL DEFAULT true`, **`peso_parcial NUMERIC(4,2) NOT NULL DEFAULT 0`**, `umbral_critico NUMERIC(5,2) NOT NULL DEFAULT 50.00`, `estado estado_instrumento NOT NULL DEFAULT 'BORRADOR'`, `version_estructura INT NOT NULL DEFAULT 1`, `instrumento_origen_id UUID NULL` | `CHECK (peso_parcial >= 0 AND peso_parcial < 1)`, `CHECK (umbral_critico BETWEEN 0 AND 100)`, `CHECK ((tipo_motor = 'ITEMS' AND (permite_parcial OR peso_parcial = 0)) OR (tipo_motor = 'RUBRICA_CRITERIOS' AND NOT permite_parcial AND peso_parcial = 0))` (`RF-3.1`, `RF-3.3`). |
| **`instrumentos_grados`** | `institucion_id`, `instrumento_id`, `grado_id` | PK `(instrumento_id, grado_id)`; FKs compuestas a `instrumentos` y `grados`. |
| **`agrupadores`** | `id`, `institucion_id`, `instrumento_id UUID NOT NULL`, `tipo TEXT NOT NULL` (ej. `'Competencia'`, `'Tipo de texto'`, `'Capacidad'`), `nombre TEXT NOT NULL`, `orden INT NOT NULL` | **1 solo nivel plano** (`RF-3.2`, `RF-3.4`); FK compuesta a `instrumentos`; `UNIQUE (instrumento_id, orden)`. |
| **`items_criterios`** | `id`, `institucion_id`, `instrumento_id UUID NOT NULL`, `agrupador_id UUID NULL`, `codigo TEXT NOT NULL` (ej. `'P1'`, `'C1'`), `descripcion TEXT NOT NULL`, `puntaje_maximo NUMERIC(7,2) NOT NULL DEFAULT 1.00`, `orden INT NOT NULL` | FKs compuestas a `instrumentos` y `agrupadores`; `CHECK (puntaje_maximo >= 0.01)`; `UNIQUE (instrumento_id, codigo)`, `UNIQUE (instrumento_id, orden)`. |
| **`valores_item`** | `id`, `institucion_id`, `instrumento_id UUID NOT NULL`, `valor valor_item NOT NULL`, `etiqueta TEXT NOT NULL` (*Adecuadas, Parciales…*), `simbolo TEXT NOT NULL` (`√, ●, x, −`), `alias_captura TEXT NOT NULL`, `color CHAR(7) NOT NULL` | Solo `ITEMS` (`RF-3.9`, `RF-3.10`): `UNIQUE (instrumento_id, valor)`, `UNIQUE (instrumento_id, simbolo)`, índice único `(instrumento_id, upper(alias_captura))`, `CHECK (btrim(simbolo) <> '' AND btrim(alias_captura) <> '')` (`CL-24`). |
| **`valores_rubrica`** | `id`, `institucion_id`, `instrumento_id UUID NOT NULL`, `codigo TEXT NOT NULL` (`C, B, A, AD`), `etiqueta TEXT NOT NULL`, `peso NUMERIC(6,2) NOT NULL`, `color CHAR(7) NOT NULL`, `orden INT NOT NULL` | Solo `RUBRICA_CRITERIOS` (`RF-6.1`): `UNIQUE (instrumento_id, codigo)`, `UNIQUE (instrumento_id, peso)`, `UNIQUE (instrumento_id, orden)`. |
| **`escalas_logro`** | `id`, `institucion_id`, `instrumento_id UUID NULL`, `nombre TEXT NOT NULL`, `tipo_motor tipo_motor NOT NULL`, `es_plantilla BOOLEAN NOT NULL DEFAULT false`, `invalida BOOLEAN NOT NULL DEFAULT false` | `UNIQUE (instrumento_id) WHERE instrumento_id IS NOT NULL`. Las plantillas (`es_plantilla = true`, `instrumento_id IS NULL`) se clonan al crear cada instrumento para aislar cambios futuros (`RF-3.7`, `RF-4.2`, `RF-4.7`). |
| **`niveles_logro`** | `id`, `institucion_id`, `escala_id UUID NOT NULL`, `orden INT NOT NULL`, `nombre TEXT NOT NULL`, `abreviatura TEXT NOT NULL`, `color CHAR(7) NOT NULL`, `limite_inferior NUMERIC(10,2) NOT NULL`, `limite_superior NUMERIC(10,2) NOT NULL` | FK compuesta a `escalas_logro`; `UNIQUE (escala_id, orden)`, `CHECK (limite_inferior < limite_superior)` (`RF-4.1`). |
| **`evaluaciones_aula`** | `id`, `institucion_id`, `instrumento_id UUID NOT NULL`, `aula_id UUID NOT NULL`, `fecha_aplicacion DATE NULL` | FKs compuestas a `instrumentos` y `aulas`; `UNIQUE (instrumento_id, aula_id)`. Se genera automáticamente al publicar un instrumento para las aulas activas de sus grados aplicables. |
| **`respuestas_estudiantes`** | `id`, `institucion_id`, `evaluacion_aula_id UUID NOT NULL`, `matricula_id UUID NOT NULL`, `item_criterio_id UUID NOT NULL`, `valor_item valor_item NULL`, `valor_rubrica_id UUID NULL`, **`client_mutation_id UUID NOT NULL`**, `client_updated_at TIMESTAMPTZ NOT NULL`, `actualizado_por UUID NOT NULL REFERENCES perfiles_usuario(id)`, `dispositivo_id TEXT NOT NULL`, `actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()` | `UNIQUE (evaluacion_aula_id, matricula_id, item_criterio_id)`; `CHECK (NOT (valor_item IS NOT NULL AND valor_rubrica_id IS NOT NULL))` (ambos `NULL` = lápida de celda vaciada para LWW). Índice `(evaluacion_aula_id, actualizado_en)` para descarga incremental. |
| **`mutaciones_aplicadas`** | **`client_mutation_id UUID PRIMARY KEY`**, `institucion_id UUID NOT NULL`, `evaluacion_aula_id UUID NOT NULL`, `usuario_id UUID NOT NULL`, `resultado TEXT NOT NULL`, `aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()` | Libro histórico de idempotencia (`RF-8.4`, `CL-11`): garantiza que una mutación antigua reenviada siga reconociéndose como duplicada aunque la celda en `respuestas_estudiantes` ya tenga un `client_mutation_id` más nuevo. |
| **`auditoria`** | `id BIGINT GENERATED ALWAYS AS IDENTITY PK`, `institucion_id UUID NOT NULL`, `tabla TEXT NOT NULL`, `registro_id UUID NOT NULL`, `accion TEXT NOT NULL`, `usuario_id UUID NULL`, `antes JSONB`, `despues JSONB`, `motivo TEXT NULL`, `creado_en TIMESTAMPTZ NOT NULL DEFAULT now()` | Trazabilidad inmutable de cambios de configuración, reaperturas y descartes LWW (`RF-3.5`, `RF-3.7`, `RF-8.6`). |

### 2.4 Funciones auxiliares de seguridad para RLS

Definidas con `LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''` e invocando `(SELECT auth.uid())` y `(SELECT auth.jwt())` para evaluación única (*initPlan*) en PostgreSQL:

| Función | Lógica exacta | Requisito |
|---|---|---|
| `institucion_activa_jwt()` | Extrae `((SELECT auth.jwt()) -> 'app_metadata' ->> 'institucion_activa_id')::uuid`. Aísla la sesión a **un único colegio activo** a la vez. | `RF-1.8`, `RF-1.9` |
| `es_miembro_activo(p_inst uuid)` | `p_inst = institucion_activa_jwt()` **y** existe fila en `usuarios_roles` para `(SELECT auth.uid())` en `p_inst` con `estado = 'ACTIVA'`. | `RF-1.5`, `RF-1.10` |
| `es_admin(p_inst uuid)` | `es_miembro_activo(p_inst)` **y** `rol = 'ADMIN'`. | `RF-1.1`, `RF-1.4` |
| `es_docente(p_inst uuid)` | `es_miembro_activo(p_inst)` **y** `rol = 'DOCENTE'`. | `RF-1.1`, `RF-7.7` |
| `docente_tiene_aula(p_aula uuid)` | `es_docente(aula.institucion_id)` **y** existe `docentes_aulas` para `(p_aula, (SELECT auth.uid()))`. | `RF-1.3`, `RF-1.6` |
| `docente_tiene_evaluacion(p_eval uuid)` | `es_docente(eval.institucion_id)` **y** existe `docentes_aulas` en `eval.aula_id` donde `docentes_aulas.area_id IS NULL OR docentes_aulas.area_id = instrumento.area_id`. | `RF-1.3`, `RF-2.3` |
| `evaluacion_abierta(p_eval uuid)` | El `instrumento` asociado a `p_eval` tiene `estado = 'PUBLICADO'`. | `RF-3.5`, `RF-7.8` |
| `matricula_pertenece_evaluacion(p_mat uuid, p_eval uuid)` | `matriculas.aula_id = evaluaciones_aula.aula_id` (acepta `ACTIVO` y `RETIRADO` para no perder capturas offline previas al retiro, `CL-29`). | `RF-2.5`, `RF-8.7` |

### 2.5 Políticas RLS estrictas por rol y aula

`ALTER TABLE <tabla> ENABLE ROW LEVEL SECURITY;` y `ALTER TABLE <tabla> FORCE ROW LEVEL SECURITY;` en **las 22 tablas**. Ninguna política para rol `anon`.

| Tabla(s) | `SELECT` (`USING`) | `INSERT / UPDATE / DELETE` (`USING` & `WITH CHECK`) |
|---|---|---|
| `instituciones` | `es_miembro_activo(id)` o el usuario tiene membresía `ACTIVA`/`PENDIENTE` en `id` | **Ninguna** (alta exclusiva vía Edge Function `aprovisionar-institucion` con `service_role`, `RF-2.6`). |
| `perfiles_usuario` | `id = (SELECT auth.uid())` o comparte membresía `ACTIVA` en `institucion_activa_jwt()` | `INSERT/UPDATE`: solo `id = (SELECT auth.uid())` (`RF-2.8`). `DELETE`: ninguna. |
| `usuarios_roles` | `usuario_id = (SELECT auth.uid())` (permite ver sus invitaciones `PENDIENTE`) o `es_admin(institucion_id)` | `es_admin(institucion_id)` (y RPC `aceptar_invitacion` para el propio titular, `RF-2.7`). |
| `periodos`, `niveles`, `grados`, `areas` | `es_miembro_activo(institucion_id)` | Solo `es_admin(institucion_id)` (`RF-2.1`). |
| `aulas` | `es_admin(institucion_id) OR docente_tiene_aula(id)` | Solo `es_admin(institucion_id)` (`RF-1.3`, `RF-2.1`). |
| `docentes_aulas` | `es_admin(institucion_id) OR (es_docente(institucion_id) AND docente_id = (SELECT auth.uid()))` | Solo `es_admin(institucion_id)`. Al eliminar una fila, el acceso del docente cesa de inmediato (`RF-1.6`). |
| `estudiantes` | `es_admin(institucion_id)` o existe matrícula del estudiante en un aula con `docente_tiene_aula(aula_id)` | Solo `es_admin(institucion_id)` (`RF-2.2`). |
| `matriculas` | `es_admin(institucion_id) OR docente_tiene_aula(aula_id)` | Solo `es_admin(institucion_id)` (`RF-2.2`, `RF-2.5`). |
| `instrumentos`, `instrumentos_grados`, `agrupadores`, `items_criterios`, `valores_item`, `valores_rubrica`, `escalas_logro`, `niveles_logro` | `es_admin(institucion_id)` **o** (`es_docente(institucion_id)` y `instrumento.estado <> 'BORRADOR'` y existe `evaluaciones_aula` del instrumento con `docente_tiene_evaluacion(eval.id)`) | `INSERT/UPDATE`: **solo** `es_admin(institucion_id)` (`RF-1.4`). `DELETE` en `instrumentos`: `es_admin(institucion_id) AND estado = 'BORRADOR'` (`RF-3.5`). |
| `evaluaciones_aula` | `es_admin(institucion_id) OR docente_tiene_evaluacion(id)` | Solo vía RPC `publicar_instrumento` ejecutado por `ADMIN`. |
| `respuestas_estudiantes` | `es_admin(institucion_id) OR docente_tiene_evaluacion(evaluacion_aula_id)` | `INSERT/UPDATE`: **`es_docente(institucion_id)`** `AND docente_tiene_evaluacion(evaluacion_aula_id) AND evaluacion_abierta(evaluacion_aula_id) AND matricula_pertenece_evaluacion(matricula_id, evaluacion_aula_id)`. **`ADMIN` nunca escribe respuestas** (`RF-7.7`). `DELETE`: ninguna (vaciado por lápida `NULL`). |
| `mutaciones_aplicadas` | `usuario_id = (SELECT auth.uid()) OR es_admin(institucion_id)` | Ninguna directa (escrita únicamente por helper controlado dentro de `aplicar_mutaciones`). |
| `auditoria` | `es_admin(institucion_id)` | Ninguna directa (solo triggers/RPC). |

### 2.6 Triggers de integridad y funciones RPC

| Objeto PostgreSQL | Regla de negocio aplicada | Trazabilidad |
|---|---|---|
| Trigger `bloquear_estructura_publicada` | En cuanto `instrumentos.estado <> 'BORRADOR'` (incluso con `0` respuestas en servidor, `CL-31`), bloquea `DELETE` físico del instrumento y cualquier cambio estructural: agregar/eliminar/reordenar o cambiar `puntaje_maximo` en `items_criterios`, cambiar `tipo_motor`/`permite_parcial` y agregar/eliminar o cambiar códigos/pesos en `valores_rubrica`. En `BORRADOR`, incrementa `version_estructura` e invalida `escalas_logro.invalida = true` si cambió el dominio (`RF-4.7`). | `RF-3.5`, `RF-3.6`, `RF-4.7`, `CL-31` |
| Trigger `proteger_ultimo_admin` | Impide pasar a `INACTIVA`, eliminar o cambiar a `DOCENTE` la última membresía `ADMIN` en estado `ACTIVA` de una institución. | `RF-2.9`, `CL-27` |
| Trigger `auditar_configuracion` | Registra `antes` y `despues` en `auditoria` ante cambios en `instrumentos` (`peso_parcial`, `umbral_critico`, `estado`), `niveles_logro`, `valores_item`, `valores_rubrica`, `docentes_aulas` y `usuarios_roles`. | `RF-3.7`, `CL-15` |
| RPC `seleccionar_institucion_activa(p_inst)` | Verifica membresía `ACTIVA` del usuario en `p_inst` y graba `institucion_activa_id` en `auth.users.raw_app_meta_data` (el cliente ejecuta `refreshSession()` inmediatamente después). | `RF-1.8`, `RF-1.9` |
| RPC `aceptar_invitacion(p_membresia_id)` | Verifica `usuario_id = auth.uid()` y cambia `PENDIENTE → ACTIVA`. | `RF-2.7`, `CL-33` |
| RPC `publicar_instrumento(p_id)` | Solo `ADMIN`. Valida: `≥ 1` pregunta/criterio, escala continua sobre el dominio exacto (paridad SQL con `validarRangos`), símbolos/alias válidos (`Motor A`) o `≥ 2` letras con pesos distintos (`Motor B`, `CL-23`); pasa a `PUBLICADO` y crea `evaluaciones_aula`. | `RF-3.8`, `RF-4.4–4.7` |
| RPC `duplicar_instrumento(p_id)` | Solo `ADMIN`. Clona instrumento, agrupadores, preguntas/criterios, valores y escala en un nuevo `BORRADOR` con `instrumento_origen_id`. | `RF-3.6` |
| RPC `cerrar_instrumento(p_id)` / `reabrir_instrumento(p_id, p_motivo)` | Solo `ADMIN`. `reabrir_instrumento` exige `btrim(p_motivo) <> ''` y lo graba en `auditoria`. | `RF-3.5`, `RF-7.8` |
| RPC `aplicar_mutaciones(p_lote jsonb)` | `SECURITY INVOKER` (respeta RLS de `respuestas_estudiantes`). Procesa el lote offline con idempotencia por `client_mutation_id`, guardia de reloj y LWW (ver §4.4). | `RF-8.4`, `RF-8.6`, `RF-8.7` |
| RPC `obtener_comparativo_admin(...)` y `obtener_consolidado_admin(...)` | Verifican explícitamente `IF NOT es_admin(p_institucion_id) THEN RAISE EXCEPTION insufficient_privilege;` y entregan los datos multi-sección/grado/nivel para cálculo con el motor puro. | `RF-11.3`, `RF-11.4`, `RF-11.5`, `RF-11.7` |

---

## 3. Algoritmo del Motor de Cálculo Puro (`src/motor/`)

### 3.1 Aritmética entera sin redondeo intermedio y coherencia visual (`RNF-10`, `CL-30`)

1. **Representación en centésimas (`Cent`)**: todo puntaje, peso Parcial (`0.00..0.99`), peso de rúbrica, límite de rango y umbral crítico se convierte al ingresar al motor en entero exacto `x_cent = round(x * 100)`.
2. **Créditos en diezmilésimas (`Dm`)**: en Motor A, `puntaje_cent * peso_cent` (`CORRECTA` usa `100`, `PARCIAL` usa `0..99`) produce un entero exacto en diezmilésimas sin coma flotante.
3. **División entera con redondeo único mitad hacia arriba (`divRedondeada(num, den)`)**:
   ```text
   función divRedondeada(numerador ≥ 0, denominador > 0) → entero:
       cociente ← floor(numerador / denominador)
       resto    ← numerador mod denominador
       si resto * 2 ≥ denominador entonces devolver cociente + 1
       si no devolver cociente
   ```
4. **Coherencia visual-analítica**: las sumas se acumulan sin redondeo intermedio; el puntaje/promedio final del estudiante y el `% de logro` del ítem se obtienen en centésimas (`2` decimales) con `divRedondeada` **una sola vez**, y ese mismo entero en centésimas se usa tanto para clasificar en `niveles_logro` (`RF-4.3`) y comparar con `umbral_critico` (`RF-5.6`, `RF-6.6`) como para imprimir `0.00` en pantalla, Excel y PDF. Jamás puede mostrarse `1.67` con un nivel distinto al que corresponde a `1.67`.

### 3.2 Validador de rangos continuos MINEDU (`validarRangos` y `clasificarNivel`, `RF-4`)

**Semántica de intervalos MINEDU (`RF-4.3`):**
- Nivel `0` (inferior): cerrado en ambos extremos **`[inf_0, sup_0]`** (`inf_0 ≤ valor ≤ sup_0`).
- Niveles `i = 1 .. K-1`: semiabiertos por la izquierda **`(inf_i, sup_i]`** (*"mayor que `inf_i` y hasta `sup_i` inclusive, `≤`"*).

```text
función validarRangos(niveles[], dominio { minCent, maxCent }) → Result<NivelLogro[], ErrorRango[]>:
    errores ← []
    si longitud(niveles) < 2 → errores.agregar(CANTIDAD_NIVELES_INSUFICIENTE)
    si dominio.minCent ≥ dominio.maxCent → errores.agregar(DOMINIO_DEGENERADO)      // CL-23

    ordenados ← copia(niveles) ordenada por campo 'orden' ascendente
    para cada n en ordenados:
        si n.infCent ≥ n.supCent → errores.agregar(MIN_MAYOR_IGUAL_MAX, n.id)
        si n.infCent < dominio.minCent o n.supCent > dominio.maxCent:
            errores.agregar(FUERA_DE_DOMINIO, n.id)

    si ordenados[0].infCent ≠ dominio.minCent:
        errores.agregar(HUECO_INICIAL, dominio.minCent, ordenados[0].infCent)       // CL-2
    si ordenados[K-1].supCent ≠ dominio.maxCent:
        errores.agregar(HUECO_FINAL, ordenados[K-1].supCent, dominio.maxCent)       // CL-2

    para i desde 0 hasta K - 2:
        actual ← ordenados[i]; siguiente ← ordenados[i + 1]
        si siguiente.infCent < actual.infCent → errores.agregar(NIVELES_DESORDENADOS, actual.id, siguiente.id)
        si actual.supCent > siguiente.infCent → errores.agregar(RANGOS_SOLAPADOS, actual.id, siguiente.id) // CL-1
        si actual.supCent < siguiente.infCent → errores.agregar(HUECO_ENTRE_NIVELES, actual.supCent, siguiente.infCent) // CL-2

    si errores no está vacío → devolver Err(errores)
    devolver Ok(ordenados)

función clasificarNivel(valorCent, nivelesValidados[]) → NivelLogro:
    // Nivel 0 cubre [inf_0, sup_0]
    si valorCent ≥ nivelesValidados[0].infCent y valorCent ≤ nivelesValidados[0].supCent:
        devolver nivelesValidados[0]
    // Niveles 1..K-1 cubren (inf_i, sup_i] -> regla MINEDU "hasta sup_i inclusive" (CL-3, CL-4)
    para i desde 1 hasta K - 1:
        n ← nivelesValidados[i]
        si valorCent > n.infCent y valorCent ≤ n.supCent:
            devolver n
```

### 3.3 Motor A — Conteo ponderado por Ítems/Preguntas (`motorItems.ts`, `RF-5`)

- **Dominio de la escala**: `minCent = 0`, `maxCent = Σ item.puntajeMaximoCent`.
- **Valores habilitados**: `{ CORRECTA, PARCIAL, INCORRECTA, OMITIDA }` si `permiteParcial = true`; `{ CORRECTA, INCORRECTA, OMITIDA }` si `permiteParcial = false` (`CL-8`).

```text
función creditoDm(valor, item, config):
    según valor:
        CORRECTA   → item.puntajeMaximoCent * 100
        PARCIAL    → si !config.permiteParcial entonces Error(VALOR_PARCIAL_DESHABILITADO)
                     si no → item.puntajeMaximoCent * config.pesoParcialCent       // peso 0 -> 0 (CL-8)
        INCORRECTA → 0
        OMITIDA    → 0                                                             // cuenta como registrada (CL-7)

función calcularEstudianteItems(estudiante, items[], agrupadores[], celdas, config):
    si estudiante.estadoMatricula = 'RETIRADO' → devolver { estado: 'RETIRADO' }   // RF-2.5
    conteosPorValor ← inicializar en 0 para cada valor habilitado (Adecuadas, Parciales?, Inadecuadas, Omitidas)
    registradas ← 0; sumaDm ← 0

    para cada item en items:
        v ← celdas.obtener(estudiante.matriculaId, item.id)
        si v no es vacía:
            registradas ← registradas + 1
            conteosPorValor[v] ← conteosPorValor[v] + 1
            sumaDm ← sumaDm + creditoDm(v, item, config)

    si registradas = 0 → devolver { estado: 'SIN_EVALUAR', conteosPorValor }       // CL-5

    puntajeCent    ← divRedondeada(sumaDm, 100)
    maxTotalCent   ← Σ item.puntajeMaximoCent
    porcentajeCent ← divRedondeada(sumaDm * 100, maxTotalCent)                     // 0..10000 (0.00%..100.00%)
    porAgrupador   ← para cada agrupador (y grupo "Sin agrupador" si aplica, CL-26):
                         calcular { puntajeCent, porcentajeCent, registradas, total, provisional: reg < total }

    si registradas < longitud(items):
        devolver { estado: 'INCOMPLETO', conteosPorValor, puntajeCent, porcentajeCent,
                   registradas, total: longitud(items), nivel: null, porAgrupador } // CL-6

    nivel ← clasificarNivel(puntajeCent, config.niveles)
    devolver { estado: 'COMPLETO', conteosPorValor, puntajeCent, porcentajeCent,
               registradas, total: longitud(items), nivel, porAgrupador }
```

### 3.4 Motor B — Rúbrica/Criterios (`motorRubrica.ts`, `RF-6`)

- **Dominio de la escala**: `minCent = min(valores.pesoCent)`, `maxCent = max(valores.pesoCent)` (soporta `C=1..A=3`, `C=1..AD=4` o pesos no consecutivos `0, 2, 3, 5`, `CL-19`).

```text
función calcularEstudianteRubrica(estudiante, criterios[], agrupadores[], celdas, config):
    si estudiante.estadoMatricula = 'RETIRADO' → devolver { estado: 'RETIRADO' }
    conteosPorLetra ← inicializar en 0 para cada letra de config.valores
    registradas ← 0; sumaPesosCent ← 0

    para cada criterio en criterios:
        valorId ← celdas.obtener(estudiante.matriculaId, criterio.id)
        si valorId no es vacía:
            v ← config.valoresPorId[valorId]
            registradas ← registradas + 1
            conteosPorLetra[v.id] ← conteosPorLetra[v.id] + 1
            sumaPesosCent ← sumaPesosCent + v.pesoCent

    si registradas = 0 → devolver { estado: 'SIN_EVALUAR', conteosPorLetra }

    promedioCent ← divRedondeada(sumaPesosCent, registradas)
    logroNormCent ← divRedondeada((sumaPesosCent - minCent * registradas) * 10000,
                                  (maxCent - minCent) * registradas)
    porAgrupador ← para cada agrupador:
                       calcular { promedioCent, logroNormCent, registradas, total, provisional: reg < total }

    si registradas < longitud(criterios):
        devolver { estado: 'INCOMPLETO', conteosPorLetra, promedioCent, logroNormCent,
                   registradas, total: longitud(criterios), nivel: null, porAgrupador }

    nivel ← clasificarNivel(promedioCent, config.niveles)
    devolver { estado: 'COMPLETO', conteosPorLetra, promedioCent, logroNormCent,
               registradas, total: longitud(criterios), nivel, porAgrupador }
```

### 3.5 Estadísticas por ítem/criterio, agrupador y resumen del aula (`RF-5.5–5.6`, `RF-6.4–6.6`, `RF-7.2`)

Sobre estudiantes **no retirados** (`estadoMatricula = 'ACTIVO'`):
- **Motor A (por pregunta `j`)**: cuenta frecuencias de cada valor habilitado y celdas vacías. Si `reg = 0` → `SIN_DATOS`, `critico = false` (`CL-10`). Si `reg > 0`:
  - `logroNormCent = divRedondeada(Σ creditoDm * 100, item.puntajeMaximoCent * reg)` (`0..10000`, es decir `0.00 %..100.00 %`).
  - `critico = (logroNormCent < config.umbralCriticoCent)` (comparación estricta `<`, `CL-22`).
- **Motor B (por criterio `j`)**: cuenta frecuencias y `%` de cada letra sobre `reg`, más `vacías`. Si `reg = 0` → `SIN_DATOS`, `critico = false`. Si `reg > 0`:
  - `promedioCent = divRedondeada(Σ pesoCent, reg)`.
  - `logroNormCent = divRedondeada((Σ pesoCent - minCent * reg) * 10000, (maxCent - minCent) * reg)` (`RF-6.5`).
  - `promedioEquivalenteUmbralCent = minCent + divRedondeada(config.umbralCriticoCent * (maxCent - minCent), 10000)` (ej. `50 %` en `1..4` = `2.50`; en `1..3` = `2.00`).
  - `critico = (logroNormCent < config.umbralCriticoCent)`.
- **Por agrupador**: agrega todas las celdas registradas de las preguntas/criterios del agrupador con la misma fórmula exacta.
- **Resumen del aula**:
  - Denominador de distribución de niveles = `|completos|` (`estado = 'COMPLETO'`). Si `|completos| = 0` → distribución `SIN_DATOS` sin división entre cero (`CL-9`).
  - Reporta por separado conteos de `SIN_EVALUAR`, `INCOMPLETO` y `RETIRADO`.

### 3.6 Agregador comparativo entre secciones y grados/niveles para `ADMIN` (`comparativo.ts`, `RF-11.3`, `RF-11.7`)

```text
función compararSecciones(configInstrumento, secciones[{ aulaId, etiqueta, estudiantes, celdas }]):
    // Precondición: todas las secciones pertenecen al mismo grado e instrumento
    resultadosSeccion ← secciones.map(s => calcularMapaCalor(configInstrumento, s.estudiantes, s.celdas))

    // Total del grado agrupado (pooled sobre la unión de estudiantes, NO promedio de porcentajes)
    estudiantesGrado ← concatenar(secciones.estudiantes)
    celdasGrado      ← unir(secciones.celdas)
    totalGrado       ← calcularMapaCalor(configInstrumento, estudiantesGrado, celdasGrado)

    devolver {
        tablaNiveles: matriz [nivel de logro × (secciones... + Total Grado)] con { cantidad, porcentajeCent },
        tablaItems:   matriz [ítem/criterio × (secciones... + Total Grado)] con { logroNormCent, critico, brechaVsGradoCent },
        tablaAgrupadores: matriz [agrupador × (secciones... + Total Grado)] con { logroNormCent }
    }
```

- **Comparativo entre grados y niveles (`compararGrupos`, `RF-11.7`, `CL-34`)**: compara siempre `% de logro normalizado` de cada grupo; verifica `sonEscalasCompatibles(escalaA, escalaB)` (mismo `K` y mismas abreviaturas en el mismo orden) para decidir si alinea las barras de niveles en una sola matriz o muestra cada distribución de niveles en su propia tarjeta.

---

## 4. Estrategia Offline-First (`Service Worker + IndexedDB + Cola Idempotente`)

### 4.1 Caché PWA en Service Worker (`src/offline/sw/service-worker.ts`, `RF-8.1`)

- **Modo Workbox `injectManifest`**:
  - **Precache con revisión por hash**: HTML (`index.html`), bundles JS/CSS principales, chunks diferidos de `ExcelJS`, `jsPDF` y `documentos.worker.ts` (indispensables para generar plantillas y exportar Excel/PDF sin internet, `RF-9.4`, `RF-12.5`), íconos PWA y fuentes `NotoSans`.
  - **Rutas SPA**: `NavigationRoute` sirve `index.html` desde precache cuando no hay red (`< 2 s`, `RNF-3`).
  - **Exclusión estricta de API**: ninguna petición a `*.supabase.co` (`/auth`, `/rest`, `/rpc`, `/functions`) se guarda en Cache Storage del Service Worker; toda persistencia de datos pasa por IndexedDB aislada por usuario e institución.
  - **Actualización segura**: el nuevo Service Worker espera confirmación en UI y nunca ejecuta `skipWaiting` mientras haya un lote `EN_VUELO`.

### 4.2 Esquema IndexedDB aislado por usuario e institución (`Dexie`, `CL-21`, `CL-32`)

Nombre de base de datos: **`mapcolor_${usuarioId}_${institucionId}`**, más un almacén liviano global `mapcolor_sesion_local` que solo guarda cuál sesión está abierta actualmente y la lista de membresías del usuario activo.

| Store Dexie | Clave primaria e índices | Propósito |
|---|---|---|
| `meta` | `clave` | `dispositivoId` (UUID persistente), marcas `ultimoPullCatalogos`, estado de alerta de reloj. |
| `catalogos` | `[tipo+id]`, `tipo` | Periodos, niveles, grados, áreas y aulas asignadas de la institución. |
| `instrumentos` | `id`, `areaId` | Documento completo del instrumento publicado (`version_estructura`, agrupadores, ítems/criterios, valores, escala y niveles). |
| `matriculas` | `id`, `aulaId`, `[aulaId+ordenLista]` | Estudiantes del aula con `orden_lista`, `codigo` opcional y estado `ACTIVO`/`RETIRADO`. |
| `evaluaciones` | `id`, `[aulaId+instrumentoId]` | Evaluaciones asignadas con cursor `ultimoPullRespuestasEn`. |
| `respuestas` | `[evaluacionAulaId+matriculaId+itemCriterioId]`, `evaluacionAulaId` | Estado local inmediato de cada celda (`valorItem`, `valorRubricaId`, `clientUpdatedAt`, `clientMutationId`, `pendienteSync`). |
| `outbox` | `++seq`, `&clientMutationId`, `[evaluacionAulaId+matriculaId+itemCriterioId]`, `estado` | Cola FIFO de mutaciones (`PENDIENTE` \| `EN_VUELO`) con `intentos` y `proximoIntentoEn`. |
| `rechazadas` | `clientMutationId`, `evaluacionAulaId` | Bandeja *"No sincronizados"* con motivo legible, valor intentado y marca de tiempo (`RF-8.7`). |

### 4.3 Flujo de captura local y sincronización con reintentos

```mermaid
sequenceDiagram
  participant D as Docente (UI)
  participant IDB as IndexedDB (Dexie)
  participant SYNC as motorSync (Web Lock)
  participant RPC as Supabase RPC aplicar_mutaciones

  D->>IDB: Marca celda (transacción rw respuestas + outbox)
  Note over IDB: Genera client_mutation_id (UUID v4)<br/>Compacta si ya había PENDIENTE en esa celda
  IDB-->>D: useLiveQuery -> calcularMapaCalor (< 100 ms)
  SYNC->>IDB: Lee lote <= 100 PENDIENTE en orden seq -> EN_VUELO
  SYNC->>RPC: POST /rpc/aplicar_mutaciones(lote)
  alt Red caída o HTTP 5xx / timeout
    RPC-->>SYNC: Error transitorio
    SYNC->>IDB: Vuelve a PENDIENTE + backoff exponencial con jitter
  else Respuesta 200 con resultados por mutación
    RPC-->>SYNC: [{ id, APLICADA | DUPLICADA | DESCARTADA_LWW | RELOJ_ADELANTADO | RECHAZADA }]
    SYNC->>IDB: Limpia outbox / alerta reloj / mueve RECHAZADA a bandeja "No sincronizados"
    SYNC->>RPC: Pull incremental (actualizado_en > ultimoPullRespuestasEn)
    SYNC->>IDB: fusionarSnapshot (respeta celdas con outbox pendiente)
  end
```

- **Compactación local segura**: si una celda tiene una mutación `PENDIENTE` (aún no enviada) y el docente vuelve a cambiar esa misma celda segundos después, se reemplaza la entrada `PENDIENTE` en `outbox` por un nuevo `client_mutation_id` y el nuevo valor; si la anterior estaba `EN_VUELO`, se encola detrás sin tocarla.
- **Retroceso exponencial (`backoff.ts`, `RF-8.8`)**: `esperaMs(intentos) = min(1000 * 2^intentos, 300_000) * (0.8 + random * 0.4)`. Se reinicia a `0` de inmediato ante el evento `window.online`.
- **Protección de cuota (`CL-18`)**: si una transacción lanza `QuotaExceededError` o IndexedDB está bloqueada, la UI revierte la selección en memoria y muestra un bloqueo explícito impidiendo perder registros en silencio.
- **Cierre de sesión seguro en equipos compartidos (`RF-8.10`, `CL-32`)**: limpia al instante tokens y `mapcolor_sesion_local` (ningún tercero puede entrar offline), **no borra** `mapcolor_${usuarioId}_${institucionId}` para que la cola sincronice en el próximo login del docente, ofrece descargar un respaldo JSON (`respaldoLocal.ts`) y solo ejecuta `Dexie.delete` si el usuario elige explícitamente *"Borrar mis datos locales de este equipo"* escribiendo `BORRAR`.

### 4.4 Algoritmo idempotente en servidor (`aplicar_mutaciones`, `RF-8.4`, `RF-8.6`, `RF-8.7`)

```text
función RPC aplicar_mutaciones(p_lote jsonb) [SECURITY INVOKER]:
    resultados ← []
    para cada m en p_lote (en orden):
        // 1. Idempotencia estricta (CL-11)
        si existe mutaciones_aplicadas donde client_mutation_id = m.client_mutation_id:
            resultados.agregar({ id: m.client_mutation_id, estado: 'DUPLICADA' })
            continuar

        // 2. Guardia contra reloj de cliente adelantado (CL-12)
        si m.client_updated_at > now() + interval '5 minutes':
            resultados.agregar({ id: m.client_mutation_id, estado: 'RELOJ_ADELANTADO' })
            continuar   // No se marca aplicada; permanece en outbox local

        tsEfectivo ← least(m.client_updated_at, now())

        // 3. Validaciones de negocio y RLS dentro de bloque BEGIN..EXCEPTION
        intentar:
            verificar que instrumento admita el valor (ej. rechazar PARCIAL si !permite_parcial -> VALOR_INVALIDO)
            INSERT INTO respuestas_estudiantes (..., client_mutation_id, client_updated_at)
            VALUES (..., m.client_mutation_id, tsEfectivo)
            ON CONFLICT (evaluacion_aula_id, matricula_id, item_criterio_id) DO UPDATE
                SET valor_item = EXCLUDED.valor_item,
                    valor_rubrica_id = EXCLUDED.valor_rubrica_id,
                    client_mutation_id = EXCLUDED.client_mutation_id,
                    client_updated_at = EXCLUDED.client_updated_at,
                    actualizado_por = EXCLUDED.actualizado_por,
                    dispositivo_id = EXCLUDED.dispositivo_id,
                    actualizado_en = now()
                WHERE (respuestas_estudiantes.client_updated_at, respuestas_estudiantes.client_mutation_id::text)
                    < (EXCLUDED.client_updated_at, EXCLUDED.client_mutation_id::text)

            si fila afectada:
                si matricula.estado = 'RETIRADO' → insertar nota histórica en auditoria (CL-29)
                estadoFinal ← 'APLICADA'
            si no:
                insertar mutación descartada en auditoria (RF-8.6, CL-12)
                estadoFinal ← 'DESCARTADA_LWW'

            registrar en mutaciones_aplicadas(m.client_mutation_id, estadoFinal)
            resultados.agregar({ id: m.client_mutation_id, estado: estadoFinal })

        capturar insufficient_privilege / check_violation / foreign_key_violation:
            motivo ← clasificarMotivo(evaluacion, matricula) // SIN_ASIGNACION | INSTRUMENTO_CERRADO | ESTUDIANTE_INVALIDO | VALOR_INVALIDO
            resultados.agregar({ id: m.client_mutation_id, estado: 'RECHAZADA', motivo })

    devolver resultados
```

---

## 5. Plantilla Excel Oficial y Exportación a Excel y PDF

Todas las operaciones de lectura/escritura de `.xlsx` y `.pdf` corren en `documentos.worker.ts` (Web Worker) usando los datos locales o sincronizados y el resultado de `calcularMapaCalor()`, garantizando `< 5 s` sin congelar la interfaz (`RNF-4`).

### 5.1 Plantilla Excel oficial (`generarPlantilla.ts`, `RF-9`)

| Hoja | Estado | Estructura y protecciones |
|---|---|---|
| `Respuestas` | Visible, protegida | Filas 1–3: encabezado institucional, aula, área, instrumento y leyenda de símbolos/letras habilitados. Fila 4: fila de agrupadores combinados (*Competencias / Tipos de texto / Capacidades*). Fila 5: encabezados `N.°`, `Código`, `Apellidos y nombres` + códigos de preguntas/criterios (`P1..Pn` o `C1..Cm`). Desde fila 6: estudiantes `ACTIVO` ordenados por `orden_lista` con sus respuestas actuales. Solo el rango de celdas de respuesta queda `locked: false`; paneles inmovilizados en `D6`. |
| `_listas` | `veryHidden`, protegida | Columna con los símbolos/códigos habilitados del instrumento (en Motor A omite `Parcial` cuando `permite_parcial = false`, `RF-9.3`). Alimenta las listas desplegables de validación de datos. |
| `_mapcolor_meta` | `veryHidden`, protegida | Metadatos estructurales + firma SHA-256 (`RF-9.2`). |

**Contenido exacto de `_mapcolor_meta` y firma de estructura:**
- Claves: `formato_version` (`"1"`), `institucion_id`, `aula_id`, `evaluacion_aula_id`, `instrumento_id`, `version_estructura`, `tipo_motor`, `permite_parcial`, `columnas_json` (`[{ colExcel, itemCriterioId, codigo }]`), `filas_json` (`[{ filaExcel, matriculaId, ordenLista, codigo, nombreCompleto }]`), `generado_en`, `generado_por`, `firma_sha256`.
- `firma_sha256 = hex(SHA-256(canonicalJSON({ formato_version, institucion_id, aula_id, evaluacion_aula_id, instrumento_id, version_estructura, tipo_motor, permite_parcial, columnas_json, filas_json })))`.
- Propósito: impedir la carga de libros no oficiales o con filas/columnas alteradas (`RF-10.2`, `CL-16`) funcionando 100 % offline; la autorización real se vuelve a verificar por RLS en Supabase.

### 5.2 Validación estricta y vista previa de carga (`validarPlantilla.ts`, `diffPlantilla.ts`, `RF-10`)

1. **Higiene de archivo (`RNF-7`)**: verifica extensión `.xlsx`, tamaño `≤ 5 MB`, extrae únicamente valores de texto plano de celdas (ignora macros y nunca evalúa fórmulas).
2. **Validación estructural y de dominio (acumula todos los errores antes de responder, `RF-10.3`)**:
   - Falta `_mapcolor_meta` o `formato_version` incompatible → rechazo `PLANTILLA_NO_OFICIAL`.
   - `SHA-256` recalculado `≠ firma_sha256` → rechazo `FIRMA_ESTRUCTURA_INVALIDA`.
   - `aula_id` / `evaluacion_aula_id` no coincide con el aula abierta o instrumento no está `PUBLICADO` → rechazo `CONTEXTO_NO_AUTORIZADO`.
   - `version_estructura` de la plantilla `< instrumento.version_estructura` actual → rechazo `VERSION_INSTRUMENTO_OBSOLETA` indicando la versión vigente (`RF-10.6`).
   - Encabezados de fila 5 `≠ columnas_json` → errores `COLUMNA_ALTERADA` (`hoja, fila: 5, columna`).
   - Filas de estudiantes `≠ filas_json` (`N.°`, `Apellidos y nombres` o `Código` opcional editados/reordenados) o alguna matrícula pasó a `RETIRADO` en caché actual → errores `FILA_ESTUDIANTE_ALTERADA` / `ESTUDIANTE_RETIRADO` (`CL-17`, `CL-35`).
   - Valor de celda: aplica `normalizarSimbolo` (`trim`, mayúsculas, guiones `-`/`−`/`—` → alias/símbolo configurado, `x`/`×` → `x`, `CL-25`). Si no es vacío y no coincide con ningún símbolo ni alias habilitado → error `VALOR_CELDA_INVALIDO` (`hoja, fila, columna, valor`).
3. **Diferencia segura (`diffPlantilla.ts`, `RF-10.4`, `CL-28`)**:
   - **Celda vacía en Excel = `"sin cambios"`**: si en la app la celda tenía `√` y en el Excel viene en blanco, se clasifica como `ignoradasEnBlanco` (nunca borra datos existentes).
   - La vista previa muestra conteos y detalle de `{ nuevas, modificadas, ignoradasEnBlanco, sinCambios }`.
   - Al confirmar: encola una mutación por cada celda en `nuevas ∪ modificadas` mediante `registrarMutacion` (`RF-10.5`).

### 5.3 Exportación a Excel con mapa de calor (`exportarAulaExcel.ts`, `exportarGradoExcel.ts`, `RF-12.1`, `RF-12.3`)

- **Exportación de aula (`DOCENTE` y `ADMIN`)**:
  - Hoja `Mapa de calor`: encabezado institucional (y aviso si `pendientesSync > 0`, `RF-12.5`), fila de agrupadores, matriz estudiante × pregunta/criterio con **color de fondo y símbolo/letra en cada celda** (`RF-7.6`), bloque derecho *"Resumen de las respuestas de cada estudiante"* (columnas de conteo por etiqueta/símbolo habilitado, Puntaje/Promedio `0.00`, `%` y Nivel de logro coloreado con `niveles_logro.color`), y al pie las filas de conteo y `% de logro` por pregunta/criterio resaltando críticos.
  - Hoja `Resumen y críticos`: tabla de distribución de niveles del aula (`COMPLETO`, `INCOMPLETO`, `SIN_EVALUAR`, `RETIRADO`), desempeño por agrupador y ranking de ítems críticos.
- **Exportación multi-sección de grado (`ADMIN`, `RF-12.3`)**:
  - Genera un único libro `.xlsx` con la pestaña `Comparativo` (tablas lado a lado `1.° A vs. 1.° B + Total grado`) seguida de **una pestaña individual por cada sección** (`1.° A`, `1.° B`…) con su mapa de calor completo.

### 5.4 Exportación a PDF con tabla y gráficos vectoriales (`exportarPdf.ts`, `dibujarBarrasPdf.ts`, `RF-12.2`)

- **Formato**: A4 horizontal con fuente `NotoSans` embebida (soporte completo de `√, ●, x, −` y tildes en cualquier visor).
- **Página 1**: membrete institucional completo (institución, código modular, periodo, nivel, grado, sección, área, instrumento, docente, fecha y estado de sincronización), tarjetas de resumen del aula y **Gráfico de barras de Niveles de Logro** (`RF-11.1`).
- **Página 2**: **Gráfico de barras por Pregunta/Criterio y Agrupador** con línea de umbral crítico (`RF-11.2`) + tabla priorizada de ítems críticos.
- **Páginas siguientes**: matriz del mapa de calor coloreada y conteos por estudiante generada con `jspdf-autotable`, usando `horizontalPageBreak: true` y `horizontalPageBreakRepeat: [0, 1]` para repetir `N.°` y `Apellidos y nombres` cuando el instrumento tenga muchas preguntas (ej. 28 o 60 ítems).
- **Paridad gráfica (`RF-12.4`)**: `dibujarBarrasPdf.ts` consume exactamente los rectángulos y etiquetas calculados por `src/motor/graficos.ts` (sin `html2canvas`), produciendo barras vectoriales nítidas e idénticas a la pantalla.

---

## 6. Decisiones Técnicas Justificadas y Estrategia de Pruebas

### 6.1 Decisiones arquitectónicas (y alternativas descartadas)

| # | Decisión adoptada | Alternativa descartada | Justificación técnica y de negocio |
|---|---|---|---|
| **D-1** | **Aritmética entera en centésimas/diezmilésimas** con redondeo único mitad hacia arriba a 2 decimales antes de clasificar (`RNF-10`, `CL-30`). | `number` IEEE-754 en coma flotante / redondear solo en la vista. | Evita errores binarios (`0.1 + 0.2`) y elimina la paradoja donde un promedio `5/3` se imprime `1.67` pero se clasifica con `1.6666...` en el nivel inferior. |
| **D-2** | **Intervalos MINEDU `[mín, máx]` (nivel 1) y `(mín, máx]` (siguientes)** (`RF-4.3`). | Semiabiertos `[mín, máx)` en todos los niveles. | Replica exactamente la regla `"≤ corte"` del kit oficial *"Conozcamos nuestros aprendizajes"* (`2.50 → Proceso`) y permite niveles superiores de puntaje máximo único como `7/7` mediante `(6, 7]` sin rangos degenerados `[7, 7]`. |
| **D-3** | **Dexie 4 con una BD IndexedDB por `(usuario_id, institucion_id)`** (`CL-21`, `CL-32`). | Una sola BD local compartida o caché HTTP en Service Worker. | Aísla físicamente datos de distintos colegios y docentes en PCs compartidas; permite cerrar sesión al instante sin destruir la cola offline pendiente del docente saliente. |
| **D-4** | **RPC `aplicar_mutaciones` (`SECURITY INVOKER`) + tabla `mutaciones_aplicadas` + lápidas `NULL`** (`RF-8.4`, `RF-8.6`). | Upsert directo por REST desde el cliente + `DELETE` de filas al vaciar celdas. | Un `DELETE` físico pierde la marca `client_updated_at` y permite que una mutación vieja resucite una celda borrada; el libro `mutaciones_aplicadas` conserva idempotencia aunque la celda reciba ediciones posteriores, y `SECURITY INVOKER` mantiene activas todas las políticas RLS. |
| **D-5** | **`institucion_activa_id` en `app_metadata` del JWT + claves foráneas compuestas `(institucion_id, id)`** (`RF-1.8`, `RNF-6`). | Filtrar solo con `.eq('institucion_id', id)` en React y FKs simples `(id)`. | Defensa en profundidad: aunque un cliente modificado omita filtros o envíe UUIDs de otro colegio, PostgreSQL rechaza la lectura por RLS y la escritura por integridad referencial compuesta. |
| **D-6** | **ExcelJS en Web Worker con hoja `_mapcolor_meta` (`veryHidden`) firmada con SHA-256** (`RF-9`, `RF-10`, `RNF-4`). | SheetJS Community Edition en el hilo principal. | SheetJS CE no soporta validación de datos (listas desplegables), protección de hojas ni estilos/colores nativos de celdas para el mapa de calor; el Web Worker evita bloquear la UI en celulares. |
| **D-7** | **Geometría de gráficos pura (`motor/graficos.ts`) renderizada en SVG (UI) y primitivas vectoriales jsPDF (PDF)** (`RF-11.6`, `RF-12.4`). | Librería pesada en Canvas + captura `html2canvas` para el PDF. | `html2canvas` produce PDFs borrosos, pesados y dependientes del tamaño de pantalla del celular; el enfoque vectorial pesa pocos KB, es accesible (`role="img"`, etiquetas ARIA) y garantiza paridad numérica total. |

### 6.2 Estrategia de pruebas y cobertura por requisito `RF-x`

| Suite / Herramienta | Módulos bajo prueba | Requisitos `RF-x` / `RNF-x` cubiertos | Casos límite verificados obligatoriamente |
|---|---|---|---|
| **Unitarias Motor (`Vitest` + `fast-check`)** | `src/motor/decimal.ts`, `escalas/*`, `motorItems.ts`, `motorRubrica.ts`, `mapaCalor.ts`, `resumenAula.ts`, `comparativo.ts`, `consolidado.ts`, `graficos.ts` | `RF-3.3`, `RF-4.1` a `RF-4.7`, `RF-5.1` a `RF-5.7`, `RF-6.1` a `RF-6.7`, `RF-7.2`, `RF-11.1` a `RF-11.4`, `RF-11.6`, `RF-11.7`, `RNF-2`, `RNF-9`, `RNF-10` | `CL-1` a `CL-10`, `CL-19`, `CL-22`, `CL-23`, `CL-26`, `CL-30`, `CL-34` + benchmark `< 100 ms` para `45 × 60` celdas. |
| **Seguridad BD y RPC (`pgTAP` / `supabase test db`)** | Migraciones `0001` a `0005`, políticas RLS, triggers y RPCs + fixture compartido de paridad SQL/TS de `validarRangos` | `RF-1.1` a `RF-1.6`, `RF-1.8` a `RF-1.10`, `RF-2.1` a `RF-2.9`, `RF-3.1` a `RF-3.10`, `RF-7.7`, `RF-7.8`, `RF-8.4`, `RF-8.6`, `RF-8.7`, `RF-11.5`, `RNF-6` | `CL-11` a `CL-15`, `CL-20`, `CL-24`, `CL-27`, `CL-29`, `CL-31`, `CL-33`. |
| **Unitarias/Integración Offline (`Vitest` + `fake-indexeddb`)** | `src/offline/db/*`, `registrarMutacion.ts`, `motorSync.ts`, `backoff.ts`, `fusionarSnapshot.ts`, `almacenamiento.ts`, `respaldoLocal.ts`, `supabase/auth.ts` | `RF-1.7`, `RF-8.2` a `RF-8.10`, `RNF-8`, `RNF-9` | `CL-11` a `CL-14`, `CL-18`, `CL-21`, `CL-29`, `CL-32`. |
| **Unitarias/Integración Documentos (`Vitest` + `ExcelJS` / `jsPDF`)** | `src/documentos/plantilla/*`, `excel/*`, `pdf/*` | `RF-9.1` a `RF-9.4`, `RF-10.1` a `RF-10.6`, `RF-12.1` a `RF-12.5`, `RNF-4`, `RNF-7`, `RNF-9` | `CL-8` (lista sin `Parcial`), `CL-16`, `CL-17`, `CL-25`, `CL-28`, `CL-35` y paridad celda a celda con `calcularMapaCalor`. |
| **Componentes UI y Accesibilidad (`Vitest` + `Testing Library` + `axe`)** | `src/ui/componentes/MapaCalor/*`, `Graficos/*`, `EditorEscala/*`, `IndicadorSync/*`, guardas por rol | `RF-7.1` a `RF-7.8`, `RF-8.5`, `RF-11.1`, `RF-11.2`, `RF-11.5`, `RNF-11` | Navegación por teclado y alias, modo solo lectura `ADMIN`/`CERRADO`, contraste y símbolos WCAG 2.1 AA. |
| **End-to-End y PWA (`Playwright` + `Lighthouse`)** | Flujo completo navegador + Service Worker + IndexedDB + Supabase local | `RF-8.1`, `RF-8.3`, `RF-9.4`, `RF-10.5`, `RF-12.4`, `RF-12.5`, `RNF-3`, `RNF-5`, `RNF-12` | DoD 6 (captura offline → recarga sin red → reconexión → verificación en BD), DoD 8 (Excel/PDF = pantalla), DoD 9 (Lighthouse ≥ 90). |
| **Análisis Estático (`tsc` + `ESLint`)** | Todo `src/` y `tests/` | `RNF-1`, DoD 2, DoD 10 | `strict: true`, cero `any`, fronteras de capas intactas y cero constantes pedagógicas quemadas en código. |

---

## 7. Secuencia de Fases para `tasks.md` (Orden TDD)

1. **Fase 1 — Base del proyecto y guardas estáticas**: Vite + React + TypeScript `strict`, Tailwind, ESLint (`no-explicit-any` + `boundaries`), Vitest y contratos puros en `src/dominio/`.
2. **Fase 2 — Motor analítico puro (`src/motor/`)**: `decimal` → `validarRangos`/`clasificarNivel` (regla MINEDU) → `motorItems` → `motorRubrica` → `mapaCalor`/`resumenAula` → `comparativo`/`consolidado` → `graficos`.
3. **Fase 3 — Esquema Supabase, RLS, Triggers y RPC (`supabase/`)**: migraciones `0001..0005`, semillas editables, Edge Functions (`aprovisionar-institucion`, `invitar-usuario`) y suite completa `pgTAP`.
4. **Fase 4 — Capa Offline-First y Cliente Supabase (`src/offline/` + `src/supabase/`)**: cliente Auth/JWT multi-institución, Dexie aislado por `(usuario, institución)`, `registrarMutacion`, `motorSync`, `backoff`, `fusionarSnapshot`, cierre seguro y Service Worker Workbox.
5. **Fase 5 — UI Responsiva (`src/ui/`)**: login/selección de colegio, matriz interactiva de mapa de calor con selector táctil y teclado, gráficos SVG, indicador de sincronización/bandeja de rechazados y paneles `ADMIN` (catálogos, aulas, usuarios, editor de instrumentos/escalas, comparativos y consolidados).
6. **Fase 6 — Plantilla Excel y Exportaciones Excel/PDF (`src/documentos/`)**: firma SHA-256, generador/lector/validador/diff de plantilla oficial, exportación de aula, libro Excel multi-sección para `ADMIN` y PDF vectorial en Web Worker.
7. **Fase 7 — Verificación E2E, Accesibilidad y Despliegue Cloudflare Pages**: Playwright offline-to-online, paridad pantalla-Excel-PDF, auditoría Lighthouse y configuración `_headers`/`_redirects`.
