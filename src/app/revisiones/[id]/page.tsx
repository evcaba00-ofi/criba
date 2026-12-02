import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Informe } from "./informe";

export const metadata: Metadata = {
  title: "Informe · Criba",
};

/**
 * Tiempo máximo (en segundos) de la Server Action «Volver a ejecutar» en
 * Vercel. Igual que en /revisiones/nueva: a los 40 s se cancelan las
 * peticiones pendientes y se guarda el informe (ver `PLAZO_REVISION_MS`).
 */
export const maxDuration = 60;

export default function PaginaInforme({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <Link
        href="/"
        className="mb-4 inline-block text-sm text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400"
      >
        ← Volver a las revisiones
      </Link>
      {/* `params`, la sesión y los datos dependen de la petición: van dentro de Suspense. */}
      <Suspense fallback={<p className="text-zinc-600 dark:text-zinc-400">Cargando informe…</p>}>
        <Informe params={params} />
      </Suspense>
    </main>
  );
}
