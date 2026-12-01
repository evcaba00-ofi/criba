import type { ErrorGithub } from "../github";
import type { CheckId, ResultadoCheck } from "../types";
import { mensajeLimite, resultado, textoMinutos } from "./comun";

/**
 * Resultados para los casos especiales (docs/ESPECIFICACION.md):
 * - límite de GitHub → aviso «Límite de GitHub alcanzado, reintenta en X minutos»;
 * - repositorio no accesible → fallo «No se pudo comprobar: el repositorio no es accesible»;
 * - otros errores transitorios de GitHub (timeout, red, 5xx) → aviso;
 * - árbol demasiado grande → aviso propio (repetir no lo arregla).
 */

export const IDS_DEPENDIENTES: CheckId[] = ["C4", "C5", "C6", "C7", "C8"];

export function porLimiteDeGithub(ids: CheckId[], error: ErrorGithub): ResultadoCheck[] {
  const minutos = error.minutosReintento ?? 1;
  const texto = textoMinutos(minutos);
  const mensaje = mensajeLimite(minutos);
  const ev = [
    ...(error.status !== undefined ? [`Código HTTP de GitHub: ${error.status}`] : []),
    `Reintentar en: ${texto}`,
  ];
  return ids.map((id) => resultado(id, "aviso", mensaje, ev));
}

export function porRepoNoAccesible(ids: CheckId[]): ResultadoCheck[] {
  return ids.map((id) =>
    resultado(
      id,
      "fallo",
      "No se pudo comprobar: el repositorio no es accesible. Corrige primero la comprobación «Repositorio accesible».",
      ["Depende de C3 (repositorio accesible), que ha fallado"],
    ),
  );
}

export function porErrorTransitorio(ids: CheckId[], error: ErrorGithub): ResultadoCheck[] {
  return ids.map((id) =>
    resultado(id, "aviso", `No se pudo comprobar: ${error.mensaje} Vuelve a ejecutar la revisión.`, [
      error.status !== undefined ? `Código HTTP de GitHub: ${error.status}` : `Error: ${error.tipo}`,
    ]),
  );
}

/**
 * El árbol del repositorio pasa del tamaño máximo que se lee (p. ej. porque se
 * ha subido `node_modules`). Volver a ejecutar no lo arregla: se explica y se
 * dice qué revisar. Aviso, porque no se ha podido comprobar el contenido.
 */
export function porRepoDemasiadoGrande(ids: CheckId[]): ResultadoCheck[] {
  return ids.map((id) =>
    resultado(
      id,
      "aviso",
      "No se pudo comprobar: el repositorio tiene demasiados archivos para revisarlo automáticamente. " +
        "Suele pasar cuando se sube node_modules o archivos generados (.next, dist, build). " +
        "Revisa esta comprobación a mano en GitHub y pide al candidato que quite esas carpetas y las añada a .gitignore.",
      ["Lista de archivos del repositorio de más de 2 MB"],
    ),
  );
}

/** Para errores inesperados (nunca debería ocurrir): aviso, no culpa del candidato. */
export function porErrorInterno(ids: CheckId[]): ResultadoCheck[] {
  return ids.map((id) =>
    resultado(id, "aviso", "No se pudo completar esta comprobación por un error interno. Vuelve a ejecutar la revisión.", [
      "Error interno de Criba",
    ]),
  );
}
