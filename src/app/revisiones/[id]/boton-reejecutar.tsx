"use client";

import { useActionState } from "react";
import { Aviso } from "@/components/aviso";
import { type EstadoReejecutar, volverAEjecutar } from "./acciones";

const estadoInicial: EstadoReejecutar = {};

/** Botón «Volver a ejecutar» con su estado de carga (D-09) y errores al lado. */
export function BotonReejecutar({ id }: { id: string }) {
  const [estado, accion, enviando] = useActionState(volverAEjecutar, estadoInicial);

  return (
    <form action={accion} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={enviando}
        aria-busy={enviando}
        className="flex w-full items-center justify-center gap-2 rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:self-start dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        {enviando ? (
          <span
            aria-hidden="true"
            className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : null}
        {enviando ? "Revisando… (puede tardar unos segundos)" : "Volver a ejecutar"}
      </button>
      <p role="status" aria-live="polite" className="sr-only">
        {enviando ? "Revisando la entrega de nuevo, puede tardar unos segundos." : ""}
      </p>
      {!enviando && estado.mensaje ? <Aviso tipo="error">{estado.mensaje}</Aviso> : null}
      {!enviando && estado.exito ? <Aviso tipo="exito">{estado.exito}</Aviso> : null}
    </form>
  );
}
