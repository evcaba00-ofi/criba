/**
 * Cierre de sesión que no depende de la red (D-06). Sin dependencias de Next
 * para poder probarlo con un `fetch` simulado.
 */

/** Lo único que necesitamos del cliente de Supabase Auth. */
export interface AuthConSignOut {
  signOut(opciones: { scope: "local" }): Promise<{ error: unknown }>;
}

/**
 * Cookies de sesión de `@supabase/ssr`: `sb-<proyecto>-auth-token`,
 * sus trozos (`.0`, `.1`…) y el `-code-verifier` del flujo PKCE.
 */
export function esCookieDeSesion(nombre: string): boolean {
  return /^sb-.+-auth-token(?:\.\d+|-code-verifier)?$/.test(nombre);
}

/**
 * Cierra la sesión en este dispositivo.
 * Con `scope: "local"` la librería borra la sesión local **antes** de pedir al
 * servidor que revoque el token, así que un fallo de red no deja al usuario dentro.
 * Si aun así `signOut` devuelve error o lanza, se borran las cookies a mano.
 * Devuelve `true` si hizo falta ese borrado manual.
 */
export async function cerrarSesionLocal(
  auth: AuthConSignOut,
  borrarCookiesDeSesion: () => void | Promise<void>,
): Promise<boolean> {
  let fallo = false;
  try {
    const { error } = await auth.signOut({ scope: "local" });
    fallo = Boolean(error);
  } catch {
    fallo = true;
  }
  if (fallo) await borrarCookiesDeSesion();
  return fallo;
}
