import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/sesion";
import { ListadoRevisiones } from "./listado-revisiones";

export default function PaginaInicio() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Revisiones</h1>
        <Link
          href="/revisiones/nueva"
          className="rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Nueva revisión
        </Link>
      </div>
      {/* La comprobación de sesión y los datos dependen de la petición: van dentro de Suspense. */}
      <Suspense fallback={<p className="text-zinc-600 dark:text-zinc-400">Cargando revisiones…</p>}>
        <ContenidoPrivado />
      </Suspense>
    </main>
  );
}

async function ContenidoPrivado() {
  // Defensa en profundidad: no se confía solo en el proxy (D-04).
  const usuario = await requireUser();
  return <ListadoRevisiones userId={usuario.id} />;
}
