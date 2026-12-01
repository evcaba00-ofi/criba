import { describe, expect, it } from "vitest";
import { comprobarUrlProduccion, esUrlDeVistaPrevia } from "./c2-url-produccion";

describe("C2 — URL de producción", () => {
  it("ok: dominio corto de Vercel", () => {
    const r = comprobarUrlProduccion("https://criba.vercel.app");
    expect(r.estado).toBe("ok");
    expect(r.evidencia).toEqual(["Host: criba.vercel.app"]);
  });

  it("ok: dominio propio", () => {
    expect(comprobarUrlProduccion("https://criba.example.com/app").estado).toBe("ok");
  });

  it("ok: palabras de 9 letras o el alias de equipo no se confunden con un hash", () => {
    expect(esUrlDeVistaPrevia("mi-dashboard-app.vercel.app")).toBe(false);
    expect(esUrlDeVistaPrevia("criba-acme-projects.vercel.app")).toBe(false);
  });

  it("fallo: alias de rama con -git-", () => {
    const r = comprobarUrlProduccion("https://criba-git-main-equipo.vercel.app");
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain("vista previa");
    expect(r.evidencia).toEqual(["Host: criba-git-main-equipo.vercel.app"]);
  });

  it("fallo: segmento hash de despliegue", () => {
    expect(comprobarUrlProduccion("https://criba-a1b2c3d4e-equipo.vercel.app/").estado).toBe("fallo");
    expect(comprobarUrlProduccion("https://mi-app-7xk2pq9zz-equipo-projects.vercel.app/").estado).toBe("fallo");
  });

  it("fallo: URL no válida", () => {
    const r = comprobarUrlProduccion("no es una url");
    expect(r.estado).toBe("fallo");
    expect(r.evidencia).toEqual(["URL recibida: no es una url"]);
  });
});
