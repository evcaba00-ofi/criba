import type { ResultadoCheck } from "../types";
import { resultado } from "./comun";

/**
 * C2 — URL de producción. Pura, sin red: solo mira el host.
 *
 * Heurística de vista previa de Vercel (solo en `*.vercel.app`):
 * - el subdominio sigue el formato de alias de rama `proyecto-git-rama-equipo`:
 *   delante de `-git-` hay al menos un tramo no vacío (proyecto) y detrás al
 *   menos dos tramos no vacíos separados por `-` (rama y equipo; la rama puede
 *   tener guiones, p. ej. `proyecto-git-feature-login-equipo`). Así no se
 *   confunden nombres como `mi-git-tool.vercel.app`; o
 * - tiene un tramo intermedio (ni el primero ni el último, separados por `-`)
 *   de exactamente 9 caracteres alfanuméricos con al menos una letra y un
 *   dígito (`proyecto-a1b2c3d4e-equipo`). Se exige un dígito para no confundir
 *   palabras de 9 letras (p. ej. `mi-dashboard-app`); un hash sin dígitos
 *   (poco probable) no se detecta.
 * Cualquier otro dominio (`proyecto.vercel.app`, dominio propio) es ✅.
 */

const ALIAS_RAMA = /^[a-z0-9]+(?:-[a-z0-9]+)*-git-[a-z0-9]+(?:-[a-z0-9]+)+$/;
const HASH = /^(?=[a-z0-9]*[a-z])(?=[a-z0-9]*[0-9])[a-z0-9]{9}$/;

export function esUrlDeVistaPrevia(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (!h.endsWith(".vercel.app")) return false;
  const sub = h.slice(0, -".vercel.app".length);
  if (ALIAS_RAMA.test(sub)) return true;
  const tramos = sub.split("-");
  return tramos.slice(1, -1).some((t) => HASH.test(t));
}

export function comprobarUrlProduccion(urlApp: string): ResultadoCheck {
  let host: string;
  try {
    host = new URL(urlApp.trim()).hostname.toLowerCase();
  } catch {
    return resultado(
      "C2",
      "fallo",
      "La URL de la app no es válida. Entrega la URL de producción, con la forma https://proyecto.vercel.app.",
      [`URL recibida: ${urlApp}`],
    );
  }
  const ev = [`Host: ${host}`];
  if (esUrlDeVistaPrevia(host)) {
    return resultado(
      "C2",
      "fallo",
      "Es una URL de vista previa de Vercel, no la de producción. Entrega el dominio corto que aparece en Vercel › Project › Domains (p. ej. proyecto.vercel.app).",
      ev,
    );
  }
  return resultado("C2", "ok", "Es una URL de producción (dominio corto o propio).", ev);
}
