import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicEnv } from "@/lib/env";
import { crearFetchConTimeout } from "./fetch-con-timeout";

/**
 * Cliente de Supabase para Server Components y Server Actions.
 * Usa solo la URL y la anon key (D-05). Crea uno nuevo en cada petición.
 */
export async function crearClienteServidor() {
  const { url, anonKey } = getSupabasePublicEnv();
  const almacen = await cookies();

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
