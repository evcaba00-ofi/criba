import { CHECK_IDS, type EstadoCheck, type ResultadoCheck, type Semaforo } from "../types";

/**
 * Puntuación y semáforo global (docs/ESPECIFICACION.md › Puntuación). Puros.
 *
 * - ok = 1, aviso = 0,5, fallo = 0. Se suma sobre las 8 comprobaciones
 *   (una comprobación que falte cuenta como 0) y se pasa a escala de 10:
 *   `suma / 8 * 10`, redondeado a 1 decimal (`Math.round(x * 10) / 10`,
 *   medio hacia arriba: 8,75 → 8,8).
 * - Semáforo: rojo si C1, C3 o C6 fallan; verde si las 8 están en ok;
 *   ámbar en cualquier otro caso.
 */

export const VALOR_ESTADO: Record<EstadoCheck, number> = { ok: 1, aviso: 0.5, fallo: 0 };
export const CHECKS_CRITICOS = ["C1", "C3", "C6"] as const;

export function calcularPuntuacion(resultados: ResultadoCheck[]): number {
  const suma = CHECK_IDS.reduce((total, id) => {
    const r = resultados.find((x) => x.id === id);
    return total + (r ? VALOR_ESTADO[r.estado] : 0);
  }, 0);
  return Math.round((suma / CHECK_IDS.length) * 10 * 10) / 10;
}

export function calcularSemaforo(resultados: ResultadoCheck[]): Semaforo {
  const estado = (id: string) => resultados.find((r) => r.id === id)?.estado;
  if (CHECKS_CRITICOS.some((id) => estado(id) === "fallo")) return "rojo";
  if (CHECK_IDS.every((id) => estado(id) === "ok")) return "verde";
  return "ambar";
}
