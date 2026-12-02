import type { ReactNode } from "react";

const ESTILOS = {
  error:
    "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
  aviso:
    "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  exito:
    "border-green-300 bg-green-50 text-green-900 dark:border-green-800 dark:bg-green-950 dark:text-green-200",
} as const;

/** Caja de mensaje. Los errores se anuncian a lectores de pantalla. */
export function Aviso({ tipo, children }: { tipo: keyof typeof ESTILOS; children: ReactNode }) {
  return (
    <p
      role={tipo === "error" ? "alert" : "status"}
      className={`rounded-md border px-3 py-2 text-sm break-words ${ESTILOS[tipo]}`}
    >
      {children}
    </p>
  );
}
