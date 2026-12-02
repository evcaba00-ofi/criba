import { describe, expect, it, vi } from "vitest";
import { type FetchLike, fetchSeguro } from "./fetch-seguro";
import type { ResolverDns } from "./destino";

const dnsPublico: ResolverDns = async () => [{ address: "76.76.21.21", family: 4 }];

function redireccion(location: string, status = 302): Response {
  return new Response(null, { status, headers: { location } });
}

/** Stream de `trozos` bloques de `tam` bytes; cuenta cuántos se han leído. */
function streamGrande(trozos: number, tam: number) {
  const estado = { leidos: 0 };
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (estado.leidos >= trozos) {
        controller.close();
        return;
      }
      estado.leidos++;
      controller.enqueue(new Uint8Array(tam).fill(97));
    },
  });
  return { stream, estado };
}

describe("fetchSeguro", () => {
  it("devuelve estado, cuerpo y saltos de una respuesta directa", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => new Response("<h1>Hola</h1>", { status: 200 }));
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.status).toBe(200);
    expect(r.valor.cuerpo).toBe("<h1>Hola</h1>");
    expect(r.valor.urlFinal).toBe("https://app.ejemplo.com/");
    expect(r.valor.saltos).toEqual([{ url: "https://app.ejemplo.com/", status: 200 }]);
  });

  it("pide sin cookies, sin credenciales, con redirect manual y timeout", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => new Response("ok"));
    await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    const init = fetchMock.mock.calls[0][1];
    expect(init.redirect).toBe("manual");
    expect(init.credentials).toBe("omit");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const cabeceras = new Headers(init.headers);
    expect(cabeceras.get("cookie")).toBeNull();
    expect(cabeceras.get("authorization")).toBeNull();
  });

  it("devuelve los códigos de error HTTP como dato, no como fallo", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => new Response("no", { status: 401 }));
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    expect(r.ok && r.valor.status).toBe(401);
  });

  it("sigue redirecciones (también relativas) y guarda la cadena de saltos", async () => {
    const fetchMock = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(redireccion("https://otra.ejemplo.com/a", 301))
      .mockResolvedValueOnce(redireccion("/login"))
      .mockResolvedValueOnce(new Response("fin"));
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.urlFinal).toBe("https://otra.ejemplo.com/login");
    expect(r.valor.saltos.map((s) => s.status)).toEqual([301, 302, 200]);
  });

  it("bloquea una redirección a una IP privada sin pedirla", async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValueOnce(redireccion("https://169.254.169.254/latest"));
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("bloqueado");
      expect(r.error.mensaje).toContain("redirige a una dirección no permitida");
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("bloquea una redirección a un dominio que resuelve a IP privada", async () => {
    const resolver: ResolverDns = async (host) =>
      host === "interno.ejemplo.com"
        ? [{ address: "192.168.1.10", family: 4 }]
        : [{ address: "76.76.21.21", family: 4 }];
    const fetchMock = vi.fn<FetchLike>().mockResolvedValueOnce(redireccion("https://interno.ejemplo.com/"));
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.tipo).toBe("bloqueado");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("bloquea una redirección a http://", async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValueOnce(redireccion("http://app.ejemplo.com/"));
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.tipo).toBe("url_invalida");
  });

  it("no pide nada si la URL inicial resuelve a una IP privada", async () => {
    const fetchMock = vi.fn<FetchLike>();
    const r = await fetchSeguro("https://trampa.ejemplo.com", {
      fetch: fetchMock,
      resolver: async () => [{ address: "127.0.0.1", family: 4 }],
    });
    expect(r.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sigue exactamente 5 redirecciones", async () => {
    const fetchMock = vi.fn<FetchLike>();
    for (let i = 1; i <= 5; i++) fetchMock.mockResolvedValueOnce(redireccion(`/paso-${i}`));
    fetchMock.mockResolvedValueOnce(new Response("fin"));
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    expect(r.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it("se detiene con más de 5 redirecciones", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => redireccion("/otra-vez"));
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("demasiadas_redirecciones");
      expect(r.error.mensaje).toContain("más de 5");
    }
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it("convierte un timeout en un error legible", async () => {
    const fetchMock: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    const r = await fetchSeguro("https://lenta.ejemplo.com", {
      fetch: fetchMock,
      resolver: dnsPublico,
      timeoutMs: 20,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("timeout");
      expect(r.error.mensaje).toBe("La web no respondió en 8 segundos.");
    }
  });

  it("no se queda colgado si el DNS no responde", async () => {
    const fetchMock = vi.fn<FetchLike>();
    const r = await fetchSeguro("https://colgado.ejemplo.com", {
      fetch: fetchMock,
      resolver: () => new Promise(() => undefined),
      timeoutMs: 20,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.tipo).toBe("timeout");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("usa 8 segundos de timeout por defecto", async () => {
    const espia = vi.spyOn(AbortSignal, "timeout");
    await fetchSeguro("https://app.ejemplo.com", { fetch: async () => new Response("ok"), resolver: dnsPublico });
    expect(espia).toHaveBeenCalledWith(8000);
    espia.mockRestore();
  });

  it("convierte un error de red en un error legible", async () => {
    const fetchMock: FetchLike = async () => {
      throw new TypeError("fetch failed");
    };
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.tipo).toBe("red");
  });

  it("corta el cuerpo en 200 KB aunque no haya content-length", async () => {
    const { stream, estado } = streamGrande(100, 10 * 1024); // 1 MB en total
    const fetchMock: FetchLike = async () => new Response(stream, { status: 200 });
    const r = await fetchSeguro("https://app.ejemplo.com", { fetch: fetchMock, resolver: dnsPublico });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.cuerpo.length).toBe(200 * 1024);
    expect(r.valor.cuerpoTruncado).toBe(true);
    expect(estado.leidos).toBeLessThan(100);
  });

  it("no descarga el cuerpo si leerCuerpo es false", async () => {
    const fetchMock: FetchLike = async () => new Response("contenido");
    const r = await fetchSeguro("https://app.ejemplo.com", {
      fetch: fetchMock,
      resolver: dnsPublico,
      leerCuerpo: false,
    });
    expect(r.ok && r.valor.cuerpo).toBe("");
  });
});

describe("fetchSeguro con plazo global", () => {
  it("al vencer cancela la petición en curso con un mensaje propio", async () => {
    const controlador = new AbortController();
    setTimeout(() => controlador.abort(), 10);
    const fetchMock = vi.fn<FetchLike>(
      (_url, init) =>
        new Promise((_resolver, rechazar) => {
          init.signal?.addEventListener("abort", () => rechazar(init.signal?.reason));
        }),
    );
    const r = await fetchSeguro("https://lenta.ejemplo.com", {
      fetch: fetchMock,
      resolver: dnsPublico,
      signal: controlador.signal,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("timeout");
      expect(r.error.mensaje).toContain("tiempo máximo de la revisión");
    }
    expect(fetchMock.mock.calls[0]?.[1].signal?.aborted).toBe(true);
  });

  it("no sigue redirecciones una vez vencido el plazo", async () => {
    const controlador = new AbortController();
    const fetchMock = vi.fn<FetchLike>(async () => {
      controlador.abort();
      return redireccion("https://otra.ejemplo.com/");
    });
    const r = await fetchSeguro("https://app.ejemplo.com", {
      fetch: fetchMock,
      resolver: dnsPublico,
      signal: controlador.signal,
    });
    expect(r.ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
