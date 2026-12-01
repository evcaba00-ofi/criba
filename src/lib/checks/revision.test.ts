import { describe, expect, it, vi } from "vitest";
import { CLAVE_ANTHROPIC } from "../../test/claves-falsas";
import type { FetchLike, ResolverDns } from "../net";
import { CHECK_IDS } from "../types";
import { ejecutarRevision } from "./revision";

const URL_APP = "https://criba.vercel.app/";
const URL_REPO = "https://github.com/acme/criba";
const API_REPO = "https://api.github.com/repos/acme/criba";
const RAW = "https://raw.githubusercontent.com/acme/criba/main/";

const resolver: ResolverDns = async () => [{ address: "76.76.21.21", family: 4 }];

const DATOS_REPO = { full_name: "acme/criba", private: false, default_branch: "main", html_url: URL_REPO };

const ARCHIVOS_OK: Record<string, string> = {
  "CLAUDE.md": "# Orquestador",
  ".claude/agents/develop.md": "Programas.",
  ".claude/agents/testing.md": "Revisas.",
  "docs/DIRECTRICES.md": "Reglas",
  "README.md": "## Instalación\nnpm install\nnpm run dev",
  "package.json": JSON.stringify({ dependencies: { next: "16.0.0", "@supabase/ssr": "0.5.0" } }),
  "src/app/page.tsx": "export default function P() { return null; }",
  ".env.example": "GITHUB_TOKEN=",
};

function json(datos: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(datos), { status, headers });
}

/** Simula la app y GitHub según la URL pedida. Sin red real. */
function simular(archivos: Record<string, string>, opciones: { repo?: () => Response; app?: () => Response } = {}) {
  return vi.fn<FetchLike>(async (url) => {
    if (url === URL_APP) return opciones.app ? opciones.app() : new Response("<html></html>", { status: 200 });
    if (url === API_REPO) return opciones.repo ? opciones.repo() : json(DATOS_REPO);
    if (url === `${API_REPO}/git/trees/main?recursive=1`) {
      return json({ truncated: false, tree: Object.keys(archivos).map((path) => ({ path, type: "blob" })) });
    }
    if (url.startsWith(RAW)) {
      const ruta = decodeURIComponent(url.slice(RAW.length));
      const texto = archivos[ruta];
      return texto === undefined ? new Response("", { status: 404 }) : new Response(texto, { status: 200 });
    }
    return new Response("", { status: 404 });
  });
}

describe("ejecutarRevision (extremo a extremo, todo simulado)", () => {
  it("entrega completa → C1..C8 en orden, 10 y verde", async () => {
    const fetchMock = simular(ARCHIVOS_OK);
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: fetchMock, resolver });
    expect(informe.resultado.map((r) => r.id)).toEqual([...CHECK_IDS]);
    expect(informe.resultado.map((r) => r.estado)).toEqual(Array(8).fill("ok"));
    expect(informe.puntuacion).toBe(10);
    expect(informe.semaforo).toBe("verde");
    for (const r of informe.resultado) expect(r.evidencia.length).toBeGreaterThan(0);
  });

  it("límite de GitHub → C3–C8 en aviso con los minutos; C1 y C2 se calculan igual", async () => {
    const fetchMock = simular(ARCHIVOS_OK, {
      repo: () => json({ message: "API rate limit exceeded" }, 403, { "x-ratelimit-remaining": "0", "retry-after": "600" }),
    });
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: fetchMock, resolver });
    expect(informe.resultado.slice(0, 2).map((r) => r.estado)).toEqual(["ok", "ok"]);
    for (const r of informe.resultado.slice(2)) {
      expect(r.estado).toBe("aviso");
      expect(r.mensaje).toContain("Límite de GitHub alcanzado, reintenta en 10 minutos");
    }
    expect(informe.puntuacion).toBe(6.3);
    expect(informe.semaforo).toBe("ambar");
  });

  it("repo no accesible (404) → C3 fallo y C4–C8 fallo «no se pudo comprobar», semáforo rojo", async () => {
    const fetchMock = simular({}, { repo: () => json({ message: "Not Found" }, 404) });
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: fetchMock, resolver });
    expect(informe.resultado[2]?.estado).toBe("fallo");
    for (const r of informe.resultado.slice(3)) {
      expect(r.estado).toBe("fallo");
      expect(r.mensaje).toContain("No se pudo comprobar: el repositorio no es accesible");
    }
    expect(informe.semaforo).toBe("rojo");
    expect(informe.puntuacion).toBe(2.5);
  });

  it("secreto en el código → C6 fallo enmascarado y semáforo rojo", async () => {
    const archivos = { ...ARCHIVOS_OK, "src/lib/ia.ts": `export const k = "${CLAVE_ANTHROPIC}";` };
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: simular(archivos), resolver });
    const c6 = informe.resultado[5];
    expect(c6?.estado).toBe("fallo");
    expect(c6?.evidencia[0]).toBe("src/lib/ia.ts:1 — Clave de Anthropic: sk-ant-****…fin1");
    expect(JSON.stringify(informe)).not.toContain(CLAVE_ANTHROPIC);
    expect(informe.semaforo).toBe("rojo");
  });

  it("lee como máximo 150 archivos del repositorio", async () => {
    const archivos: Record<string, string> = { ...ARCHIVOS_OK };
    for (let i = 0; i < 300; i++) archivos[`src/f${i}.ts`] = "const a = 1;";
    const fetchMock = simular(archivos);
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: fetchMock, resolver });
    const lecturas = fetchMock.mock.calls.filter(([url]) => url.startsWith(RAW));
    expect(lecturas).toHaveLength(150);
    expect(informe.resultado[5]?.evidencia).toContain("Archivos escaneados: 150 de 308 archivos de texto");
  });

  it("app con Deployment Protection (401) → C1 fallo con la pista", async () => {
    const fetchMock = simular(ARCHIVOS_OK, { app: () => new Response("", { status: 401 }) });
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: fetchMock, resolver });
    expect(informe.resultado[0]?.estado).toBe("fallo");
    expect(informe.resultado[0]?.mensaje).toContain("Deployment Protection");
    expect(informe.semaforo).toBe("rojo");
  });

  it("nunca lanza: si fetch y DNS fallan siempre, devuelve 8 resultados con mensaje", async () => {
    const roto: FetchLike = async () => {
      throw new TypeError("fetch failed");
    };
    const dnsRoto: ResolverDns = async () => {
      throw Object.assign(new Error("x"), { code: "ENOTFOUND" });
    };
    const informe = await ejecutarRevision({ urlApp: URL_APP, urlRepo: URL_REPO }, { fetch: roto, resolver: dnsRoto });
    expect(informe.resultado).toHaveLength(8);
    expect(informe.resultado[0]?.estado).toBe("fallo");
    expect(informe.resultado[2]?.estado).toBe("aviso");
    for (const r of informe.resultado) expect(r.mensaje.length).toBeGreaterThan(0);
  });

  it("URLs mal formadas → resultados de fallo, sin excepciones", async () => {
    const informe = await ejecutarRevision({ urlApp: "http://x", urlRepo: "https://gitlab.com/a/b" }, { fetch: simular({}), resolver });
    expect(informe.resultado.map((r) => r.estado)).toEqual(["fallo", "ok", "fallo", "fallo", "fallo", "fallo", "fallo", "fallo"]);
    expect(informe.puntuacion).toBe(1.3);
  });
});
