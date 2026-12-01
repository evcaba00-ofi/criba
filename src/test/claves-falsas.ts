/**
 * Claves FALSAS para los tests de C6 (D-01). Se construyen concatenando
 * trozos en tiempo de ejecución para que el código fuente no contenga ningún
 * literal con formato de clave real que un escáner de secretos pudiera marcar.
 * Ninguna de estas cadenas es una credencial válida.
 */

const relleno = (n: number, c = "x") => c.repeat(n);

export const CLAVE_ANTHROPIC = ["sk", "ant", "api03", relleno(30, "A") + "fin1"].join("-");
export const CLAVE_OPENAI_PROJ = ["sk", "proj", relleno(30, "B") + "fin2"].join("-");
export const CLAVE_OPENAI = ["sk", relleno(30, "C") + "fin3"].join("-");
export const CLAVE_GOOGLE = "AI" + "za" + relleno(31, "D") + "fin4";
export const TOKEN_GITHUB = "gh" + "p_" + relleno(32, "E") + "fin5";
export const TOKEN_GITHUB_PAT = "github" + "_pat_" + relleno(30, "F") + "fin6";
export const CABECERA_CLAVE_PRIVADA = ["-----BEGIN", "RSA", "PRIVATE", "KEY-----"].join(" ");
export const VALOR_SERVICE_ROLE = relleno(36, "H") + "fin8";

function base64url(texto: string): string {
  return Buffer.from(texto, "utf8").toString("base64url");
}

/** JWT falso con el rol indicado (firma de relleno, no verificable). */
export function jwtFalso(role: string): string {
  const cabecera = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({ iss: "supabase", ref: "demo", role }));
  return [cabecera, payload, relleno(40, "G") + "fin7"].join(".");
}
