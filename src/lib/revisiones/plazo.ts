/**
 * Ejecutar C1–C8 con plazo global. Lo comparten «Nueva revisión» y
 * «Volver a ejecutar». Sin React ni Next.
 */
import type { EntradaRevision, InformeRevision } from "../checks/revision";
import type { ResultadoCheck } from "../types";

export const MENSAJE_TIEMPO =
  "La revisión está tardando demasiado (la app o GitHub responden muy despacio). Inténtalo de nuevo en unos minutos.";
export const MENSAJE_INESPERADO =
  "No se ha podido completar la revisión por un error inesperado. Inténtalo de nuevo.";

/**
 * Plazo de la revisión. Al vencer se aborta la señal que reciben las
 * comprobaciones: se cancelan las peticiones pendientes, lo que no dio tiempo
 * a comprobar queda en aviso «reintenta» y el informe se guarda igual.
 *
 * Cuentas frente a `maxDuration = 60` de la página: 40 s de plazo + hasta 8 s
 * de una consulta DNS de C1 que no se puede cancelar + hasta 8 s del guardado
 * en Supabase = 56 s.
 */
export const PLAZO_REVISION_MS = 40_000;

/**
 * Red de seguridad: si aun así la revisión no termina (no debería), se
 * responde sin guardar, antes de que la plataforma corte la función.
 */
export const TIEMPO_MAXIMO_REVISION_MS = 50_000;

/** Ejecuta C1–C8 respetando `plazo`: al abortarse debe terminar pronto. */
export type EjecutarRevision = (
  entrada: EntradaRevision,
  plazo: AbortSignal,
) => Promise<InformeRevision>;

export interface OpcionesPlazo {
  /** Para los tests. Por defecto `PLAZO_REVISION_MS`. */
  plazoMs?: number;
  /** Para los tests. Por defecto `TIEMPO_MAXIMO_REVISION_MS`. */
  tiempoMaximoMs?: number;
}

export type ResultadoRevisarConPlazo =
  | { ok: true; informe: InformeRevision }
  | { ok: false; mensaje: string };

/** Postgres no admite `\u0000` en `jsonb`: se quita de los textos externos. */
function limpiar(texto: string): string {
  return texto.replaceAll("\u0000", "");
}

export function limpiarResultado(resultado: ResultadoCheck[]): ResultadoCheck[] {
  return resultado.map((r) => ({
    ...r,
    titulo: limpiar(r.titulo),
    mensaje: limpiar(r.mensaje),
    evidencia: r.evidencia.map(limpiar),
  }));
}

class TiempoAgotado extends Error {}

/**
 * Ejecuta la revisión con un plazo (aborta la señal) y una red de seguridad
 * (deja de esperar). Limpia los temporizadores al terminar.
 */
async function ejecutarConPlazo(
  ejecutar: (plazo: AbortSignal) => Promise<InformeRevision>,
  plazoMs: number,
  tiempoMaximoMs: number,
): Promise<InformeRevision> {
  const controlador = new AbortController();
  const temporizadorPlazo = setTimeout(() => controlador.abort(), plazoMs);
  let temporizadorMaximo: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    temporizadorMaximo = setTimeout(() => {
      controlador.abort();
      rechazar(new TiempoAgotado());
    }, tiempoMaximoMs);
  });
  try {
    return await Promise.race([ejecutar(controlador.signal), limite]);
  } finally {
    clearTimeout(temporizadorPlazo);
    clearTimeout(temporizadorMaximo);
  }
}

/**
 * Ejecuta la revisión con plazo y devuelve el informe listo para guardar
 * (textos sin `\u0000`), o un mensaje para el usuario. Nunca lanza.
 */
export async function revisarConPlazo(
  entrada: EntradaRevision,
  ejecutar: EjecutarRevision,
  opciones: OpcionesPlazo = {},
): Promise<ResultadoRevisarConPlazo> {
  try {
    const informe = await ejecutarConPlazo(
      (plazo) => ejecutar(entrada, plazo),
      opciones.plazoMs ?? PLAZO_REVISION_MS,
      opciones.tiempoMaximoMs ?? TIEMPO_MAXIMO_REVISION_MS,
    );
    return { ok: true, informe: { ...informe, resultado: limpiarResultado(informe.resultado) } };
  } catch (error) {
    const mensaje = error instanceof TiempoAgotado ? MENSAJE_TIEMPO : MENSAJE_INESPERADO;
    return { ok: false, mensaje };
  }
}
