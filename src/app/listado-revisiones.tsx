import Link from "next/link";
import { Aviso } from "@/components/aviso";
import { InsigniaSemaforo } from "@/components/insignia-semaforo";
import { LIMITE_LISTADO, listarRevisiones } from "@/lib/revisiones/consultas";
import { formatearFecha, formatearPuntuacion } from "@/lib/revisiones/formato";

/**
 * Listado de revisiones del usuario (lista apilada, sin tabla ancha: D-17).
 * Todo texto se pinta como texto (D-02).
 */
export async function ListadoRevisiones({ userId }: { userId: string }) {
  const listado = await listarRevisiones(userId);
  if (!listado.ok) return <Aviso tipo="error">{listado.mensaje}</Aviso>;

  if (listado.revisiones.length === 0 && listado.descartadas === 0) {
    return (
      <div className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center dark:border-zinc-700">
        <p className="text-zinc-700 dark:text-zinc-300">Todavía no has hecho ninguna revisión.</p>
        <Link
          href="/revisiones/nueva"
          className="mt-3 inline-block font-medium underline underline-offset-4"
        >
          Crear la primera revisión
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {listado.descartadas > 0 ? (
        <Aviso tipo="aviso">
          {listado.descartadas === 1
            ? "Una revisión tiene datos dañados y no se muestra."
            : `${listado.descartadas} revisiones tienen datos dañados y no se muestran.`}
        </Aviso>
      ) : null}
      <ul className="flex flex-col gap-2">
        {listado.revisiones.map((r) => (
          <li key={r.id}>
            <Link
              href={`/revisiones/${r.id}`}
              className="flex flex-col gap-2 rounded-md border border-zinc-200 px-4 py-3 hover:border-zinc-400 hover:bg-zinc-50 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:hover:border-zinc-600 dark:hover:bg-zinc-900"
            >
              <span className="min-w-0">
                <span className="block font-medium break-words">{r.candidato}</span>
                <span className="block text-sm text-zinc-600 dark:text-zinc-400">
                  {formatearFecha(r.created_at)}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-3">
                <span className="text-sm font-medium tabular-nums">
                  <span className="sr-only">Puntuación: </span>
                  {formatearPuntuacion(r.puntuacion)}
                </span>
                <InsigniaSemaforo semaforo={r.semaforo} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {listado.hayMas ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Se muestran las {LIMITE_LISTADO} revisiones más recientes. Las anteriores siguen guardadas.
        </p>
      ) : null}
    </div>
  );
}
