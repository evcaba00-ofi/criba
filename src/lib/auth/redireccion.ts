/**
 * Decisión de redirección del proxy, sin dependencias de Next
 * para poder probarla de forma aislada (D-04).
 */

export const RUTA_LOGIN = "/login";
export const RUTA_INICIO = "/";

export type DestinoRedireccion = typeof RUTA_LOGIN | typeof RUTA_INICIO;

/** `/login` es la única ruta pública. También acepta `/login/` con barra final. */
export function esRutaPublica(pathname: string): boolean {
  return pathname === RUTA_LOGIN || pathname === `${RUTA_LOGIN}/`;
}

/**
 * Devuelve la ruta a la que hay que redirigir, o `null` si la petición sigue.
 * - Sin usuario y fuera de `/login` → `/login`.
 * - Con usuario y en `/login` → `/`.
 */
export function decidirRedireccion(
  pathname: string,
  hayUsuario: boolean,
): DestinoRedireccion | null {
  const publica = esRutaPublica(pathname);
  if (!hayUsuario && !publica) return RUTA_LOGIN;
  if (hayUsuario && publica) return RUTA_INICIO;
  return null;
}
