import { describe, expect, it } from "vitest";
import type { DatosRepo } from "../github";
import { comprobarRepositorio } from "./c3-repositorio";

const repo: DatosRepo = {
  owner: "acme",
  repo: "criba",
  nombreCompleto: "acme/criba",
  privado: false,
  ramaPorDefecto: "main",
  url: "https://github.com/acme/criba",
};

describe("C3 — Repositorio accesible", () => {
  it("ok: GitHub devuelve el repo público", () => {
    const r = comprobarRepositorio({ ok: true, repo });
    expect(r.estado).toBe("ok");
    expect(r.evidencia).toContain("Repositorio: acme/criba");
    expect(r.evidencia).toContain("Rama por defecto: main");
  });

  it("fallo: repo privado (visible solo con el token)", () => {
    const r = comprobarRepositorio({ ok: true, repo: { ...repo, privado: true } });
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain("privado");
  });

  it("fallo: 404 no encontrado o privado", () => {
    const r = comprobarRepositorio({
      ok: false,
      owner: "acme",
      repo: "criba",
      error: { tipo: "no_encontrado", status: 404, mensaje: "Repositorio no encontrado o privado." },
    });
    expect(r.estado).toBe("fallo");
    expect(r.evidencia).toEqual(["Repositorio: acme/criba", "Código HTTP de GitHub: 404"]);
  });

  it("fallo: la URL no es de GitHub", () => {
    const r = comprobarRepositorio({ ok: false, error: { tipo: "url_no_github", mensaje: "No es una URL de GitHub." } });
    expect(r.estado).toBe("fallo");
    expect(r.evidencia).toEqual(["Error: url_no_github"]);
  });

  it("aviso: límite de GitHub (no es culpa del candidato)", () => {
    const r = comprobarRepositorio({
      ok: false,
      error: {
        tipo: "limite",
        status: 403,
        minutosReintento: 7,
        mensaje: "Límite de GitHub alcanzado, reintenta en 7 minutos.",
      },
    });
    expect(r.estado).toBe("aviso");
    expect(r.mensaje).toContain("Límite de GitHub alcanzado, reintenta en 7 minutos");
    expect(r.mensaje).not.toContain("Vuelve a ejecutar");
  });

  it("aviso: timeout de GitHub", () => {
    const r = comprobarRepositorio({ ok: false, error: { tipo: "timeout", mensaje: "GitHub no respondió en 8 segundos." } });
    expect(r.estado).toBe("aviso");
    expect(r.mensaje).toContain("Vuelve a ejecutar la revisión");
  });
});
