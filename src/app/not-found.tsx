import Link from "next/link";

/**
 * Página 404. Mismo mensaje para un id mal escrito, una revisión que no
 * existe o una de otro usuario: no se revela cuál es el caso (D-04).
 */
export default function NoEncontrada() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <h1 className="text-2xl font-semibold">No encontrada</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Esta página no existe o no tienes acceso a ella.
      </p>
      <Link href="/" className="mt-4 inline-block font-medium underline underline-offset-4">
        Volver a las revisiones
      </Link>
    </main>
  );
}
