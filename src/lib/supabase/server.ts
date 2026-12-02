import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getSupabasePublicEnv } from "@/lib/env";
import { crearFetchConTimeout } from "./fetch-con-timeout";

/**
 * Cliente de Supabase para Server Components y Server Actions.
 * Usa solo la URL y la anon key (D-05). Crea uno nuevo en cada petición.
 *
 * Cache Components: el cliente de Supabase llama a `Date.now()` (caducidad del
 * JWT en `getClaims()`, refresco de sesión...). Leer `cookies()` no basta,
 * porque Next sigue prerenderizando la fase "runtime" con las cookies ya
 * disponibles y ahí `Date.now()` es un error. `await connection()` aplaza todo
 * lo que venga después al momento de la petición real (docs de `connection()`
 * y "Random values and timestamps" en la guía de Caching). Al hacerlo aquí,
 * cualquier uso del cliente queda cubierto. No se puede usar dentro de
 * `"use cache"` ni `"use cache: private"`.
 */
export async function crearClienteServidor() {
  const { url, anonKey } = getSupabasePublicEnv();
  const almacen = await cookies();
  await connection();

  return createServerClient(url, anonKey, {
    global: { fetch: crearFetchConTimeout() },
    cookies: {
      getAll() {
        return almacen.getAll();
      },
      setAll(cookiesAGuardar) {
        try {
          for (const { name, value, options } of cookiesAGuardar) {
            almacen.set(name, value, options);
          }
        } catch {
          // Los Server Components no pueden escribir cookies. No pasa nada:
          // el proxy ya refresca la sesión en cada petición.
        }
      },
    },
  });
}
