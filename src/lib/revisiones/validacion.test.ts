import { describe, expect, it } from "vitest";
import { LIMITES, longitud, validarNuevaRevision, valoresFormulario } from "./validacion";

const APP = "https://proyecto.vercel.app";
const REPO = "https://github.com/ana/proyecto";

type Entrada = Record<"candidato" | "url_app" | "url_repo" | "notas", unknown>;

function entrada(cambios: Partial<Entrada> = {}): Entrada {
  return { candidato: "Ana Pérez", url_app: APP, url_repo: REPO, notas: "", ...cambios };
}

/** URL https válida de exactamente `n` caracteres. */
function urlDe(base: string, n: number): string {
  return base + "a".repeat(n - base.length);
}

describe("validarNuevaRevision", () => {
  it("acepta datos válidos, recorta espacios y deja las notas vacías en null", () => {
    const r = validarNuevaRevision(entrada({ candidato: "  Ana Pérez ", url_app: ` ${APP} ` }));
    expect(r).toEqual({
      ok: true,
      datos: { candidato: "Ana Pérez", url_app: APP, url_repo: REPO, notas: null },
    });
  });

  it("notas solo con espacios o ausentes también son null", () => {
    for (const notas of ["   ", null, undefined]) {
      const r = validarNuevaRevision(entrada({ notas }));
      expect(r.ok && r.datos.notas).toBeNull();
    }
  });

  it("conserva las notas escritas (recortadas)", () => {
    const r = validarNuevaRevision(entrada({ notas: "  Revisar el login \n" }));
    expect(r.ok && r.datos.notas).toBe("Revisar el login");
  });

  it("pide los campos obligatorios, cada error en su campo", () => {
    const r = validarNuevaRevision({ candidato: "", url_app: "", url_repo: "  ", notas: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.candidato).toBe("Escribe el nombre del candidato.");
      expect(r.errores.url_app).toBe("Escribe la URL de la app publicada.");
      expect(r.errores.url_repo).toBe("Escribe la URL del repositorio de GitHub.");
      expect(r.errores.notas).toBeUndefined();
    }
  });

  it("trata valores que no son texto (null o archivos) como vacíos", () => {
    const r = validarNuevaRevision({ candidato: null, url_app: 3, url_repo: {}, notas: 5 });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.candidato).toBe("Escribe el nombre del candidato.");
      expect(r.errores.notas).toBeUndefined();
    }
  });

  it("candidato: 200 caracteres sí, 201 no", () => {
    expect(validarNuevaRevision(entrada({ candidato: "a".repeat(200) })).ok).toBe(true);
    const r = validarNuevaRevision(entrada({ candidato: "a".repeat(201) }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.candidato).toMatch(/máximo 200/);
  });

  it("cuenta caracteres como Postgres (un emoji cuenta 1, no 2)", () => {
    expect(longitud("😀")).toBe(1);
    expect(validarNuevaRevision(entrada({ candidato: "😀".repeat(200) })).ok).toBe(true);
    expect(validarNuevaRevision(entrada({ candidato: "😀".repeat(201) })).ok).toBe(false);
  });

  it("los espacios de alrededor no cuentan para el límite", () => {
    expect(validarNuevaRevision(entrada({ candidato: `  ${"a".repeat(200)}  ` })).ok).toBe(true);
  });

  it("url_app: 2048 caracteres sí, 2049 no", () => {
    const base = "https://proyecto.vercel.app/";
    expect(validarNuevaRevision(entrada({ url_app: urlDe(base, LIMITES.url) })).ok).toBe(true);
    const r = validarNuevaRevision(entrada({ url_app: urlDe(base, LIMITES.url + 1) }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.url_app).toMatch(/máximo 2048/);
  });

  it("url_repo: 2048 caracteres sí, 2049 no", () => {
    const base = "https://github.com/ana/proyecto/tree/";
    expect(validarNuevaRevision(entrada({ url_repo: urlDe(base, LIMITES.url) })).ok).toBe(true);
    const r = validarNuevaRevision(entrada({ url_repo: urlDe(base, LIMITES.url + 1) }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.url_repo).toMatch(/máximo 2048/);
  });

  it("notas: 5000 caracteres sí, 5001 no", () => {
    expect(validarNuevaRevision(entrada({ notas: "a".repeat(5000) })).ok).toBe(true);
    const r = validarNuevaRevision(entrada({ notas: "a".repeat(5001) }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.notas).toMatch(/máximo 5000/);
  });

  it("rechaza http:// en las dos URLs", () => {
    const r = validarNuevaRevision(
      entrada({ url_app: "http://proyecto.vercel.app", url_repo: "http://github.com/ana/proyecto" }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.url_app).toMatch(/https:\/\//);
      expect(r.errores.url_repo).toMatch(/https:\/\//);
    }
  });

  it("rechaza URLs mal escritas", () => {
    const r = validarNuevaRevision(entrada({ url_app: "proyecto.vercel.app" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.url_app).toMatch(/no es válida/);
  });

  it("rechaza localhost e IPs privadas escritas en la URL de la app", () => {
    for (const url_app of ["https://localhost/", "https://127.0.0.1/", "https://192.168.1.10/"]) {
      expect(validarNuevaRevision(entrada({ url_app })).ok).toBe(false);
    }
  });

  it("rechaza un repositorio que no es de GitHub", () => {
    for (const url_repo of [
      "https://gitlab.com/ana/proyecto",
      "https://github.com/ana",
      "https://github.com.evil.com/ana/proyecto",
    ]) {
      const r = validarNuevaRevision(entrada({ url_repo }));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errores.url_repo).toMatch(/GitHub/);
    }
  });

  it("acepta repos con .git o subrutas", () => {
    expect(validarNuevaRevision(entrada({ url_repo: `${REPO}.git` })).ok).toBe(true);
    expect(validarNuevaRevision(entrada({ url_repo: `${REPO}/tree/main` })).ok).toBe(true);
  });

  it("guarda el texto con etiquetas HTML tal cual (se pinta como texto, no se ejecuta)", () => {
    const r = validarNuevaRevision(
      entrada({ candidato: "<script>alert(1)</script>", notas: "<img src=x onerror=alert(1)>" }),
    );
    expect(r).toEqual({
      ok: true,
      datos: {
        candidato: "<script>alert(1)</script>",
        url_app: APP,
        url_repo: REPO,
        notas: "<img src=x onerror=alert(1)>",
      },
    });
  });

  it("quita el carácter nulo, que Postgres no admite", () => {
    const r = validarNuevaRevision(entrada({ candidato: "Ana\u0000", notas: "\u0000" }));
    expect(r.ok && r.datos).toMatchObject({ candidato: "Ana", notas: null });
  });
});

describe("valoresFormulario", () => {
  it("devuelve lo escrito como texto, sin recortar, y vacío si no es texto", () => {
    expect(
      valoresFormulario({ candidato: " Ana ", url_app: null, url_repo: REPO, notas: 1 }),
    ).toEqual({ candidato: " Ana ", url_app: "", url_repo: REPO, notas: "" });
  });

  it("no refleja cargas enormes", () => {
    const v = valoresFormulario({ candidato: "a".repeat(50_000), url_app: "", url_repo: "", notas: "" });
    expect(v.candidato.length).toBe(10_000);
  });
});
