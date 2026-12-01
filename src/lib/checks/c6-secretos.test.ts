import { describe, expect, it } from "vitest";
import {
  CABECERA_CLAVE_PRIVADA,
  CLAVE_ANTHROPIC,
  CLAVE_GOOGLE,
  CLAVE_OPENAI,
  CLAVE_OPENAI_PROJ,
  TOKEN_GITHUB,
  TOKEN_GITHUB_PAT,
  VALOR_SERVICE_ROLE,
  jwtFalso,
} from "../../test/claves-falsas";
import { MAX_ARCHIVOS_ESCANEO, comprobarSecretos } from "./c6-secretos";
import type { ArchivoRepo } from "./comun";
import { buscarSecretos, enmascarar } from "./secretos";

function leido(ruta: string, texto: string): ArchivoRepo {
  return { ruta, lectura: { ok: true, texto, truncado: false } };
}

function revisar(archivos: ArchivoRepo[], rutasExtra: string[] = []) {
  return comprobarSecretos({
    rutas: [...archivos.map((a) => a.ruta), ...rutasExtra],
    escaneados: archivos,
    totalCandidatos: archivos.length,
  });
}

describe("C6 — Sin secretos", () => {
  it("ok: código limpio, .env.example con valores vacíos y anon key de Supabase", () => {
    const anon = jwtFalso("anon");
    const r = revisar([
      leido("src/app/page.tsx", "export default function Page() { return null; }"),
      leido(".env.example", "NEXT_PUBLIC_SUPABASE_ANON_KEY=\nSUPABASE_SERVICE_ROLE_KEY=\nGITHUB_TOKEN=<tu-token>"),
      leido("src/lib/supabase.ts", `const anon = "${anon}";`),
      leido("src/x.ts", 'const css = "task-abcdefghijklmnopqrstuvwxyz";'),
    ]);
    expect(r.estado).toBe("ok");
    expect(r.evidencia).toContain("Sin archivos .env subidos");
    expect(r.evidencia).toContain("Archivos escaneados: 4 de 4 archivos de texto");
  });

  it("ok: .env.sample y .env.template se aceptan como ejemplos", () => {
    expect(revisar([], [".env.sample", ".env.template", "apps/web/.env.local.example"]).estado).toBe("ok");
  });

  it("fallo: archivo .env subido", () => {
    const r = revisar([], [".env.local", "apps/web/.env"]);
    expect(r.estado).toBe("fallo");
    expect(r.evidencia).toContain(".env.local — archivo de entorno subido al repositorio");
    expect(r.evidencia).toContain("apps/web/.env — archivo de entorno subido al repositorio");
    expect(r.mensaje).toContain("rotar");
  });

  it.each([
    ["Clave de Anthropic", CLAVE_ANTHROPIC, "sk-ant-****…fin1"],
    ["Clave de OpenAI", CLAVE_OPENAI_PROJ, "sk-proj-****…fin2"],
    ["Clave de OpenAI", CLAVE_OPENAI, "sk-****…fin3"],
    ["Clave de Google", CLAVE_GOOGLE, "AIza****…fin4"],
    ["Token de GitHub", TOKEN_GITHUB, "ghp_****…fin5"],
    ["Token de GitHub", TOKEN_GITHUB_PAT, "github_pat_****…fin6"],
  ])("fallo: %s, con la clave enmascarada", (tipo, clave, mascara) => {
    const r = revisar([leido("src/config.ts", `// config\nconst KEY = "${clave}";`)]);
    expect(r.estado).toBe("fallo");
    expect(r.evidencia[0]).toBe(`src/config.ts:2 — ${tipo}: ${mascara}`);
    expect(JSON.stringify(r)).not.toContain(clave);
  });

  it("fallo: clave privada PEM", () => {
    const r = revisar([leido("certs/key.pem.txt", `${CABECERA_CLAVE_PRIVADA}\nMIIE...`)]);
    expect(r.estado).toBe("fallo");
    expect(r.evidencia[0]).toBe("certs/key.pem.txt:1 — Clave privada: -----BEGIN … PRIVATE KEY----- (contenido omitido)");
  });

  it("fallo: JWT con role service_role (y no se muestra completo)", () => {
    const jwt = jwtFalso("service_role");
    const r = revisar([leido("src/admin.ts", `createClient(url, "${jwt}")`)]);
    expect(r.estado).toBe("fallo");
    expect(r.evidencia[0]).toBe("src/admin.ts:1 — JWT de Supabase con rol service_role: eyJ****…fin7");
    expect(JSON.stringify(r)).not.toContain(jwt);
  });

  it("fallo: SUPABASE_SERVICE_ROLE_KEY= con valor en cualquier archivo", () => {
    const r = revisar([leido("docs/notas.md", `SUPABASE_SERVICE_ROLE_KEY=${VALOR_SERVICE_ROLE}`)]);
    expect(r.estado).toBe("fallo");
    expect(r.evidencia[0]).toBe("docs/notas.md:1 — SUPABASE_SERVICE_ROLE_KEY con valor: SUPABASE_SERVICE_ROLE_KEY=****…fin8");
    expect(JSON.stringify(r)).not.toContain(VALOR_SERVICE_ROLE);
  });

  it("no marca SUPABASE_SERVICE_ROLE_KEY vacío, con marcador o leído de process.env", () => {
    const texto = [
      "SUPABASE_SERVICE_ROLE_KEY=",
      'SUPABASE_SERVICE_ROLE_KEY=""',
      "SUPABASE_SERVICE_ROLE_KEY=<tu-clave>",
      "SUPABASE_SERVICE_ROLE_KEY=your-service-role-key",
      "const k = process.env.SUPABASE_SERVICE_ROLE_KEY;",
    ].join("\n");
    expect(buscarSecretos("a", texto)).toEqual([]);
  });

  it("aviso: nada sospechoso pero un archivo no se pudo leer", () => {
    const r = revisar([leido("a.ts", "ok"), { ruta: "b.ts", lectura: { ok: false, mensaje: "Error de red." } }]);
    expect(r.estado).toBe("aviso");
    expect(r.evidencia).toContain("Sin leer: b.ts");
  });

  it("aviso por límite de GitHub al leer archivos: lo dice con los minutos", () => {
    const limitado: ArchivoRepo = {
      ruta: "b.ts",
      lectura: { ok: false, mensaje: "Límite…", tipo: "limite", minutosReintento: 15 },
    };
    const r = revisar([leido("a.ts", "ok"), limitado]);
    expect(r.estado).toBe("aviso");
    expect(r.mensaje).toContain("Límite de GitHub alcanzado, reintenta en 15 minutos");
    expect(r.evidencia).toContain("Sin leer: b.ts");
  });

  it("fallo: clave privada en su archivo habitual (server.key)", () => {
    const r = revisar([leido("certs/server.key", `${CABECERA_CLAVE_PRIVADA}\nMIIE...`)]);
    expect(r.estado).toBe("fallo");
    expect(r.evidencia[0]).toBe("certs/server.key:1 — Clave privada: -----BEGIN … PRIVATE KEY----- (contenido omitido)");
  });

  it("fallo: .env subido dentro de build/ o dist/", () => {
    const r = revisar([], ["build/.env", "dist/.env.production"]);
    expect(r.estado).toBe("fallo");
    expect(r.evidencia).toContain("build/.env — archivo de entorno subido al repositorio");
    expect(r.evidencia).toContain("dist/.env.production — archivo de entorno subido al repositorio");
  });

  it("límite de 150 archivos: solo escanea 150 y lo indica en la evidencia", () => {
    const archivos = Array.from({ length: 200 }, (_, i) => leido(`src/f${i}.ts`, "const a = 1;"));
    archivos[180] = leido("src/f180.ts", `const k = "${CLAVE_ANTHROPIC}";`);
    const r = comprobarSecretos({ rutas: archivos.map((a) => a.ruta), escaneados: archivos, totalCandidatos: 200 });
    expect(r.estado).toBe("ok");
    expect(r.evidencia).toContain(`Archivos escaneados: ${MAX_ARCHIVOS_ESCANEO} de 200 archivos de texto`);
    expect(r.evidencia.join(" ")).toContain("50 no se han revisado");
  });
});

describe("enmascarar", () => {
  it("deja el prefijo y los 4 últimos caracteres", () => {
    // Valor falso construido por partes (D-01).
    const valor = ["sk", "ant", "0123456789abcdefghij"].join("-");
    expect(enmascarar(valor, "sk-ant-")).toBe("sk-ant-****…ghij");
  });

  it("valores cortos: no muestra ningún carácter final", () => {
    expect(enmascarar("abc123", "")).toBe("****");
  });
});
