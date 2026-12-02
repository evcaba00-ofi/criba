import { createServerClient } from "@supabase/ssr";
import { describe, expect, it, vi } from "vitest";
import { cerrarSesionLocal, esCookieDeSesion } from "./cierre-sesion";

const URL_SUPABASE = "https://ejemplo.supabase.co";
const COOKIE = "sb-ejemplo-auth-token";

function base64url(texto: string): string {
  return Buffer.from(texto, "utf8").toString("base64url");
}

/** Sesión falsa pero vigente (no hace falta refrescarla), como la guarda @supabase/ssr. */
function cookieSesionVigente(): string {
  const ahora = Math.floor(Date.now() / 1000);
  const jwt = [
    base64url(JSON.stringify({ alg: "HS256", typ: "JWT" })),
    base64url(JSON.stringify({ sub: "usuario-1", exp: ahora + 3600, role: "authenticated" })),
    "firma",
  ].join(".");
  const sesion = {
    access_token: jwt,
    refresh_token: "refresco",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: ahora + 3600,
    user: { id: "usuario-1", aud: "authenticated", email: "ana@empresa.com" },
  };
  return `base64-${base64url(JSON.stringify(sesion))}`;
}

describe("esCookieDeSesion", () => {
  it("reconoce las cookies de sesión de Supabase y sus trozos", () => {
    expect(esCookieDeSesion(COOKIE)).toBe(true);
    expect(esCookieDeSesion(`${COOKIE}.0`)).toBe(true);
    expect(esCookieDeSesion(`${COOKIE}.12`)).toBe(true);
    expect(esCookieDeSesion(`${COOKIE}-code-verifier`)).toBe(true);
  });

  it("no toca otras cookies", () => {
    expect(esCookieDeSesion("preferencias")).toBe(false);
    expect(esCookieDeSesion("sb-ejemplo-otra")).toBe(false);
    expect(esCookieDeSesion(`${COOKIE}.x`)).toBe(false);
  });
});

describe("cerrarSesionLocal", () => {
  it("borra la cookie de sesión aunque Supabase no responda (sin red)", async () => {
    const fetchSinRed = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    const escritas: { name: string; value: string; maxAge?: number }[] = [];
    const supabase = createServerClient(URL_SUPABASE, "clave-falsa", {
      global: { fetch: fetchSinRed },
      cookies: {
        getAll: () => [{ name: COOKIE, value: cookieSesionVigente() }],
        setAll: (cookies) => {
          for (const { name, value, options } of cookies) {
            escritas.push({ name, value, maxAge: options.maxAge });
          }
        },
      },
    });
    const borradoManual = vi.fn();

    await cerrarSesionLocal(supabase.auth, borradoManual);

    // La revocación en el servidor se intentó y falló por red…
    expect(fetchSinRed).toHaveBeenCalled();
    // …pero la librería ya había borrado la cookie de sesión.
    expect(escritas).toContainEqual({ name: COOKIE, value: "", maxAge: 0 });
  });

  it("si signOut devuelve error, borra las cookies a mano", async () => {
    const borradoManual = vi.fn();
    const hizoFalta = await cerrarSesionLocal(
      { signOut: async () => ({ error: new Error("sin red") }) },
      borradoManual,
    );
    expect(hizoFalta).toBe(true);
    expect(borradoManual).toHaveBeenCalledOnce();
  });

  it("si signOut lanza, borra las cookies a mano y no propaga el error", async () => {
    const borradoManual = vi.fn();
    const hizoFalta = await cerrarSesionLocal(
      {
        signOut: async () => {
          throw new Error("inesperado");
        },
      },
      borradoManual,
    );
    expect(hizoFalta).toBe(true);
    expect(borradoManual).toHaveBeenCalledOnce();
  });

  it("si todo va bien, no hace borrado manual y pide alcance local", async () => {
    const signOut = vi.fn(async () => ({ error: null }));
    const borradoManual = vi.fn();
    const hizoFalta = await cerrarSesionLocal({ signOut }, borradoManual);
    expect(hizoFalta).toBe(false);
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(borradoManual).not.toHaveBeenCalled();
  });
});
