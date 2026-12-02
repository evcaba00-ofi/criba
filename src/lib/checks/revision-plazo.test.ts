import { describe, expect, it, vi } from "vitest";
import type { FetchLike, ResolverDns } from "../net";
import { crearRevisionConDependencias, type DependenciasCrear } from "../revisiones/crear";
import { type DependenciasReejecutar, reejecutarRevisionConDependencias } from "../revisiones/reejecutar";
import { ejecutarRevision } from "./revision";

/**
 * Plazo global de la revisión: si GitHub va lento, al vencer se cancelan las
 * lecturas pendientes, C3–C8 quedan en aviso «reintenta», C1 y C2 se conservan
 * y el informe se genera (ESPECIFICACION, casos especiales 2026-12-02).
 */

const URL_APP = "https://criba.vercel.app/";
const URL_REPO = "https://github.com/acme/criba";
const API_REPO = "https://api.github.com/repos/acme/criba";
const RAW = "https://raw.githubusercontent.com/acme/criba/main/";

const resolver: ResolverDns = async () => [{ address: "76.76.21.21", family: 4 }];
const DATOS_REPO = { full_name: "acme/criba", private: false, default_branch: "main", html_url: URL_REPO };
const RUTAS = ["CLAUDE.md", "README.md", "package.json", ...Array.from({ length: 40 }, (_, i) => `src/f${i}.ts`)];

function json(datos: unknown): Response {
  return new Response(JSON.stringify(datos), { status: 200 });
}

/** Promesa que solo termina (con error) cuando se aborta la señal de la petición. */
function colgada(init: RequestInit): Promise<Response> {
  return new Promise((_resolver, rechazar) => {
    init.signal?.addEventListener("abort", () => rechazar(init.signal?.reason));
  });
}

/**
 * App y API de GitHub responden; raw.githubusercontent.com (o la API, si
 * `repoColgado`) no responde nunca. Guarda las señales de las peticiones colgadas.
 */
function simularGithubLento(opciones: { repoColgado?: boolean } = {}) {
  const senales: AbortSignal[] = [];
  const fetchMock = vi.fn<FetchLike>(async (url, init) => {
    if (url === URL_APP) return new Response("<html></html>", { status: 200 });
    if (url === API_REPO) {
      if (!opciones.repoColgado) return json(DATOS_REPO);
    } else if (url === `${API_REPO}/git/trees/main?recursive=1`) {
      return json({ truncated: false, tree: RUTAS.map((path) => ({ path, type: "blob" })) });
    } else if (!url.startsWith(RAW)) {
      return new Response("", { status: 404 });
    }
    if (init.signal) senales.push(init.signal);
    return colgada(init);
  });
  return { fetchMock, senales };
}

function abortarEn(ms: number): AbortSignal {
  const controlador = new AbortController();
  setTimeout(() => controlador.abort(), ms);
  return controlador.signal;
}

describe("ejecutarRevision con plazo global", () => {
  it("GitHub lento leyendo archivos → C1–C3 ok, C4–C8 aviso «reintenta» y lecturas canceladas", async () => {
    const { fetchMock, senales } = simularGithubLento();
    const informe = await ejecutarRevision(
      { urlApp: URL_APP, urlRepo: URL_REPO },
      { fetch: fetchMock, resolver, signal: abortarEn(30), concurrencia: 8 },
    );

    expect(informe.resultado.map((r) => r.estado)).toEqual([
      "ok",
      "ok",
      "ok",
      "aviso",
      "aviso",
      "aviso",
      "aviso",
      "aviso",
    ]);
    for (const r of informe.resultado.slice(3)) {
      expect(r.mensaje).toContain("GitHub está tardando demasiado");
      expect(r.mensaje).toContain("Vuelve a ejecutar la revisión");
    }
    expect(informe.semaforo).toBe("ambar");

    // Solo llegaron a pedirse las 8 lecturas de la primera tanda, y todas se cancelaron.
    expect(senales).toHaveLength(8);
    for (const s of senales) expect(s.aborted).toBe(true);
    // Tras el plazo no se pide nada más a GitHub (no gasta cupo, D-08).
    const pedidasRaw = fetchMock.mock.calls.filter(([url]) => url.startsWith(RAW));
    expect(pedidasRaw).toHaveLength(8);
  });

  it("GitHub lento al pedir el repositorio → C3–C8 aviso (no fallo) y C1–C2 se conservan", async () => {
    const { fetchMock, senales } = simularGithubLento({ repoColgado: true });
    const informe = await ejecutarRevision(
      { urlApp: URL_APP, urlRepo: URL_REPO },
      { fetch: fetchMock, resolver, signal: abortarEn(20) },
    );
    expect(informe.resultado.map((r) => r.estado)).toEqual(["ok", "ok", ...Array(6).fill("aviso")]);
    expect(informe.resultado[2]?.mensaje).toContain("GitHub está tardando demasiado");
    expect(senales.every((s) => s.aborted)).toBe(true);
  });

  it("con el plazo ya vencido no se hace ninguna petición a GitHub", async () => {
    const { fetchMock } = simularGithubLento();
    const informe = await ejecutarRevision(
      { urlApp: URL_APP, urlRepo: URL_REPO },
      { fetch: fetchMock, resolver, signal: AbortSignal.abort() },
    );
    expect(fetchMock.mock.calls.some(([url]) => url.includes("github"))).toBe(false);
    expect(informe.resultado.slice(2).every((r) => r.estado === "aviso")).toBe(true);
  });
});

describe("crearRevisionConDependencias + ejecutarRevision con GitHub lento", () => {
  it("se guarda un informe con C3–C8 en aviso y las peticiones pendientes reciben el abort", async () => {
    const { fetchMock, senales } = simularGithubLento();
    const guardar = vi.fn<DependenciasCrear["guardar"]>(async () => ({ ok: true, id: "id-1" }));
    const r = await crearRevisionConDependencias(
      { candidato: "Ana", url_app: URL_APP, url_repo: URL_REPO, notas: "" },
      {
        ejecutar: (entrada, plazo) => ejecutarRevision(entrada, { fetch: fetchMock, resolver, signal: plazo }),
        guardar,
        plazoMs: 30,
        tiempoMaximoMs: 5_000,
      },
    );

    expect(r).toEqual({ ok: true, id: "id-1" });
    const fila = guardar.mock.calls[0]?.[0];
    expect(fila?.resultado.map((c) => `${c.id}:${c.estado}`)).toEqual([
      "C1:ok",
      "C2:ok",
      "C3:ok",
      "C4:aviso",
      "C5:aviso",
      "C6:aviso",
      "C7:aviso",
      "C8:aviso",
    ]);
    expect(fila?.semaforo).toBe("ambar");
    expect(senales.length).toBeGreaterThan(0);
    for (const s of senales) expect(s.aborted).toBe(true);
  });
});

describe("reejecutarRevisionConDependencias + ejecutarRevision con GitHub lento", () => {
  it("actualiza la misma fila con C4–C8 en aviso transitorio", async () => {
    const { fetchMock, senales } = simularGithubLento();
    const id = "3f0c2b1e-8a4d-4c3b-9e2f-1a2b3c4d5e6f";
    const actualizar = vi.fn<DependenciasReejecutar["actualizar"]>(async () => ({ ok: true, valor: null }));
    const r = await reejecutarRevisionConDependencias(id, {
      leer: async () => ({ ok: true, valor: { url_app: URL_APP, url_repo: URL_REPO } }),
      ejecutar: (entrada, plazo) => ejecutarRevision(entrada, { fetch: fetchMock, resolver, signal: plazo }),
      actualizar,
      plazoMs: 30,
      tiempoMaximoMs: 5_000,
    });
    expect(r).toEqual({ ok: true, id });
    const [idActualizado, cambios] = actualizar.mock.calls[0] ?? [];
    expect(idActualizado).toBe(id);
    expect(cambios?.resultado.map((c) => c.estado)).toEqual(["ok", "ok", "ok", ...Array(5).fill("aviso")]);
    expect(cambios?.semaforo).toBe("ambar");
    for (const s of senales) expect(s.aborted).toBe(true);
  });
});
