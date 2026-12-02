import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/sesion";

export default function PaginaInicio() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-semibold">Revisiones</h1>
      {/* La comprobación de sesión depende de la petición: va dentro de Suspense. */}
      <Suspense
        fallback={<p className="mt-4 text-zinc-600 dark:text-zinc-400">Cargando…</p>}
      >
        <ContenidoPrivado />
      </Suspense>
    </main>
  );
}

async function ContenidoPrivado() {
  // Defensa en profundidad: no se confía solo en el proxy (D-04).
  await requireUser();
  return (
    <div className="mt-4 flex flex-col items-start gap-3">
      <p className="text-zinc-600 dark:text-zinc-400">El listado de revisiones llegará pronto.</p>
      <Link
        href="/revisiones/nueva"
        className="rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        Nueva revisión
      </Link>
    </div>
  );
}
