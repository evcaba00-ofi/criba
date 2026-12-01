import type { ResultadoCheck } from "../types";
import { type ArchivoRepo, listaConTope, mensajeLimite, minutosLimiteEn, resultado } from "./comun";
import { buscarSecretos } from "./secretos";
import { archivosEnv } from "./seleccion";

/**
 * C6 — Sin secretos en el repositorio. Pura: recibe las rutas del árbol y los
 * archivos ya leídos (máximo 150, D-07).
 *
 * - ❌ algún `.env*` subido (salvo ejemplos: `.example`, `.sample`,
 *   `.template`, `.dist`) o algún patrón de clave (ver `secretos.ts`).
 * - ⚠️ nada sospechoso, pero algún archivo no se pudo leer (no es culpa del
 *   candidato; decisión no cubierta por la especificación). Si fue por el
 *   límite de GitHub, el mensaje lo dice con los minutos de espera (D-08).
 * - ✅ nada sospechoso. Si había más de 150 archivos de texto se indica en la
 *   evidencia cuántos quedaron sin revisar.
 */

export const MAX_ARCHIVOS_ESCANEO = 150;
const MAX_LINEAS_EVIDENCIA = 10;

export interface DatosC6 {
  /** Todas las rutas de archivos del repositorio. */
  rutas: string[];
  /** Archivos escaneados (como mucho `MAX_ARCHIVOS_ESCANEO`). */
  escaneados: ArchivoRepo[];
  /** Archivos de texto candidatos a escanear (puede ser más de 150). */
  totalCandidatos: number;
  /** GitHub cortó el árbol (repo enorme). */
  arbolTruncado?: boolean;
}

function evidenciaCobertura(d: DatosC6, leidos: number): string[] {
  const ev = [`Archivos escaneados: ${leidos} de ${d.totalCandidatos} archivos de texto`];
  if (d.totalCandidatos > MAX_ARCHIVOS_ESCANEO) {
    ev.push(
      `El repositorio tiene más de ${MAX_ARCHIVOS_ESCANEO} archivos de texto: ${d.totalCandidatos - d.escaneados.length} no se han revisado (se priorizan configuración y código).`,
    );
  }
  const truncados = d.escaneados.filter((a) => a.lectura.ok && a.lectura.truncado).length;
  if (truncados > 0) ev.push(`${truncados} archivo(s) de más de 200 KB revisados solo en parte`);
  if (d.arbolTruncado) ev.push("GitHub no devolvió la lista completa de archivos (repositorio muy grande)");
  return ev;
}

export function comprobarSecretos(d: DatosC6): ResultadoCheck {
  const escaneados = d.escaneados.slice(0, MAX_ARCHIVOS_ESCANEO);
  const datos = { ...d, escaneados };
  const envs = archivosEnv(d.rutas);
  const hallazgos = escaneados.flatMap((a) => (a.lectura.ok ? buscarSecretos(a.ruta, a.lectura.texto) : []));
  const fallidos = escaneados.filter((a) => !a.lectura.ok).map((a) => a.ruta);
  const cobertura = evidenciaCobertura(datos, escaneados.length - fallidos.length);

  if (envs.length > 0 || hallazgos.length > 0) {
    const lineas = [
      ...envs.map((r) => `${r} — archivo de entorno subido al repositorio`),
      ...hallazgos.map((h) => `${h.ruta}:${h.linea} — ${h.tipo}: ${h.mascara}`),
    ];
    return resultado(
      "C6",
      "fallo",
      "Hay posibles secretos en el repositorio. El candidato debe borrarlos, invalidar (rotar) esas claves porque siguen en el historial de git y usar variables de entorno; solo .env.example puede subirse, con valores vacíos.",
      [...listaConTope(lineas, MAX_LINEAS_EVIDENCIA), ...cobertura],
    );
  }
  if (fallidos.length > 0) {
    const sinLeer = [...cobertura, `Sin leer: ${listaConTope(fallidos, 5).join(", ")}`];
    const minutos = minutosLimiteEn(escaneados);
    if (minutos !== null) return resultado("C6", "aviso", mensajeLimite(minutos), sinLeer);
    return resultado(
      "C6",
      "aviso",
      `No se encontró nada sospechoso, pero ${fallidos.length} archivo(s) no se pudieron leer. Vuelve a ejecutar la revisión.`,
      sinLeer,
    );
  }
  return resultado("C6", "ok", "No se han encontrado archivos .env ni claves en el código revisado.", [
    "Sin archivos .env subidos",
    ...cobertura,
  ]);
}
