import type { DatosRepo, ErrorGithub } from "../github";
import type { ResultadoCheck } from "../types";
import { resultado } from "./comun";

/**
 * C3 — Repositorio accesible. Pura: recibe lo que devolvió `obtenerRepo`
 * (o el error de `parsearUrlGithub`).
 *
 * - ✅ GitHub devuelve el repo y es público.
 * - ❌ 404, URL que no es de GitHub, acceso denegado (403 sin límite) o repo
 *   marcado como privado (posible si el GITHUB_TOKEN tiene acceso a él).
 * - ⚠️ Límite de GitHub, timeout, error de red, 5xx o token inválido: no es
 *   culpa del candidato (decisión: aviso con «reintenta»), ver `esErrorTransitorio`.
 */

export type DatosC3 =
  | { ok: true; repo: DatosRepo }
  | { ok: false; error: ErrorGithub; owner?: string; repo?: string };

/** Errores que no dependen del candidato: la comprobación queda en aviso. */
export function esErrorTransitorio(error: ErrorGithub): boolean {
  return (
    error.tipo === "limite" ||
    error.tipo === "timeout" ||
    error.tipo === "red" ||
    error.tipo === "token_invalido" ||
    error.tipo === "respuesta_invalida" ||
    (error.tipo === "http" && (error.status ?? 0) >= 500)
  );
}

export function comprobarRepositorio(datos: DatosC3): ResultadoCheck {
  if (datos.ok) {
    const r = datos.repo;
    const ev = [`Repositorio: ${r.nombreCompleto}`, `Rama por defecto: ${r.ramaPorDefecto}`];
    if (r.privado) {
      return resultado(
        "C3",
        "fallo",
        "El repositorio es privado. El candidato debe hacerlo público en GitHub › Settings › Danger Zone › Change visibility.",
        [...ev, "Visibilidad: privado"],
      );
    }
    return resultado("C3", "ok", "El repositorio es público y accesible.", [...ev, "Visibilidad: público"]);
  }

  const { error } = datos;
  const ev: string[] = [];
  if (datos.owner && datos.repo) ev.push(`Repositorio: ${datos.owner}/${datos.repo}`);
  ev.push(error.status !== undefined ? `Código HTTP de GitHub: ${error.status}` : `Error: ${error.tipo}`);

  if (esErrorTransitorio(error)) {
    // El mensaje del límite ya dice «reintenta en X minutos».
    const accion = error.tipo === "limite" ? "" : " Vuelve a ejecutar la revisión en unos minutos.";
    return resultado("C3", "aviso", `No se pudo comprobar el repositorio: ${error.mensaje}${accion}`, ev);
  }
  if (error.tipo === "url_no_github") {
    return resultado("C3", "fallo", `${error.mensaje} El candidato debe entregar la URL de su repositorio público.`, ev);
  }
  return resultado(
    "C3",
    "fallo",
    `${error.mensaje} El candidato debe hacer público el repositorio o corregir la URL.`,
    ev,
  );
}
