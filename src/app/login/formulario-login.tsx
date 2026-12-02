"use client";

import { useActionState } from "react";
import { iniciarSesion, type EstadoLogin } from "./acciones";

const estadoInicial: EstadoLogin = {};

const claseCampo =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 " +
  "focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/20 " +
  "aria-[invalid=true]:border-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

export function FormularioLogin() {
  const [estado, accion, enviando] = useActionState(iniciarSesion, estadoInicial);
  const errorEmail = estado.errores?.email;
  const errorPassword = estado.errores?.password;

  return (
    <form action={accion} noValidate className="flex flex-col gap-4">
      {estado.mensaje ? (
        <p
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {estado.mensaje}
        </p>
      ) : null}

      <div className="flex flex-col gap-1">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={estado.email}
          aria-invalid={errorEmail ? true : undefined}
          aria-describedby={errorEmail ? "email-error" : undefined}
          className={claseCampo}
        />
        {errorEmail ? (
          <p id="email-error" className="text-sm text-red-700 dark:text-red-400">
            {errorEmail}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="password" className="text-sm font-medium">
          Contraseña
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={errorPassword ? true : undefined}
          aria-describedby={errorPassword ? "password-error" : undefined}
          className={claseCampo}
        />
        {errorPassword ? (
          <p id="password-error" className="text-sm text-red-700 dark:text-red-400">
            {errorPassword}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={enviando}
        aria-busy={enviando}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        {enviando ? (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : null}
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
