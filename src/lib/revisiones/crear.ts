/**
 * Flujo de «Nueva revisión»: validar → ejecutar C1–C8 → guardar.
 * Sin React ni Next: la Server Action solo conecta las dependencias reales,
 * y los tests las simulan (D-13).
 */
import type { InformeRevision } from "../checks/revision";
import type { ResultadoCheck } from "../types";
import { type EjecutarRevision, type OpcionesPlazo, revisarConPlazo } from "./plazo";
import {
  type DatosNuevaRevision,
  type ErroresCampoRevision,
  type ValoresFormularioRevision,
  validarNuevaRevision,
  valoresFormulario,
} from "./validacion";

export {
  MENSAJE_INESPERADO,
  MENSAJE_TIEMPO,
  PLAZO_REVISION_MS,
  TIEMPO_MAXIMO_REVISION_MS,
  limpiarResultado,
} from "./plazo";

export const MENSAJE_GUARDAR =
  "La revisión se ha hecho, pero no se ha podido guardar en la base de datos. Vuelve a pulsar «Revisar» en unos minutos; si sigue fallando, avisa a quien administra la aplicación.";
export const MENSAJE_CONFIGURACION =
  "La aplicación no está bien configurada: faltan los datos de conexión con Supabase. Avisa a quien la administra.";
export const MENSAJE_SESION =
  "Tu sesión ha caducado. Vuelve a entrar e inténtalo de nuevo.";

/** Fila que se inserta. `user_id` lo pone la base de datos con `auth.uid()`. */
export interface NuevaFilaRevision extends DatosNuevaRevision {
  resultado: ResultadoCheck[];
  puntuacion: number;
  semaforo: InformeRevision["semaforo"];
}

export type ResultadoGuardar = { ok: true; id: string } | { ok: false; mensaje: string };

export interface DependenciasCrear extends OpcionesPlazo {
  /** Ejecuta C1–C8 respetando `plazo`: al abortarse debe terminar pronto. */
  ejecutar: EjecutarRevision;
  guardar: (fila: NuevaFilaRevision) => Promise<ResultadoGuardar>;
}

/** Estado que recibe el formulario tras un envío fallido. */
export interface EstadoNuevaRevision {
  errores?: ErroresCampoRevision;
  mensaje?: string;
  valores?: ValoresFormularioRevision;
}

export type ResultadoCrear = { ok: true; id: string } | { ok: false; estado: EstadoNuevaRevision };

export async function crearRevisionConDependencias(
  entrada: Record<keyof ValoresFormularioRevision, unknown>,
  deps: DependenciasCrear,
): Promise<ResultadoCrear> {
  const valores = valoresFormulario(entrada);
  const validacion = validarNuevaRevision(entrada);
  if (!validacion.ok) return { ok: false, estado: { errores: validacion.errores, valores } };
  const datos = validacion.datos;

  const revision = await revisarConPlazo(
    { urlApp: datos.url_app, urlRepo: datos.url_repo },
    deps.ejecutar,
    deps,
  );
  if (!revision.ok) return { ok: false, estado: { mensaje: revision.mensaje, valores } };
  const { informe } = revision;

  let guardado: ResultadoGuardar;
  try {
    guardado = await deps.guardar({
      ...datos,
      resultado: informe.resultado,
      puntuacion: informe.puntuacion,
      semaforo: informe.semaforo,
    });
  } catch {
    guardado = { ok: false, mensaje: MENSAJE_GUARDAR };
  }
  if (!guardado.ok) return { ok: false, estado: { mensaje: guardado.mensaje, valores } };
  return { ok: true, id: guardado.id };
}

/** Forma mínima de un error de Supabase (PostgREST) que necesitamos. */
export interface ErrorBdMinimo {
  code?: string;
  status?: number;
}

/**
 * Traduce el error de Supabase al guardar a un mensaje claro (D-06).
 * Sin sesión válida, RLS rechaza la fila (42501) o PostgREST el JWT (PGRST30x, 401).
 */
export function mensajeErrorGuardar(error: ErrorBdMinimo): string {
  return esErrorDeSesion(error) ? MENSAJE_SESION : MENSAJE_GUARDAR;
}

/** ¿El error de Supabase se debe a una sesión caducada o no válida? */
export function esErrorDeSesion(error: ErrorBdMinimo): boolean {
  const { code, status } = error;
  return code === "42501" || code?.startsWith("PGRST30") === true || status === 401;
}
