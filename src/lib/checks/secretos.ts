/**
 * Detección de secretos en texto para C6. Pura, sin red.
 *
 * Patrones (ver docs/ESPECIFICACION.md), con estas precisiones:
 * - Los prefijos (`sk-`, `ghp_`…) deben empezar palabra: no vale `task-…`.
 * - `sk-ant-` exige al menos 10 caracteres detrás y `ghp_`/`github_pat_` 20,
 *   para no marcar textos que solo mencionan el prefijo.
 * - Un JWT solo es fallo si su payload (base64url) tiene `"role":"service_role"`.
 *   La anon key de Supabase (`"role":"anon"`) es pública y no se marca.
 * - `SUPABASE_SERVICE_ROLE_KEY=` solo es fallo con un valor real: se ignoran
 *   vacíos y marcadores como `<tu-clave>`, `xxx`, `your-key`, `${VAR}`.
 *
 * La clave nunca se devuelve completa: solo su versión enmascarada (D-16).
 */

export interface Hallazgo {
  ruta: string;
  linea: number;
  tipo: string;
  /** Clave enmascarada, p. ej. `sk-ant-****…ab12`. */
  mascara: string;
}

interface Coincidencia {
  inicio: number;
  fin: number;
  tipo: string;
  mascara: string;
}

/** Enmascara un valor: prefijo conocido + `****…` + 4 últimos caracteres. */
export function enmascarar(valor: string, prefijo = ""): string {
  if (valor.length <= prefijo.length + 12) return `${prefijo}****`;
  return `${prefijo}****…${valor.slice(-4)}`;
}

/** Decodifica el payload de un JWT y dice si su rol es `service_role`. */
export function esJwtServiceRole(jwt: string): boolean {
  const payload = jwt.split(".")[1];
  if (!payload) return false;
  try {
    const datos: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof datos === "object" && datos !== null && "role" in datos && datos.role === "service_role";
  } catch {
    return false;
  }
}

const MARCADOR = /^(<.*>|\[.*\]|\{.*\}|x+|\*+|\.{3}|…|(your|tu|mi|my)[-_ ].*|changeme|placeholder|\$\{?[A-Za-z_]+\}?|process\.env.*|null|undefined)$/i;

interface Detector {
  tipo: string;
  /** Grupo 1: carácter previo (frontera); grupo 2: el valor. Con flag `g`. */
  regex: RegExp;
  prefijo: string;
  aceptar?: (valor: string) => boolean;
  mascara?: (valor: string) => string;
}

const F = "(^|[^A-Za-z0-9_-])";

const DETECTORES: Detector[] = [
  { tipo: "Clave de Anthropic", regex: new RegExp(`${F}(sk-ant-[A-Za-z0-9_-]{10,})`, "g"), prefijo: "sk-ant-" },
  { tipo: "Clave de OpenAI", regex: new RegExp(`${F}(sk-proj-[A-Za-z0-9_-]{20,})`, "g"), prefijo: "sk-proj-" },
  { tipo: "Clave de OpenAI", regex: new RegExp(`${F}(sk-[A-Za-z0-9_-]{20,})`, "g"), prefijo: "sk-" },
  { tipo: "Clave de Google", regex: new RegExp(`${F}(AIza[0-9A-Za-z_-]{35})`, "g"), prefijo: "AIza" },
  {
    tipo: "Token de GitHub",
    regex: new RegExp(`${F}(gh[pousr]_[A-Za-z0-9]{20,})`, "g"),
    prefijo: "",
    mascara: (v) => enmascarar(v, v.slice(0, 4)),
  },
  { tipo: "Token de GitHub", regex: new RegExp(`${F}(github_pat_[A-Za-z0-9_]{20,})`, "g"), prefijo: "github_pat_" },
  {
    tipo: "Clave privada",
    regex: /()(-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----)/g,
    prefijo: "",
    mascara: () => "-----BEGIN … PRIVATE KEY----- (contenido omitido)",
  },
  {
    tipo: "JWT de Supabase con rol service_role",
    regex: new RegExp(`${F}(eyJ[A-Za-z0-9_-]{5,}\\.eyJ[A-Za-z0-9_-]{5,}\\.[A-Za-z0-9_-]*)`, "g"),
    prefijo: "eyJ",
    aceptar: esJwtServiceRole,
  },
  {
    tipo: "SUPABASE_SERVICE_ROLE_KEY con valor",
    regex: /(SUPABASE_SERVICE_ROLE_KEY=["'`]?)([^\s"'`]+)/g,
    prefijo: "",
    aceptar: (v) => !MARCADOR.test(v),
    mascara: (v) => `SUPABASE_SERVICE_ROLE_KEY=${enmascarar(v)}`,
  },
];

function solapa(a: Coincidencia, lista: Coincidencia[]): boolean {
  return lista.some((b) => a.inicio < b.fin && b.inicio < a.fin);
}

/** Busca secretos en una línea. */
export function buscarEnLinea(linea: string): Coincidencia[] {
  const encontradas: Coincidencia[] = [];
  for (const d of DETECTORES) {
    for (const m of linea.matchAll(d.regex)) {
      const valor = m[2] ?? "";
      if (valor === "" || (d.aceptar && !d.aceptar(valor))) continue;
      const inicio = (m.index ?? 0) + (m[1] ?? "").length;
      const c: Coincidencia = {
        inicio,
        fin: inicio + valor.length,
        tipo: d.tipo,
        mascara: d.mascara ? d.mascara(valor) : enmascarar(valor, d.prefijo),
      };
      if (!solapa(c, encontradas)) encontradas.push(c);
    }
  }
  return encontradas.sort((a, b) => a.inicio - b.inicio);
}

/** Busca secretos en un archivo de texto; devuelve ruta, línea y clave enmascarada. */
export function buscarSecretos(ruta: string, texto: string): Hallazgo[] {
  const hallazgos: Hallazgo[] = [];
  texto.split(/\r?\n/).forEach((linea, i) => {
    for (const c of buscarEnLinea(linea)) {
      hallazgos.push({ ruta, linea: i + 1, tipo: c.tipo, mascara: c.mascara });
    }
  });
  return hallazgos;
}
