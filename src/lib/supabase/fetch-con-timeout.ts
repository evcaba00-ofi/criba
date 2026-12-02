/**
 * `fetch` para el cliente de Supabase con un tiempo máximo de espera (D-07).
 * Si la llamada ya trae su propia señal, se respetan las dos.
 */

export const TIMEOUT_SUPABASE_MS = 8000;

export function crearFetchConTimeout(
  fetchBase: typeof fetch = fetch,
  timeoutMs: number = TIMEOUT_SUPABASE_MS,
): typeof fetch {
  return (input, init) => {
    const limite = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, limite]) : limite;
    return fetchBase(input, { ...init, signal });
  };
}
