import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "../net/fetch-seguro";
import { leerArchivo } from "./cliente";

const repo = { owner: "acme", repo: "criba" };

describe("leerArchivo", () => {
  it("lee el archivo en bruto desde raw.githubusercontent.com", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => new Response("# Criba"));
    const r = await leerArchivo(repo, "main", ".claude/agents/develop.md", { fetch: fetchMock });
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://raw.githubusercontent.com/acme/criba/main/.claude/agents/develop.md",
    );
    expect(r).toEqual({ ok: true, valor: { ruta: ".claude/agents/develop.md", texto: "# Criba", truncado: false } });
  });

  it("codifica los caracteres especiales de la ruta", async () => {
    const fetchMock = vi.fn<FetchLike>(async () => new Response(""));
    await leerArchivo(repo, "main", "docs/mi archivo#1.md", { fetch: fetchMock });
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://raw.githubusercontent.com/acme/criba/main/docs/mi%20archivo%231.md",
    );
  });

  it.each([
    ["main", "../../otro/repo/main/secreto.txt"],
    ["main", "docs/./x.md"],
    ["..", "README.md"],
    ["main", ""],
  ])("rechaza rama %s y ruta %s con . o .. sin hacer la petición", async (rama, ruta) => {
    const fetchMock = vi.fn<FetchLike>();
    const r = await leerArchivo(repo, rama, ruta, { fetch: fetchMock });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("ruta_invalida");
      expect(r.error.mensaje).toContain("no es válida");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("corta el archivo en 200 KB", async () => {
    const r = await leerArchivo(repo, "main", "grande.txt", {
      fetch: async () => new Response("x".repeat(300 * 1024)),
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.texto.length).toBe(200 * 1024);
    expect(r.valor.truncado).toBe(true);
  });

  it("404 → el archivo no existe", async () => {
    const r = await leerArchivo(repo, "main", "nada.md", { fetch: async () => new Response("", { status: 404 }) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.mensaje).toBe("El archivo no existe en el repositorio.");
  });
});
