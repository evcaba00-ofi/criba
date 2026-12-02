import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";
import { RUTA_LOGIN } from "./redireccion";

/** Lo mínimo que la app necesita saber del usuario con sesión. */
export interface UsuarioSesion {
  id: string;
  email: string | null;
}

/**
 * Usuario con sesión verificada, o `null`.
 * Usa `getClaims()`, que valida la firma del JWT (no `getSession()`).
 * Cualquier fallo (configuración, red, token inválido) cuenta como sin sesión,
 * igual que en el proxy, para que ambos decidan lo mismo.
 */
export const obtenerUsuario = cache(async (): Promise<UsuarioSesion | null> => {
  try {
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data) return null;
    const { sub, email } = data.claims;
    if (typeof sub !== "string" || sub === "") return null;
    return { id: sub, email: typeof email === "string" && email ? email : null };
  } catch {
    return null;
  }
});

/**
 * Defensa en profundidad (D-04): el proxy no basta. Cada página y Server Action
 * privada llama a esta función, que redirige a `/login` si no hay sesión.
 */
export async function requireUser(): Promise<UsuarioSesion> {
  const usuario = await obtenerUsuario();
  if (!usuario) redirect(RUTA_LOGIN);
  return usuario;
}
