# Especificación de Feature: Mapcolor Core

| Campo | Valor |
|---|---|
| Rama / Feature | `001-mapcolor-core` |
| Versión | 1.3 (Alineada con kit MINEDU "Conozcamos nuestros aprendizajes") |
| Estado | Aprobada para planificación de tareas |
| Fecha | 2026-12-14 |
| Constitución | [`docs/constitution.md`](../../docs/constitution.md) |
| Plan técnico | [`plan.md`](./plan.md) |
| Notación de requisitos | EARS: **UBICUO**, **EVENTO** (Cuando), **ESTADO** (Mientras), **NO DESEADO** (Si… entonces), **OPCIONAL** (Donde) |

---

## 1. Resumen

Mapcolor es una PWA **Offline-First** y **multi-institución** que permite a cada institución educativa del Perú (Primaria y Secundaria, CNEB) configurar instrumentos de evaluación diagnóstica o de calificación para **cualquier área, grado y sección**, registrar las respuestas de los estudiantes en un **mapa de calor interactivo** desde celular, tableta o PC (con o sin internet), calcular automáticamente niveles de logro por estudiante, por pregunta/criterio y por aula, y obtener gráficos, reportes comparativos y exportaciones a Excel y PDF.

El sistema tiene **dos motores de cálculo 100 % configurables**:

- **Motor A — Ítems/Preguntas**: preguntas agrupadas por Competencias o Tipos de texto, símbolos configurables (√ ● x −), peso configurable para respuestas Parciales y niveles de logro por rangos de puntaje.
- **Motor B — Rúbrica/Criterios**: criterios agrupados por Capacidades, escala literal ponderada (C=1, B=2, A=3, AD=4) y niveles de logro por promedio.

## 2. Convenciones EARS

| Tipo | Plantilla |
|---|---|
| **UBICUO** | El sistema deberá `<respuesta>`. |
| **EVENTO** | **Cuando** `<disparador>`, el sistema deberá `<respuesta>`. |
| **ESTADO** | **Mientras** `<estado>`, el sistema deberá `<respuesta>`. |
| **NO DESEADO** | **Si** `<condición no deseada>`, **entonces** el sistema deberá `<respuesta>`. |
| **OPCIONAL** | **Donde** `<característica presente>`, el sistema deberá `<respuesta>`. |

Cada requisito se identifica como `RF-x.y` y debe ser trazable a `plan.md`, `tasks.md` y a pruebas automatizadas (Constitución §6).

## 3. Glosario

| Término | Definición |
|---|---|
| **Institución** | Institución educativa que usa Mapcolor; unidad de aislamiento de datos (*tenant*). |
| **Membresía** | Vínculo usuario ↔ institución con exactamente un rol (`ADMIN` o `DOCENTE`) y estado (`PENDIENTE`, `ACTIVA`, `INACTIVA`). Un usuario puede tener membresías en varias instituciones. |
| **ADMIN** | Director (o Coordinador Pedagógico designado) con privilegios de configuración y supervisión **dentro de su institución**, estrictamente sin escritura de respuestas (separación de funciones). Cubre el grupo "Administrador / Director / Coordinador Pedagógico" de la Constitución §4. |
| **DOCENTE** | Docente de aula: registra respuestas solo en sus aulas (y áreas) asignadas. |
| **Aula** | Periodo + nivel + grado + sección (ej. 2026 · Secundaria · 1.° · A). |
| **Instrumento** | Evaluación configurada para un área y uno o más grados, con un motor (A o B). |
| **Agrupador** | Categoría plana (1 solo nivel por instrumento) que agrupa columnas: Competencia o Tipo de texto (Motor A), Capacidad (Motor B) u otra que defina el ADMIN. |
| **Símbolo de respuesta** | Representación visual configurable de cada valor del Motor A (por defecto: √ Correcta, ● Parcial, x Incorrecta, − Omitida). |
| **Alias de captura** | Texto alternativo configurable para teclear un símbolo (ej. `C` para √), usado en teclado y Excel. |
| **Escala literal** | Valores del Motor B con peso numérico (por defecto C=1, B=2, A=3, AD=4). |
| **Escala de logro** | Niveles ordenados (ej. Inicio, Proceso, Logrado, Destacado) con rangos numéricos y color. |
| **Celda** | Intersección estudiante × pregunta/criterio. **Celda vacía** = sin registro (≠ Omitida). |
| **% de logro normalizado** | Desempeño de 0 % a 100 %, comparable entre motores (RF-5.5, RF-6.5). |
| **Ítem crítico** | Pregunta/criterio con % de logro normalizado del aula estrictamente menor que el umbral crítico del instrumento (por defecto 50 %). |
| **Plantilla oficial** | `.xlsx` generado por Mapcolor para un aula + instrumento, con metadatos de estructura y firma. |
| **Mutación** | Cambio local de una celda, identificado por un `client_mutation_id` (UUID v4). |

## 4. Actores y matriz de permisos

Todos los permisos se aplican **dentro de la institución activa**. Ningún rol accede a datos de otra institución.

| Capacidad | ADMIN | DOCENTE |
|---|:---:|:---:|
| Configurar periodos, niveles, grados, secciones, áreas y aulas | ✔ | ✘ |
| Gestionar usuarios (invitar, rol, activar/desactivar) y asignar docentes a aulas | ✔ | ✘ |
| Gestionar estudiantes y matrículas | ✔ | ✘ |
| Crear/editar instrumentos, agrupadores, preguntas, criterios, símbolos, escalas y umbrales | ✔ | ✘ |
| Ver mapa de calor | ✔ todas (solo lectura) | Solo aulas asignadas |
| Registrar/editar respuestas | ✘ | Solo aulas asignadas |
| Descargar/subir plantilla Excel | ✘ | Solo aulas asignadas |
| Gráficos del aula | ✔ | Solo aulas asignadas |
| Comparativos entre secciones, grados y niveles; consolidados | ✔ | ✘ |
| Exportar Excel/PDF | ✔ todo | Solo aulas asignadas |

---

## 5. Escenarios de usuario y pruebas de aceptación

### HU-1 — Registro de respuestas en el aula sin internet (Prioridad P1)

Como **DOCENTE**, quiero marcar las respuestas de mis estudiantes en el mapa de calor desde mi celular aunque no haya internet, para no perder registros en clase.

**Prueba independiente**: con un aula y un instrumento publicados, desconectar la red, registrar respuestas, recargar la app, reconectar y verificar los datos en el servidor.

1. **Dado** un docente con el aula 1.° A asignada y sin conexión, **cuando** marca √ en P1 para un estudiante, **entonces** la celda se colorea, el puntaje y nivel del estudiante se recalculan al instante y el indicador muestra "1 pendiente".
2. **Dado** el escenario anterior, **cuando** recarga la app sin conexión, **entonces** el registro sigue visible.
3. **Dado** registros pendientes, **cuando** vuelve la conexión, **entonces** se sincronizan automáticamente sin duplicados y el indicador vuelve a "Sincronizado".

### HU-2 — Configuración de instrumentos con motor dual (P1)

Como **ADMIN**, quiero crear instrumentos de cualquier área y grado eligiendo el Motor A o B, para adaptarlos a cada evaluación sin depender de programadores.

1. **Dado** un ADMIN, **cuando** crea un instrumento Motor A de Comunicación con 20 preguntas agrupadas por Tipo de texto y peso Parcial 0.5, **entonces** puede publicarlo si su escala cubre `[0, 20]` sin huecos ni solapamientos.
2. **Dado** un ADMIN, **cuando** crea un instrumento Motor B con 6 criterios agrupados en 2 Capacidades y la escala C=1…AD=4, **entonces** el nivel de cada estudiante se calcula por promedio.
3. **Dado** una escala con Proceso `(11, 15]` y Logrado `(14, 18]`, **cuando** intenta guardarla, **entonces** se bloquea indicando el solapamiento.

### HU-3 — Resultados y gráficos del aula (P1)

Como **DOCENTE**, quiero ver los niveles de logro y las preguntas críticas de mi aula, para planificar el refuerzo.

1. **Dado** un aula evaluada, **cuando** abre los resultados, **entonces** ve el gráfico de barras de Niveles de Logro y el gráfico por Pregunta/Criterio con los críticos resaltados.
2. **Dado** una pregunta con 40 % de logro y umbral 50 %, **entonces** aparece marcada como crítica.

### HU-4 — Plantilla Excel oficial (P2)

Como **DOCENTE**, quiero descargar la plantilla de mi aula, llenarla y subirla, para registrar respuestas desde Excel.

1. **Dado** un aula, **cuando** descarga la plantilla, **entonces** recibe un `.xlsx` con sus estudiantes y las columnas del instrumento.
2. **Dado** una plantilla llenada correctamente, **cuando** la sube, **entonces** ve una vista previa de cambios y, al confirmar, los registros se aplican.
3. **Dado** un Excel que no es la plantilla oficial o tiene columnas alteradas, **cuando** lo sube, **entonces** se rechaza completo con la lista de errores.

### HU-5 — Exportación de reportes (P2)

Como **DOCENTE**, quiero exportar el mapa de calor a Excel y un informe a PDF, para entregarlos a la dirección.

1. **Dado** un aula evaluada, **cuando** exporta a Excel, **entonces** obtiene el mapa de calor coloreado con los mismos valores de pantalla.
2. **Cuando** exporta a PDF, **entonces** obtiene encabezado institucional, tablas y ambos gráficos.

### HU-6 — Comparativos institucionales (P2)

Como **ADMIN**, quiero comparar 1.° A vs. 1.° B y ver consolidados por grado y nivel, para tomar decisiones pedagógicas.

1. **Dado** dos secciones evaluadas con el mismo instrumento, **cuando** el ADMIN abre el comparativo, **entonces** ve niveles de logro y desempeño por pregunta lado a lado y el total del grado.
2. **Dado** un DOCENTE, **cuando** intenta abrir el comparativo, **entonces** la opción no existe y el servidor no devuelve datos de otras aulas.

### HU-7 — Estructura institucional y usuarios (P3)

Como **ADMIN**, quiero registrar aulas, estudiantes y docentes, y asignar docentes a aulas, para que cada uno vea solo lo suyo.

1. **Dado** un ADMIN, **cuando** asigna a un docente al aula 2.° B de Matemática, **entonces** ese docente ve solo esa aula e instrumentos de esa área.
2. **Cuando** retira la asignación, **entonces** el docente pierde el acceso de inmediato en el servidor.

---

## 6. Requisitos funcionales (EARS)

### RF-1 — Autenticación, roles y aislamiento por institución

- **RF-1.1** [UBICUO] El sistema deberá autenticar a los usuarios con Supabase Auth y asignar a cada usuario, por cada institución a la que pertenezca, exactamente un rol: `ADMIN` o `DOCENTE`.
- **RF-1.2** [UBICUO] El sistema deberá aplicar toda autorización en PostgreSQL mediante políticas RLS, independientemente de lo que muestre la interfaz.
- **RF-1.3** [ESTADO] **Mientras** el usuario tenga el rol `DOCENTE`, el sistema deberá restringir en RLS la lectura y escritura de aulas, estudiantes, instrumentos, evaluaciones, respuestas y reportes exclusivamente a la combinación **(aula + área)** que tenga asignada (todas las áreas del aula si su asignación es general, o únicamente el área asignada si es por área).
- **RF-1.4** [NO DESEADO] **Si** un `DOCENTE` intenta crear, modificar o eliminar instrumentos, agrupadores, preguntas, criterios, símbolos, escalas o umbrales, **entonces** el sistema deberá rechazar la operación en la base de datos y mostrar "Permiso denegado".
- **RF-1.5** [NO DESEADO] **Si** un usuario autenticado no tiene membresía `ACTIVA`, **entonces** el sistema deberá denegarle todo dato de negocio (mostrando únicamente sus invitaciones `PENDIENTE` si existieran, o un aviso para contactar al ADMIN).
- **RF-1.6** [EVENTO] **Cuando** el ADMIN retire la asignación de un docente a un aula, el sistema deberá revocar de inmediato el acceso de ese docente a dicha aula en el servidor.
- **RF-1.7** [ESTADO] **Mientras** el dispositivo esté sin conexión y exista una sesión local activa no cerrada por el usuario, el sistema deberá permitir el acceso limitado a los datos ya descargados de esa cuenta e institución en ese dispositivo.
- **RF-1.8** [UBICUO] El sistema deberá aislar los datos por institución mediante un `institucion_id` obligatorio, claves foráneas compuestas por institución y políticas RLS que verifiquen tanto la membresía `ACTIVA` como que la fila pertenezca a la **institución activa fijada en la sesión del servidor/JWT**.
- **RF-1.9** [EVENTO] **Cuando** un usuario con membresías `ACTIVA` en varias instituciones inicie sesión o cambie de institución, el sistema deberá fijar la institución activa en su sesión del servidor (refrescando el token JWT) para que PostgreSQL aísle estrictamente un solo colegio a la vez y aplique el rol correspondiente.
- **RF-1.10** [NO DESEADO] **Si** un usuario intenta acceder a datos de una institución sin membresía `ACTIVA` o distinta de su institución activa en sesión, **entonces** el sistema deberá denegarlo en la base de datos, aunque sea ADMIN de otra institución.

### RF-2 — Estructura institucional, usuarios y asignaciones (ADMIN)

- **RF-2.1** [UBICUO] El sistema deberá permitir al ADMIN crear, editar y archivar periodos, niveles (Primaria, Secundaria u otros), grados, secciones y áreas como datos de su institución, sin valores fijos en el código.
- **RF-2.2** [UBICUO] El sistema deberá permitir al ADMIN registrar estudiantes (`apellidos`, `nombres` y `código` opcional SIAGIE/DNI) y matricularlos en un aula con `N.° de orden` y estado activo o retirado.
- **RF-2.3** [UBICUO] El sistema deberá permitir al ADMIN asignar uno o más docentes a un aula, para todas las áreas o para áreas específicas.
- **RF-2.4** [NO DESEADO] **Si** el ADMIN intenta crear un aula duplicada (mismo periodo, nivel, grado y sección), **entonces** el sistema deberá rechazarla e indicar el aula existente.
- **RF-2.5** [EVENTO] **Cuando** un estudiante se marque como retirado, el sistema deberá conservar sus respuestas, excluirlo de los cálculos del aula y mostrarlo diferenciado en el mapa de calor.
- **RF-2.6** [UBICUO] El sistema deberá permitir el alta de una institución y de su primer ADMIN mediante un procedimiento de aprovisionamiento del operador de la plataforma (función de servidor con credenciales de servicio), sin crear un tercer rol en la aplicación.
- **RF-2.7** [EVENTO] **Cuando** el ADMIN invite a un usuario por correo, el sistema deberá crear la membresía en estado `PENDIENTE` con el rol elegido, sin exponer si el correo pertenece a otras instituciones; la membresía pasará a `ACTIVA` únicamente tras la aceptación explícita del usuario autenticado.
- **RF-2.8** [UBICUO] El sistema deberá permitir al ADMIN cambiar el rol y activar o desactivar las membresías de su institución, mientras que los datos personales del perfil solo podrán ser editados por el propio usuario titular.
- **RF-2.9** [NO DESEADO] **Si** el ADMIN intenta desactivar o degradar la última membresía `ADMIN` en estado `ACTIVA` de la institución, **entonces** el sistema deberá impedirlo.

### RF-3 — Configuración de instrumentos (ADMIN)

- **RF-3.1** [UBICUO] El sistema deberá permitir al ADMIN crear instrumentos ilimitados con: nombre, periodo, nivel, área, grados aplicables, motor (`A` o `B`), escala de logro y umbral crítico en % de logro normalizado (por defecto 50 %, editable de 0 % a 100 %).
- **RF-3.2** [OPCIONAL] **Donde** el instrumento use el Motor A, el sistema deberá permitir definir agrupadores planos de un solo nivel (Competencia, Tipo de texto u otro definido por el ADMIN) y N preguntas (N ≥ 1, sin límite fijo), cada una con código, enunciado o descripción, agrupador opcional y puntaje máximo con hasta 2 decimales (por defecto `1.00`, decimal `≥ 0.01`).
- **RF-3.3** [OPCIONAL] **Donde** el instrumento use el Motor A, el sistema deberá permitir habilitar o deshabilitar el uso de respuestas **Parciales (●)** (`permite_parcial`, por defecto habilitado) y, cuando esté habilitado, configurar su **peso Parcial** con hasta 2 decimales en el rango `[0, 0.99]` (estrictamente menor que `1`, por defecto `0`, editable p. ej. a `0.50`).
- **RF-3.4** [OPCIONAL] **Donde** el instrumento use el Motor B, el sistema deberá permitir definir agrupadores planos de un solo nivel (Capacidad u otro definido por el ADMIN) y M criterios (M ≥ 1, sin límite fijo), cada uno con código, descripción y agrupador opcional.
- **RF-3.5** [UBICUO] El sistema deberá gestionar el ciclo de vida `BORRADOR` → `PUBLICADO` ↔ `CERRADO` (permitiendo al ADMIN reabrir `CERRADO` a `PUBLICADO` con motivo obligatorio en auditoría); solo los instrumentos `PUBLICADO` admiten registro de respuestas, y la eliminación física solo se permitirá en estado `BORRADOR` sin respuestas.
- **RF-3.6** [NO DESEADO] **Si** el ADMIN intenta modificar la estructura de un instrumento que ya salió de `BORRADOR` (`PUBLICADO` o `CERRADO`) —agregar, eliminar o reordenar preguntas/criterios, cambiar `puntaje_maximo`, cambiar `permite_parcial` o agregar/eliminar/cambiar letras o pesos de la escala literal—, **entonces** el sistema deberá bloquearlo (incluso si aún tiene 0 respuestas en el servidor, para proteger evaluaciones offline en curso) y ofrecer duplicar el instrumento como nueva versión en `BORRADOR`.
- **RF-3.7** [EVENTO] **Cuando** el ADMIN modifique parámetros no estructurales de un instrumento publicado o cerrado (escala de logro, `peso Parcial` dentro de `[0, 0.99]`, símbolos/alias/colores o umbral crítico), el sistema deberá recalcular todos los resultados derivados y registrar el cambio en la auditoría (usuario, fecha, valor anterior y nuevo).
- **RF-3.8** [EVENTO] **Cuando** el ADMIN publique un instrumento, el sistema deberá validar que tenga al menos una pregunta/criterio, una escala de logro válida (RF-4) y una configuración de valores válida (RF-3.9 o RF-6.1).
- **RF-3.9** [OPCIONAL] **Donde** el instrumento use el Motor A, el sistema deberá permitir configurar la **etiqueta descriptiva**, el **símbolo**, el **alias de captura** y el color de cada valor (por defecto: `Adecuadas` √ / `C`, `Parciales` ● / `P`, `Inadecuadas` x / `X`, `Omitidas` − / `-`).
- **RF-3.10** [NO DESEADO] **Si** dos valores del mismo instrumento comparten símbolo o alias de captura, o alguno está vacío, **entonces** el sistema deberá impedir guardar la configuración.

### RF-4 — Escalas de logro configurables

- **RF-4.1** [UBICUO] El sistema deberá permitir al ADMIN definir escalas de logro con K niveles ordenados (K ≥ 2), cada uno con nombre, abreviatura, color, límite inferior y límite superior con hasta 2 decimales.
- **RF-4.2** [UBICUO] El sistema deberá ofrecer plantillas iniciales editables sembradas como datos (nunca en el código): Motor A — de 3 niveles (Inicio, Proceso, Logrado) y 4 niveles (Inicio, Proceso, Logrado, Destacado); Motor B — diagnóstica de 3 letras (`C=1 Inadecuadas`, `B=2 Parciales`, `A=3 Adecuadas` con Inicio, Proceso, Logrado) y CNEB de 4 letras (`C=1, B=2, A=3, AD=4`).
- **RF-4.3** [UBICUO] El sistema deberá interpretar el primer nivel como intervalo cerrado `[mínimo, máximo]` y cada nivel siguiente como semiabierto por la izquierda `(mínimo, máximo]` (*"mayor que mínimo y hasta máximo inclusive, ≤"*, estándar MINEDU), evaluando sobre el puntaje o promedio del estudiante redondeado a 2 decimales (mitad hacia arriba) para garantizar coincidencia exacta con el valor presentado en pantalla, Excel y PDF.
- **RF-4.4** [OPCIONAL] **Donde** la escala sea del Motor A, el sistema deberá expresar los rangos en puntaje y validar que cubran exactamente `[0, puntaje máximo del instrumento]`.
- **RF-4.5** [OPCIONAL] **Donde** la escala sea del Motor B, el sistema deberá expresar los rangos sobre el promedio y validar que cubran exactamente `[peso mínimo, peso máximo]` de la escala literal.
- **RF-4.6** [NO DESEADO] **Si** los rangos se solapan, dejan huecos, están desordenados, tienen mínimo ≥ máximo o exceden el dominio, **entonces** el sistema deberá impedir guardar la escala y señalar los niveles en conflicto.
- **RF-4.7** [NO DESEADO] **Si** en un instrumento en `BORRADOR` cambia el puntaje máximo total (Motor A) o cambian los pesos mínimo/máximo de la escala literal (Motor B) y la escala de logro deja de cubrir el nuevo dominio, **entonces** el sistema deberá marcarla inválida y bloquear la publicación hasta corregirla.

### RF-5 — Motor A: Ítems/Preguntas

- **RF-5.1** [UBICUO] El sistema deberá admitir por celda los valores Correcta, Incorrecta, Omitida, Parcial (únicamente si `permite_parcial` está habilitado en el instrumento) o vacía, mostrados con sus símbolos configurados.
- **RF-5.2** [UBICUO] El sistema deberá calcular el crédito de cada celda como: Correcta = puntaje de la pregunta; Parcial = puntaje × peso Parcial; Incorrecta = 0; Omitida = 0; vacía = sin dato.
- **RF-5.3** [UBICUO] El sistema deberá calcular por estudiante el conteo de cada valor habilitado (ej. `Adecuadas (√)`, `Parciales (●)`, `Inadecuadas (x)`, `Omitidas (−)`), el puntaje como la suma exacta de créditos y su porcentaje como puntaje ÷ puntaje máximo × 100, en total y por agrupador (marcando cada total o agrupador como provisional con conteo `registradas/total` cuando tenga celdas vacías).
- **RF-5.4** [EVENTO] **Cuando** todas las celdas de un estudiante estén registradas, el sistema deberá asignarle el nivel de logro cuyo rango contenga su puntaje redondeado a 2 decimales (RF-4.3).
- **RF-5.5** [UBICUO] El sistema deberá calcular por pregunta: cantidad de cada valor y de vacías, y % de logro = suma de créditos ÷ (puntaje de la pregunta × estudiantes activos con celda registrada) × 100 redondeado a 2 decimales; y el mismo % agregado por agrupador.
- **RF-5.6** [EVENTO] **Cuando** el % de logro (a 2 decimales) de una pregunta sea estrictamente menor que el umbral crítico, el sistema deberá marcarla como crítica.
- **RF-5.7** [UBICUO] El sistema deberá implementar estos cálculos como funciones puras y deterministas, sin dependencias de React, red ni almacenamiento.

### RF-6 — Motor B: Rúbrica/Criterios

- **RF-6.1** [UBICUO] El sistema deberá admitir por celda un valor de la escala literal del instrumento (ej. 3 letras `C=1, B=2, A=3` o 4 letras `C=1, B=2, A=3, AD=4`, con código, etiqueta descriptiva como `Adecuadas/Parciales/Inadecuadas`, peso con hasta 2 decimales y color editables por el ADMIN en estado `BORRADOR`) o vacía.
- **RF-6.2** [UBICUO] El sistema deberá calcular por estudiante el conteo de cada letra habilitada y el promedio como la media aritmética de los pesos de sus criterios registrados, en total y por agrupador (marcando cada total o agrupador como provisional con conteo `registradas/total` cuando tenga celdas vacías).
- **RF-6.3** [EVENTO] **Cuando** todos los criterios de un estudiante estén registrados, el sistema deberá asignarle el nivel de logro cuyo rango contenga su promedio redondeado a 2 decimales (RF-4.3).
- **RF-6.4** [UBICUO] El sistema deberá calcular por criterio: frecuencia y porcentaje de cada letra sobre los estudiantes activos con celda registrada, y promedio del criterio.
- **RF-6.5** [UBICUO] El sistema deberá calcular el % de logro normalizado de cada criterio y agrupador como `(promedio exacto − peso mínimo) ÷ (peso máximo − peso mínimo) × 100` redondeado a 2 decimales, mostrando también el promedio equivalente (50 % en escala 1–4 = 2.50).
- **RF-6.6** [EVENTO] **Cuando** el % de logro normalizado (a 2 decimales) de un criterio sea estrictamente menor que el umbral crítico, el sistema deberá marcarlo como crítico.
- **RF-6.7** [UBICUO] El sistema deberá implementar estos cálculos como funciones puras compartidas con RF-5 mediante una interfaz común de motor.

### RF-7 — Mapa de calor interactivo y responsive

- **RF-7.1** [UBICUO] El sistema deberá mostrar, por aula + instrumento, una matriz con estudiantes en filas (`N.°`, `Apellidos y nombres` y `Código` opcional) y preguntas/criterios en columnas agrupadas bajo su agrupador, coloreando cada celda por su valor y mostrando a la derecha el resumen de respuestas de cada estudiante (conteos por valor habilitado, puntaje/promedio y nivel de logro coloreado).
- **RF-7.2** [UBICUO] El sistema deberá mostrar el resumen por pregunta/criterio y por agrupador al pie de la matriz, y el resumen del aula (cantidad y % por nivel de logro, sin evaluar, incompletos y retirados) en el encabezado.
- **RF-7.3** [EVENTO] **Cuando** el DOCENTE toque o haga clic en una celda, el sistema deberá ofrecer un selector rápido con los símbolos o letras configurados y la opción vacía, y recalcular los resultados en menos de 100 ms.
- **RF-7.4** [OPCIONAL] **Donde** se use teclado físico, el sistema deberá permitir navegar con flechas y registrar valores mediante sus alias de captura.
- **RF-7.5** [UBICUO] El sistema deberá adaptarse a celular (≥ 360 px), tableta y PC, con columna de estudiantes y encabezados fijos al desplazarse.
- **RF-7.6** [UBICUO] El sistema deberá mostrar símbolos o texto además del color (WCAG 2.1 AA).
- **RF-7.7** [ESTADO] **Mientras** el usuario actúe con el rol `ADMIN`, el sistema deberá mostrar el mapa de calor estrictamente en solo lectura y rechazar en RLS cualquier escritura de respuestas o carga de plantilla (separación estricta de funciones).
- **RF-7.8** [ESTADO] **Mientras** el instrumento esté `CERRADO`, el sistema deberá mostrar el mapa de calor en solo lectura para todos.

### RF-8 — Offline-First y sincronización

- **RF-8.1** [UBICUO] El sistema deberá ser una PWA instalable cuyo Service Worker precargue los recursos necesarios para abrirse y operar sin conexión.
- **RF-8.2** [UBICUO] El sistema deberá escribir cada mutación de respuestas primero en IndexedDB y encolarla con `client_mutation_id` (UUID v4), marca de tiempo del cliente, dispositivo y usuario.
- **RF-8.3** [EVENTO] **Cuando** el dispositivo recupere la conexión, el sistema deberá sincronizar la cola con Supabase automáticamente, en orden de creación.
- **RF-8.4** [UBICUO] El servidor deberá aplicar las mutaciones de forma idempotente: un `client_mutation_id` ya aplicado no producirá efectos adicionales.
- **RF-8.5** [ESTADO] **Mientras** existan mutaciones pendientes o rechazadas, el sistema deberá mostrar su cantidad y el estado de conexión.
- **RF-8.6** [EVENTO] **Cuando** dos mutaciones afecten la misma celda, el sistema deberá conservar la de marca de tiempo de cliente más reciente (con desempate determinista por orden lexicográfico de `client_mutation_id`), acotando adelantos leves (`≤ 5 min`) a la hora del servidor, rechazando con error recuperable `RELOJ_ADELANTADO` marcas con adelanto `> 5 min` (sin eliminarlas de la cola local y pidiendo corregir la hora del dispositivo) y auditando toda mutación descartada.
- **RF-8.7** [NO DESEADO] **Si** el servidor rechaza una mutación (permiso revocado, instrumento cerrado, matrícula ajena al aula, valor no admitido), **entonces** el sistema deberá moverla a "No sincronizados" con el motivo, sin eliminarla, y permitir exportarla o descartarla explícitamente; en cambio, si la matrícula pertenece al aula pero pasó a `RETIRADO` mientras el docente trabajaba offline, el servidor deberá aceptar la respuesta como registro histórico excluido de los cálculos del aula (RF-2.5).
- **RF-8.8** [NO DESEADO] **Si** la sincronización falla por red o servidor, **entonces** el sistema deberá reintentar con retroceso exponencial sin perder ni duplicar mutaciones.
- **RF-8.9** [EVENTO] **Cuando** el docente abra un aula asignada con conexión, el sistema deberá descargar a IndexedDB los estudiantes, el instrumento y las respuestas necesarios para trabajar sin conexión.
- **RF-8.10** [EVENTO] **Cuando** el usuario cierre sesión con mutaciones pendientes o rechazadas, el sistema deberá cerrar de inmediato la sesión activa (protegiendo equipos compartidos), conservar intacta la base IndexedDB aislada de ese usuario para sincronizarla en su próximo inicio de sesión, ofrecer descargar un respaldo local y exigir doble confirmación explícita únicamente si el usuario elige borrar sus datos locales del equipo.

### RF-9 — Descarga de la plantilla Excel oficial

- **RF-9.1** [EVENTO] **Cuando** el DOCENTE solicite la plantilla de un aula + instrumento, el sistema deberá generar un `.xlsx` con los estudiantes activos (`N.°`, `Código` opcional en blanco si no se registró, `Apellidos y nombres`), las columnas de preguntas/criterios agrupadas y en el orden configurado, y las respuestas ya registradas.
- **RF-9.2** [UBICUO] El sistema deberá incluir una hoja de metadatos oculta y protegida con: identificador y versión de estructura del instrumento, identificador del aula, fecha de generación y firma de integridad (hash) sobre la estructura.
- **RF-9.3** [UBICUO] El sistema deberá aplicar listas desplegables únicamente con los valores habilitados del instrumento (omitiendo `Parcial` si `permite_parcial` está deshabilitado) en las celdas de respuesta y proteger encabezados y columnas de identificación.
- **RF-9.4** [ESTADO] **Mientras** el dispositivo esté sin conexión, el sistema deberá generar la plantilla con los datos de IndexedDB.

### RF-10 — Carga validada de la plantilla oficial

- **RF-10.1** [EVENTO] **Cuando** el DOCENTE suba un `.xlsx`, el sistema deberá validar antes de aplicar: firma, instrumento y versión, aula asignada, correspondencia exacta de filas de estudiantes contra los identificadores de matrícula firmados en metadatos (`N.°`, nombre y código opcional sin alteración) y valores de cada celda (símbolo o alias, sin distinguir mayúsculas y normalizando caracteres equivalentes como `-`/`−` o `x`/`×`).
- **RF-10.2** [NO DESEADO] **Si** el archivo no es una plantilla oficial de Mapcolor o su firma no coincide, **entonces** el sistema deberá rechazarlo completo e indicar descargar la plantilla vigente.
- **RF-10.3** [NO DESEADO] **Si** hay valores no admitidos, estudiantes desconocidos o retirados, o filas/columnas alteradas, **entonces** el sistema deberá rechazar la carga completa y listar cada error con hoja, fila, columna y motivo.
- **RF-10.4** [EVENTO] **Cuando** la validación sea exitosa, el sistema deberá tratar toda celda vacía del Excel como "sin cambios" (nunca como borrado de una respuesta ya registrada), mostrar una vista previa detallada (celdas nuevas, modificadas, en blanco ignoradas con valor previo y sin cambios) y aplicar solo tras confirmación.
- **RF-10.5** [UBICUO] El sistema deberá aplicar la carga confirmada como mutaciones encoladas según RF-8 (una por celda modificada), con o sin conexión.
- **RF-10.6** [NO DESEADO] **Si** la plantilla corresponde a una versión de estructura anterior del instrumento, **entonces** el sistema deberá rechazarla e indicar la versión vigente.

### RF-11 — Gráficos y reportes

- **RF-11.1** [UBICUO] El sistema deberá mostrar, por aula + instrumento, un gráfico de barras de **Niveles de Logro** con cantidad y % de estudiantes por nivel, con los colores de la escala.
- **RF-11.2** [UBICUO] El sistema deberá mostrar, por aula + instrumento, un gráfico de barras por **Pregunta/Criterio** (y por agrupador) con el % de logro normalizado, resaltando los críticos y permitiendo ordenar de menor a mayor.
- **RF-11.3** [ESTADO] **Mientras** el usuario sea ADMIN, el sistema deberá ofrecer el **reporte comparativo entre secciones** del mismo grado e instrumento (ej. 1.° A vs. 1.° B), con niveles de logro y desempeño por pregunta/criterio lado a lado y el total del grado.
- **RF-11.4** [ESTADO] **Mientras** el usuario sea ADMIN, el sistema deberá ofrecer consolidados filtrables por periodo, nivel, área, grado e instrumento.
- **RF-11.5** [NO DESEADO] **Si** un DOCENTE intenta acceder a comparativos o consolidados, **entonces** el sistema deberá ocultar la opción en la interfaz, restringir mediante RLS la lectura de filas a sus combinaciones `(aula + área)` asignadas y rechazar en PostgreSQL la ejecución de cualquier función RPC de comparativos o consolidados cuando el rol en la institución activa no sea `ADMIN`.
- **RF-11.6** [UBICUO] El sistema deberá calcular todos los gráficos y reportes con las mismas funciones puras de RF-5 y RF-6.
- **RF-11.7** [ESTADO] **Mientras** el usuario sea ADMIN, el sistema deberá ofrecer comparativos **entre grados y entre niveles** basados siempre en el `% de logro normalizado`, agrupando la distribución por niveles de logro lado a lado únicamente cuando los instrumentos comparados compartan la misma estructura de escala (mismo número `K` y abreviaturas de niveles en orden; en caso contrario mostrará cada distribución por separado) y mostrando detalle por pregunta/criterio solo cuando usen el mismo instrumento.

### RF-12 — Exportación a Excel y PDF

- **RF-12.1** [EVENTO] **Cuando** el usuario exporte un aula + instrumento a Excel, el sistema deberá generar un `.xlsx` con el mapa de calor coloreado (símbolos, etiquetas y colores configurados), columnas de resumen de respuestas por estudiante (`Adecuadas`, `Parciales`, `Inadecuadas`, `Omitidas` o letras, puntaje/promedio y nivel), resumen por pregunta/criterio, por agrupador y del aula.
- **RF-12.2** [EVENTO] **Cuando** el usuario exporte a PDF, el sistema deberá generar un documento con encabezado institucional (institución, periodo, nivel, grado, sección, área, instrumento, docente, fecha), tabla del mapa de calor con conteos por estudiante, gráficos de RF-11.1 y RF-11.2 y tabla de ítems críticos.
- **RF-12.3** [ESTADO] **Mientras** el usuario sea ADMIN, el sistema deberá permitir exportar también comparativos y consolidados a Excel y PDF; al exportar un comparativo entre secciones de un grado a Excel, deberá incluir en el mismo libro `.xlsx` la pestaña `Comparativo` más una pestaña individual con el mapa de calor completo de cada sección comparada (ej. `1.° A`, `1.° B`).
- **RF-12.4** [UBICUO] El sistema deberá garantizar que los valores exportados sean idénticos a los de pantalla, por provenir de las mismas funciones puras.
- **RF-12.5** [ESTADO] **Mientras** el dispositivo esté sin conexión, el sistema deberá exportar con los datos de IndexedDB e indicar en el documento si hay registros pendientes de sincronizar.

---

## 7. Entidades clave

| Entidad | Descripción |
|---|---|
| Institución | Tenant; contiene todo lo demás. |
| Membresía (usuario_rol) | Usuario + institución + rol (`ADMIN` / `DOCENTE`) + activo. |
| Periodo, Nivel, Grado, Área | Catálogos configurables de la institución. |
| Aula | Periodo + grado (→ nivel) + sección. |
| Asignación docente–aula | Docente + aula + área opcional. |
| Estudiante / Matrícula | Persona y su pertenencia a un aula con estado activo/retirado. |
| Instrumento | Área, grados, motor, peso Parcial, umbral crítico, estado, versión de estructura. |
| Agrupador | Competencia / Tipo de texto / Capacidad u otro, por instrumento. |
| Pregunta/Criterio | Columna del mapa de calor con código, agrupador, orden y puntaje (Motor A). |
| Valor de respuesta | Motor A: símbolo, alias y color por valor. Motor B: letra, peso y color. |
| Escala de logro / Nivel | Niveles con rangos y color, propia de cada instrumento. |
| Evaluación de aula | Aplicación de un instrumento en un aula. |
| Respuesta | Valor de una celda + metadatos de sincronización. |
| Auditoría | Registro de cambios de configuración y mutaciones descartadas. |

---

## 8. Requisitos no funcionales

| ID | Categoría | Requisito |
|---|---|---|
| RNF-1 | Código | TypeScript `strict: true`; prohibido `any`; ESLint en verde. |
| RNF-2 | Rendimiento | Recálculo del mapa de calor de 45 estudiantes × 60 preguntas en < 100 ms en celular de gama media; interacción de celda < 100 ms. |
| RNF-3 | Rendimiento | Primera carga < 3 s en 4G; arranque offline desde caché < 2 s; ExcelJS/jsPDF con carga diferida. |
| RNF-4 | Rendimiento | Generación de PDF/Excel de un aula en < 5 s sin bloquear la interfaz (Web Worker). |
| RNF-5 | Despliegue | Frontend estático en **Cloudflare Pages** (HTTPS, SPA fallback, `sw.js` sin caché); variables públicas solo `SUPABASE_URL` y clave `anon`. |
| RNF-6 | Seguridad | RLS habilitado y forzado en **todas** las tablas verificando `institucion_activa_id` en el JWT/sesión; claves foráneas compuestas `(institucion_id, id)` en todas las relaciones de negocio para impedir cruces entre instituciones; sin acceso `anon` a datos; clave `service_role` solo en funciones de servidor; toda lógica de permisos en Supabase. |
| RNF-7 | Seguridad | Archivos subidos: solo `.xlsx` ≤ 5 MB, procesados en el cliente, sin macros ni fórmulas ejecutadas. |
| RNF-8 | Seguridad / Privacidad | Datos de menores: mínimos necesarios (apellidos, nombres y código opcional); bases IndexedDB separadas por `(usuario_id, institucion_id)`; cierre inmediato de sesión en equipos compartidos sin destruir colas pendientes salvo orden explícita con doble confirmación. |
| RNF-9 | Calidad | Cobertura ≥ 90 % en motores, validador de plantilla y cola de sincronización. |
| RNF-10 | Precisión | Configuraciones numéricas con hasta 2 decimales; sumas y agregaciones internas exactas en enteros sin redondeo intermedio; redondeo único a 2 decimales (mitad hacia arriba) aplicado al puntaje/promedio final y al `% de logro` antes de clasificar nivel (RF-4.3) y evaluar umbral crítico (RF-5.6, RF-6.6), garantizando cero discrepancias visuales entre número mostrado y nivel asignado. |
| RNF-11 | Accesibilidad / Idioma | WCAG 2.1 AA; interfaz en español (Perú) con terminología CNEB. |
| RNF-12 | Compatibilidad | Últimas 2 versiones de Chrome, Edge, Safari (iOS/macOS) y Firefox; Android 9+. |

---

## 9. Casos límite

| ID | Caso | Comportamiento esperado | Req. |
|---|---|---|---|
| CL-1 | Rangos solapados (Proceso `(11, 15]`, Logrado `(14, 18]`) | Se impide guardar; se señalan los niveles en conflicto. | RF-4.6 |
| CL-2 | Rangos con hueco (Proceso hasta 13, Logrado desde 14, con puntajes decimales) | Se impide guardar; se indica el intervalo no cubierto. | RF-4.6 |
| CL-3 | Puntaje/promedio exactamente en un corte (ej. `2.50` con Proceso `(1.50, 2.50]` y Logrado `(2.50, 3.00]`) | Se asigna el nivel cuyo límite superior es `2.50` (Proceso, regla `≤` MINEDU). | RF-4.3 |
| CL-4 | Puntaje igual a `0` o al máximo (ej. `7/7` con Logrado `(6, 7]`) | `0` cae en el primer nivel `[0, máx_1]` y `7` cae en el nivel superior `(6, 7]` sin requerir rango degenerado `[7, 7]`. | RF-4.3 |
| CL-5 | Estudiante sin ninguna celda registrada | **Sin evaluar**; fuera del denominador de niveles; reportado aparte. | RF-7.2 |
| CL-6 | Estudiante con celdas parcialmente registradas | **Incompleto**; puntaje/promedio provisional sin nivel; fuera de la distribución de niveles; sus celdas sí cuentan por pregunta. | RF-5.4, RF-6.3 |
| CL-7 | Omitida (−) vs. vacía | Omitida vale 0 y cuenta como registrada; vacía no cuenta. | RF-5.2 |
| CL-8 | `permite_parcial = true` con `peso Parcial = 0` vs. `permite_parcial = false` | Con `true` y peso `0`, `●` vale 0 pero se habilita y cuenta separado de `x`; con `false`, `●` se oculta en matriz/Excel y se rechaza al validar. | RF-3.3, RF-5.1, RF-5.5 |
| CL-9 | Aula sin estudiantes evaluados | Gráficos con estado "Sin datos"; sin división entre cero. | RF-11 |
| CL-10 | Pregunta sin celdas registradas | % "Sin datos"; no se marca crítica. | RF-5.5 |
| CL-11 | Mutación reenviada tras corte de red | Ignorada por `client_mutation_id`; sin duplicados. | RF-8.4 |
| CL-12 | Misma celda editada offline en dos dispositivos / reloj desfasado | Gana la marca de tiempo más reciente (desempate por `client_mutation_id`); adelantos `≤ 5 min` se acotan a hora servidor y `> 5 min` se rechazan con `RELOJ_ADELANTADO` conservando la cola local. | RF-8.6 |
| CL-13 | Docente pierde la asignación trabajando offline | Mutaciones rechazadas → "No sincronizados", sin perderse. | RF-8.7 |
| CL-14 | Instrumento cerrado con mutaciones offline pendientes | Rechazadas con motivo "instrumento cerrado". | RF-8.7 |
| CL-15 | ADMIN cambia escala, peso Parcial o símbolos con respuestas registradas | Resultados recalculados en todas las vistas y exportaciones; cambio auditado. | RF-3.7 |
| CL-16 | Plantilla con columnas añadidas, filas reordenadas o firma alterada | Rechazo completo con detalle. | RF-10.2, RF-10.3 |
| CL-17 | Plantilla con estudiante retirado después de generada | Error de fila; rechazo hasta descargar plantilla vigente. | RF-10.3 |
| CL-18 | IndexedDB llena o no disponible | Se bloquea el registro con aviso; nunca se descarta en silencio. | RF-8.2 |
| CL-19 | Escala literal con pesos no consecutivos (0, 2, 3, 5) | Aceptada; dominio y normalización usan `[mín, máx]`. | RF-4.5, RF-6.5 |
| CL-20 | ADMIN de la institución X consulta la institución Y | Denegado por RLS. | RF-1.10 |
| CL-21 | Docente en dos instituciones | Ve solo la institución activa; datos offline separados. | RF-1.9 |
| CL-22 | % de logro igual al umbral (50 %) | No crítico (comparación estricta). | RF-5.6, RF-6.6 |
| CL-23 | Escala literal con un único peso | Se impide guardar (evita división entre cero). | RF-4.1, RF-6.5 |
| CL-24 | Símbolos o alias duplicados (ej. `x` para Incorrecta y Omitida) | Se impide guardar. | RF-3.10 |
| CL-25 | Excel con `X` mayúscula, `×` o `−` (U+2212) en lugar del símbolo configurado | Se normaliza y acepta si equivale a un valor admitido; si no, error de celda. | RF-10.1 |
| CL-26 | Pregunta sin agrupador | Se muestra bajo "Sin agrupador"; no afecta cálculos totales. | RF-3.2, RF-7.1 |
| CL-27 | ADMIN intenta quitar al último ADMIN activo | Bloqueado. | RF-2.9 |
| CL-28 | Celda con valor previo en BD viene vacía en plantilla Excel subida | Se ignora como "sin cambios" (se informa en vista previa); nunca borra el valor existente. | RF-10.4 |
| CL-29 | Estudiante evaluado offline pasa a `RETIRADO` antes de sincronizar | El servidor guarda la respuesta como histórico y la excluye de los cálculos del aula. | RF-2.5, RF-8.7 |
| CL-30 | Promedio periódico `5/3 = 1.6666...` frente a corte `1.66` (`Inicio [1.00, 1.66]`, `Proceso (1.66, 2.50]`) | Se redondea una vez a `1.67` antes de clasificar (`1.67 > 1.66` → Proceso), coincidiendo con el `1.67` impreso. | RF-4.3, RNF-10 |
| CL-31 | ADMIN intenta editar preguntas, puntajes o pesos de rúbrica de instrumento `PUBLICADO` con 0 respuestas | Bloqueado desde `PUBLICADO` para proteger captura offline; debe duplicar versión. | RF-3.6 |
| CL-32 | Cierre de sesión en PC compartida con mutaciones pendientes | Se cierra la sesión activa de inmediato, se preserva la cola aislada del usuario y se ofrece exportar respaldo. | RF-8.10, RNF-8 |
| CL-33 | Invitación a docente que ya trabaja en otra institución | Nace `PENDIENTE`; no activa acceso ni expone membresías ajenas hasta que el docente acepte. | RF-2.7 |
| CL-34 | Comparativo entre grados con escalas de distinto número de niveles | Compara `% de logro normalizado` y muestra las distribuciones de niveles por separado sin mezclarlas. | RF-11.7 |
| CL-35 | Estudiante registrado sin código SIAGIE/DNI | Permitido; opera con su matrícula e identificador interno y `N.° de orden` en matriz, plantilla y reportes. | RF-2.2, RF-9.1 |

---

## 10. Fuera de alcance (feature 001)

- Integración o importación masiva desde SIAGIE u otros sistemas del MINEDU.
- Carga de archivos Excel que no sean la plantilla oficial de Mapcolor.
- Roles adicionales (padres, estudiantes, UGEL) y portales para familias.
- Notificaciones por correo, push o mensajería.
- Análisis histórico o longitudinal entre periodos y predicciones.
- Banco de preguntas, aplicación de exámenes en línea o corrección automática con OCR.
- Edición colaborativa en tiempo real de la misma aula (se resuelve con last-write-wins).
- Gestión de calificaciones oficiales para libretas o actas.
- Facturación y autoservicio de alta de instituciones (lo hace el operador, RF-2.6).

---

## 11. Criterios de finalización (Definition of Done)

1. Cada RF-1 a RF-12 está trazado a tareas en `tasks.md` y a pruebas automatizadas.
2. `npm run test`, `npx tsc --noEmit` y `npm run lint` en verde.
3. Motores A y B con pruebas para CL-1 a CL-10, CL-19, CL-22, CL-23, CL-26, CL-30, CL-34 y cobertura ≥ 90 %.
4. Pruebas RLS (pgTAP) demuestran: aislamiento por institución activa y FKs compuestas; DOCENTE aislado por `(aula + área)`; DOCENTE sin permisos de configuración; ADMIN estrictamente solo lectura de respuestas; DOCENTE bloqueado en RPC de comparativos/consolidados; bloqueo estructural desde `PUBLICADO` (CL-31).
5. Cola offline con pruebas de idempotencia, reintento, last-write-wins con guardia de reloj (CL-12), aceptación histórica de retirados (CL-29), rechazo, cuota (CL-11 a CL-14, CL-18) y cierre de sesión seguro en equipo compartido (CL-32).
6. Prueba E2E: registro sin conexión → recarga → reconexión → datos en Supabase sin duplicados ni pérdidas.
7. La carga de plantilla rechaza archivos no oficiales y alterados (CL-16, CL-17, CL-25), ignora celdas vacías sin borrar datos previos (CL-28) y acepta la vigente con vista previa, incluso con estudiantes sin código externo (CL-35).
8. Exportaciones Excel y PDF de un aula de prueba coinciden celda a celda con la pantalla.
9. PWA instalable; Lighthouse PWA, rendimiento y accesibilidad ≥ 90; desplegada en Cloudflare Pages.
10. Revisión de código confirma que no hay áreas, cantidades de preguntas/criterios, símbolos, umbrales ni escalas fijos en el código.

---

## 12. Supuestos y decisiones

- **S-1** ✅ Multi-institución en una sola instalación (un proyecto Supabase, un despliegue en Cloudflare Pages), aislada por `institucion_id` fijado en JWT/sesión + FKs compuestas `(institucion_id, id)` + RLS.
- **S-2** ✅ Solo dos roles por institución; ADMIN agrupa a Director y Coordinador Pedagógico (Constitución §4) bajo separación estricta de funciones (ADMIN nunca escribe respuestas; si también dicta aula, usa una cuenta DOCENTE).
- **S-3** El puntaje por pregunta del Motor A es configurable con hasta 2 decimales (por defecto `1.00`, `≥ 0.01`); `permite_parcial` es configurable por instrumento y `peso_parcial` vive en `[0, 0.99]`.
- **S-4** ✅ Umbral crítico en % de logro normalizado para ambos motores, valor inicial **50 %** sembrado como dato y editable por instrumento: criterio claro ("menos de la mitad del logro posible"), evita la fatiga de alertas en diagnósticos de inicio de año, equivale a promedio 2.5 en C=1…AD=4 y se adapta a escalas personalizadas.
- **S-5** Las respuestas son los únicos datos fuente; puntajes, promedios y niveles son siempre derivados.
- **S-6** Los cuatro valores del Motor A (Correcta, Parcial, Incorrecta, Omitida) tienen semántica fija; lo configurable es su símbolo, alias, color y el peso de Parcial.
