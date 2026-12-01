/**
 * Tipos compartidos de Criba (ver docs/ESPECIFICACION.md).
 * Sin dependencias de React ni de Next.
 */

export const ESTADOS_CHECK = ["ok", "aviso", "fallo"] as const;
export type EstadoCheck = (typeof ESTADOS_CHECK)[number];

export const CHECK_IDS = ["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8"] as const;
export type CheckId = (typeof CHECK_IDS)[number];

export const SEMAFOROS = ["verde", "ambar", "rojo"] as const;
export type Semaforo = (typeof SEMAFOROS)[number];

/**
 * Evidencia de una comprobación: líneas de texto legibles
 * (código HTTP, URL final, archivo encontrado, ruta y línea con la clave enmascarada…).
 */
export type Evidencia = string[];

export interface ResultadoCheck {
  id: CheckId;
  titulo: string;
  estado: EstadoCheck;
  mensaje: string;
  evidencia: Evidencia;
}

/** Fila de la tabla `revisiones` en Supabase. */
export interface Revision {
  id: string;
  user_id: string;
  candidato: string;
  url_app: string;
  url_repo: string;
  notas: string | null;
  resultado: ResultadoCheck[];
  puntuacion: number;
  semaforo: Semaforo;
  created_at: string;
}

export function esCheckId(valor: string): valor is CheckId {
  return (CHECK_IDS as readonly string[]).includes(valor);
}

export function esEstadoCheck(valor: string): valor is EstadoCheck {
  return (ESTADOS_CHECK as readonly string[]).includes(valor);
}
