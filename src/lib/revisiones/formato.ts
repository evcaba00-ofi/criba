/**
 * Formato para mostrar revisiones. Puro: sin React ni Next.
 * Se formatea siempre una fecha recibida (`created_at`), nunca «ahora».
 */
import type { EstadoCheck, Semaforo } from "../types";

const FORMATO_FECHA = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const FORMATO_PUNTUACION = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

/** «2 dic 2026, 16:13» en hora de Madrid. Si la fecha no es válida, lo dice. */
export function formatearFecha(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "Fecha desconocida";
  return FORMATO_FECHA.format(fecha);
}

/** «7,5 / 10». */
export function formatearPuntuacion(puntuacion: number): string {
  return `${FORMATO_PUNTUACION.format(puntuacion)} / 10`;
}

export const TEXTO_SEMAFORO: Record<Semaforo, string> = {
  verde: "Verde",
  ambar: "Ámbar",
  rojo: "Rojo",
};

export const ESTADO_CHECK: Record<EstadoCheck, { icono: string; texto: string }> = {
  ok: { icono: "✅", texto: "Correcto" },
  aviso: { icono: "⚠️", texto: "Aviso" },
  fallo: { icono: "❌", texto: "Fallo" },
};

/** Solo se enlazan direcciones https:// válidas; el resto se muestra como texto. */
export function esUrlEnlazable(texto: string): boolean {
  try {
    return new URL(texto).protocol === "https:" && texto.trim().toLowerCase().startsWith("https://");
  } catch {
    return false;
  }
}
