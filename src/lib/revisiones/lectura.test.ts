import { describe, expect, it } from "vitest";
import { CHECK_IDS, type ResultadoCheck } from "../types";
import { leerListado, leerResultado, leerRevision } from "./lectura";

function check(id: string, estado = "ok"): Record<string, unknown> {
  return { id, titulo: `Título ${id}`, estado, mensaje: `Mensaje ${id}`, evidencia: [`Evidencia ${id}`] };
}

const COMPLETO = CHECK_IDS.map((id) => check(id));

const FILA = {
  id: "3f0c2b1e-8a4d-4c3b-9e2f-1a2b3c4d5e6f",
  candidato: "Ana",
  url_app: "https://ana.vercel.app",
  url_repo: "https://github.com/ana/app",
  notas: null,
  resultado: COMPLETO,
  puntuacion: 7.5,
  semaforo: "ambar",
  created_at: "2026-12-02T15:13:00+00:00",
};

describe("leerResultado", () => {
  it("resultado válido → las 8 comprobaciones en orden, sin avisos", () => {
    const r = leerResultado([...COMPLETO].reverse());
    expect(r.corrupto).toBe(false);
    expect(r.descartados).toBe(0);
    expect(r.faltan).toEqual([]);
    expect(r.checks.map((c) => c.id)).toEqual([...CHECK_IDS]);
    expect(r.checks[0]).toEqual<ResultadoCheck>({
      id: "C1",
      titulo: "Título C1",
      estado: "ok",
      mensaje: "Mensaje C1",
      evidencia: ["Evidencia C1"],
    });
  });

  it("resultado corrupto (no es un array) → corrupto, sin romper", () => {
    for (const valor of [null, undefined, "texto", 42, { C1: "ok" }]) {
      const r = leerResultado(valor);
      expect(r.corrupto).toBe(true);
      expect(r.checks).toEqual([]);
      expect(r.faltan).toEqual([...CHECK_IDS]);
    }
  });

  it("forma parcial → se quedan las válidas, se cuentan las descartadas y se dice cuáles faltan", () => {
    const r = leerResultado([
      check("C1"),
      check("C2", "verde"), // estado no válido
      { id: "C3", estado: "fallo" }, // sin mensaje
      "basura",
      null,
      check("C9"), // id desconocido
      check("C4", "aviso"),
    ]);
    expect(r.corrupto).toBe(false);
    expect(r.checks.map((c) => c.id)).toEqual(["C1", "C4"]);
    expect(r.descartados).toBe(5);
    expect(r.faltan).toEqual(["C2", "C3", "C5", "C6", "C7", "C8"]);
  });

  it("sin título ni evidencia → título por defecto y evidencia vacía", () => {
    const r = leerResultado([{ id: "C5", estado: "aviso", mensaje: "m" }]);
    expect(r.checks[0]).toMatchObject({ titulo: "Comprobación C5", evidencia: [] });
  });

  it("evidencia con elementos que no son texto → se descarta la comprobación", () => {
    const r = leerResultado([{ ...check("C6"), evidencia: [1, { a: 1 }] }]);
    expect(r.checks).toEqual([]);
    expect(r.descartados).toBe(1);
  });

  it("ids repetidos → se queda la primera", () => {
    const r = leerResultado([check("C1", "fallo"), check("C1", "ok")]);
    expect(r.checks).toHaveLength(1);
    expect(r.checks[0]?.estado).toBe("fallo");
  });

  it("los textos con HTML se conservan tal cual (se pintan como texto)", () => {
    const r = leerResultado([{ ...check("C1"), mensaje: "<img src=x onerror=alert(1)>" }]);
    expect(r.checks[0]?.mensaje).toBe("<img src=x onerror=alert(1)>");
  });
});

describe("leerRevision", () => {
  it("fila válida → revisión con el resultado leído", () => {
    const r = leerRevision(FILA);
    expect(r).not.toBeNull();
    expect(r?.candidato).toBe("Ana");
    expect(r?.lectura.checks).toHaveLength(8);
    expect(r).not.toHaveProperty("resultado");
  });

  it("acepta la puntuación como texto numérico (numeric de Postgres)", () => {
    expect(leerRevision({ ...FILA, puntuacion: "6.3" })?.puntuacion).toBe(6.3);
  });

  it("fila con semáforo, puntuación o campos inválidos → null", () => {
    expect(leerRevision({ ...FILA, semaforo: "azul" })).toBeNull();
    expect(leerRevision({ ...FILA, puntuacion: 11 })).toBeNull();
    expect(leerRevision({ ...FILA, puntuacion: "abc" })).toBeNull();
    expect(leerRevision({ ...FILA, candidato: undefined })).toBeNull();
    expect(leerRevision(null)).toBeNull();
  });

  it("fila válida con resultado dañado → no es null, pero la lectura lo marca", () => {
    expect(leerRevision({ ...FILA, resultado: "dañado" })?.lectura.corrupto).toBe(true);
  });
});

describe("leerListado", () => {
  it("separa filas válidas de dañadas", () => {
    const r = leerListado([FILA, { ...FILA, semaforo: "?" }, "x"]);
    expect(r.revisiones).toHaveLength(1);
    expect(r.revisiones[0]).toEqual({
      id: FILA.id,
      candidato: "Ana",
      created_at: FILA.created_at,
      puntuacion: 7.5,
      semaforo: "ambar",
    });
    expect(r.descartadas).toBe(2);
  });

  it("sin datos → listado vacío", () => {
    expect(leerListado(null)).toEqual({ revisiones: [], descartadas: 0 });
    expect(leerListado([])).toEqual({ revisiones: [], descartadas: 0 });
  });
});
