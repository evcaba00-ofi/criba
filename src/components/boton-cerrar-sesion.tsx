"use client";

import { useFormStatus } from "react-dom";

/** Botón del formulario de cierre de sesión; se desactiva mientras se envía. */
export function BotonCerrarSesion() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="shrink-0 rounded-md border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800"
    >
      {pending ? "Saliendo…" : "Cerrar sesión"}
    </button>
  );
}
