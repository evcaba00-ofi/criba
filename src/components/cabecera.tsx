import Link from "next/link";
import { Suspense } from "react";
import { cerrarSesion } from "@/app/acciones-sesion";
import { obtenerUsuario } from "@/lib/auth/sesion";
import { BotonCerrarSesion } from "./boton-cerrar-sesion";

/** Cabecera común. La parte del usuario solo aparece con sesión. */
export function Cabecera() {
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="text-lg font-semibold">
          Criba
        </Link>
        {/* Leer la sesión depende de la petición: va dentro de Suspense (Cache Components). */}
        <Suspense fallback={null}>
          <ZonaUsuario />
        </Suspense>
      </div>
    </header>
  );
}

async function ZonaUsuario() {
  const usuario = await obtenerUsuario();
  if (!usuario) return null;

  return (
    <div className="flex min-w-0 items-center gap-3">
      {usuario.email ? (
        <span
          className="min-w-0 max-w-40 truncate text-sm text-zinc-600 sm:max-w-xs dark:text-zinc-400"
          title={usuario.email}
        >
          {usuario.email}
        </span>
      ) : null}
      <form action={cerrarSesion}>
        <BotonCerrarSesion />
      </form>
    </div>
  );
}
