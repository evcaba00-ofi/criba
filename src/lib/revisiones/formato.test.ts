import { describe, expect, it } from "vitest";
import {
  ESTADO_CHECK,
  TEXTO_SEMAFORO,
  esUrlEnlazable,
  formatearFecha,
  formatearPuntuacion,
} from "./formato";

/** Intl usa espacios especiales (U+202F, U+00A0): se normalizan para comparar. */
function normal(texto: string): string {
  return texto.replace(/[  ]/g, " ");
}

describe("formatearFecha", () => {
  it("formatea en español y en hora de Madrid (invierno, UTC+1)", () => {
    const texto = normal(formatearFecha("2026-12-02T15:13:00+00:00"));
    expect(texto).toContain("2 dic 2026");
    expect(texto).toContain("16:13");
  });

  it("aplica el horario de verano (UTC+2)", () => {
    expect(normal(formatearFecha("2026-07-01T10:00:00Z"))).toContain("12:00");
  });

  it("cambia de día según la zona de Madrid", () => {
    expect(normal(formatearFecha("2026-12-31T23:30:00Z"))).toContain("1 ene 2027");
  });

  it("fecha no válida → texto claro, sin lanzar", () => {
    expect(formatearFecha("no-es-fecha")).toBe("Fecha desconocida");
    expect(formatearFecha("")).toBe("Fecha desconocida");
  });
});

describe("formatearPuntuacion", () => {
  it("usa coma decimal y un decimal como máximo, sobre 10", () => {
    expect(formatearPuntuacion(7.5)).toBe("7,5 / 10");
    expect(formatearPuntuacion(10)).toBe("10 / 10");
    expect(formatearPuntuacion(0)).toBe("0 / 10");
    expect(formatearPuntuacion(6.25)).toBe("6,3 / 10");
  });
});

describe("textos de semáforo y estado", () => {
  it("cada semáforo y estado tiene texto (no solo color)", () => {
    expect(TEXTO_SEMAFORO).toEqual({ verde: "Verde", ambar: "Ámbar", rojo: "Rojo" });
    expect(ESTADO_CHECK.ok).toEqual({ icono: "✅", texto: "Correcto" });
    expect(ESTADO_CHECK.aviso).toEqual({ icono: "⚠️", texto: "Aviso" });
    expect(ESTADO_CHECK.fallo).toEqual({ icono: "❌", texto: "Fallo" });
  });
});

describe("esUrlEnlazable", () => {
  it("solo enlaza https://", () => {
    expect(esUrlEnlazable("https://ana.vercel.app")).toBe(true);
    expect(esUrlEnlazable("http://ana.vercel.app")).toBe(false);
    expect(esUrlEnlazable("javascript:alert(1)")).toBe(false);
    expect(esUrlEnlazable("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(esUrlEnlazable("ana.vercel.app")).toBe(false);
    expect(esUrlEnlazable("")).toBe(false);
  });
});
