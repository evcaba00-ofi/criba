import { describe, expect, it } from "vitest";
import { comprobarStack } from "./c7-stack";
import { comprobarReadme } from "./c8-readme";
import type { ArchivoRepo } from "./comun";

function leido(ruta: string, texto: string): ArchivoRepo {
  return { ruta, lectura: { ok: true, texto, truncado: false } };
}

function pkg(datos: unknown): ArchivoRepo {
  return leido("package.json", JSON.stringify(datos));
}

describe("C7 — Stack pedido", () => {
  it("ok: next + @supabase/*", () => {
    const r = comprobarStack(pkg({ dependencies: { next: "16.0.0", "@supabase/ssr": "^0.5.0" } }));
    expect(r.estado).toBe("ok");
    expect(r.evidencia).toEqual(["Archivo: package.json", "next 16.0.0", "@supabase/ssr ^0.5.0"]);
  });

  it("ok: next + firebase en devDependencies", () => {
    expect(comprobarStack(pkg({ dependencies: { next: "15" }, devDependencies: { firebase: "11" } })).estado).toBe("ok");
  });

  it("aviso: next sin base de datos", () => {
    const r = comprobarStack(pkg({ dependencies: { next: "16.0.0", react: "19" } }));
    expect(r.estado).toBe("aviso");
    expect(r.evidencia).toContain("Base de datos: no encontrada");
  });

  it("fallo: sin next", () => {
    const r = comprobarStack(pkg({ dependencies: { react: "19", "@supabase/supabase-js": "2" } }));
    expect(r.estado).toBe("fallo");
    expect(r.evidencia).toContain("next: no encontrado");
  });

  it("fallo: sin package.json o JSON no válido", () => {
    expect(comprobarStack(null).estado).toBe("fallo");
    expect(comprobarStack(leido("package.json", "{ no es json")).estado).toBe("fallo");
  });

  it("aviso: package.json no se pudo leer", () => {
    const r = comprobarStack({ ruta: "package.json", lectura: { ok: false, mensaje: "Error de red." } });
    expect(r.estado).toBe("aviso");
  });
});

describe("C8 — README útil", () => {
  it("ok: README con comandos npm", () => {
    const r = comprobarReadme(leido("README.md", "# Criba\n\n```\nnpm install\nnpm run dev\n```"));
    expect(r.estado).toBe("ok");
    expect(r.evidencia).toEqual(["Archivo: README.md", "Pasos detectados: comando «npm install»"]);
  });

  it("ok: README con sección de instalación (sin comandos)", () => {
    const r = comprobarReadme(leido("readme.md", "# App\n\n## Instalación\nDescarga y abre."));
    expect(r.estado).toBe("ok");
    expect(r.evidencia[1]).toBe("Pasos detectados: sección «## Instalación»");
  });

  it("ok: pnpm dev", () => {
    expect(comprobarReadme(leido("README", "Ejecuta pnpm dev")).estado).toBe("ok");
  });

  it("aviso: README sin pasos", () => {
    const r = comprobarReadme(leido("README.md", "# Mi proyecto\n\nUna app muy chula."));
    expect(r.estado).toBe("aviso");
    expect(r.mensaje).toContain("npm install");
  });

  it("fallo: sin README", () => {
    const r = comprobarReadme(null);
    expect(r.estado).toBe("fallo");
    expect(r.evidencia).toEqual(["README no encontrado en la raíz"]);
  });
});
