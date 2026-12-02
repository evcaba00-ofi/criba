import "server-only";

import { EnvError } from "@/lib/env";
import { crearClienteServidor } from "@/lib/supabase/server";
import {
  MENSAJE_CONFIGURACION,
  MENSAJE_GUARDAR,
  type NuevaFilaRevision,
  type ResultadoGuardar,
  mensajeErrorGuardar,
} from "./crear";

/**
 * Inserta la revisión en Supabase con la sesión del usuario (anon key + RLS).
 * No envía `user_id`: la base de datos lo rellena con `auth.uid()`.
 * Nunca lanza: cualquier fallo se convierte en un mensaje para el usuario.
 */
export async function guardarRevision(fila: NuevaFilaRevision): Promise<ResultadoGuardar> {
  try {
    const supabase = await crearClienteServidor();
    const { data, error, status } = await supabase
      .from("revisiones")
      .insert({
        candidato: fila.candidato,
        url_app: fila.url_app,
        url_repo: fila.url_repo,
        notas: fila.notas,
        resultado: fila.resultado,
        puntuacion: fila.puntuacion,
        semaforo: fila.semaforo,
      })
      .select("id")
      .single();
    if (error) {
      return { ok: false, mensaje: mensajeErrorGuardar({ code: error.code, status }) };
    }
    const id: unknown = data?.id;
    if (typeof id !== "string") return { ok: false, mensaje: MENSAJE_GUARDAR };
    return { ok: true, id };
  } catch (error) {
    return {
      ok: false,
      mensaje: error instanceof EnvError ? MENSAJE_CONFIGURACION : MENSAJE_GUARDAR,
    };
  }
}
