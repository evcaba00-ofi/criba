import type { CheckId, ResultadoCheck, Semaforo } from "../types";
import { comprobarAppPublica } from "./c1-app-publica";
import { comprobarUrlProduccion } from "./c2-url-produccion";
import { comprobarRepositorio, esErrorTransitorio } from "./c3-repositorio";
import { comprobarAgentes } from "./c4-agentes";
import { comprobarDirectrices } from "./c5-directrices";
import { comprobarSecretos } from "./c6-secretos";
import { comprobarStack } from "./c7-stack";
import { comprobarReadme } from "./c8-readme";
import {
  IDS_DEPENDIENTES,
  porErrorInterno,
  porErrorTransitorio,
  porLimiteDeGithub,
  porRepoDemasiadoGrande,
  porRepoNoAccesible,
} from "./especiales";
import { calcularPuntuacion, calcularSemaforo } from "./puntuacion";
import { type DatosRepositorio, type DependenciasRevision, recogerApp, recogerRepositorio } from "./recoger";

/**
 * Orquesta la revisión completa: recoge datos (red) y aplica C1–C8 (puras).
 * Nunca lanza: cualquier error inesperado se convierte en un resultado de
 * aviso con un mensaje claro (D-06).
 */

export interface EntradaRevision {
  urlApp: string;
  urlRepo: string;
}

export interface InformeRevision {
  /** C1..C8, en orden. */
  resultado: ResultadoCheck[];
  puntuacion: number;
  semaforo: Semaforo;
}

function seguro(id: CheckId, fn: () => ResultadoCheck): ResultadoCheck {
  try {
    return fn();
  } catch {
    return porErrorInterno([id])[0] as ResultadoCheck;
  }
}

/** C3–C8 a partir de los datos del repositorio. Pura. */
export function resultadosRepositorio(datos: DatosRepositorio): ResultadoCheck[] {
  const c3 = seguro("C3", () => comprobarRepositorio(datos.c3));

  if (datos.tipo === "sin_repo") {
    if (!datos.c3.ok && datos.c3.error.tipo === "limite") return [c3, ...porLimiteDeGithub(IDS_DEPENDIENTES, datos.c3.error)];
    if (!datos.c3.ok && esErrorTransitorio(datos.c3.error)) return [c3, ...porErrorTransitorio(IDS_DEPENDIENTES, datos.c3.error)];
    return [c3, ...porRepoNoAccesible(IDS_DEPENDIENTES)];
  }
  if (datos.tipo === "sin_arbol") {
    if (datos.error.tipo === "limite") return [c3, ...porLimiteDeGithub(IDS_DEPENDIENTES, datos.error)];
    if (datos.error.tipo === "demasiado_grande") return [c3, ...porRepoDemasiadoGrande(IDS_DEPENDIENTES)];
    return [c3, ...porErrorTransitorio(IDS_DEPENDIENTES, datos.error)];
  }
  return [
    c3,
    seguro("C4", () => comprobarAgentes(datos.rutas)),
    seguro("C5", () => comprobarDirectrices(datos.rutas, datos.agentes)),
    seguro("C6", () =>
      comprobarSecretos({
        rutas: datos.rutas,
        escaneados: datos.escaneados,
        totalCandidatos: datos.totalCandidatos,
        arbolTruncado: datos.arbolTruncado,
      }),
    ),
    seguro("C7", () => comprobarStack(datos.packageJson)),
    seguro("C8", () => comprobarReadme(datos.readme)),
  ];
}

const IDS_REPO: CheckId[] = ["C3", ...IDS_DEPENDIENTES];

export async function ejecutarRevision(
  entrada: EntradaRevision,
  deps: DependenciasRevision = {},
): Promise<InformeRevision> {
  const [c1, repo] = await Promise.all([
    recogerApp(entrada.urlApp, deps)
      .then((datos) => seguro("C1", () => comprobarAppPublica(datos)))
      .catch(() => porErrorInterno(["C1"])[0] as ResultadoCheck),
    recogerRepositorio(entrada.urlRepo, deps)
      .then(resultadosRepositorio)
      .catch(() => porErrorInterno(IDS_REPO)),
  ]);
  const c2 = seguro("C2", () => comprobarUrlProduccion(entrada.urlApp));
  const resultado = [c1, c2, ...repo];
  return { resultado, puntuacion: calcularPuntuacion(resultado), semaforo: calcularSemaforo(resultado) };
}
