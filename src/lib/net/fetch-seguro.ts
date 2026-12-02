import { type ResolverDns, resolverDnsPorDefecto, validarDestino } from "./destino";
import { leerCuerpoLimitado } from "./cuerpo";
import {
  type ErrorRed,
  MAX_BYTES,
  type Resultado,
  TIMEOUT_MS,
  errorDeFetch,
  errorDePlazo,
  exito,
  fallo,
  senalConPlazo,
} from "./errores";

/**
 * `fetch` seguro para URLs de candidatos (D-03, D-06, D-07):
 * - cada salto se valida (https + SSRF con DNS) antes de pedirlo;
 * - redirecciones manuales, máximo 5;
 * - timeout de 8 s por petición y cuerpo limitado a 200 KB;
 * - sin cookies ni credenciales;
 * - nunca lanza: devuelve un `Resultado`.
 *
 * Los códigos HTTP de error (401, 403, 500…) NO son errores aquí: se devuelven
 * en `status` para que cada comprobación decida qué significan.
 *
 * Limitación conocida (TOCTOU / DNS rebinding): entre la resolución DNS de
 * `validarDestino` y la conexión real de `fetch` el DNS podría cambiar de
 * respuesta. No se cubre porque `fetch` no permite fijar la IP de conexión;
 * el riesgo es bajo para una herramienta interna con login.
 */

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export const MAX_REDIRECCIONES = 5;

export interface Salto {
  url: string;
  status: number;
}

export interface RespuestaSegura {
  status: number;
  headers: Headers;
  /** URL de la última respuesta (tras seguir las redirecciones). */
  urlFinal: string;
  /** Todas las respuestas recibidas, en orden (evidencia para C1, D-16). */
  saltos: Salto[];
  cuerpo: string;
  cuerpoTruncado: boolean;
}

export interface OpcionesFetchSeguro {
  fetch?: FetchLike;
  resolver?: ResolverDns;
  timeoutMs?: number;
  maxBytes?: number;
  /** Si es `false` no se descarga el cuerpo (más rápido). Por defecto `true`. */
  leerCuerpo?: boolean;
  /**
   * Plazo global de la revisión. Al abortarse se cancela la petición en curso
   * y no se pide ningún salto más.
   */
  signal?: AbortSignal;
}

const CABECERAS: Record<string, string> = {
  "User-Agent": "criba-revisor",
  Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
};

function esRedireccion(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

export async function fetchSeguro(
  urlInicial: string,
  opciones: OpcionesFetchSeguro = {},
): Promise<Resultado<RespuestaSegura, ErrorRed>> {
  const hacerFetch: FetchLike = opciones.fetch ?? ((url, init) => fetch(url, init));
  const resolver = opciones.resolver ?? resolverDnsPorDefecto;
  const timeoutMs = opciones.timeoutMs ?? TIMEOUT_MS;
  const saltos: Salto[] = [];
  let actual = urlInicial;

  const plazo = opciones.signal;
  /** Si venció el plazo global, el error lo dice (no «8 segundos»). */
  const errorDe = (error: unknown, url: string): ErrorRed =>
    plazo?.aborted ? errorDePlazo(url) : errorDeFetch(error, url);

  for (let intento = 0; intento <= MAX_REDIRECCIONES; intento++) {
    if (plazo?.aborted) return fallo(errorDePlazo(actual));
    const destino = await validarDestino(actual, resolver, timeoutMs);
    if (plazo?.aborted) return fallo(errorDePlazo(actual));
    if (!destino.ok) {
      if (saltos.length === 0) return destino;
      return fallo({
        ...destino.error,
        mensaje: `La web redirige a una dirección no permitida: ${destino.error.mensaje}`,
      });
    }
    const url = destino.valor.href;

    let respuesta: Response;
    try {
      respuesta = await hacerFetch(url, {
        method: "GET",
        redirect: "manual",
        credentials: "omit",
        cache: "no-store",
        headers: CABECERAS,
        signal: senalConPlazo(timeoutMs, plazo),
      });
    } catch (error) {
      return fallo(errorDe(error, url));
    }
    saltos.push({ url, status: respuesta.status });

    const location = respuesta.headers.get("location");
    if (esRedireccion(respuesta.status) && location) {
      await respuesta.body?.cancel().catch(() => undefined);
      try {
        actual = new URL(location, url).href;
      } catch {
        return fallo({ tipo: "url_invalida", mensaje: "La web redirige a una dirección mal formada.", url });
      }
      continue;
    }

    let cuerpo = "";
    let cuerpoTruncado = false;
    if (opciones.leerCuerpo === false) {
      await respuesta.body?.cancel().catch(() => undefined);
    } else {
      try {
        const leido = await leerCuerpoLimitado(respuesta, opciones.maxBytes ?? MAX_BYTES);
        cuerpo = leido.texto;
        cuerpoTruncado = leido.truncado;
      } catch (error) {
        return fallo(errorDe(error, url));
      }
    }
    return exito({
      status: respuesta.status,
      headers: respuesta.headers,
      urlFinal: url,
      saltos,
      cuerpo,
      cuerpoTruncado,
    });
  }

  return fallo({
    tipo: "demasiadas_redirecciones",
    mensaje: `La web redirige más de ${MAX_REDIRECCIONES} veces seguidas; se ha detenido la revisión.`,
    url: actual,
  });
}
