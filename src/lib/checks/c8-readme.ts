import type { ResultadoCheck } from "../types";
import { type ArchivoRepo, resultado } from "./comun";

/**
 * C8 — README útil. Pura: recibe el README de la raíz ya leído (o `null`).
 *
 * Heurística de «tiene pasos de instalación/arranque»:
 * - un comando de gestor de paquetes: `npm|pnpm|yarn|bun` seguido de
 *   `install`, `i`, `ci`, `add`, `run`, `dev`, `start` o `build`, o `npx`; o
 * - un título Markdown (o línea) de sección: Instalación, Installation,
 *   Install, Getting started, Primeros pasos, Arranque, Puesta en marcha,
 *   Uso en local, Ejecutar en local, Cómo arrancar, Setup, Desarrollo local,
 *   Local development, Running locally, Quick start.
 */

const COMANDO = /\b(npm|pnpm|yarn|bun)\s+(install|i|ci|add|run|dev|start|build)\b|\bnpx\s+\S+/i;
const SECCION =
  /^\s*(#{1,6}\s*)?(instalaci[oó]n|installation|install|getting started|primeros pasos|arranque|puesta en marcha|uso en local|ejecutar en local|c[oó]mo arrancar|setup|desarrollo local|local development|running locally|quick ?start)\b/im;

export function tienePasos(texto: string): string | null {
  const comando = COMANDO.exec(texto);
  if (comando) return `comando «${comando[0].trim()}»`;
  const seccion = SECCION.exec(texto);
  if (seccion) return `sección «${seccion[0].trim()}»`;
  return null;
}

export function comprobarReadme(readme: ArchivoRepo | null): ResultadoCheck {
  if (readme === null) {
    return resultado(
      "C8",
      "fallo",
      "No hay README en la raíz. El candidato debe añadir un README.md con cómo instalar y arrancar el proyecto.",
      ["README no encontrado en la raíz"],
    );
  }
  if (!readme.lectura.ok) {
    return resultado("C8", "aviso", `No se pudo leer ${readme.ruta}: ${readme.lectura.mensaje} Vuelve a ejecutar la revisión.`, [
      `Archivo: ${readme.ruta}`,
    ]);
  }
  const pasos = tienePasos(readme.lectura.texto);
  if (pasos === null) {
    return resultado(
      "C8",
      "aviso",
      "Hay README, pero no explica cómo instalar ni arrancar el proyecto. Añade los pasos (p. ej. npm install y npm run dev).",
      [`Archivo: ${readme.ruta}`, "Sin comandos ni sección de instalación"],
    );
  }
  return resultado("C8", "ok", "El README explica cómo instalar y arrancar el proyecto.", [
    `Archivo: ${readme.ruta}`,
    `Pasos detectados: ${pasos}`,
  ]);
}
