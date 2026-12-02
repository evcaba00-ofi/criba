"use client";

import { useActionState } from "react";
import { crearRevision, type EstadoNuevaRevision } from "./acciones";
import { Campo, claseCampo, describedBy } from "./campo";

const estadoInicial: EstadoNuevaRevision = {};

export function FormularioNuevaRevision() {
  const [estado, accion, enviando] = useActionState(crearRevision, estadoInicial);
  const errores = estado.errores ?? {};
  const valores = estado.valores;

  return (
    <form action={accion} noValidate className="flex flex-col gap-5">
      {estado.mensaje ? (
        <p
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm break-words text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {estado.mensaje}
        </p>
      ) : null}

      {/* Mientras se revisa, los campos quedan bloqueados para no mezclar envíos. */}
      <fieldset disabled={enviando} className="flex min-w-0 flex-col gap-5">
        <Campo id="candidato" etiqueta="Nombre del candidato" error={errores.candidato}>
          <input
            id="candidato"
            name="candidato"
            type="text"
            autoComplete="off"
            required
            defaultValue={valores?.candidato}
            aria-invalid={errores.candidato ? true : undefined}
            aria-describedby={describedBy("candidato", false, Boolean(errores.candidato))}
            className={claseCampo}
          />
        </Campo>

        <Campo
          id="url_app"
          etiqueta="URL de la app"
          ayuda="La dirección pública en Vercel, por ejemplo https://proyecto.vercel.app"
          error={errores.url_app}
        >
          <input
            id="url_app"
            name="url_app"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
            required
            defaultValue={valores?.url_app}
            aria-invalid={errores.url_app ? true : undefined}
            aria-describedby={describedBy("url_app", true, Boolean(errores.url_app))}
            className={claseCampo}
          />
        </Campo>

        <Campo
          id="url_repo"
          etiqueta="URL del repositorio"
          ayuda="Repositorio de GitHub, por ejemplo https://github.com/usuario/proyecto"
          error={errores.url_repo}
        >
          <input
            id="url_repo"
            name="url_repo"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://github.com/"
            required
            defaultValue={valores?.url_repo}
            aria-invalid={errores.url_repo ? true : undefined}
            aria-describedby={describedBy("url_repo", true, Boolean(errores.url_repo))}
            className={claseCampo}
          />
        </Campo>

        <Campo id="notas" etiqueta="Notas (opcional)" error={errores.notas}>
          <textarea
            id="notas"
            name="notas"
            rows={4}
            defaultValue={valores?.notas}
            aria-invalid={errores.notas ? true : undefined}
            aria-describedby={describedBy("notas", false, Boolean(errores.notas))}
            className={`${claseCampo} resize-y`}
          />
        </Campo>
      </fieldset>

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
        {enviando ? "Revisando… (puede tardar unos segundos)" : "Revisar"}
      </button>
      <p role="status" aria-live="polite" className="sr-only">
        {enviando ? "Revisando la entrega, puede tardar unos segundos." : ""}
      </p>
    </form>
  );
}
