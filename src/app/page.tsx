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
  return <p className="mt-4 text-zinc-600 dark:text-zinc-400">Próximamente.</p>;
}
