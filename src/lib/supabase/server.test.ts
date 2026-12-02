import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Reproduce el orden que exige Cache Components: el cliente de Supabase llama
 * a `Date.now()` (p. ej. en `getClaims()`), así que `connection()` tiene que
 * haberse resuelto antes de que el cliente exista.
 */
const orden: string[] = [];

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => {
    orden.push("cookies");
    return { getAll: () => [], set: () => undefined };
  }),
}));

vi.mock("next/server", () => ({
  connection: vi.fn(async () => {
    orden.push("connection");
  }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => {
    orden.push("cliente");
    return {
      auth: {
        getClaims: async () => {
          orden.push(`Date.now:${Date.now() > 0}`);
          return { data: null, error: null };
        },
      },
    };
  }),
}));

describe("crearClienteServidor", () => {
  beforeEach(() => {
    orden.length = 0;
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ejemplo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "clave-falsa");
  });

  it("espera a connection() antes de crear el cliente y de cualquier Date.now()", async () => {
    const { crearClienteServidor } = await import("./server");
    const supabase = await crearClienteServidor();
    await supabase.auth.getClaims();

    expect(orden).toEqual(["cookies", "connection", "cliente", "Date.now:true"]);
  });
});
