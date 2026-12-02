import { describe, expect, it } from "vitest";
import {
  MENSAJE_CREDENCIALES,
  MENSAJE_DEMASIADOS_INTENTOS,
  MENSAJE_SERVICIO,
  mensajeErrorLogin,
  validarLogin,
} from "./login";

describe("validarLogin", () => {
  it("acepta un email y una contraseña válidos y recorta espacios del email", () => {
    const r = validarLogin({ email: "  ana@empresa.com ", password: "secreto" });
    expect(r).toEqual({ ok: true, datos: { email: "ana@empresa.com", password: "secreto" } });
  });

  it("pide los dos campos si llegan vacíos", () => {
    const r = validarLogin({ email: "", password: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.email).toBe("Escribe tu email.");
      expect(r.errores.password).toBe("Escribe tu contraseña.");
    }
  });

  it("rechaza un email mal escrito con el error junto a ese campo", () => {
    const r = validarLogin({ email: "no-es-un-email", password: "x" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.email).toMatch(/email válido/);
      expect(r.errores.password).toBeUndefined();
    }
  });

  it("trata valores que no son texto (null o archivos) como vacíos", () => {
    const r = validarLogin({ email: null, password: 123 });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errores.email).toBe("Escribe tu email.");
      expect(r.errores.password).toBe("Escribe tu contraseña.");
    }
  });

  it("rechaza contraseñas desmesuradas", () => {
    const r = validarLogin({ email: "ana@empresa.com", password: "a".repeat(201) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errores.password).toMatch(/demasiado larga/);
  });
});

describe("mensajeErrorLogin", () => {
  it("credenciales incorrectas dan un mensaje genérico", () => {
    expect(mensajeErrorLogin({ status: 400, code: "invalid_credentials" })).toBe(
      MENSAJE_CREDENCIALES,
    );
  });

  it("no revela si el email existe pero no está confirmado", () => {
    expect(mensajeErrorLogin({ status: 400, code: "email_not_confirmed" })).toBe(
      MENSAJE_CREDENCIALES,
    );
  });

  it("el límite de intentos tiene su propio mensaje", () => {
    expect(mensajeErrorLogin({ status: 429, code: "over_request_rate_limit" })).toBe(
      MENSAJE_DEMASIADOS_INTENTOS,
    );
  });

  it("errores de red o del servidor muestran el mensaje de servicio", () => {
    expect(mensajeErrorLogin({ status: 0 })).toBe(MENSAJE_SERVICIO);
    expect(mensajeErrorLogin({})).toBe(MENSAJE_SERVICIO);
    expect(mensajeErrorLogin({ status: 500, code: "unexpected_failure" })).toBe(MENSAJE_SERVICIO);
    expect(mensajeErrorLogin({ status: 503 })).toBe(MENSAJE_SERVICIO);
  });
});
