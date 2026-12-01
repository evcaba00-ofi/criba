import "server-only";

/**
 * Variables de entorno solo de servidor. `server-only` hace fallar el build
 * si este módulo se importa desde un Client Component (D-05).
 */

/** Token opcional de GitHub para subir el límite de 60 peticiones/hora. */
export function getGithubToken(): string | undefined {
  const token = process.env.GITHUB_TOKEN?.trim();
  return token ? token : undefined;
}
