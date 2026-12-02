/**
 * Lectura de filas de `revisiones` que llegan de Supabase. Pura: sin React ni Next.
 *
 * No se confía en la forma de los datos: `resultado` es jsonb y podría estar
 * dañado o venir de una versión anterior. Se valida con zod y lo que no encaja
 * se descarta o se señala, en lugar de romper la página.
 */
import { z } from "zod";
import {
  CHECK_IDS,
  type CheckId,
  ESTADOS_CHECK,
  type ResultadoCheck,
  type Revision,
  SEMAFOROS,
} from "../types";

/** Lo que necesita el listado de cada revisión. */
export type ResumenRevision = Pick<Revision, "id" | "candidato" | "created_at" | "puntuacion" | "semaforo">;

/** Revisión para el informe, con el resultado ya validado. */
export interface RevisionLeida extends Omit<Revision, "resultado" | "user_id"> {
  lectura: LecturaResultado;
}

export interface LecturaResultado {
  /** Comprobaciones válidas, en orden C1..C8, sin repetidas. */
  checks: ResultadoCheck[];
  /** `resultado` no era un array: no se ha podido leer nada. */
  corrupto: boolean;
  /** Elementos del array que no tenían la forma esperada. */
  descartados: number;
  /** Comprobaciones C1..C8 que no aparecen entre las válidas. */
  faltan: CheckId[];
}

/** PostgREST devuelve `numeric` como número, pero se acepta también texto numérico. */
const esquemaPuntuacion = z
  .union([z.number(), z.string().trim().regex(/^\d+(\.\d+)?$/).transform(Number)])
  .pipe(z.number().min(0).max(10));

const esquemaResumen = z.object({
  id: z.string(),
  candidato: z.string(),
  created_at: z.string(),
  puntuacion: esquemaPuntuacion,
  semaforo: z.enum(SEMAFOROS),
});

const esquemaCheck = z.object({
  id: z.enum(CHECK_IDS),
  titulo: z.string().optional(),
  estado: z.enum(ESTADOS_CHECK),
  mensaje: z.string(),
  evidencia: z.array(z.string()).optional(),
});

const esquemaRevision = esquemaResumen.extend({
  url_app: z.string(),
  url_repo: z.string(),
  notas: z.string().nullable(),
  resultado: z.unknown(),
});

/** Valida el jsonb `resultado`. Nunca lanza. */
export function leerResultado(resultado: unknown): LecturaResultado {
  if (!Array.isArray(resultado)) {
    return { checks: [], corrupto: true, descartados: 0, faltan: [...CHECK_IDS] };
  }
  const porId = new Map<CheckId, ResultadoCheck>();
  let descartados = 0;
  for (const elemento of resultado) {
    const r = esquemaCheck.safeParse(elemento);
    if (!r.success) {
      descartados++;
      continue;
    }
    if (porId.has(r.data.id)) continue;
    porId.set(r.data.id, {
      id: r.data.id,
      titulo: r.data.titulo?.trim() || `Comprobación ${r.data.id}`,
      estado: r.data.estado,
      mensaje: r.data.mensaje,
      evidencia: r.data.evidencia ?? [],
    });
  }
  const checks = CHECK_IDS.flatMap((id) => {
    const check = porId.get(id);
    return check ? [check] : [];
  });
  const faltan = CHECK_IDS.filter((id) => !porId.has(id));
  return { checks, corrupto: false, descartados, faltan };
}

/** Filas del listado: las que no tienen la forma esperada se cuentan aparte. */
export function leerListado(filas: unknown): { revisiones: ResumenRevision[]; descartadas: number } {
  if (!Array.isArray(filas)) return { revisiones: [], descartadas: 0 };
  const revisiones: ResumenRevision[] = [];
  let descartadas = 0;
  for (const fila of filas) {
    const r = esquemaResumen.safeParse(fila);
    if (r.success) revisiones.push(r.data);
    else descartadas++;
  }
  return { revisiones, descartadas };
}

/** Fila del informe. `null` si no tiene la forma esperada. */
export function leerRevision(fila: unknown): RevisionLeida | null {
  const r = esquemaRevision.safeParse(fila);
  if (!r.success) return null;
  const { resultado, ...resto } = r.data;
  return { ...resto, lectura: leerResultado(resultado) };
}
