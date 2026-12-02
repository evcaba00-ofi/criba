"use server";

import { revalidatePath } from "next/cache";
import { RUTA_INICIO } from "@/lib/auth/redireccion";
import { requireUser } from "@/lib/auth/sesion";
import { ejecutarRevision } from "@/lib/checks/revision";
import { getGithubToken } from "@/lib/env.server";
import { actualizarResultado, leerUrlsRevision } from "@/lib/revisiones/consultas";
import {
  MENSAJE_ACTUALIZADA,
  reejecutarRevisionConDependencias,
} from "@/lib/revisiones/reejecutar";

export interface EstadoReejecutar {
  /** Error para mostrar junto al botón. */
  mensaje?: string;
  /** Confirmación tras actualizar. */
  exito?: string;
}

/**
 * Vuelve a ejecutar C1–C8 sobre las URLs guardadas y actualiza la MISMA fila
 * (resultado, puntuación y semáforo). Mismo plazo y token que al crearla.
 */
export async function volverAEjecutar(
  _estadoAnterior: EstadoReejecutar,
  formData: FormData,
): Promise<EstadoReejecutar> {
  // Defensa en profundidad (D-04): no se confía solo en el proxy.
  await requireUser();

  const resultado = await reejecutarRevisionConDependencias(formData.get("id"), {
    leer: leerUrlsRevision,
    // GITHUB_TOKEN (opcional) solo se lee aquí, en el servidor (D-05, D-08).
    ejecutar: (entrada, plazo) =>
      ejecutarRevision(entrada, { token: getGithubToken(), signal: plazo }),
    actualizar: actualizarResultado,
  });
  if (!resultado.ok) return { mensaje: resultado.mensaje };

  revalidatePath(`/revisiones/${resultado.id}`);
  revalidatePath(RUTA_INICIO);
  return { exito: MENSAJE_ACTUALIZADA };
}
