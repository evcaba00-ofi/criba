/**
 * Validación del formulario de login y traducción de errores de Supabase Auth
 * a mensajes para el usuario. Sin dependencias de Next ni de Supabase (D-10, D-06).
 */
import { z } from "zod";

export const MENSAJE_CREDENCIALES = "Email o contraseña incorrectos.";
export const MENSAJE_DEMASIADOS_INTENTOS =
  "Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.";
export const MENSAJE_SERVICIO =
  "No se ha podido conectar con el servicio de acceso. Comprueba tu conexión e inténtalo de nuevo en unos minutos.";
export const MENSAJE_CONFIGURACION =
  "La aplicación no está bien configurada: faltan los datos de conexión con Supabase. Avisa a quien la administra.";

export const esquemaLogin = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Escribe tu email.")
    .max(254, "El email es demasiado largo.")
    .pipe(z.email("Escribe un email válido, por ejemplo nombre@empresa.com.")),
  password: z
    .string()
    .min(1, "Escribe tu contraseña.")
    .max(200, "La contraseña es demasiado larga."),
});

export type DatosLogin = z.infer<typeof esquemaLogin>;

export interface ErroresCampoLogin {
  email?: string;
  password?: string;
}

export type ResultadoValidacionLogin =
  | { ok: true; datos: DatosLogin }
  | { ok: false; errores: ErroresCampoLogin };

/** Valida los valores crudos del formulario (lo que devuelve `FormData.get`). */
export function validarLogin(entrada: {
  email: unknown;
  password: unknown;
}): ResultadoValidacionLogin {
  const resultado = esquemaLogin.safeParse({
    email: typeof entrada.email === "string" ? entrada.email : "",
    password: typeof entrada.password === "string" ? entrada.password : "",
  });
  if (resultado.success) return { ok: true, datos: resultado.data };

  const errores: ErroresCampoLogin = {};
  for (const problema of resultado.error.issues) {
    const campo = problema.path[0];
    if ((campo === "email" || campo === "password") && !errores[campo]) {
      errores[campo] = problema.message;
    }
  }
  return { ok: false, errores };
}

/** Forma mínima de un error de Supabase Auth que necesitamos. */
export interface ErrorAuthMinimo {
  status?: number;
  code?: string;
}

/**
 * Traduce el error de `signInWithPassword` a un mensaje en español.
 * Las credenciales incorrectas y el email sin confirmar dan el mismo mensaje
 * genérico para no revelar si el email existe.
 */
export function mensajeErrorLogin(error: ErrorAuthMinimo): string {
  const { status, code } = error;
  if (code === "over_request_rate_limit" || status === 429) {
    return MENSAJE_DEMASIADOS_INTENTOS;
  }
  if (
    code === "invalid_credentials" ||
    code === "email_not_confirmed" ||
    code === "user_not_found" ||
    status === 400
  ) {
    return MENSAJE_CREDENCIALES;
  }
  return MENSAJE_SERVICIO;
}
