import { describe, expect, it } from "vitest";
import { comprobarAgentes } from "./c4-agentes";
import { comprobarDirectrices } from "./c5-directrices";
import type { ArchivoRepo } from "./comun";

const AGENTES = [".claude/agents/develop.md", ".claude/agents/revisor.md"];

describe("C4 — Agentes definidos", () => {
  it("ok: CLAUDE.md en la raíz y 2 agentes", () => {
    const r = comprobarAgentes(["CLAUDE.md", ...AGENTES, "src/app/page.tsx"]);
    expect(r.estado).toBe("ok");
    expect(r.evidencia).toEqual([
      "Instrucciones en la raíz: CLAUDE.md",
      `Agentes (2): ${AGENTES.join(", ")}`,
    ]);
  });

  it("ok: AGENTS.md y agentes en .codex/agents/", () => {
    const r = comprobarAgentes(["AGENTS.md", ".codex/agents/a.md", ".codex/agents/b.md"]);
    expect(r.estado).toBe("ok");
  });

  it("aviso: solo instrucciones en la raíz (1 agente no basta)", () => {
    const r = comprobarAgentes(["AGENTS.md", ".claude/agents/uno.md"]);
    expect(r.estado).toBe("aviso");
    expect(r.mensaje).toContain(".claude/agents/");
  });

  it("aviso: solo agentes, sin CLAUDE.md ni AGENTS.md", () => {
    const r = comprobarAgentes(AGENTES);
    expect(r.estado).toBe("aviso");
    expect(r.mensaje).toContain("CLAUDE.md o AGENTS.md");
  });

  it("fallo: ninguno (un CLAUDE.md en subcarpeta no cuenta)", () => {
    const r = comprobarAgentes(["docs/CLAUDE.md", "README.md"]);
    expect(r.estado).toBe("fallo");
    expect(r.evidencia).toEqual([
      "Sin CLAUDE.md ni AGENTS.md en la raíz",
      "Sin archivos .md en .claude/agents/ ni en .codex/",
    ]);
  });
});

function leido(ruta: string, texto: string): ArchivoRepo {
  return { ruta, lectura: { ok: true, texto, truncado: false } };
}

describe("C5 — Directrices de testing", () => {
  it("ok: .md de directrices en cualquier carpeta", () => {
    const r = comprobarDirectrices(["docs/DIRECTRICES.md", "src/a.ts"], []);
    expect(r.estado).toBe("ok");
    expect(r.evidencia).toEqual(["Archivo encontrado: docs/DIRECTRICES.md"]);
  });

  it("ok: agente cuyo nombre indica testing", () => {
    const r = comprobarDirectrices([".claude/agents/qa.md"], []);
    expect(r.evidencia).toEqual(["Archivo encontrado: .claude/agents/qa.md"]);
  });

  it("ok: agente cuyo contenido habla de revisión", () => {
    const agentes = [leido(".claude/agents/b.md", "Eres el revisor: compruebas cada regla.")];
    const r = comprobarDirectrices([".claude/agents/b.md"], agentes);
    expect(r.estado).toBe("ok");
    expect(r.evidencia).toEqual(["Archivo encontrado: .claude/agents/b.md"]);
  });

  it("fallo: no hay directrices (node_modules no cuenta)", () => {
    const agentes = [leido(".claude/agents/dev.md", "Programas la app.")];
    const r = comprobarDirectrices(["node_modules/x/testing.md", ".claude/agents/dev.md"], agentes);
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain("Añade");
  });

  it("aviso por límite de GitHub al leer los agentes: lo dice con los minutos", () => {
    const agentes: ArchivoRepo[] = [
      { ruta: ".claude/agents/x.md", lectura: { ok: false, mensaje: "Límite…", tipo: "limite", minutosReintento: 15 } },
    ];
    const r = comprobarDirectrices([".claude/agents/x.md"], agentes);
    expect(r.estado).toBe("aviso");
    expect(r.mensaje).toContain("Límite de GitHub alcanzado, reintenta en 15 minutos");
  });

  it("aviso: un agente no se pudo leer", () => {
    const agentes: ArchivoRepo[] = [{ ruta: ".claude/agents/x.md", lectura: { ok: false, mensaje: "Error de red." } }];
    const r = comprobarDirectrices([".claude/agents/x.md"], agentes);
    expect(r.estado).toBe("aviso");
    expect(r.evidencia).toContain("No se pudieron leer: .claude/agents/x.md");
  });
});
