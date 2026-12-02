/**
 * Validación del formulario «Nueva revisión» (D-10). Pura: sin React ni Next.
 *
 * Los límites coinciden con los `check` de la tabla `revisiones`
 * (supabase/migrations/20261202000000_revisiones.sql), para que un dato que la
 * app da por bueno nunca falle al guardarlo. Postgres mide `char_length` en
 * caracteres (puntos de código), no en unidades UTF-16 como `String.length`,
 * así que aquí se cuenta igual que en la base de datos.
 *
 * Solo se valida el formato. La protección SSRF completa (resolver DNS y
 * rechazar IPs privadas) la hacen las comprobaciones al pedir cada URL.
 */
import { z } from "zod";
import { parsearUrlGithub } from "../github/url";
import { validarUrl } from "../net/url";

export const LIMITES = {
  candidato: 200,
  url: 2048,
  notas: 5000,
} as const;

export const CAMPOS_REVISION = ["candidato", "url_app", "url_repo", "notas"] as const;
export type CampoRevision = (typeof CAMPOS_REVISION)[number];

/** Datos ya validados, listos para revisar y guardar. */
export interface DatosNuevaRevision {
  candidato: string;
  url_app: string;
  url_repo: string;
  notas: string | null;
}

export type ErroresCampoRevision = Partial<Record<CampoRevision, string>>;

/** Lo que el usuario escribió, para no vaciar el formulario si hay errores. */
export type ValoresFormularioRevision = Record<CampoRevision, string>;

export type ResultadoValidacionRevision =
  | { ok: true; datos: DatosNuevaRevision }
  | { ok: false; errores: ErroresCampoRevision };

/** Longitud tal como la mide Postgres (`char_length`). */
export function longitud(texto: string): number {
  return [...texto].length;
}

/** Postgres no admite el carácter nulo en `text`: se elimina. */
function sinNulos(texto: string): string {
  return texto.replaceAll("\u0000", "");
}

function texto() {
  return z.string().transform((valor) => sinNulos(valor).trim());
}

const esquemaCandidato = texto()
  .refine((v) => v !== "", "Escribe el nombre del candidato.")
  .refine(
    (v) => longitud(v) <= LIMITES.candidato,
    `El nombre es demasiado largo (máximo ${LIMITES.candidato} caracteres).`,
  );

function esquemaUrl(vacia: string) {
  return texto()
    .refine((v) => v !== "", vacia)
    .refine(
      (v) => longitud(v) <= LIMITES.url,
      `La URL es demasiado larga (máximo ${LIMITES.url} caracteres).`,
    );
}

const esquemaUrlApp = esquemaUrl("Escribe la URL de la app publicada.").superRefine((v, ctx) => {
  if (v === "" || longitud(v) > LIMITES.url) return;
  const r = validarUrl(v);
  if (!r.ok) ctx.addIssue({ code: "custom", message: r.error.mensaje });
});

const esquemaUrlRepo = esquemaUrl("Escribe la URL del repositorio de GitHub.").superRefine(
  (v, ctx) => {
    if (v === "" || longitud(v) > LIMITES.url) return;
    if (!v.toLowerCase().startsWith("https://")) {
      ctx.addIssue({
        code: "custom",
        message: "Solo se admiten direcciones que empiecen por https://.",
      });
      return;
    }
    const r = parsearUrlGithub(v);
    if (!r.ok) ctx.addIssue({ code: "custom", message: r.error.mensaje });
  },
);

const esquemaNotas = texto()
  .refine(
    (v) => longitud(v) <= LIMITES.notas,
    `Las notas son demasiado largas (máximo ${LIMITES.notas} caracteres).`,
  )
  .transform((v) => (v === "" ? null : v));

export const esquemaNuevaRevision = z.object({
  candidato: esquemaCandidato,
  url_app: esquemaUrlApp,
  url_repo: esquemaUrlRepo,
  notas: esquemaNotas,
});

const esquemaUrls = z.object({ url_app: esquemaUrlApp, url_repo: esquemaUrlRepo });

/**
 * Vuelve a validar las URLs de una revisión guardada antes de repetirla
 * (por si la fila se editó fuera de la app). Mismas reglas que al crearla.
 */
export function validarUrlsRevision(entrada: {
  url_app: unknown;
  url_repo: unknown;
}): { ok: true; url_app: string; url_repo: string } | { ok: false } {
  const r = esquemaUrls.safeParse({
    url_app: comoTexto(entrada.url_app),
    url_repo: comoTexto(entrada.url_repo),
  });
  return r.success ? { ok: true, ...r.data } : { ok: false };
}

/** Formato de uuid de Postgres (cualquier versión), sin distinguir mayúsculas. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** ¿Es un id de revisión con formato válido? Evita consultas con basura. */
export function esUuid(valor: unknown): valor is string {
  return typeof valor === "string" && UUID.test(valor);
}

function comoTexto(valor: unknown): string {
  return typeof valor === "string" ? valor : "";
}

/** Valida los valores crudos del formulario (lo que devuelve `FormData.get`). */
export function validarNuevaRevision(
  entrada: Record<CampoRevision, unknown>,
): ResultadoValidacionRevision {
  const resultado = esquemaNuevaRevision.safeParse({
    candidato: comoTexto(entrada.candidato),
    url_app: comoTexto(entrada.url_app),
    url_repo: comoTexto(entrada.url_repo),
    notas: comoTexto(entrada.notas),
  });
  if (resultado.success) return { ok: true, datos: resultado.data };

  const errores: ErroresCampoRevision = {};
  for (const problema of resultado.error.issues) {
    const campo = problema.path[0];
    if (
      typeof campo === "string" &&
      (CAMPOS_REVISION as readonly string[]).includes(campo) &&
      !errores[campo as CampoRevision]
    ) {
      errores[campo as CampoRevision] = problema.message;
    }
  }
  return { ok: false, errores };
}

/** Tope de lo que se devuelve al formulario, para no reflejar cargas enormes. */
const MAX_ECO = 10_000;

/** Valores enviados, como texto, para volver a rellenar el formulario. */
export function valoresFormulario(entrada: Record<CampoRevision, unknown>): ValoresFormularioRevision {
  return {
    candidato: comoTexto(entrada.candidato).slice(0, MAX_ECO),
    url_app: comoTexto(entrada.url_app).slice(0, MAX_ECO),
    url_repo: comoTexto(entrada.url_repo).slice(0, MAX_ECO),
    notas: comoTexto(entrada.notas).slice(0, MAX_ECO),
  };
}
