/**
 * «Volver a ejecutar» una revisión: leer sus URLs → ejecutar C1–C8 con plazo →
 * actualizar la misma fila. Sin React ni Next: la Server Action conecta las
 * dependencias reales y los tests las simulan.
 */
import type { InformeRevision } from "../checks/revision";
import { type EjecutarRevision, type OpcionesPlazo, revisarConPlazo } from "./plazo";
import { esUuid, validarUrlsRevision } from "./validacion";

export const MENSAJE_NO_ENCONTRADA =
  "Esta revisión ya no existe o no tienes acceso a ella. Vuelve al listado.";
export const MENSAJE_LEER =
  "No se ha podido leer la revisión de la base de datos. Inténtalo de nuevo en unos minutos.";
export const MENSAJE_URLS_INVALIDAS =
  "Las direcciones guardadas en esta revisión no son válidas. Crea una revisión nueva con las URLs correctas.";
export const MENSAJE_ACTUALIZAR =
  "La revisión se ha hecho, pero no se ha podido guardar el nuevo resultado. Vuelve a intentarlo en unos minutos; si sigue fallando, avisa a quien administra la aplicación.";
export const MENSAJE_ACTUALIZADA = "Revisión actualizada con el nuevo resultado.";

/** Resultado de una operación con la base de datos, ya traducido para el usuario. */
export type ResultadoBd<T> =
  | { ok: true; valor: T }
  | { ok: false; tipo: "no_encontrada" }
  | { ok: false; tipo: "error"; mensaje: string };

export interface UrlsGuardadas {
  url_app: unknown;
  url_repo: unknown;
}

export type CambiosResultado = Pick<InformeRevision, "resultado" | "puntuacion" | "semaforo">;

export interface DependenciasReejecutar extends OpcionesPlazo {
  /** Lee las URLs de la fila (con RLS: si es de otro usuario, «no_encontrada»). */
  leer: (id: string) => Promise<ResultadoBd<UrlsGuardadas>>;
  ejecutar: EjecutarRevision;
  /** UPDATE de la misma fila. «no_encontrada» si no se actualizó ninguna fila. */
  actualizar: (id: string, cambios: CambiosResultado) => Promise<ResultadoBd<null>>;
}

export type ResultadoReejecutar = { ok: true; id: string } | { ok: false; mensaje: string };

function mensajeDe(r: { tipo: "no_encontrada" } | { tipo: "error"; mensaje: string }): string {
  return r.tipo === "no_encontrada" ? MENSAJE_NO_ENCONTRADA : r.mensaje;
}

export async function reejecutarRevisionConDependencias(
  id: unknown,
  deps: DependenciasReejecutar,
): Promise<ResultadoReejecutar> {
  if (!esUuid(id)) return { ok: false, mensaje: MENSAJE_NO_ENCONTRADA };

  let leida: ResultadoBd<UrlsGuardadas>;
  try {
    leida = await deps.leer(id);
  } catch {
    leida = { ok: false, tipo: "error", mensaje: MENSAJE_LEER };
  }
  if (!leida.ok) return { ok: false, mensaje: mensajeDe(leida) };

  const urls = validarUrlsRevision(leida.valor);
  if (!urls.ok) return { ok: false, mensaje: MENSAJE_URLS_INVALIDAS };

  const revision = await revisarConPlazo({ urlApp: urls.url_app, urlRepo: urls.url_repo }, deps.ejecutar, deps);
  if (!revision.ok) return { ok: false, mensaje: revision.mensaje };
  const { resultado, puntuacion, semaforo } = revision.informe;

  let actualizada: ResultadoBd<null>;
  try {
    actualizada = await deps.actualizar(id, { resultado, puntuacion, semaforo });
  } catch {
    actualizada = { ok: false, tipo: "error", mensaje: MENSAJE_ACTUALIZAR };
  }
  if (!actualizada.ok) return { ok: false, mensaje: mensajeDe(actualizada) };
  return { ok: true, id };
}
