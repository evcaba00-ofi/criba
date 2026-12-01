import { describe, expect, it } from "vitest";
import { type DatosApp, PISTA_PROTECCION, comprobarAppPublica } from "./c1-app-publica";

const APP = "https://criba.vercel.app/";

function respuesta(status: number, saltos = [{ url: APP, status }], urlFinal = APP): DatosApp {
  return { tipo: "respuesta", urlInicial: APP, status, urlFinal, saltos };
}

describe("C1 — App pública", () => {
  it("ok: responde 200 sin redirecciones", () => {
    const r = comprobarAppPublica(respuesta(200));
    expect(r.estado).toBe("ok");
    expect(r.id).toBe("C1");
    expect(r.evidencia).toEqual(["Código HTTP: 200", `URL final: ${APP}`]);
  });

  it("ok: redirección dentro del mismo dominio (con www)", () => {
    const saltos = [
      { url: "https://www.criba.dev/", status: 308 },
      { url: "https://criba.dev/es", status: 200 },
    ];
    const r = comprobarAppPublica({
      tipo: "respuesta",
      urlInicial: "https://www.criba.dev/",
      status: 200,
      urlFinal: "https://criba.dev/es",
      saltos,
    });
    expect(r.estado).toBe("ok");
    expect(r.evidencia.join(" ")).toContain("(308) →");
  });

  it("aviso: 3xx a otra web", () => {
    const saltos = [
      { url: APP, status: 302 },
      { url: "https://otra-web.com/", status: 200 },
    ];
    const r = comprobarAppPublica(respuesta(200, saltos, "https://otra-web.com/"));
    expect(r.estado).toBe("aviso");
    expect(r.mensaje).toContain("otra-web.com");
    expect(r.evidencia).toContain(`Redirecciones: ${APP} (302) → https://otra-web.com/ (200)`);
  });

  it("fallo: 401 en vercel.app sugiere desactivar Deployment Protection", () => {
    const r = comprobarAppPublica(respuesta(401));
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain("Desactiva Deployment Protection en Vercel › Settings › Deployment Protection");
    expect(r.evidencia).toContain("Código HTTP: 401");
  });

  it("fallo: 403 en dominio propio", () => {
    const d: DatosApp = {
      tipo: "respuesta",
      urlInicial: "https://a.com/",
      status: 403,
      urlFinal: "https://a.com/",
      saltos: [{ url: "https://a.com/", status: 403 }],
    };
    const r = comprobarAppPublica(d);
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain("403");
  });

  it("fallo: redirige al login de Vercel (aunque el login responda 200)", () => {
    const login = "https://vercel.com/login?next=%2Fsso-api";
    const r = comprobarAppPublica(respuesta(200, [{ url: APP, status: 302 }, { url: login, status: 200 }], login));
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain(PISTA_PROTECCION);
  });

  it("fallo: _vercel_sso en la cadena de saltos", () => {
    const sso = "https://criba.vercel.app/?_vercel_sso_nonce=abc";
    const r = comprobarAppPublica(respuesta(200, [{ url: APP, status: 307 }, { url: sso, status: 200 }], sso));
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain(PISTA_PROTECCION);
  });

  it("fallo: error 500", () => {
    const r = comprobarAppPublica(respuesta(500));
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain("500");
  });

  it("fallo: timeout", () => {
    const r = comprobarAppPublica({
      tipo: "error",
      urlInicial: APP,
      error: { tipo: "timeout", mensaje: "La web no respondió en 8 segundos.", url: APP },
    });
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain("8 segundos");
    expect(r.evidencia).toContain(`URL: ${APP}`);
  });

  it("fallo: URL bloqueada por SSRF", () => {
    const r = comprobarAppPublica({
      tipo: "error",
      urlInicial: "https://localhost/",
      error: { tipo: "bloqueado", mensaje: "No se permiten direcciones locales (localhost)." },
    });
    expect(r.estado).toBe("fallo");
    expect(r.mensaje).toContain("https://");
    expect(r.evidencia).toContain("URL: https://localhost/");
  });
});
