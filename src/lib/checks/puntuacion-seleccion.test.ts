import { describe, expect, it } from "vitest";
import { CHECK_IDS, type EstadoCheck, type ResultadoCheck } from "../types";
import { resultado } from "./comun";
import { calcularPuntuacion, calcularSemaforo } from "./puntuacion";
import { archivosEnv, candidatosEscaneo, encontrarPackageJson, encontrarReadme, prioridadEscaneo } from "./seleccion";

function con(estados: Partial<Record<string, EstadoCheck>>): ResultadoCheck[] {
  return CHECK_IDS.map((id) => resultado(id, estados[id] ?? "ok", "m", []));
}

describe("puntuación", () => {
  it("todo ok → 10", () => {
    expect(calcularPuntuacion(con({}))).toBe(10);
  });

  it("aviso vale 0,5: un aviso → 7,5/8 → 9,4", () => {
    expect(calcularPuntuacion(con({ C8: "aviso" }))).toBe(9.4);
  });

  it("un fallo y un aviso → 6,5/8 → 8,1", () => {
    expect(calcularPuntuacion(con({ C4: "fallo", C8: "aviso" }))).toBe(8.1);
  });

  it("todo fallo → 0; las que faltan cuentan como 0", () => {
    expect(calcularPuntuacion(CHECK_IDS.map((id) => resultado(id, "fallo", "m", [])))).toBe(0);
    expect(calcularPuntuacion([resultado("C1", "ok", "m", [])])).toBe(1.3);
  });
});

describe("semáforo", () => {
  it("todo ok → verde", () => {
    expect(calcularSemaforo(con({}))).toBe("verde");
  });

  it.each(["C1", "C3", "C6"])("%s en fallo → rojo", (id) => {
    expect(calcularSemaforo(con({ [id]: "fallo" }))).toBe("rojo");
  });

  it("mezcla sin fallos críticos → ámbar", () => {
    expect(calcularSemaforo(con({ C4: "fallo", C2: "aviso" }))).toBe("ambar");
    expect(calcularSemaforo(con({ C1: "aviso" }))).toBe("ambar");
  });
});

describe("selección de archivos", () => {
  it("prioriza config y código, y salta binarios, lockfiles y node_modules", () => {
    const entradas = [
      "README.md",
      "src/app/page.tsx",
      "next.config.ts",
      "package.json",
      "package-lock.json",
      "public/logo.png",
      "node_modules/x/index.js",
      "dist/app.min.js",
      ".env.local",
    ].map((ruta) => ({ ruta, tipo: "archivo" as const }));
    expect(candidatosEscaneo([...entradas, { ruta: "src", tipo: "carpeta" }])).toEqual([
      ".env.local",
      "package.json",
      "next.config.ts",
      "src/app/page.tsx",
      "README.md",
    ]);
  });

  it("escanea archivos de claves con prioridad 0 y también build/, dist/ y vendor/", () => {
    expect(prioridadEscaneo("certs/server.key")).toBe(0);
    expect(prioridadEscaneo("key.pem")).toBe(0);
    expect(prioridadEscaneo(".ssh/id_rsa")).toBe(0);
    expect(prioridadEscaneo("id_ed25519")).toBe(0);
    expect(prioridadEscaneo("AuthKey_ABC.p8")).toBe(0);
    expect(prioridadEscaneo("build/.env")).toBe(0);
    expect(prioridadEscaneo("dist/config.js")).toBe(1);
    expect(prioridadEscaneo("vendor/lib.php")).toBe(1);
    expect(prioridadEscaneo(".git/config")).toBeNull();
    expect(prioridadEscaneo("node_modules/a/key.pem")).toBeNull();
  });

  it("README y package.json en la raíz (o el menos profundo)", () => {
    expect(encontrarReadme(["docs/README.md", "Readme.md"])).toBe("Readme.md");
    expect(encontrarReadme(["docs/README.md"])).toBeNull();
    expect(encontrarPackageJson(["apps/web/package.json", "node_modules/a/package.json"])).toBe("apps/web/package.json");
    expect(encontrarPackageJson(["package.json", "apps/web/package.json"])).toBe("package.json");
  });

  it("archivos .env: los de ejemplo no cuentan", () => {
    expect(archivosEnv([".env", ".env.example", ".env.production", "node_modules/p/.env", ".envrc"])).toEqual([
      ".env",
      ".env.production",
    ]);
    expect(archivosEnv(["build/.env", "dist/.env.production", "vendor/.env", ".git/.env"])).toEqual([
      "build/.env",
      "dist/.env.production",
      "vendor/.env",
    ]);
  });
});
