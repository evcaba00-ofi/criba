import { describe, expect, it, vi } from "vitest";
import { CABECERA_CLAVE_PRIVADA } from "../../test/claves-falsas";
import type { FetchLike, ResolverDns } from "../net";
import { ejecutarRevision } from "./revision";

/** Casos límite de `ejecutarRevision` con GitHub simulado (sin red real). */

const URL_APP = "https://criba.vercel.app/";
const URL_REPO = "https://github.com/acme/criba";
const API_REPO = "https://api.github.com/repos/acme/criba";
const ARBOL = `${API_REPO}/git/trees/main?recursive=1`;
const RAW = "https://raw.githubusercontent.com/acme/criba/main/";
const resolver: ResolverDns = async () => [{ address: "76.76.21.21", family: 4 }];
const DATOS_REPO = { full_name: "acme/criba", private: false, default_branch: "main", html_url: URL_REPO };

function json(datos: unknown): Response {
  return new Response(JSON.stringify(datos), { status: 200 });
}

function simular(arbol: () => Response, raw: (ruta: string) => Response) {
  return vi.fn<FetchLike>(async (url) => {
    if (url === URL_APP) return new Response("", { status: 200 });
    if (url === API_REPO) return json(DATOS_REPO);
    if (url === ARBOL) return arbol();
    if (url.startsWith(RAW)) return raw(decodeURIComponent(url.slice(RAW.length)));
    return new Response("", { status: 404 });
  });
}

function arbolCon(rutas: string[]): () => Response {
  return () => json({ truncated: false, tree: rutas.map((path) => ({ path, type: "blob" })) });
}

describe("ejecutarRevision — casos límite", () => {
  it("límite de GitHub al leer archivos (429, retry-after 900) → C5–C8 dicen «reintenta en 15 minutos»", async () => {
    const rutas = ["CLAUDE.md", ".claude/agents/a.md", ".claude/agents/b.md", "README.md", "package.json", "src/a.ts"];
    const limitado = () => new Response("", { status: 429, headers: { "retry-after": "900" } });
    const fetchMock = simular(arbolCon(rutas), limitado);
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: fetchMock, resolver });
    expect(informe.resultado[3]?.estado).toBe("ok"); // C4 no lee archivos
    for (const r of informe.resultado.slice(4)) {
      expect(r.estado, r.id).toBe("aviso");
      expect(r.mensaje, r.id).toContain("Límite de GitHub alcanzado, reintenta en 15 minutos");
    }
  });

  it("árbol de más de 2 MB → C4–C8 en aviso con mensaje propio, sin «vuelve a ejecutar»", async () => {
    const enorme = () => new Response(`{"tree":[],"x":"${"a".repeat(2 * 1024 * 1024 + 10)}"}`, { status: 200 });
    const fetchMock = simular(enorme, () => new Response("", { status: 404 }));
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: fetchMock, resolver });
    expect(informe.resultado[2]?.estado).toBe("ok");
    for (const r of informe.resultado.slice(3)) {
      expect(r.estado, r.id).toBe("aviso");
      expect(r.mensaje).toContain("demasiados archivos");
      expect(r.mensaje).toContain("node_modules");
      expect(r.mensaje.toLowerCase()).not.toContain("vuelve a ejecutar");
    }
  });

  it("clave privada en certs/server.key → se escanea y C6 falla", async () => {
    const rutas = ["README.md", "certs/server.key", "public/logo.png"];
    const contenido: Record<string, string> = {
      "README.md": "npm install",
      "certs/server.key": `${CABECERA_CLAVE_PRIVADA}\nMIIE...`,
    };
    const fetchMock = simular(arbolCon(rutas), (ruta) => new Response(contenido[ruta] ?? "", { status: 200 }));
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: fetchMock, resolver });
    expect(informe.resultado[5]?.estado).toBe("fallo");
    expect(informe.resultado[5]?.evidencia[0]).toContain("certs/server.key:1 — Clave privada");
    const leidos = fetchMock.mock.calls.map(([url]) => url);
    expect(leidos).not.toContain(`${RAW}public/logo.png`);
  });
});
