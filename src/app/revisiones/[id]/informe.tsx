import { notFound } from "next/navigation";
import { Aviso } from "@/components/aviso";
import { InsigniaSemaforo } from "@/components/insignia-semaforo";
import { requireUser } from "@/lib/auth/sesion";
import { obtenerRevision } from "@/lib/revisiones/consultas";
import { esUrlEnlazable, formatearFecha, formatearPuntuacion } from "@/lib/revisiones/formato";
import type { LecturaResultado } from "@/lib/revisiones/lectura";
import { esUuid } from "@/lib/revisiones/validacion";
import { BotonReejecutar } from "./boton-reejecutar";
import { TarjetaCheck } from "./tarjeta-check";

/**
 * Informe de una revisión. Un id mal formado, inexistente o de otro usuario
 * (RLS lo oculta) da la misma página 404, sin decir si existe.
 */
export async function Informe({ params }: { params: Promise<{ id: string }> }) {
  // Defensa en profundidad (D-04): no se confía solo en el proxy.
  await requireUser();
  const { id } = await params;
  if (!esUuid(id)) notFound();

  const leida = await obtenerRevision(id);
  if (!leida.ok && leida.tipo === "no_encontrada") notFound();
  if (!leida.ok) return <Aviso tipo="error">{leida.mensaje}</Aviso>;
  const revision = leida.valor;

  return (
    <article className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold break-words">{revision.candidato}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <InsigniaSemaforo semaforo={revision.semaforo} />
          <span className="font-medium tabular-nums">
            <span className="sr-only">Puntuación: </span>
            {formatearPuntuacion(revision.puntuacion)}
          </span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">
            {formatearFecha(revision.created_at)}
          </span>
        </div>
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="font-medium">App</dt>
          <dd className="min-w-0 break-all">
            <UrlExterna url={revision.url_app} />
          </dd>
          <dt className="font-medium">Repositorio</dt>
          <dd className="min-w-0 break-all">
            <UrlExterna url={revision.url_repo} />
          </dd>
          {revision.notas ? (
            <>
              <dt className="font-medium">Notas</dt>
              <dd className="min-w-0 break-words whitespace-pre-wrap">{revision.notas}</dd>
            </>
          ) : null}
        </dl>
        <BotonReejecutar id={revision.id} />
      </header>

      <section aria-labelledby="titulo-comprobaciones" className="flex flex-col gap-3">
        <h2 id="titulo-comprobaciones" className="text-lg font-semibold">
          Comprobaciones
        </h2>
        <AvisosLectura lectura={revision.lectura} />
        {revision.lectura.checks.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {revision.lectura.checks.map((check) => (
              <TarjetaCheck key={check.id} check={check} />
            ))}
          </ul>
        ) : null}
      </section>
    </article>
  );
}

/** Enlace externo solo si es https://; si no, texto. */
function UrlExterna({ url }: { url: string }) {
  if (!esUrlEnlazable(url)) return <span>{url}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
      {url}
      <span className="sr-only"> (se abre en otra pestaña)</span>
    </a>
  );
}

/** Si el `resultado` guardado está dañado o incompleto, se avisa en vez de romper. */
function AvisosLectura({ lectura }: { lectura: LecturaResultado }) {
  if (lectura.corrupto) {
    return (
      <Aviso tipo="aviso">
        No se ha podido leer el resultado guardado de esta revisión. Pulsa «Volver a ejecutar» para
        generarlo de nuevo.
      </Aviso>
    );
  }
  if (lectura.descartados === 0 && lectura.faltan.length === 0) return null;
  return (
    <Aviso tipo="aviso">
      El resultado guardado está incompleto
      {lectura.faltan.length > 0 ? ` (faltan ${lectura.faltan.join(", ")})` : ""}. Pulsa «Volver a
      ejecutar» para generarlo de nuevo.
    </Aviso>
  );
}
