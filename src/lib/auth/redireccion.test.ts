import { describe, expect, it } from "vitest";
import { decidirRedireccion, esRutaPublica } from "./redireccion";

describe("decidirRedireccion", () => {
  it("sin usuario en una ruta privada redirige a /login", () => {
    expect(decidirRedireccion("/", false)).toBe("/login");
    expect(decidirRedireccion("/revisiones/123", false)).toBe("/login");
    expect(decidirRedireccion("/nueva", false)).toBe("/login");
  });

  it("sin usuario en /login deja pasar", () => {
    expect(decidirRedireccion("/login", false)).toBeNull();
    expect(decidirRedireccion("/login/", false)).toBeNull();
  });

  it("con usuario en /login redirige a /", () => {
    expect(decidirRedireccion("/login", true)).toBe("/");
  });

  it("con usuario en una ruta privada deja pasar", () => {
    expect(decidirRedireccion("/", true)).toBeNull();
    expect(decidirRedireccion("/revisiones/abc", true)).toBeNull();
  });

  it("no confunde rutas que solo empiezan por /login", () => {
    expect(esRutaPublica("/loginx")).toBe(false);
    expect(esRutaPublica("/login/otra")).toBe(false);
    expect(decidirRedireccion("/login-falso", false)).toBe("/login");
  });
});
