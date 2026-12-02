"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cerrarSesionLocal, esCookieDeSesion } from "@/lib/auth/cierre-sesion";
import { RUTA_INICIO, RUTA_LOGIN } from "@/lib/auth/redireccion";
import { crearClienteServidor } from "@/lib/supabase/server";

async function borrarCookiesDeSesion(): Promise<void> {
  const almacen = await cookies();
  for (const { name } of almacen.getAll()) {
    if (esCookieDeSesion(name)) almacen.delete(name);
  }
}

/**
 * Cierra la sesión y vuelve a `/login`.
 * Usa `signOut({ scope: "local" })`, que borra las cookies de sesión antes de
 * llamar a Supabase, así que el cierre no depende de la red. Si `signOut`
 * devuelve error o lanza (o falta la configuración), las cookies se borran a mano.
 */
export async function cerrarSesion(): Promise<void> {
  try {
    const supabase = await crearClienteServidor();
    await cerrarSesionLocal(supabase.auth, borrarCookiesDeSesion);
  } catch {
    // No se pudo crear el cliente (p. ej. falta configuración): borrado manual.
    await borrarCookiesDeSesion();
  }
  revalidatePath(RUTA_INICIO, "layout");
  redirect(RUTA_LOGIN);
}
