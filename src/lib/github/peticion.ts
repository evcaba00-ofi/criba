import { leerCuerpoLimitado } from "../net/cuerpo";
import { type Resultado, TIMEOUT_MS, esTimeout, exito, fallo, senalConPlazo } from "../net/errores";
import type { FetchLike } from "../net/fetch-seguro";
import { type ErrorGithub, type QueSeBusca, errorDeRespuestaGithub } from "./errores";

/**
 * Petición genérica a GitHub. Los hosts (api.github.com y
 * raw.githubusercontent.com) son fijos y de confianza, así que no pasan la
 * comprobación DNS de SSRF, pero sí timeout de 8 s y límite de tamaño (D-07).
 * Se usa `redirect: "follow"` porque GitHub redirige los repos renombrados
 * dentro de sus propios dominios.
 */

export interface OpcionesGithub {
  /** Token opcional (el llamador en servidor lo obtiene de `env.server.ts`). */
  token?: string;
  fetch?: FetchLike;
  /** Reloj inyectable para calcular los minutos del límite. */
  ahora?: () => number;
  timeoutMs?: number;
  /**
   * Plazo global de la revisión. Al abortarse se cancelan las peticiones en
   * curso y las siguientes ni se hacen (no gastan cupo de GitHub, D-08).
   */
  signal?: AbortSignal;
}

export interface CuerpoGithub {
  texto: string;
  truncado: boolean;
  status: number;
}

export const USER_AGENT = "criba-revisor";

export function cabecerasGithub(accept: string, token: string | undefined): Record<string, string> {
  const cabeceras: Record<string, string> = { Accept: accept, "User-Agent": USER_AGENT };
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  return cabeceras;
}

/** GitHub no terminó antes del plazo global de la revisión. Es transitorio. */
export const ERROR_PLAZO_GITHUB: ErrorGithub = {
  tipo: "timeout",
  mensaje: "GitHub está tardando demasiado en responder y se superó el tiempo máximo de la revisión.",
};

function errorDeExcepcion(error: unknown): ErrorGithub {
  if (esTimeout(error)) {
    return { tipo: "timeout", mensaje: "GitHub no respondió en 8 segundos. Inténtalo de nuevo." };
  }
  return { tipo: "red", mensaje: "No se pudo conectar con GitHub (error de red)." };
}

/** Bytes que se leen de un 403/429 para buscar el mensaje de límite secundario. */
const MAX_BYTES_ERROR = 4 * 1024;

async function inicioDelCuerpoDeError(respuesta: Response): Promise<string> {
  if (respuesta.status !== 403 && respuesta.status !== 429) {
    await respuesta.body?.cancel().catch(() => undefined);
    return "";
  }
  try {
    return (await leerCuerpoLimitado(respuesta, MAX_BYTES_ERROR)).texto;
  } catch {
    return "";
  }
}

export async function peticionGithub(
  url: string,
  cabeceras: Record<string, string>,
  queSeBusca: QueSeBusca,
  maxBytes: number,
  opciones: OpcionesGithub,
): Promise<Resultado<CuerpoGithub, ErrorGithub>> {
  const hacerFetch: FetchLike = opciones.fetch ?? ((u, init) => fetch(u, init));
  const ahora = opciones.ahora ?? Date.now;
  const plazo = opciones.signal;
  if (plazo?.aborted) return fallo(ERROR_PLAZO_GITHUB);
  try {
    const respuesta = await hacerFetch(url, {
      method: "GET",
      headers: cabeceras,
      redirect: "follow",
      credentials: "omit",
      cache: "no-store",
      signal: senalConPlazo(opciones.timeoutMs ?? TIMEOUT_MS, plazo),
    });
    if (!respuesta.ok) {
      const cuerpo = await inicioDelCuerpoDeError(respuesta);
      return fallo(errorDeRespuestaGithub(respuesta, queSeBusca, ahora(), cuerpo));
    }
    const leido = await leerCuerpoLimitado(respuesta, maxBytes);
    return exito({ texto: leido.texto, truncado: leido.truncado, status: respuesta.status });
  } catch (error) {
    return fallo(plazo?.aborted ? ERROR_PLAZO_GITHUB : errorDeExcepcion(error));
  }
}

/** Parsea JSON sin lanzar. */
export function parsearJson(texto: string): unknown {
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    return undefined;
  }
}
