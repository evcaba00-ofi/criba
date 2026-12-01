import type { ErrorRed, Salto } from "../net";
import type { ResultadoCheck } from "../types";
import { resultado } from "./comun";

/**
 * C1 — App pública. Función pura: recibe lo que devolvió `fetchSeguro`
 * (sin cookies) y decide.
 *
 * Orden de decisión:
 * 1. Error de red, timeout, URL bloqueada (SSRF) o demasiadas redirecciones → ❌.
 * 2. Algún salto pasa por el login de Vercel (`vercel.com/login`,
 *    `vercel.com/sso-api` o `_vercel_sso` en la URL) → ❌ Deployment Protection.
 * 3. Código final 4xx/5xx → ❌ (401/403 con la pista de Deployment Protection).
 * 4. La URL final está en otro dominio (se ignora `www.`) → ⚠️.
 * 5. Código final 2xx → ✅. Un 3xx sin destino → ⚠️.
 */

export type DatosApp =
  | { tipo: "respuesta"; urlInicial: string; status: number; urlFinal: string; saltos: Salto[] }
  | { tipo: "error"; urlInicial: string; error: ErrorRed };

export const PISTA_PROTECCION =
  "Desactiva Deployment Protection en Vercel › Settings › Deployment Protection.";

function host(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** ¿La URL es el login o el SSO de Vercel? */
export function esLoginDeVercel(url: string): boolean {
  if (url.toLowerCase().includes("_vercel_sso")) return true;
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    const ruta = u.pathname.toLowerCase();
    return (h === "vercel.com" || h === "www.vercel.com") && (ruta.startsWith("/login") || ruta.startsWith("/sso-api"));
  } catch {
    return false;
  }
}

function cadena(saltos: Salto[]): string {
  return saltos.map((s) => `${s.url} (${s.status})`).join(" → ");
}

function evidenciaRespuesta(d: Extract<DatosApp, { tipo: "respuesta" }>): string[] {
  const ev = [`Código HTTP: ${d.status}`, `URL final: ${d.urlFinal}`];
  if (d.saltos.length > 1) ev.push(`Redirecciones: ${cadena(d.saltos)}`);
  return ev;
}

function esVercelApp(url: string): boolean {
  return host(url)?.endsWith(".vercel.app") ?? false;
}

export function comprobarAppPublica(datos: DatosApp): ResultadoCheck {
  if (datos.tipo === "error") {
    const ev = [`Error: ${datos.error.mensaje}`, `URL: ${datos.error.url ?? datos.urlInicial}`];
    if (datos.error.url && esLoginDeVercel(datos.error.url)) {
      return resultado("C1", "fallo", `La app pide iniciar sesión en Vercel. ${PISTA_PROTECCION}`, ev);
    }
    const consejo =
      datos.error.tipo === "url_invalida" || datos.error.tipo === "bloqueado"
        ? "Comprueba que la URL empieza por https:// y apunta a una web pública."
        : "Comprueba que la app está desplegada y abre en una ventana de incógnito.";
    return resultado("C1", "fallo", `No se pudo abrir la app: ${datos.error.mensaje} ${consejo}`, ev);
  }

  const ev = evidenciaRespuesta(datos);
  const pasaPorLogin = datos.saltos.some((s) => esLoginDeVercel(s.url)) || esLoginDeVercel(datos.urlFinal);
  if (pasaPorLogin) {
    return resultado("C1", "fallo", `La app redirige al login de Vercel: no es pública. ${PISTA_PROTECCION}`, ev);
  }

  const { status } = datos;
  if (status === 401 || status === 403) {
    const pista = esVercelApp(datos.urlFinal)
      ? PISTA_PROTECCION
      : "Quita cualquier login o restricción de acceso de la página principal.";
    return resultado("C1", "fallo", `La app pide autorización (código ${status}): no es pública. ${pista}`, ev);
  }
  if (status >= 400) {
    return resultado(
      "C1",
      "fallo",
      `La app responde con un error (código ${status}). Revisa el despliegue y que la página principal cargue.`,
      ev,
    );
  }

  const hostInicial = host(datos.urlInicial);
  const hostFinal = host(datos.urlFinal);
  if (hostInicial !== null && hostFinal !== null && hostInicial !== hostFinal) {
    return resultado(
      "C1",
      "aviso",
      `La app redirige a otra web (${hostFinal}). Entrega la URL que muestra la app directamente.`,
      ev,
    );
  }
  if (status >= 300) {
    return resultado(
      "C1",
      "aviso",
      `La app responde con una redirección sin destino (código ${status}). Revisa la configuración de redirecciones.`,
      ev,
    );
  }
  return resultado("C1", "ok", "La app abre sin iniciar sesión.", ev);
}
