"use client";

/**
 * Pantalla de error genérica (D-06): nunca se muestra el detalle técnico
 * ni una pantalla en blanco.
 */
export default function ErrorPagina({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-semibold">Algo ha fallado</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        No hemos podido cargar esta página. Inténtalo de nuevo en unos segundos.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-4 rounded-md bg-zinc-900 px-4 py-2 font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        Reintentar
      </button>
    </main>
  );
}
