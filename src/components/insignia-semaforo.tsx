import { TEXTO_SEMAFORO } from "@/lib/revisiones/formato";
import type { Semaforo } from "@/lib/types";

const COLORES: Record<Semaforo, { punto: string; caja: string }> = {
  verde: {
    punto: "bg-green-600",
    caja: "border-green-300 bg-green-50 text-green-900 dark:border-green-800 dark:bg-green-950 dark:text-green-200",
  },
  ambar: {
    punto: "bg-amber-500",
    caja: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  },
  rojo: {
    punto: "bg-red-600",
    caja: "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
  },
};

/** Semáforo global con color **y** texto (no solo color). */
export function InsigniaSemaforo({ semaforo }: { semaforo: Semaforo }) {
  const colores = COLORES[semaforo];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm font-medium ${colores.caja}`}
    >
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${colores.punto}`} />
      <span className="sr-only">Semáforo: </span>
      {TEXTO_SEMAFORO[semaforo]}
    </span>
  );
}
