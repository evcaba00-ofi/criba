import { z } from "zod";
import type { ResultadoCheck } from "../types";
import { type ArchivoRepo, resultado } from "./comun";

/**
 * C7 — Stack pedido. Pura: recibe el `package.json` ya leído (o `null`).
 * Se mira `dependencies` y `devDependencies`.
 * ✅ `next` y (`@supabase/*` o `firebase`); ⚠️ `next` sin base de datos;
 * ❌ sin `next`, sin package.json o JSON no válido.
 */

const esquemaPackage = z.object({
  dependencies: z.record(z.string(), z.unknown()).optional(),
  devDependencies: z.record(z.string(), z.unknown()).optional(),
});

function parsear(texto: string): z.infer<typeof esquemaPackage> | null {
  try {
    const r = esquemaPackage.safeParse(JSON.parse(texto) as unknown);
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

function version(valor: unknown): string {
  return typeof valor === "string" ? valor : "?";
}

export function comprobarStack(pkg: ArchivoRepo | null): ResultadoCheck {
  if (pkg === null) {
    return resultado("C7", "fallo", "No hay package.json: no parece un proyecto Next.js. El candidato debe usar Next.js.", [
      "package.json no encontrado",
    ]);
  }
  if (!pkg.lectura.ok) {
    return resultado("C7", "aviso", `No se pudo leer ${pkg.ruta}: ${pkg.lectura.mensaje} Vuelve a ejecutar la revisión.`, [
      `Archivo: ${pkg.ruta}`,
    ]);
  }
  const datos = parsear(pkg.lectura.texto);
  if (datos === null) {
    return resultado("C7", "fallo", `${pkg.ruta} no es un JSON válido. El candidato debe corregirlo.`, [
      `Archivo: ${pkg.ruta}`,
    ]);
  }

  const deps: Record<string, unknown> = { ...datos.devDependencies, ...datos.dependencies };
  const nombres = Object.keys(deps);
  const bd = nombres.filter((n) => n.startsWith("@supabase/") || n === "firebase");
  const ev = [`Archivo: ${pkg.ruta}`];
  if ("next" in deps) ev.push(`next ${version(deps.next)}`);
  ev.push(...bd.map((n) => `${n} ${version(deps[n])}`));

  if (!("next" in deps)) {
    return resultado("C7", "fallo", "El proyecto no usa Next.js (no hay «next» en package.json). La prueba pide Next.js.", [
      ...ev,
      "next: no encontrado",
    ]);
  }
  if (bd.length === 0) {
    return resultado(
      "C7",
      "aviso",
      "Usa Next.js, pero falta la base de datos: no hay @supabase/* ni firebase en package.json.",
      [...ev, "Base de datos: no encontrada"],
    );
  }
  return resultado("C7", "ok", "Usa Next.js y una base de datos (Supabase o Firebase).", ev);
}
