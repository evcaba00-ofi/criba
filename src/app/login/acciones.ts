"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  MENSAJE_CONFIGURACION,
  MENSAJE_SERVICIO,
  mensajeErrorLogin,
  validarLogin,
  type ErroresCampoLogin,
} from "@/lib/auth/login";
import { RUTA_INICIO } from "@/lib/auth/redireccion";
import { EnvError } from "@/lib/env";
import { crearClienteServidor } from "@/lib/supabase/server";

export interface EstadoLogin {
  /** Errores de validación, uno por campo (D-10). */
  errores?: ErroresCampoLogin;
  /** Error general (credenciales, red, configuración). */
  mensaje?: string;
  /** Email enviado, para no obligar a escribirlo de nuevo. */
  email?: string;
}

export async function iniciarSesion(
  _estadoAnterior: EstadoLogin,
  formData: FormData,
): Promise<EstadoLogin> {
  const emailCrudo = formData.get("email");
  const email = typeof emailCrudo === "string" ? emailCrudo.slice(0, 254) : "";

  const validacion = validarLogin({ email: emailCrudo, password: formData.get("password") });
  if (!validacion.ok) return { errores: validacion.errores, email };

  try {
    const supabase = await crearClienteServidor();
    const { error } = await supabase.auth.signInWithPassword(validacion.datos);
    if (error) {
      return { mensaje: mensajeErrorLogin({ status: error.status, code: error.code }), email };
    }
  } catch (error) {
    const mensaje = error instanceof EnvError ? MENSAJE_CONFIGURACION : MENSAJE_SERVICIO;
    return { mensaje, email };
  }

  // `redirect` lanza una excepción interna de Next: va fuera del try/catch.
  revalidatePath(RUTA_INICIO, "layout");
  redirect(RUTA_INICIO);
}
