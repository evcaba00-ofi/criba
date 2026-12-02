import { ESTADO_CHECK } from "@/lib/revisiones/formato";
import type { EstadoCheck, ResultadoCheck } from "@/lib/types";

const BORDE: Record<EstadoCheck, string> = {
  ok: "border-l-green-600",
  aviso: "border-l-amber-500",
  fallo: "border-l-red-600",
};

/**
 * Una comprobación: estado con icono y texto, título, mensaje (D-15) y
 * evidencia (D-16). La evidencia ya viene enmascarada; se pinta como texto.
 */
export function TarjetaCheck({ check }: { check: ResultadoCheck }) {
  const estado = ESTADO_CHECK[check.estado];
  return (
    <li
      className={`min-w-0 rounded-md border border-l-4 border-zinc-200 px-4 py-3 dark:border-zinc-800 ${BORDE[check.estado]}`}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm font-medium whitespace-nowrap">
          <span aria-hidden="true">{estado.icono}</span> {estado.texto}
        </span>
        <h3 className="min-w-0 font-semibold break-words">
          <span className="text-zinc-500 dark:text-zinc-400">{check.id}</span> {check.titulo}
        </h3>
      </div>
      <p className="mt-2 text-sm break-words text-zinc-800 dark:text-zinc-200">{check.mensaje}</p>
      {check.evidencia.length > 0 ? (
        <div className="mt-2">
          <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
            Evidencia
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 font-mono text-xs break-all text-zinc-700 dark:text-zinc-300">
            {check.evidencia.map((linea, i) => (
              <li key={i}>{linea}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}
