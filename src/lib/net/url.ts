import { isIP } from "node:net";
import { esIpPrivada } from "./ip";
import { type ErrorRed, type Resultado, exito, fallo } from "./errores";

/**
 * Validación sintáctica de URLs a revisar (D-03). No resuelve DNS:
 * eso lo hace `validarDestino` en `destino.ts`.
 *
 * Decisión: solo se admite el puerto estándar de HTTPS (443 o sin puerto).
 * Una app publicada en Vercel o en un dominio propio no necesita otro, y así
 * se evita usar Criba para sondear puertos de terceros.
 */

function invalida(mensaje: string, url?: string): Resultado<URL, ErrorRed> {
  return fallo({ tipo: "url_invalida", mensaje, url });
}

function bloqueada(mensaje: string, url: string): Resultado<URL, ErrorRed> {
  return fallo({ tipo: "bloqueado", mensaje, url });
}

/** Nombre de host sin corchetes (IPv6) y sin punto final. */
export function hostLimpio(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
}

export function esHostLocal(host: string): boolean {
  return host === "localhost" || host.endsWith(".localhost");
}

export function validarUrl(texto: string): Resultado<URL, ErrorRed> {
  const limpio = texto.trim();
  if (limpio === "") return invalida("Escribe una URL.");

  let url: URL;
  try {
    url = new URL(limpio);
  } catch {
    return invalida("La URL no es válida. Debe tener la forma https://ejemplo.com.", limpio);
  }

  if (url.protocol !== "https:") {
    return invalida("Solo se admiten direcciones que empiecen por https://.", limpio);
  }
  if (url.username !== "" || url.password !== "") {
    return invalida("La URL no puede incluir usuario ni contraseña.", limpio);
  }
  if (url.port !== "" && url.port !== "443") {
    return invalida("Solo se admite el puerto estándar de HTTPS (443).", limpio);
  }

  const host = hostLimpio(url);
  if (host === "") return invalida("La URL no tiene dominio.", limpio);
  if (esHostLocal(host)) {
    return bloqueada("No se permiten direcciones locales (localhost).", url.href);
  }
  if (isIP(host) !== 0 && esIpPrivada(host)) {
    return bloqueada("No se permiten direcciones IP privadas o locales.", url.href);
  }
  return exito(url);
}
