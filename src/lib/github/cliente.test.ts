import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "../net/fetch-seguro";
import { listarArbol, obtenerRepo } from "./cliente";

const repo = { owner: "acme", repo: "criba" };
const AHORA_MS = 1_700_000_000_000;
const ahora = () => AHORA_MS;

function json(datos: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(datos), { status, headers });
}

const datosRepo = {
  full_name: "acme/criba",
  private: false,
  default_branch: "main",
  html_url: "https://github.com/acme/criba",
};

describe("obtenerRepo", () => {
  it("devuelve los datos del repositorio", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => json(datosRepo));
    const r = await obtenerRepo(repo, { fetch: fetchMock });
    expect(r).toEqual({
      ok: true,
      valor: { ...repo, nombreCompleto: "acme/criba", privado: false, ramaPorDefecto: "main", url: datosRepo.html_url },
    });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.github.com/repos/acme/criba");
  });

  it("envía Authorization: Bearer solo si hay token", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => json(datosRepo));
    await obtenerRepo(repo, { fetch: fetchMock, token: "token-de-prueba" });
    await obtenerRepo(repo, { fetch: fetchMock });
    const conToken = new Headers(fetchMock.mock.calls[0][1].headers);
    const sinToken = new Headers(fetchMock.mock.calls[1][1].headers);
    expect(conToken.get("authorization")).toBe("Bearer token-de-prueba");
    expect(sinToken.get("authorization")).toBeNull();
    expect(sinToken.get("user-agent")).toBe("criba-revisor");
    expect(sinToken.get("accept")).toBe("application/vnd.github+json");
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it("404 → repositorio no encontrado o privado", async () => {
    const r = await obtenerRepo(repo, { fetch: async () => json({ message: "Not Found" }, 404) });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.tipo).toBe("no_encontrado");
    expect(r.error.status).toBe(404);
    expect(r.error.mensaje).toContain("Repositorio no encontrado o privado");
  });

  it("403 con x-ratelimit-remaining 0 → límite con minutos hasta el reset", async () => {
    const reset = String(AHORA_MS / 1000 + 12 * 60 + 5); // 12 min y 5 s → 13 minutos
    const respuesta = json({ message: "API rate limit exceeded" }, 403, {
      "x-ratelimit-remaining": "0",
      "x-ratelimit-reset": reset,
    });
    const r = await obtenerRepo(repo, { fetch: async () => respuesta, ahora });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.tipo).toBe("limite");
    expect(r.error.minutosReintento).toBe(13);
    expect(r.error.mensaje).toContain("Límite de GitHub alcanzado, reintenta en 13 minutos");
    expect(r.error.mensaje).toContain("GITHUB_TOKEN");
    expect(r.error.mensaje).not.toContain("privado");
  });

  it("429 con retry-after → límite con minutos redondeados hacia arriba", async () => {
    const r = await obtenerRepo(repo, { fetch: async () => json({}, 429, { "retry-after": "30" }), ahora });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.tipo).toBe("limite");
    expect(r.error.minutosReintento).toBe(1);
    expect(r.error.mensaje).toContain("reintenta en 1 minuto.");
  });

  it("403 sin cabeceras ni mensaje de límite → acceso denegado, no límite", async () => {
    const r = await obtenerRepo(repo, { fetch: async () => json({ message: "Resource not accessible" }, 403) });
    expect(!r.ok && r.error.tipo).toBe("prohibido");
  });

  it("403 sin cabeceras por límite secundario (mensaje en el cuerpo) → límite de 1 minuto", async () => {
    const cuerpo = { message: "You have exceeded a secondary rate limit. Please wait a few minutes." };
    const r = await obtenerRepo(repo, { fetch: async () => json(cuerpo, 403), ahora });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.tipo).toBe("limite");
    expect(r.error.minutosReintento).toBe(1);
    expect(r.error.mensaje).toContain("Límite de GitHub alcanzado, reintenta en 1 minuto.");
  });

  it("429 sin cabeceras → límite con 1 minuto como mínimo", async () => {
    const r = await obtenerRepo(repo, { fetch: async () => json({}, 429), ahora });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.tipo).toBe("limite");
    expect(r.error.mensaje).toContain("reintenta en 1 minuto.");
  });

  it("429 con retry-after en formato fecha HTTP → minutos hasta esa fecha", async () => {
    const fecha = new Date(AHORA_MS + 5 * 60 * 1000).toUTCString();
    const r = await obtenerRepo(repo, { fetch: async () => json({}, 429, { "retry-after": fecha }), ahora });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.minutosReintento).toBe(5);
    expect(r.error.mensaje).toContain("reintenta en 5 minutos.");
  });

  it("401 → token no válido", async () => {
    const r = await obtenerRepo(repo, { fetch: async () => json({}, 401), token: "malo" });
    expect(!r.ok && r.error.tipo).toBe("token_invalido");
  });

  it("500 → error HTTP con el código", async () => {
    const r = await obtenerRepo(repo, { fetch: async () => json({}, 500) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.mensaje).toContain("500");
  });

  it("respuesta con forma inesperada → error legible", async () => {
    const r = await obtenerRepo(repo, { fetch: async () => new Response("<html>") });
    expect(!r.ok && r.error.tipo).toBe("respuesta_invalida");
  });

  it("timeout → error legible", async () => {
    const fetchMock: FetchLike = async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    };
    const r = await obtenerRepo(repo, { fetch: fetchMock });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("timeout");
      expect(r.error.mensaje).toContain("8 segundos");
    }
  });

  it("error de red → error legible", async () => {
    const r = await obtenerRepo(repo, {
      fetch: async () => {
        throw new TypeError("fetch failed");
      },
    });
    expect(!r.ok && r.error.tipo).toBe("red");
  });
});

describe("listarArbol", () => {
  it("pide el árbol recursivo de la rama y mapea las entradas", async () => {
    const fetchMock = vi.fn<FetchLike>(async () =>
      json({
        truncated: false,
        tree: [
          { path: "README.md", type: "blob", size: 120 },
          { path: ".claude", type: "tree" },
          { path: "sub", type: "commit" },
        ],
      }),
    );
    const r = await listarArbol(repo, "main", { fetch: fetchMock });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.github.com/repos/acme/criba/git/trees/main?recursive=1");
    expect(r).toEqual({
      ok: true,
      valor: {
        truncado: false,
        entradas: [
          { ruta: "README.md", tipo: "archivo", tamano: 120 },
          { ruta: ".claude", tipo: "carpeta", tamano: undefined },
          { ruta: "sub", tipo: "otro", tamano: undefined },
        ],
      },
    });
  });

  it("distingue el límite de GitHub también al listar", async () => {
    const r = await listarArbol(repo, "main", {
      fetch: async () => json({}, 403, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "0" }),
      ahora,
    });
    expect(!r.ok && r.error.tipo).toBe("limite");
  });
});

describe("plazo global de la revisión", () => {
  function colgada(_url: string, init: RequestInit): Promise<Response> {
    return new Promise((_resolver, rechazar) => {
      init.signal?.addEventListener("abort", () => rechazar(init.signal?.reason));
    });
  }

  it("al vencer cancela la petición en curso y lo dice claramente (no «8 segundos»)", async () => {
    const controlador = new AbortController();
    setTimeout(() => controlador.abort(), 10);
    const fetchMock = vi.fn<FetchLike>(colgada);
    const r = await obtenerRepo(repo, { fetch: fetchMock, signal: controlador.signal });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("timeout");
      expect(r.error.mensaje).toContain("GitHub está tardando demasiado");
    }
    expect(fetchMock.mock.calls[0]?.[1].signal?.aborted).toBe(true);
  });

  it("con el plazo ya vencido no hace la petición", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => json(datosRepo));
    const r = await obtenerRepo(repo, { fetch: fetchMock, signal: AbortSignal.abort() });
    expect(r.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("su propio timeout de 8 s sigue funcionando aunque haya plazo", async () => {
    const r = await obtenerRepo(repo, {
      fetch: colgada,
      timeoutMs: 10,
      signal: new AbortController().signal,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.mensaje).toContain("8 segundos");
  });
});
