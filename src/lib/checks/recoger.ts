import {
  ERROR_PLAZO_GITHUB,
  type DatosRepo,
  type ErrorGithub,
  type OpcionesGithub,
  leerArchivo,
  listarArbol,
  obtenerRepo,
  parsearUrlGithub,
} from "../github";
import { type FetchLike, type ResolverDns, fetchSeguro } from "../net";
import type { DatosApp } from "./c1-app-publica";
import type { DatosC3 } from "./c3-repositorio";
import { MAX_ARCHIVOS_ESCANEO } from "./c6-secretos";
import type { ArchivoRepo, Lectura } from "./comun";
import { candidatosEscaneo, encontrarPackageJson, encontrarReadme, esMdDeAgente } from "./seleccion";

/**
 * Recogida de datos (la única parte con red). Usa `fetchSeguro` para la app y
 * el cliente de GitHub para el repo. Todas las dependencias son inyectables.
 *
 * Peticiones a GitHub: 1 `obtenerRepo` + 1 `listarArbol` (API) y, desde
 * raw.githubusercontent.com (no gasta cuota de la API): README, package.json,
 * hasta 20 `.md` de agentes y archivos de texto para C6, con un máximo de
 * 150 archivos leídos en total (D-07).
 */

export interface DependenciasRevision {
  fetch?: FetchLike;
  resolver?: ResolverDns;
  /** GITHUB_TOKEN opcional (el llamador en servidor lo lee de `env.server.ts`). */
  token?: string;
  ahora?: () => number;
  timeoutMs?: number;
  /** Lecturas de archivos en paralelo. Por defecto 8. */
  concurrencia?: number;
  /**
   * Plazo global de la revisión. Al vencer se cancelan las peticiones
   * pendientes; lo que no se pudo comprobar queda en aviso (transitorio).
   */
  signal?: AbortSignal;
}

const MAX_AGENTES_LEIDOS = 20;

export type DatosRepositorio =
  /** No se pudo obtener el repo, o es privado: solo se sabe C3. */
  | { tipo: "sin_repo"; c3: DatosC3 }
  /** El repo existe pero no se pudo listar su contenido. */
  | { tipo: "sin_arbol"; c3: DatosC3; error: ErrorGithub }
  | {
      tipo: "completo";
      c3: DatosC3;
      rutas: string[];
      arbolTruncado: boolean;
      agentes: ArchivoRepo[];
      readme: ArchivoRepo | null;
      packageJson: ArchivoRepo | null;
      escaneados: ArchivoRepo[];
      totalCandidatos: number;
    };

export async function recogerApp(urlApp: string, deps: DependenciasRevision): Promise<DatosApp> {
  const r = await fetchSeguro(urlApp, {
    fetch: deps.fetch,
    resolver: deps.resolver,
    timeoutMs: deps.timeoutMs,
    leerCuerpo: false,
    signal: deps.signal,
  });
  if (!r.ok) return { tipo: "error", urlInicial: urlApp, error: r.error };
  return { tipo: "respuesta", urlInicial: urlApp, status: r.valor.status, urlFinal: r.valor.urlFinal, saltos: r.valor.saltos };
}

/** Ejecuta `tarea` sobre cada elemento con como mucho `limite` a la vez. */
export async function enParalelo<T, R>(elementos: T[], limite: number, tarea: (e: T) => Promise<R>): Promise<R[]> {
  const salida: R[] = new Array<R>(elementos.length);
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < elementos.length) {
      const i = siguiente++;
      salida[i] = await tarea(elementos[i] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limite, elementos.length)) }, trabajador));
  return salida;
}

/** GitHub responde 409 (o 404) al pedir el árbol de un repositorio vacío. */
function esRepoVacio(error: ErrorGithub): boolean {
  return error.tipo === "no_encontrado" || (error.tipo === "http" && error.status === 409);
}

async function leerVarios(
  repo: DatosRepo,
  rutas: string[],
  opciones: OpcionesGithub,
  concurrencia: number,
): Promise<Map<string, Lectura>> {
  const lecturas = await enParalelo(rutas, concurrencia, async (ruta): Promise<[string, Lectura]> => {
    const r = await leerArchivo(repo, repo.ramaPorDefecto, ruta, opciones);
    return [ruta, r.ok
        ? { ok: true, texto: r.valor.texto, truncado: r.valor.truncado }
        : { ok: false, mensaje: r.error.mensaje, tipo: r.error.tipo, minutosReintento: r.error.minutosReintento }];
  });
  return new Map(lecturas);
}

export async function recogerRepositorio(urlRepo: string, deps: DependenciasRevision): Promise<DatosRepositorio> {
  const parseada = parsearUrlGithub(urlRepo);
  if (!parseada.ok) return { tipo: "sin_repo", c3: { ok: false, error: parseada.error } };

  const opciones: OpcionesGithub = {
    token: deps.token,
    fetch: deps.fetch,
    ahora: deps.ahora,
    timeoutMs: deps.timeoutMs,
    signal: deps.signal,
  };
  const repo = await obtenerRepo(parseada.valor, opciones);
  if (!repo.ok) return { tipo: "sin_repo", c3: { ok: false, error: repo.error, ...parseada.valor } };
  const c3: DatosC3 = { ok: true, repo: repo.valor };
  if (repo.valor.privado) return { tipo: "sin_repo", c3 };

  const arbol = await listarArbol(parseada.valor, repo.valor.ramaPorDefecto, opciones);
  if (!arbol.ok && !esRepoVacio(arbol.error)) return { tipo: "sin_arbol", c3, error: arbol.error };
  const entradas = arbol.ok ? arbol.valor.entradas : [];
  const rutas = entradas.filter((e) => e.tipo === "archivo").map((e) => e.ruta);

  const rutaReadme = encontrarReadme(rutas);
  const rutaPackage = encontrarPackageJson(rutas);
  const rutasAgentes = rutas.filter(esMdDeAgente).slice(0, MAX_AGENTES_LEIDOS);
  const candidatos = candidatosEscaneo(entradas);
  const esCandidato = new Set(candidatos);

  // Máximo 150 archivos leídos en total (D-07): primero los que necesitan
  // C5, C7 y C8; el resto del cupo, para C6 por orden de prioridad.
  const obligatorios = [rutaReadme, rutaPackage, ...rutasAgentes].filter((r): r is string => r !== null);
  const aLeer = [...new Set([...obligatorios, ...candidatos])].slice(0, MAX_ARCHIVOS_ESCANEO);
  const aEscanear = aLeer.filter((r) => esCandidato.has(r));
  const lecturas = await leerVarios(repo.valor, aLeer, opciones, deps.concurrencia ?? 8);
  // Si venció el plazo, faltan lecturas: C4–C8 no serían fiables y quedan en
  // aviso «reintenta» (mismo trato que un timeout de GitHub). C3 sí se sabe.
  if (deps.signal?.aborted) return { tipo: "sin_arbol", c3, error: ERROR_PLAZO_GITHUB };
  const archivo = (ruta: string): ArchivoRepo => ({
    ruta,
    lectura: lecturas.get(ruta) ?? { ok: false, mensaje: "No se pudo leer el archivo." },
  });

  return {
    tipo: "completo",
    c3,
    rutas,
    arbolTruncado: arbol.ok ? arbol.valor.truncado : false,
    agentes: rutasAgentes.map(archivo),
    readme: rutaReadme ? archivo(rutaReadme) : null,
    packageJson: rutaPackage ? archivo(rutaPackage) : null,
    escaneados: aEscanear.map(archivo),
    totalCandidatos: candidatos.length,
  };
}
