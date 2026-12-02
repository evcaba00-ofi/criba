import type { ReactNode } from "react";

export const claseCampo =
  "w-full min-w-0 rounded-md border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 " +
  "focus:border-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/20 " +
  "aria-[invalid=true]:border-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

interface PropsCampo {
  id: string;
  etiqueta: string;
  /** Texto de ayuda bajo la etiqueta (opcional). */
  ayuda?: string;
  error?: string;
  /** El control (input o textarea) ya con sus atributos de accesibilidad. */
  children: ReactNode;
}

/** Ids de ayuda y error de un campo, para `aria-describedby`. */
export function describedBy(id: string, ayuda: boolean, error: boolean): string | undefined {
  const ids = [ayuda ? `${id}-ayuda` : null, error ? `${id}-error` : null].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/** Etiqueta, control y error justo debajo (D-10). Todo se pinta como texto (D-02). */
export function Campo({ id, etiqueta, ayuda, error, children }: PropsCampo) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {etiqueta}
      </label>
      {ayuda ? (
        <p id={`${id}-ayuda`} className="text-xs text-zinc-600 dark:text-zinc-400">
          {ayuda}
        </p>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm break-words text-red-700 dark:text-red-400">
          {error}
        </p>
      ) : null}
    </div>
  );
}
