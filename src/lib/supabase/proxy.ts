import "server-only";

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decidirRedireccion } from "@/lib/auth/redireccion";
import { getSupabasePublicEnv } from "@/lib/env";
import { crearFetchConTimeout } from "./fetch-con-timeout";

/**
 * Refresca la sesión de Supabase y decide si hay que redirigir (D-04).
 * La identidad se comprueba con `getClaims()`, que valida la firma del JWT
 * (nunca con `getSession()`, que no lo valida).
 */
export async function actualizarSesion(request: NextRequest): Promise<NextResponse> {
  let respuesta = NextResponse.next({ request });
  let hayUsuario = false;

  try {
    const { url, anonKey } = getSupabasePublicEnv();
    const supabase = createServerClient(url, anonKey, {
      global: { fetch: crearFetchConTimeout() },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesAGuardar, cabeceras) {
          for (const { name, value } of cookiesAGuardar) {
            request.cookies.set(name, value);
          }
          respuesta = NextResponse.next({ request });
          for (const { name, value, options } of cookiesAGuardar) {
            respuesta.cookies.set(name, value, options);
          }
          for (const [clave, valor] of Object.entries(cabeceras)) {
            respuesta.headers.set(clave, valor);
          }
        },
      },
    });

    const { data, error } = await supabase.auth.getClaims();
    hayUsuario = !error && typeof data?.claims.sub === "string";
  } catch {
    // Sin configuración o sin conexión con Supabase: se trata como sin sesión.
    hayUsuario = false;
  }

  const destino = decidirRedireccion(request.nextUrl.pathname, hayUsuario);
  if (!destino) return respuesta;

  const redireccion = NextResponse.redirect(new URL(destino, request.url));
  // Conserva las cookies de sesión refrescadas (o borradas) y las cabeceras anti-caché.
  for (const cookie of respuesta.cookies.getAll()) {
    redireccion.cookies.set(cookie);
  }
  const cacheControl = respuesta.headers.get("Cache-Control");
  if (cacheControl) redireccion.headers.set("Cache-Control", cacheControl);
  return redireccion;
}
