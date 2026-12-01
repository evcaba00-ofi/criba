import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { esIpPrivada } from "./ip";
import { hostLimpio, validarUrl } from "./url";
import { type ErrorRed, type Resultado, TIMEOUT_MS, exito, fallo } from "./errores";

/**
 * Validación completa de un destino: URL + IPs resueltas por DNS (D-03).
 */

export interface DireccionResuelta {
  address: string;
  family: number;
}

/** Resuelve un nombre de host a todas sus IPs. Inyectable en los tests. */
export type ResolverDns = (host: string) => Promise<DireccionResuelta[]>;

export const resolverDnsPorDefecto: ResolverDns = (host) =>
  lookup(host, { all: true, verbatim: true });

function codigoDe(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const codigo = (error as { code: unknown }).code;
    return typeof codigo === "string" ? codigo : "";
  }
  return "";
}

function errorDns(error: unknown, url: string): ErrorRed {
  const codigo = codigoDe(error);
  if (codigo === "ENOTFOUND" || codigo === "ENODATA") {
    return { tipo: "dns", mensaje: "El dominio no existe o no tiene dirección asociada.", url };
  }
  return { tipo: "dns", mensaje: "No se pudo resolver el dominio (fallo de DNS).", url };
}

const TIMEOUT_DNS = Symbol("timeout-dns");

/** Ejecuta el resolvedor con un tope de tiempo; el temporizador se limpia siempre. */
async function resolverConTimeout(
  resolver: ResolverDns,
  host: string,
  timeoutMs: number,
): Promise<DireccionResuelta[] | typeof TIMEOUT_DNS> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<typeof TIMEOUT_DNS>((resolve) => {
    temporizador = setTimeout(() => resolve(TIMEOUT_DNS), timeoutMs);
  });
  try {
    return await Promise.race([resolver(host), limite]);
  } finally {
    clearTimeout(temporizador);
  }
}

/**
 * Valida la URL y comprueba que ninguna IP resuelta sea privada o local.
 * Si cualquiera de las IPs lo es, se rechaza la URL entera.
 */
export async function validarDestino(
  texto: string,
  resolver: ResolverDns = resolverDnsPorDefecto,
  timeoutMs: number = TIMEOUT_MS,
): Promise<Resultado<URL, ErrorRed>> {
  const validada = validarUrl(texto);
  if (!validada.ok) return validada;
  const url = validada.valor;
  const host = hostLimpio(url);

  // Una IP literal ya se ha validado en `validarUrl`; no hace falta DNS.
  if (isIP(host) !== 0) return exito(url);

  let direcciones: DireccionResuelta[];
  try {
    const resultado = await resolverConTimeout(resolver, host, timeoutMs);
    if (resultado === TIMEOUT_DNS) {
      return fallo({ tipo: "timeout", mensaje: "El DNS no respondió en 8 segundos.", url: url.href });
    }
    direcciones = resultado;
  } catch (error) {
    return fallo(errorDns(error, url.href));
  }
  if (direcciones.length === 0) {
    return fallo({ tipo: "dns", mensaje: "El dominio no tiene ninguna dirección IP.", url: url.href });
  }
  if (direcciones.some((d) => esIpPrivada(d.address))) {
    return fallo({
      tipo: "bloqueado",
      mensaje: "El dominio apunta a una dirección privada o local; no se puede revisar.",
      url: url.href,
    });
  }
  return exito(url);
}
