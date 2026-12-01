import type { TipoErrorGithub } from "../github";
import type { CheckId, EstadoCheck, Evidencia, ResultadoCheck } from "../types";

/**
 * Piezas comunes de las comprobaciones C1–C8. Sin React ni Next (D-14).
 */

export const TITULOS: Record<CheckId, string> = {
  C1: "App pública",
  C2: "URL de producción",
  C3: "Repositorio accesible",
  C4: "Agentes definidos",
  C5: "Directrices de testing",
  C6: "Sin secretos en el repositorio",
  C7: "Stack pedido",
  C8: "README útil",
};

export function resultado(
  id: CheckId,
  estado: EstadoCheck,
  mensaje: string,
  evidencia: Evidencia,
): ResultadoCheck {
  return { id, titulo: TITULOS[id], estado, mensaje, evidencia };
}

/** Resultado de leer un archivo del repositorio (ya descargado). */
export type Lectura =
  | { ok: true; texto: string; truncado: boolean }
  | { ok: false; mensaje: string; tipo?: TipoErrorGithub; minutosReintento?: number };

/** Archivo del repositorio junto con el resultado de leerlo. */
export interface ArchivoRepo {
  ruta: string;
  lectura: Lectura;
}

/** Último tramo de una ruta (`docs/a.md` → `a.md`). */
export function nombreBase(ruta: string): string {
  const partes = ruta.split("/");
  return partes[partes.length - 1] ?? ruta;
}

/**
 * ¿La ruta está dentro de `node_modules` o `.git`? Es lo único que se excluye
 * en C6: una clave o un `.env` en `build/`, `dist/` o `vendor/` también cuenta.
 */
export function esDeDependenciasOGit(ruta: string): boolean {
  return ruta.split("/").some((p) => p === "node_modules" || p === ".git");
}

/** ¿La ruta está dentro de `node_modules`, `.git` u otra carpeta generada? (C5, C7) */
export function esRutaIgnorada(ruta: string): boolean {
  return ruta
    .split("/")
    .some((p) => p === "node_modules" || p === ".git" || p === ".next" || p === "dist" || p === "build" || p === "vendor");
}

/** Lista legible con tope, para no inundar la evidencia. */
export function listaConTope(elementos: string[], tope: number): string[] {
  if (elementos.length <= tope) return elementos;
  return [...elementos.slice(0, tope), `… y ${elementos.length - tope} más`];
}

export function textoMinutos(minutos: number): string {
  return minutos === 1 ? "1 minuto" : `${minutos} minutos`;
}

/** Mensaje del límite de GitHub (caso especial de la especificación, D-08). */
export function mensajeLimite(minutos: number): string {
  return (
    `Límite de GitHub alcanzado, reintenta en ${textoMinutos(minutos)}. No es culpa del candidato. ` +
    "Para evitarlo, configura la variable de entorno GITHUB_TOKEN."
  );
}

/**
 * Si alguna lectura falló por el límite de GitHub, minutos de espera (el
 * mayor); si no, `null`.
 */
export function minutosLimiteEn(archivos: ArchivoRepo[]): number | null {
  const minutos = archivos.flatMap((a) =>
    !a.lectura.ok && a.lectura.tipo === "limite" ? [a.lectura.minutosReintento ?? 1] : [],
  );
  return minutos.length > 0 ? Math.max(...minutos) : null;
}
