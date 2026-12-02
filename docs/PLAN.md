# Plan de trabajo — Criba

Registro de tareas del equipo (orquestador → `develop` → `testing`). Estados: `pendiente` / `en curso` / `aprobada`.

| # | Tarea | Directrices clave | Estado | Vueltas de testing |
|---|---|---|---|---|
| T1 | Base: dependencias (`@supabase/ssr`, `@supabase/supabase-js`, `zod`, Vitest), scripts `test`, estructura `src/lib/`, `src/lib/types.ts`, `.env.example`, `.gitignore` con `.env.local` | D-01, D-05, D-11, D-12 | aprobada | 1 |
| T2 | Utilidades de red seguras: validación de URL (`https`), protección SSRF con resolución DNS, redirecciones manuales (máx. 5), timeout 8 s, lectura limitada a 200 KB; cliente GitHub con `GITHUB_TOKEN` opcional y detección de límite | D-03, D-05, D-06, D-07, D-08, D-13, D-14 | aprobada | 2 |
| T3 | Comprobaciones C1–C8 como funciones puras en `src/lib/checks/` + puntuación y semáforo global, con tests (ok/aviso/fallo, sin red) | D-13, D-14, D-15, D-16 | aprobada | 2 |
| T3.1 | Afinar C2: `-git-` solo es vista previa con formato `proyecto-git-rama-equipo` | D-14, D-15 | aprobada | 1 |
| T4 | Migración SQL `revisiones` con RLS en `supabase/migrations/` | D-04 | aprobada | 1 |
| T4.1 | Endurecer migración: quitar `TRUNCATE/REFERENCES/TRIGGER` a `authenticated` en `revisiones` | D-04 | aprobada | 1 |
| T5 | Login con Supabase Auth y protección de rutas (todo salvo `/login` requiere sesión) | D-04, D-05, D-06 | aprobada | 2 |
| T5.1 | Corregir error de Next «unstable value `Date.now()` while prerendering» en la cabecera (aparece con sesión real) | D-06, D-12 | aprobada | 1 |
| T6 | Pantalla `/revisiones/nueva` + Server Action que valida, ejecuta las comprobaciones y guarda | D-02, D-06, D-09, D-10, D-17 (validación zod con los mismos límites que la BD: candidato 1–200, URLs ≤ 2048, notas ≤ 5000) | pendiente | 0 |
| T7 | Pantallas `/` (listado) y `/revisiones/[id]` (informe + volver a ejecutar) | D-02, D-09, D-15, D-16, D-17 | pendiente | 0 |
| T8 | README de despliegue y revisión final (clon limpio, historial sin secretos). Incluir nota de Windows: Vitest falla con «failed to find the current suite» si la terminal abre la ruta con la unidad en minúscula (`c:\`) | D-18, D-19, D-01 | pendiente | 0 |

## Registro
- 2026-12-01 — Plan creado. Arranca T1.
- 2026-12-01 — T1 aprobada por testing a la primera. Notas: `@types/node` ^22 (peer de Vitest 5); fallo de Vitest con unidad en minúscula en Windows (entorno, no código) → documentar en README (T8). Arranca T2.
- 2026-12-01 — T2, vuelta 1: testing devuelve 2 fallos — [D-07] la resolución DNS no tenía timeout; [D-08] el límite secundario de GitHub (403 sin cabeceras) se confundía con «acceso denegado». Se pide además endurecer `..` en rutas de GitHub y el rango IPv6 `::ffff:0:0/96`. Devuelto a develop.
- 2026-12-01 — T2 aprobada por testing en la vuelta 2 (151 tests). Riesgo conocido y documentado: DNS rebinding (ventana entre resolver DNS y conectar), bajo para una herramienta interna con login.
- 2026-12-01 — Arranca T3. El usuario decide dos casos no cubiertos por la especificación (añadidos a ESPECIFICACION.md): límite de GitHub → C3–C8 en aviso; repo inaccesible → C4–C8 en fallo.
- 2026-12-01 — T3, vuelta 1: testing devuelve 5 fallos — [D-08] límite de GitHub en lecturas de archivos no se reflejaba en C5/C6; [D-15] mensaje engañoso «vuelve a ejecutar» para repos demasiado grandes; [D-15] C3 en aviso sin acción; [C6] no se escaneaban `.pem`/`.key`/`id_rsa`; [C6] `.env` dentro de `build/`/`dist/` no se marcaba. Devuelto a develop. Nota para T6: peor caso ~150 lecturas sin tope global de tiempo; vigilar el límite de duración de funciones en Vercel Hobby.
- 2026-12-01 — T3, vuelta 2: develop corrige los 5 fallos (239 tests). Para distinguir «repositorio demasiado grande» añade el tipo `demasiado_grande` al cliente GitHub de T2. Enviado a testing.
- 2026-12-01 — T3 aprobada por testing en la vuelta 2 (239 tests). Pendiente de decisión del usuario: (1) aviso vs. fallo en C3–C8 por errores transitorios de GitHub (hoy: aviso); (2) afinar el patrón `-git-` de C2 para evitar falsos positivos como `mi-git-tool.vercel.app`.
- 2026-12-02 — El usuario decide: (1) errores pasajeros de GitHub → aviso en C3–C8 (se mantiene el comportamiento actual); (2) afinar el patrón `-git-` de C2 (nueva tarea T3.1). Ambas en ESPECIFICACION.md. Arrancan T3.1 y T4 en paralelo (archivos independientes).
- 2026-12-02 — T3.1 aprobada por testing a la primera (242 tests). Nota: `mi-git-tool-x.vercel.app` cuenta como vista previa (encaja con proyecto-git-rama-equipo); inevitable sin más información.
- 2026-12-02 — T4 aprobada por testing a la primera (242 tests, build OK). El fallo de `npm test` que vio develop era el problema conocido de la unidad en minúscula (desde `C:\` pasa). Notas: (1) endurecer quitando `TRUNCATE/REFERENCES/TRIGGER` a `authenticated` (hoy no explotable desde la API) — pendiente de decidir; (2) T6 debe validar con los mismos límites de longitud que la BD.
- 2026-12-02 — El usuario aprueba el endurecimiento de permisos (T4.1). Arranca.
- 2026-12-02 — T4.1 aprobada por testing a la primera: `revoke all` + grant CRUD a `authenticated`; sin impacto en `service_role`, FK ni `auth.uid()`. Siguiente: T5.
- 2026-12-02 — Arranca T5 (login y protección de rutas). Next 16.4.6: el antiguo `middleware` ahora se llama `proxy`.
- 2026-12-02 — T5, vuelta 1: testing devuelve 1 fallo — [D-06] «Cerrar sesión» con `signOut()` global no borra las cookies si falla la red, y el usuario sigue dentro sin aviso; se pide `scope: "local"`. Pasa además todas las pruebas de redirección, cookies falsificadas, XSS en el email y ausencia de secretos en el HTML. Devuelto a develop.
- 2026-12-02 — T5 aprobada por testing en la vuelta 2 (265 tests, build OK). Cierre de sesión con `scope: "local"` + borrado manual de cookies `sb-*-auth-token` si falla; probado contra el servidor real con cookies falsificadas. Decisiones aceptadas: `getClaims()` (usuario borrado sigue dentro ≤ 1 h), cierre solo en este dispositivo. Pendiente con Supabase real: login correcto, refresco de sesión, cierre con éxito, 429.
- 2026-12-02 — Supabase real: proyecto `criba` (org Everdesa, Free, Europa) creado con autorización del usuario. Migración ejecutada en el SQL Editor sin errores y verificada en la base: RLS activo, 4 políticas `authenticated`, `authenticated` solo con DELETE/INSERT/SELECT/UPDATE, `anon` sin privilegios. `.env.local` (ignorado por git) con la URL; la anon key la pega el usuario.
- 2026-12-02 — Prueba con Supabase real: el usuario entra con su cuenta, ve su email en la cabecera y «Cerrar sesión» le devuelve a `/login`. Registro público rechazado por la API (`signup_disabled`) y lectura anónima de `revisiones` rechazada (401). Contraseña errónea → mensaje genérico. Aparece un error de Next en dev (`Date.now()` al prerenderizar `ZonaUsuario`) → T5.1.
- 2026-12-02 — T5.1 aprobada por testing a la primera (266 tests, build OK): `await connection()` tras `cookies()` en `crearClienteServidor`, como recomienda la guía de caching de Next 16 («Random values and timestamps»). Causa: `getClaims()` llama a `Date.now()` y con Partial Prefetching la fase runtime también cuenta como prerender.
