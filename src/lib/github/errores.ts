/**
 * Errores del cliente de GitHub (D-06, D-08). Se distingue el límite de
 * peticiones (403/429) de un repositorio privado o inexistente (404).
 */

export type TipoErrorGithub =
  | "url_no_github"
  | "no_encontrado"
  | "limite"
  | "token_invalido"
  | "prohibido"
  | "http"
  | "respuesta_invalida"
  /** El árbol del repositorio pasa del tamaño máximo que se lee. */
  | "demasiado_grande"
  | "ruta_invalida"
  | "timeout"
  | "red";

export interface ErrorGithub {
  tipo: TipoErrorGithub;
  mensaje: string;
  /** Código HTTP de GitHub, si lo hubo (evidencia, D-16). */
  status?: number;
  /** Minutos hasta poder reintentar (solo con `tipo: "limite"`). */
  minutosReintento?: number;
}

export type QueSeBusca = "repositorio" | "archivo";

function minutosDesdeSegundos(segundos: number): number {
  return Math.max(1, Math.ceil(segundos / 60));
}

/**
 * Minutos hasta poder reintentar, a partir de `retry-after` (segundos o fecha
 * HTTP) o de `x-ratelimit-reset`. Sin cabeceras útiles se usa 1 minuto, que es
 * lo mínimo que GitHub pide esperar en los límites secundarios.
 */
export function minutosHastaReintento(headers: Headers, ahoraMs: number): number {
  const retryAfter = headers.get("retry-after")?.trim();
  if (retryAfter) {
    if (/^\d+$/.test(retryAfter)) return minutosDesdeSegundos(Number(retryAfter));
    const fecha = Date.parse(retryAfter);
    if (!Number.isNaN(fecha)) return minutosDesdeSegundos((fecha - ahoraMs) / 1000);
  }
  const reset = headers.get("x-ratelimit-reset")?.trim();
  if (reset && /^\d+$/.test(reset)) {
    return minutosDesdeSegundos(Number(reset) - ahoraMs / 1000);
  }
  return 1;
}

/**
 * ¿Es un límite de peticiones? 429 siempre; 403 si lo indican las cabeceras o
 * si el cuerpo menciona «rate limit» (límites secundarios sin cabeceras).
 */
export function esLimiteDePeticiones(respuesta: Response, cuerpo = ""): boolean {
  if (respuesta.status === 429) return true;
  if (respuesta.status !== 403) return false;
  return (
    respuesta.headers.get("x-ratelimit-remaining") === "0" ||
    respuesta.headers.get("retry-after") !== null ||
    /rate limit/i.test(cuerpo)
  );
}

function textoMinutos(minutos: number): string {
  return minutos === 1 ? "1 minuto" : `${minutos} minutos`;
}

/** Traduce una respuesta HTTP no correcta de GitHub a un `ErrorGithub`. */
export function errorDeRespuestaGithub(
  respuesta: Response,
  queSeBusca: QueSeBusca,
  ahoraMs: number,
  /** Inicio del cuerpo (solo se lee en 403/429) para detectar límites secundarios. */
  cuerpo = "",
): ErrorGithub {
  const status = respuesta.status;
  if (esLimiteDePeticiones(respuesta, cuerpo)) {
    const minutos = minutosHastaReintento(respuesta.headers, ahoraMs);
    return {
      tipo: "limite",
      status,
      minutosReintento: minutos,
      mensaje:
        `Límite de GitHub alcanzado, reintenta en ${textoMinutos(minutos)}. ` +
        "Para evitarlo, configura la variable de entorno GITHUB_TOKEN.",
    };
  }
  if (status === 404) {
    const mensaje =
      queSeBusca === "repositorio"
        ? "Repositorio no encontrado o privado. Comprueba la URL y que el repositorio sea público."
        : "El archivo no existe en el repositorio.";
    return { tipo: "no_encontrado", status, mensaje };
  }
  if (status === 401) {
    return {
      tipo: "token_invalido",
      status,
      mensaje: "GitHub rechazó el GITHUB_TOKEN configurado. Revisa que sea válido y no haya caducado.",
    };
  }
  if (status === 403) {
    return { tipo: "prohibido", status, mensaje: "GitHub ha denegado el acceso (código 403)." };
  }
  return { tipo: "http", status, mensaje: `GitHub respondió con un error (código ${status}).` };
}
