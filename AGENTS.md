# AGENTS.md — Mapcolor

## Proyecto
Aplicación web progresiva (PWA) Offline-First para generar, gestionar y almacenar mapas de calor de calificaciones y evaluaciones diagnósticas de cualquier nivel (Primaria/Secundaria), área, grado y sección, con carga/descarga de plantillas Excel, gráficos automáticos y exportación a Excel/PDF. Stack: React + TypeScript, Supabase (PostgreSQL + RLS), Service Worker + IndexedDB, Cloudflare Pages.

## Enrutamiento de Modelos en Antigravity
- **Gemini (Principal)**: Maquetación responsiva (móvil/tableta/PC), matriz interactiva de mapa de calor, gráficos, importación/exportación Excel y PDF, y suites de tests unitarios.
- **Claude Opus (Quirúrgico)**: Especificación EARS, diseño del motor de cálculo dual (Ítems vs. Criterios), políticas RLS multi-aula en Supabase y cola de sincronización IndexedDB.

## Comandos
- Desarrollo: `npm run dev`
- Compilación Cloudflare Pages: `npm run build`
- Tests: `npm run test`
- Verificación de tipos y lint: `npx tsc --noEmit && npm run lint`

## Estilo y convenciones
- TypeScript estricto (`strict: true`, prohibido `any`).
- Dominio pedagógico en español (Perú / CNEB): niveles, áreas, competencias, capacidades, criterios, niveles de logro.

## Reglas
- Lee `docs/constitution.md` y la `spec.md` activa antes de tocar código.
- Implementa UNA tarea a la vez aplicando TDD: test primero, código mínimo, `npm run test` y `npx tsc --noEmit` en verde, marcar `[x]` en `tasks.md` y detenerse.
