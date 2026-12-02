/**
 * Flujo de «Nueva revisión»: validar → ejecutar C1–C8 → guardar.
 * Sin React ni Next: la Server Action solo conecta las dependencias reales,
 * y los tests las simulan (D-13).
 */
import type { EntradaRevision, InformeRevision } from "../checks/revision";
import type { ResultadoCheck } from "../types";
import {
  type DatosNuevaRevision,
  type ErroresCampoRevision,
  type ValoresFormularioRevision,
  validarNuevaRevision,
  valoresFormulario,
} from "./validacion";

export const MENSAJE_GUARDAR =
  "La revisión se ha hecho, pero no se ha podido guardar en la base de datos. Vuelve a pulsar «Revisar» en unos minutos; si sigue fallando, avisa a quien administra la aplicación.";
export const MENSAJE_CONFIGURACION =
  "La aplicación no está bien configurada: faltan los datos de conexión con Supabase. Avisa a quien la administra.";
export const MENSAJE_SESION =
  "Tu sesión ha caducado. Vuelve a entrar y pulsa «Revisar» de nuevo.";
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

/** Fila que se inserta. `user_id` lo pone la base de datos con `auth.uid()`. */
export interface NuevaFilaRevision extends DatosNuevaRevision {
  resultado: ResultadoCheck[];
  puntuacion: number;
  semaforo: InformeRevision["semaforo"];
}

export type ResultadoGuardar = { ok: true; id: string } | { ok: false; mensaje: string };

export interface DependenciasCrear {
  /** Ejecuta C1–C8 respetando `plazo`: al abortarse debe terminar pronto. */
  ejecutar: (entrada: EntradaRevision, plazo: AbortSignal) => Promise<InformeRevision>;
  guardar: (fila: NuevaFilaRevision) => Promise<ResultadoGuardar>;
  /** Para los tests. Por defecto `PLAZO_REVISION_MS`. */
  plazoMs?: number;
  /** Para los tests. Por defecto `TIEMPO_MAXIMO_REVISION_MS`. */
  tiempoMaximoMs?: number;
}

/** Estado que recibe el formulario tras un envío fallido. */
export interface EstadoNuevaRevision {
  errores?: ErroresCampoRevision;
  mensaje?: string;
  valores?: ValoresFormularioRevision;
}

export type ResultadoCrear = { ok: true; id: string } | { ok: false; estado: EstadoNuevaRevision };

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

export async function crearRevisionConDependencias(
  entrada: Record<keyof ValoresFormularioRevision, unknown>,
  deps: DependenciasCrear,
): Promise<ResultadoCrear> {
  const valores = valoresFormulario(entrada);
  const validacion = validarNuevaRevision(entrada);
  if (!validacion.ok) return { ok: false, estado: { errores: validacion.errores, valores } };
  const datos = validacion.datos;

  let informe: InformeRevision;
  try {
    informe = await ejecutarConPlazo(
      (plazo) => deps.ejecutar({ urlApp: datos.url_app, urlRepo: datos.url_repo }, plazo),
      deps.plazoMs ?? PLAZO_REVISION_MS,
      deps.tiempoMaximoMs ?? TIEMPO_MAXIMO_REVISION_MS,
    );
  } catch (error) {
    const mensaje = error instanceof TiempoAgotado ? MENSAJE_TIEMPO : MENSAJE_INESPERADO;
    return { ok: false, estado: { mensaje, valores } };
  }

  let guardado: ResultadoGuardar;
  try {
    guardado = await deps.guardar({
      ...datos,
      resultado: limpiarResultado(informe.resultado),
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
  const { code, status } = error;
  if (code === "42501" || code?.startsWith("PGRST30") || status === 401) return MENSAJE_SESION;
  return MENSAJE_GUARDAR;
}
