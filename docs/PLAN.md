# Plan de trabajo — Criba

Registro de tareas del equipo (orquestador → `develop` → `testing`). Estados: `pendiente` / `en curso` / `aprobada`.

| # | Tarea | Directrices clave | Estado | Vueltas de testing |
|---|---|---|---|---|
| T1 | Base: dependencias (`@supabase/ssr`, `@supabase/supabase-js`, `zod`, Vitest), scripts `test`, estructura `src/lib/`, `src/lib/types.ts`, `.env.example`, `.gitignore` con `.env.local` | D-01, D-05, D-11, D-12 | aprobada | 1 |
| T2 | Utilidades de red seguras: validación de URL (`https`), protección SSRF con resolución DNS, redirecciones manuales (máx. 5), timeout 8 s, lectura limitada a 200 KB; cliente GitHub con `GITHUB_TOKEN` opcional y detección de límite | D-03, D-05, D-06, D-07, D-08, D-13, D-14 | en curso | 0 |
| T3 | Comprobaciones C1–C8 como funciones puras en `src/lib/checks/` + puntuación y semáforo global, con tests (ok/aviso/fallo, sin red) | D-13, D-14, D-15, D-16 | pendiente | 0 |
| T4 | Migración SQL `revisiones` con RLS en `supabase/migrations/` | D-04 | pendiente | 0 |
| T5 | Login con Supabase Auth y protección de rutas (todo salvo `/login` requiere sesión) | D-04, D-05, D-06 | pendiente | 0 |
| T6 | Pantalla `/revisiones/nueva` + Server Action que valida, ejecuta las comprobaciones y guarda | D-02, D-06, D-09, D-10, D-17 | pendiente | 0 |
| T7 | Pantallas `/` (listado) y `/revisiones/[id]` (informe + volver a ejecutar) | D-02, D-09, D-15, D-16, D-17 | pendiente | 0 |
| T8 | README de despliegue y revisión final (clon limpio, historial sin secretos). Incluir nota de Windows: Vitest falla con «failed to find the current suite» si la terminal abre la ruta con la unidad en minúscula (`c:\`) | D-18, D-19, D-01 | pendiente | 0 |

## Registro
- 2026-12-01 — Plan creado. Arranca T1.
- 2026-12-01 — T1 aprobada por testing a la primera. Notas: `@types/node` ^22 (peer de Vitest 5); fallo de Vitest con unidad en minúscula en Windows (entorno, no código) → documentar en README (T8). Arranca T2.
