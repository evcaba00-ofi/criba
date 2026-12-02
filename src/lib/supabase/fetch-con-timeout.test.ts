import { describe, expect, it, vi } from "vitest";
import { crearFetchConTimeout } from "./fetch-con-timeout";

describe("crearFetchConTimeout", () => {
  it("añade una señal de cancelación y devuelve la respuesta", async () => {
    const base = vi.fn<typeof fetch>(async () => new Response("ok", { status: 200 }));
    const f = crearFetchConTimeout(base, 1000);
    const res = await f("https://ejemplo.supabase.co/auth/v1/token");
    expect(res.status).toBe(200);
    const init = base.mock.calls[0]?.[1];
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("cancela la petición si tarda más del límite", async () => {
    const base: typeof fetch = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    const f = crearFetchConTimeout(base, 20);
    await expect(f("https://ejemplo.supabase.co")).rejects.toBeDefined();
  });

  it("respeta la señal que ya traía la llamada", async () => {
    const base: typeof fetch = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("cancelada")));
      });
    const f = crearFetchConTimeout(base, 10_000);
    const controlador = new AbortController();
    const promesa = f("https://ejemplo.supabase.co", { signal: controlador.signal });
    controlador.abort();
    await expect(promesa).rejects.toThrow("cancelada");
  });
});
