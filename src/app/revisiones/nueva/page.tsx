import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/sesion";
import { FormularioNuevaRevision } from "./formulario-nueva-revision";

export const metadata: Metadata = {
  title: "Nueva revisión · Criba",
};

/**
 * Tiempo máximo (en segundos) de la Server Action de esta página en Vercel.
 * Una revisión normal tarda unos segundos. Si GitHub o la app van lentos, a los
 * 40 s se cancelan las peticiones pendientes y se guarda el informe con lo que
 * falte en aviso (ver `PLAZO_REVISION_MS`). 60 s es válido en el plan Hobby.
 */
export const maxDuration = 60;

export default function PaginaNuevaRevision() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
      <Link
        href="/"
        className="text-sm text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400"
      >
        ← Volver a las revisiones
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">Nueva revisión</h1>
      <p className="mt-1 mb-6 text-sm text-zinc-600 dark:text-zinc-400">
        Pega la URL de la app publicada y la del repositorio de GitHub. Criba comprobará lo
        básico de la entrega y guardará el informe.
      </p>
      {/* La comprobación de sesión depende de la petición: va dentro de Suspense. */}
      <Suspense fallback={<p className="text-zinc-600 dark:text-zinc-400">Cargando…</p>}>
        <ContenidoPrivado />
      </Suspense>
    </main>
  );
}

async function ContenidoPrivado() {
  // Defensa en profundidad: no se confía solo en el proxy (D-04).
  await requireUser();
  return <FormularioNuevaRevision />;
}
