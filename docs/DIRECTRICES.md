# Directrices de calidad — Criba

Reglas que `develop` debe cumplir y que `testing` comprueba. Cada regla es verificable: si no se puede comprobar, no es una regla.

## Seguridad
- **D-01 — Sin secretos en el repositorio.** Ninguna clave, token ni contraseña en el código ni en el historial de git. `.env.local` en `.gitignore`. `.env.example` solo con nombres de variables y valores vacíos o de ejemplo.
- **D-02 — Sin XSS.** Prohibido `dangerouslySetInnerHTML`. Todo texto que venga del usuario o de webs externas (nombre del candidato, notas, títulos, mensajes de error) se pinta como texto. Probar con `<script>alert(1)</script>` e `<img src=x onerror=alert(1)>` en el nombre y en las notas.
- **D-03 — Protección SSRF.** Las URLs a revisar solo se aceptan con `https://`. Se rechazan `localhost`, `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1` y `fc00::/7`, comprobando la IP resuelta por DNS, no solo el texto. Las redirecciones se siguen manualmente (máximo 5) y cada salto pasa la misma validación.
- **D-04 — Acceso por usuario.** La tabla `revisiones` tiene RLS activado con políticas que limitan cada operación a `auth.uid() = user_id`. Ninguna ruta de la app funciona sin sesión, salvo `/login`.
- **D-05 — Solo anon key en el cliente.** El navegador solo recibe `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`. `GITHUB_TOKEN` solo se lee en el servidor.

## Robustez
- **D-06 — Errores HTTP gestionados.** Todo `fetch` comprueba `response.ok` (o el código concreto que espera) y trata cada error con un mensaje para el usuario. Ningún error sin capturar llega a la interfaz.
- **D-07 — Timeouts y límites.** Toda petición externa tiene timeout de 8 s. Se leen como máximo 200 KB por archivo y 150 archivos por repositorio.
- **D-08 — Límite de GitHub.** Si GitHub responde 403/429 por límite de peticiones, el informe lo dice claramente («límite de GitHub alcanzado, reintenta en X minutos») y no lo confunde con «repositorio privado».
- **D-09 — Estados de carga y vacíos.** Mientras se revisa hay indicador de carga y el botón se desactiva (no se puede enviar dos veces). El listado vacío muestra un mensaje y un enlace para crear la primera revisión.
- **D-10 — Validación en el servidor.** Los datos del formulario se validan en el servidor; los errores se muestran junto al campo correspondiente.

## Código
- **D-11 — TypeScript estricto.** Sin `any`, sin `@ts-ignore`. `npx tsc --noEmit` sin errores.
- **D-12 — Lint y build limpios.** `npm run lint` y `npm run build` sin errores.
- **D-13 — Lógica testeada.** Cada comprobación C1–C8 tiene tests de Vitest con al menos un caso ok, uno de aviso (si existe) y uno de fallo, sin red real. `npm test` pasa.
- **D-14 — Separación.** La lógica de comprobaciones vive en `src/lib/checks/` sin depender de React ni de Next.

## Producto
- **D-15 — Mensajes útiles.** Cada comprobación explica en español claro qué ha pasado y, si falla, qué debería hacer el candidato (por ejemplo: «Desactiva Deployment Protection en Vercel › Settings»).
- **D-16 — Evidencia.** Cada resultado muestra la evidencia: código HTTP, URL final tras redirecciones, archivo encontrado o ruta y línea de la posible clave (con la clave **enmascarada**, nunca completa).
- **D-17 — Responsive.** Las pantallas se usan bien en móvil (ancho de 375 px) sin scroll horizontal.

## Entrega
- **D-18 — README reproducible.** El README explica: requisitos, variables de entorno, cómo crear la tabla en Supabase, cómo arrancar en local y cómo desplegar en Vercel. Seguirlo en una carpeta limpia funciona sin pasos ocultos.
- **D-19 — Despliegue público.** La URL de producción de Vercel abre en incógnito sin pedir login de Vercel (Deployment Protection desactivada).
