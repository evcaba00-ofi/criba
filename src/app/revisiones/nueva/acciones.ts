"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { RUTA_INICIO } from "@/lib/auth/redireccion";
import { requireUser } from "@/lib/auth/sesion";
import { ejecutarRevision } from "@/lib/checks/revision";
import { getGithubToken } from "@/lib/env.server";
import {
  type EstadoNuevaRevision,
  crearRevisionConDependencias,
} from "@/lib/revisiones/crear";
import { guardarRevision } from "@/lib/revisiones/guardar";

export type { EstadoNuevaRevision };

/**
 * Valida el formulario, ejecuta C1–C8 en el servidor y guarda la revisión.
 * Si algo falla devuelve el error y lo escrito, para que el formulario no se vacíe.
 */
export async function crearRevision(
  _estadoAnterior: EstadoNuevaRevision,
  formData: FormData,
): Promise<EstadoNuevaRevision> {
  // Defensa en profundidad (D-04): no se confía solo en el proxy.
  // Si no hay sesión, redirige a /login antes de revisar nada.
  await requireUser();

  const resultado = await crearRevisionConDependencias(
    {
      candidato: formData.get("candidato"),
      url_app: formData.get("url_app"),
      url_repo: formData.get("url_repo"),
      notas: formData.get("notas"),
    },
    {
      // GITHUB_TOKEN (opcional) solo se lee aquí, en el servidor (D-05, D-08).
      ejecutar: (entrada, plazo) =>
        ejecutarRevision(entrada, { token: getGithubToken(), signal: plazo }),
      guardar: guardarRevision,
    },
  );
  if (!resultado.ok) return resultado.estado;

  // `redirect` lanza una excepción interna de Next: va fuera de cualquier try/catch.
  // Se revalida el listado (tiene una fila más) y se abre el informe recién creado.
  revalidatePath(RUTA_INICIO);
  redirect(`/revisiones/${resultado.id}`);
}
