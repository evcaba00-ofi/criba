# Especificación — «Criba»: revisor automático de entregas de pruebas técnicas

## Problema
Una empresa que contrata desarrolladores con una prueba técnica (app en Next.js, publicada en Vercel, repositorio en GitHub con agentes de IA) recibe decenas de entregas. Antes de valorar la calidad, alguien tiene que comprobar a mano lo básico en cada una: ¿la URL abre sin login?, ¿es la de producción?, ¿el repositorio es accesible?, ¿están los `.md` de los agentes?, ¿hay claves subidas? Ese cribado es repetitivo, lento y propenso a errores.

## Solución
Una herramienta interna: el revisor pega la URL de la app y la del repositorio, y en unos segundos obtiene un informe con semáforo por cada comprobación. Las revisiones se guardan para consultarlas y comparar candidatos.

## Usuarios
Solo personal interno (revisores). Hay login. No hay registro público: los usuarios se crean desde Supabase.

## Pantallas
1. **/login** — email y contraseña (Supabase Auth).
2. **/** — listado de revisiones del usuario: candidato, fecha, puntuación, semáforo global. Ordenado por fecha, la más reciente arriba.
3. **/revisiones/nueva** — formulario: nombre del candidato, URL de la app, URL del repositorio de GitHub, notas (opcional). Botón «Revisar».
4. **/revisiones/[id]** — informe: cada comprobación con estado (✅ ok / ⚠️ aviso / ❌ fallo), explicación en lenguaje claro y evidencia (código HTTP, archivo encontrado, ruta del archivo con la posible clave…). Botón para volver a ejecutar la revisión.

## Comprobaciones
| Id | Comprobación | ✅ | ⚠️ | ❌ |
|---|---|---|---|---|
| C1 | App pública | responde 200 sin cookies | 3xx a otra web | 401/403, redirige a login de Vercel (`vercel.com/login`, `_vercel_sso`), error o timeout |
| C2 | URL de producción | dominio corto (`proyecto.vercel.app` o dominio propio) | — | patrón de vista previa (`-git-`, o segmento hash tipo `proyecto-a1b2c3d4e-equipo.vercel.app`) |
| C3 | Repositorio accesible | la API de GitHub devuelve el repo | — | 404 / privado / URL no es de GitHub |
| C4 | Agentes definidos | `CLAUDE.md` o `AGENTS.md` en la raíz **y** al menos 2 `.md` en `.claude/agents/` (o equivalente en `.codex/`) | solo uno de los dos | ninguno |
| C5 | Directrices de testing | existe un `.md` de directrices o un agente de testing con reglas | — | no existe |
| C6 | Sin secretos en el repo | nada sospechoso | — | archivo `.env*` subido (salvo `.env.example`) o patrón de clave en el código (ver lista) |
| C7 | Stack pedido | `package.json` con `next` y (`@supabase/*` o `firebase`) | falta la base de datos | no hay `next` |
| C8 | README útil | README con pasos de instalación/arranque | README sin pasos | sin README |

Patrones de secretos (C6): `sk-ant-`, `sk-proj-`/`sk-` + 20 caracteres, `AIza` + 35, `ghp_`/`github_pat_`, `-----BEGIN ... PRIVATE KEY-----`, un JWT con `"role":"service_role"`, `SUPABASE_SERVICE_ROLE_KEY=` con valor. La `anon key` de Supabase NO es secreta: no marcarla como fallo.

**Casos especiales** (decididos por el usuario el 2026-12-01):
- Si GitHub limita las peticiones, las comprobaciones que no se pudieron hacer (C3–C8) se marcan como ⚠️ aviso con «Límite de GitHub alcanzado, reintenta en X minutos». No es culpa del candidato.
- Si el repositorio no existe o es privado (C3 ❌), C4–C8 se marcan como ❌ fallo con «No se pudo comprobar: el repositorio no es accesible».

**Casos especiales** (decididos por el usuario el 2026-12-02):
- Si GitHub falla de forma pasajera (error 5xx, timeout), las comprobaciones afectadas (C3–C8) se marcan como ⚠️ aviso con indicación de reintentar. No es culpa del candidato.
- C2: `-git-` solo cuenta como vista previa si sigue el formato de Vercel `proyecto-git-rama-equipo.vercel.app` (al menos un tramo de rama y otro de equipo después de `-git-`). `mi-git-tool.vercel.app` es ✅.

**Puntuación:** ok = 1, aviso = 0,5, fallo = 0; sobre 8, mostrada sobre 10. Semáforo global: rojo si C1, C3 o C6 fallan; verde si todo ok; ámbar en otro caso.

## Datos (Supabase)
Tabla `revisiones`: `id uuid pk`, `user_id uuid` (auth.users), `candidato text`, `url_app text`, `url_repo text`, `notas text`, `resultado jsonb` (array de comprobaciones), `puntuacion numeric`, `semaforo text`, `created_at timestamptz`.
RLS activado: cada usuario solo lee, crea, actualiza y borra sus propias filas.

## Límites técnicos
- Todas las comprobaciones se ejecutan en el servidor (Route Handler o Server Action), nunca en el navegador.
- Protección SSRF: solo `https://`, rechazar IPs privadas/locales y `localhost` (resolver DNS antes de pedir).
- Timeout de 8 s por petición; tamaño máximo leído por archivo 200 KB; máximo 150 archivos escaneados en C6.
- GitHub sin token permite 60 peticiones/hora: usar `GITHUB_TOKEN` opcional desde variable de entorno y mostrar un aviso claro si se alcanza el límite.
- Despliegue en Vercel (plan gratuito), URL de producción pública.

## Fuera de alcance
Evaluar la calidad del código del candidato, ejecutar su código o usar IA para puntuar. Criba hace el filtro objetivo; la valoración la hace una persona.
