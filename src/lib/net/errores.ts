/**
 * Errores tipados de la capa de red. Cada error lleva un mensaje en español
 * pensado para mostrarse al usuario (D-06): nunca se propaga una excepción.
 */

export type TipoErrorRed =
  | "url_invalida"
  | "bloqueado"
  | "dns"
  | "timeout"
  | "demasiadas_redirecciones"
  | "red";

export interface ErrorRed {
  tipo: TipoErrorRed;
  mensaje: string;
  /** URL que provocó el error, si se conoce (sirve como evidencia). */
  url?: string;
}

export type Resultado<T, E> = { ok: true; valor: T } | { ok: false; error: E };

export function exito<T>(valor: T): { ok: true; valor: T } {
  return { ok: true, valor };
}

export function fallo<E>(error: E): { ok: false; error: E } {
  return { ok: false, error };
}

export const SEGUNDOS_TIMEOUT = 8;
export const TIMEOUT_MS = SEGUNDOS_TIMEOUT * 1000;
export const MAX_BYTES = 200 * 1024;

function nombreDe(error: unknown): string {
  if (typeof error === "object" && error !== null && "name" in error) {
    const nombre = (error as { name: unknown }).name;
    return typeof nombre === "string" ? nombre : "";
  }
  return "";
}

/** ¿El error (o su causa) es un timeout/aborto de AbortSignal? */
export function esTimeout(error: unknown): boolean {
  const nombre = nombreDe(error);
  if (nombre === "TimeoutError" || nombre === "AbortError") return true;
  if (typeof error === "object" && error !== null && "cause" in error) {
    const causa = (error as { cause: unknown }).cause;
    const nombreCausa = nombreDe(causa);
    return nombreCausa === "TimeoutError" || nombreCausa === "AbortError";
  }
  return false;
}

/** Convierte cualquier excepción de `fetch` en un `ErrorRed` entendible. */
export function errorDeFetch(error: unknown, url: string): ErrorRed {
  if (esTimeout(error)) {
    return {
      tipo: "timeout",
      mensaje: `La web no respondió en ${SEGUNDOS_TIMEOUT} segundos.`,
      url,
    };
  }
  return {
    tipo: "red",
    mensaje: "No se pudo conectar con la web (error de red o certificado no válido).",
    url,
  };
}

/**
 * Señal de una petición: su timeout propio (8 s) y, si existe, el plazo
 * global de la revisión. Lo que venza antes cancela la petición.
 */
export function senalConPlazo(timeoutMs: number, plazo?: AbortSignal): AbortSignal {
  const propia = AbortSignal.timeout(timeoutMs);
  return plazo ? AbortSignal.any([propia, plazo]) : propia;
}

/** La web no terminó antes del plazo global de la revisión. */
export function errorDePlazo(url: string): ErrorRed {
  return {
    tipo: "timeout",
    mensaje: "La web tardó demasiado en responder y se superó el tiempo máximo de la revisión.",
    url,
  };
}
