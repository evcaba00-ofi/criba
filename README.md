# Criba

**Producción:** _pendiente de despliegue_

Criba es una herramienta interna para cribar entregas de pruebas técnicas: una app en Next.js publicada en Vercel y un repositorio en GitHub preparado para agentes de IA. El revisor pega la URL de la app y la del repositorio. En unos segundos tiene un informe con semáforo por cada comprobación, y queda guardado para consultarlo y comparar candidatos. Criba no puntúa la calidad del código: hace el filtro objetivo y la valoración la hace una persona.

| Id | Comprobación | ✅ ok | ⚠️ aviso | ❌ fallo |
|---|---|---|---|---|
| C1 | App pública | responde 200 sin cookies | 3xx a otra web | 401/403, login de Vercel, error o timeout |
| C2 | URL de producción | dominio corto (`proyecto.vercel.app` o propio) | — | URL de vista previa (`-git-`, hash) |
| C3 | Repositorio accesible | la API de GitHub lo devuelve | — | 404, privado o no es GitHub |
| C4 | Agentes definidos | `CLAUDE.md`/`AGENTS.md` y ≥ 2 `.md` en `.claude/agents/` (o `.codex/`) | solo uno de los dos | ninguno |
| C5 | Directrices de testing | `.md` de directrices o agente de testing | — | no existe |
| C6 | Sin secretos en el repo | nada sospechoso | — | `.env*` subido o patrón de clave |
| C7 | Stack pedido | `next` y `@supabase/*` o `firebase` | falta la base de datos | no hay `next` |
| C8 | README útil | con pasos de instalación/arranque | sin pasos | sin README |

**Puntuación:** ok = 1, aviso = 0,5, fallo = 0, sobre 8 y mostrada sobre 10. **Semáforo:** rojo si fallan C1, C3 o C6; verde si todo está ok; ámbar en otro caso.

Documentación: [especificación](docs/ESPECIFICACION.md) · [directrices de calidad](docs/DIRECTRICES.md) · [plan y registro de trabajo](docs/PLAN.md).

## Cómo se construyó

Lo construyó un equipo de agentes de Claude Code:

- **Orquestador** ([`CLAUDE.md`](CLAUDE.md)): divide la especificación en tareas y las reparte. No escribe código.
- **`develop`** ([`.claude/agents/develop.md`](.claude/agents/develop.md)): implementa cada tarea.
- **`testing`** ([`.claude/agents/testing.md`](.claude/agents/testing.md)): revisa cada tarea contra [`docs/DIRECTRICES.md`](docs/DIRECTRICES.md) y es el único que la aprueba. Si encuentra fallos, vuelven a `develop`.

Cada tarea, sus vueltas de revisión y las decisiones tomadas están en [`docs/PLAN.md`](docs/PLAN.md).

## Requisitos

- **Node.js 20.9 o superior** (lo exige Next.js 16) y **npm**.
- Una cuenta de **Supabase** (el plan gratuito sirve).
- Una cuenta de **Vercel** (el plan gratuito sirve) y el repositorio subido a **GitHub**, para desplegar.

## Obtener el código

```bash
git clone https://github.com/evcaba00-ofi/criba.git
cd criba
```

## Variables de entorno

```bash
cp .env.example .env.local
```

Después rellena `.env.local`. Git lo ignora: no lo subas nunca.

| Variable | Obligatoria | Dónde se usa | Qué es |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | Servidor (el prefijo `NEXT_PUBLIC_` permitiría exponerla, pero hoy no llega al navegador) | URL del proyecto de Supabase. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí | Servidor (el prefijo `NEXT_PUBLIC_` permitiría exponerla, pero hoy no llega al navegador) | Clave **anon public**. No es secreta: la protección la da RLS. **Nunca pongas aquí la `service_role`**: Criba no la usa. |
| `GITHUB_TOKEN` | No | Solo servidor | Token de GitHub para subir el límite de la API. |

**`GITHUB_TOKEN`:** sin token, la API de GitHub permite **60 peticiones por hora** por IP. Cada revisión usa 2 (datos del repositorio y lista de archivos), así que sin token caben unas 30 revisiones por hora. Los archivos se leen de `raw.githubusercontent.com`, que no cuenta para ese cupo, así que el tamaño del repositorio no cambia el gasto. En Vercel la IP de salida se comparte con otros proyectos y el cupo puede estar ya gastado: por eso conviene poner `GITHUB_TOKEN`. Si se alcanza el límite, el informe lo dice («Límite de GitHub alcanzado, reintenta en X minutos») y no culpa al candidato. Para crear el token:

1. Ve a GitHub › Settings › Developer settings › Personal access tokens › **Fine-grained tokens** › Generate new token.
2. En *Repository access* elige **Public repositories (read-only)**. No añadas ningún otro permiso.
3. Copia el token en `GITHUB_TOKEN`.

## Supabase, paso a paso

1. **Crea un proyecto** en [supabase.com](https://supabase.com).
2. **Crea la tabla:** abre **SQL Editor**, pega el contenido de [`supabase/migrations/20261202000000_revisiones.sql`](supabase/migrations/20261202000000_revisiones.sql) y pulsa **Run**. Crea la tabla `revisiones` con RLS y sus políticas. Puedes ejecutarlo más de una vez sin errores.
3. **Cierra el registro público:** en **Authentication › Sign In / Providers**, desactiva **«Allow new users to sign up»**. Criba no tiene registro: los revisores los creas tú.
4. **Crea un usuario revisor:** en **Authentication › Users › Add user**, escribe email y contraseña y marca **«Auto Confirm User»**.
5. **Copia las claves:** en **Project Settings › API Keys** está la URL del proyecto (`NEXT_PUBLIC_SUPABASE_URL`). La clave **anon public** (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) está en la pestaña **Legacy API Keys**. Si tu panel muestra los menús con otro nombre, busca la URL del proyecto y la clave pública *anon*.

## Arrancar en local

```bash
npm install
npm run dev
```

Abre http://localhost:3000 y entra con el usuario revisor que creaste en Supabase.

## Tests y calidad

```bash
npm test            # tests de Vitest (sin red: fetch y DNS simulados)
npm run lint        # ESLint
npx tsc --noEmit    # comprobación de tipos
npm run build       # build de producción
```

> **Nota para Windows:** Vitest falla en todas las suites («Cannot read properties of undefined (reading 'config')» o «failed to find the current suite») si la terminal abre la carpeta con la unidad en minúscula (`c:\…`). Ábrela con la unidad en mayúscula, por ejemplo `cd "C:\ruta\al\proyecto"`. Es un problema del entorno, no del código.

## Desplegar en Vercel

1. En Vercel, **Add New › Project** e importa el repositorio de GitHub. Framework Preset: **Next.js**.
2. En **Environment Variables** añade `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y, si quieres, `GITHUB_TOKEN`.
3. Pulsa **Deploy**.
4. **Desactiva Deployment Protection:** en **Settings › Deployment Protection**, desactiva **Vercel Authentication**. Así la URL de producción abre en una ventana de incógnito sin pedir login de Vercel.
5. Abre la URL de producción y entra con el usuario revisor.

**Duración de las revisiones:** las páginas que lanzan revisiones (`/revisiones/nueva` y `/revisiones/[id]`) declaran `maxDuration = 60`, que el plan gratuito de Vercel admite. Dentro, la revisión tiene un plazo de 40 s. Si GitHub va lento, a los 40 s se cancelan las peticiones pendientes, lo que no dio tiempo a comprobar queda en ⚠️ aviso («reintenta») y el informe se guarda igual.

## Seguridad y decisiones técnicas

- **Acceso por usuario:** RLS activado en `revisiones`. Cada operación está limitada a `auth.uid() = user_id`. A `anon` no se le da ningún permiso, y a `authenticated` solo `select`, `insert`, `update` y `delete` (sin `TRUNCATE`, que se salta RLS).
- **Sesión verificada en el servidor** con `getClaims()`, que valida la firma del JWT. El proxy y cada página o Server Action privada lo comprueban por separado.
- **Ninguna clave en el navegador.** Todo el acceso a Supabase pasa por el servidor (proxy, Server Components y Server Actions). Si alguna vez llegara una clave al navegador, solo sería la anon key. `GITHUB_TOKEN` se lee solo en el servidor.
- **Protección SSRF:** solo se aceptan URLs `https://`. Se resuelve el DNS y se rechazan `localhost` e IPs privadas o locales. Las redirecciones se siguen a mano (máximo 5) y cada salto pasa la misma validación.
- **Límites:** timeout de 8 s por petición, un máximo de 200 KB leídos por archivo y de 150 archivos escaneados por repositorio.
- **Límite de GitHub** (403/429): se muestra como aviso con los minutos de espera, sin confundirlo con «repositorio privado».
- **Claves enmascaradas:** C6 muestra la ruta, la línea y la clave enmascarada (`sk-ant-****…ab12`), nunca completa.
- **Plazo global de 40 s** con `AbortSignal`: si GitHub va lento, sale un aviso y el informe se guarda.
- **Sin XSS:** todo texto del usuario o de webs externas se pinta como texto. No se usa `dangerouslySetInnerHTML`.
- **Validación en el servidor** con zod, con los mismos límites que la base de datos.

## Limitaciones conocidas

- Un usuario borrado en Supabase puede seguir dentro hasta que caduque su token de acceso (1 h por defecto).
- «Cerrar sesión» cierra solo la sesión del dispositivo actual.
- La página «No encontrada» (id no válido, inexistente o de otro usuario) responde con código HTTP 200. Con Cache Components, la respuesta empieza antes de consultar la base de datos. Se muestra la página 404 con `noindex`.
- «Volver a ejecutar» sobrescribe el resultado anterior (no hay historial), y la fecha que se muestra es la de creación.
- **DNS rebinding:** entre resolver el DNS y conectar, el DNS podría cambiar de respuesta. `fetch` no permite fijar la IP de conexión. El riesgo es bajo para una herramienta interna con login.
- C2 trata `mi-git-tool-x.vercel.app` como vista previa, porque encaja con el formato `proyecto-git-rama-equipo` de Vercel.
