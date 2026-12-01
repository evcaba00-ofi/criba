import { z } from "zod";
import { MAX_BYTES, type Resultado, exito, fallo } from "../net/errores";
import type { ErrorGithub } from "./errores";
import { type OpcionesGithub, cabecerasGithub, parsearJson, peticionGithub } from "./peticion";
import type { RepoGithub } from "./url";

/**
 * Cliente mínimo de la API de GitHub para las comprobaciones C3–C8.
 * Nunca lanza: devuelve un `Resultado` con un `ErrorGithub` legible.
 */

const API = "https://api.github.com";
const RAW = "https://raw.githubusercontent.com";
const ACCEPT_API = "application/vnd.github+json";
/** Límite para respuestas JSON de la API (el árbol de un repo puede pasar de 200 KB). */
const MAX_BYTES_JSON = 2 * 1024 * 1024;

const esquemaRepo = z.object({
  full_name: z.string(),
  private: z.boolean(),
  default_branch: z.string(),
  html_url: z.string(),
});

const esquemaArbol = z.object({
  truncated: z.boolean(),
  tree: z.array(
    z.object({
      path: z.string(),
      type: z.string(),
      size: z.number().optional(),
    }),
  ),
});

export interface DatosRepo extends RepoGithub {
  nombreCompleto: string;
  privado: boolean;
  ramaPorDefecto: string;
  url: string;
}

export type TipoEntrada = "archivo" | "carpeta" | "otro";

export interface EntradaArbol {
  ruta: string;
  tipo: TipoEntrada;
  tamano?: number;
}

export interface ArbolRepo {
  entradas: EntradaArbol[];
  /** GitHub corta el árbol en repos enormes. */
  truncado: boolean;
}

export interface ArchivoGithub {
  ruta: string;
  texto: string;
  /** `true` si el archivo pasaba de 200 KB y se ha cortado. */
  truncado: boolean;
}

function respuestaInvalida(): { ok: false; error: ErrorGithub } {
  return fallo({ tipo: "respuesta_invalida", mensaje: "GitHub devolvió una respuesta inesperada." });
}

/**
 * Codifica una ruta tramo a tramo. Devuelve `null` si contiene `.` o `..`,
 * que permitirían salir del repositorio en raw.githubusercontent.com.
 */
function segmentos(ruta: string): string | null {
  const partes = ruta.split("/").filter((s) => s !== "");
  if (partes.length === 0 || partes.some((p) => p === "." || p === "..")) return null;
  return partes.map(encodeURIComponent).join("/");
}

/** GET /repos/{owner}/{repo} */
export async function obtenerRepo(
  repo: RepoGithub,
  opciones: OpcionesGithub = {},
): Promise<Resultado<DatosRepo, ErrorGithub>> {
  const url = `${API}/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}`;
  const r = await peticionGithub(url, cabecerasGithub(ACCEPT_API, opciones.token), "repositorio", MAX_BYTES_JSON, opciones);
  if (!r.ok) return r;
  const datos = esquemaRepo.safeParse(parsearJson(r.valor.texto));
  if (!datos.success) return respuestaInvalida();
  return exito({
    ...repo,
    nombreCompleto: datos.data.full_name,
    privado: datos.data.private,
    ramaPorDefecto: datos.data.default_branch,
    url: datos.data.html_url,
  });
}

function tipoEntrada(tipo: string): TipoEntrada {
  if (tipo === "blob") return "archivo";
  if (tipo === "tree") return "carpeta";
  return "otro";
}

/** GET /repos/{owner}/{repo}/git/trees/{rama}?recursive=1 */
export async function listarArbol(
  repo: RepoGithub,
  rama: string,
  opciones: OpcionesGithub = {},
): Promise<Resultado<ArbolRepo, ErrorGithub>> {
  const url =
    `${API}/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}` +
    `/git/trees/${encodeURIComponent(rama)}?recursive=1`;
  const r = await peticionGithub(url, cabecerasGithub(ACCEPT_API, opciones.token), "repositorio", MAX_BYTES_JSON, opciones);
  if (!r.ok) return r;
  if (r.valor.truncado) {
    return fallo({ tipo: "respuesta_invalida", mensaje: "El repositorio es demasiado grande para revisarlo." });
  }
  const datos = esquemaArbol.safeParse(parsearJson(r.valor.texto));
  if (!datos.success) return respuestaInvalida();
  return exito({
    truncado: datos.data.truncated,
    entradas: datos.data.tree.map((e) => ({ ruta: e.path, tipo: tipoEntrada(e.type), tamano: e.size })),
  });
}

/** Lee un archivo en bruto desde raw.githubusercontent.com (máx. 200 KB). */
export async function leerArchivo(
  repo: RepoGithub,
  rama: string,
  ruta: string,
  opciones: OpcionesGithub = {},
): Promise<Resultado<ArchivoGithub, ErrorGithub>> {
  const ramaCodificada = segmentos(rama);
  const rutaCodificada = segmentos(ruta);
  if (ramaCodificada === null || rutaCodificada === null) {
    return fallo({
      tipo: "ruta_invalida",
      mensaje: "La ruta del archivo no es válida (no puede contener «.» ni «..»).",
    });
  }
  const url =
    `${RAW}/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}` +
    `/${ramaCodificada}/${rutaCodificada}`;
  const r = await peticionGithub(url, cabecerasGithub("*/*", opciones.token), "archivo", MAX_BYTES, opciones);
  if (!r.ok) return r;
  return exito({ ruta, texto: r.valor.texto, truncado: r.valor.truncado });
}
