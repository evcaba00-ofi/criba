import "server-only";

import { EnvError } from "@/lib/env";
import { crearClienteServidor } from "@/lib/supabase/server";
import { MENSAJE_CONFIGURACION, MENSAJE_SESION, esErrorDeSesion } from "./crear";
import { type ResumenRevision, type RevisionLeida, leerListado, leerRevision } from "./lectura";
import {
  type CambiosResultado,
  MENSAJE_ACTUALIZAR,
  MENSAJE_LEER,
  type ResultadoBd,
  type UrlsGuardadas,
} from "./reejecutar";

/**
 * Acceso a la tabla `revisiones` con la sesión del usuario (anon key + RLS).
 * La seguridad la pone RLS: una fila de otro usuario simplemente no aparece.
 * Nada aquí lanza: todo error se convierte en un mensaje para el usuario (D-06).
 */

/** Máximo de revisiones en el listado. */
export const LIMITE_LISTADO = 100;

export const MENSAJE_LISTADO =
  "No se ha podido cargar el listado de revisiones. Recarga la página en unos segundos.";
export const MENSAJE_DATOS_DANADOS =
  "Los datos guardados de esta revisión están dañados y no se pueden mostrar.";

function mensajeExcepcion(error: unknown, general: string): string {
  return error instanceof EnvError ? MENSAJE_CONFIGURACION : general;
}

export type ResultadoListado =
  | { ok: true; revisiones: ResumenRevision[]; hayMas: boolean; descartadas: number }
  | { ok: false; mensaje: string };

/** Revisiones del usuario, la más reciente arriba. */
export async function listarRevisiones(userId: string): Promise<ResultadoListado> {
  try {
    const supabase = await crearClienteServidor();
    // Se pide una más del límite para saber si hay más. El filtro por
    // `user_id` aprovecha el índice; la protección real es RLS.
    const { data, error } = await supabase
      .from("revisiones")
      .select("id, candidato, created_at, puntuacion, semaforo")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(LIMITE_LISTADO + 1);
    if (error) {
      return { ok: false, mensaje: esErrorDeSesion(error) ? MENSAJE_SESION : MENSAJE_LISTADO };
    }
    const { revisiones, descartadas } = leerListado(data);
    return {
      ok: true,
      revisiones: revisiones.slice(0, LIMITE_LISTADO),
      hayMas: (data?.length ?? 0) > LIMITE_LISTADO,
      descartadas,
    };
  } catch (error) {
    return { ok: false, mensaje: mensajeExcepcion(error, MENSAJE_LISTADO) };
  }
}

/** Una revisión para el informe. «no_encontrada» si no existe o es de otro usuario. */
export async function obtenerRevision(id: string): Promise<ResultadoBd<RevisionLeida>> {
  try {
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase
      .from("revisiones")
      .select("id, candidato, url_app, url_repo, notas, resultado, puntuacion, semaforo, created_at")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      return { ok: false, tipo: "error", mensaje: esErrorDeSesion(error) ? MENSAJE_SESION : MENSAJE_LEER };
    }
    if (!data) return { ok: false, tipo: "no_encontrada" };
    const revision = leerRevision(data);
    if (!revision) return { ok: false, tipo: "error", mensaje: MENSAJE_DATOS_DANADOS };
    return { ok: true, valor: revision };
  } catch (error) {
    return { ok: false, tipo: "error", mensaje: mensajeExcepcion(error, MENSAJE_LEER) };
  }
}

/** URLs de una revisión, para volver a ejecutarla. */
export async function leerUrlsRevision(id: string): Promise<ResultadoBd<UrlsGuardadas>> {
  try {
    const supabase = await crearClienteServidor();
    const { data, error } = await supabase
      .from("revisiones")
      .select("url_app, url_repo")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      return { ok: false, tipo: "error", mensaje: esErrorDeSesion(error) ? MENSAJE_SESION : MENSAJE_LEER };
    }
    if (!data) return { ok: false, tipo: "no_encontrada" };
    return { ok: true, valor: { url_app: data.url_app, url_repo: data.url_repo } };
  } catch (error) {
    return { ok: false, tipo: "error", mensaje: mensajeExcepcion(error, MENSAJE_LEER) };
  }
}

/**
 * UPDATE de la misma fila con el nuevo resultado. Con `.select()` se sabe si
 * se actualizó alguna: 0 filas (borrada o de otro usuario) no es un éxito.
 */
export async function actualizarResultado(
  id: string,
  cambios: CambiosResultado,
): Promise<ResultadoBd<null>> {
  try {
    const supabase = await crearClienteServidor();
    const { data, error, status } = await supabase
      .from("revisiones")
      .update({
        resultado: cambios.resultado,
        puntuacion: cambios.puntuacion,
        semaforo: cambios.semaforo,
      })
      .eq("id", id)
      .select("id");
    if (error) {
      const mensaje = esErrorDeSesion({ code: error.code, status }) ? MENSAJE_SESION : MENSAJE_ACTUALIZAR;
      return { ok: false, tipo: "error", mensaje };
    }
    if (!data || data.length === 0) return { ok: false, tipo: "no_encontrada" };
    return { ok: true, valor: null };
  } catch (error) {
    return { ok: false, tipo: "error", mensaje: mensajeExcepcion(error, MENSAJE_ACTUALIZAR) };
  }
}
