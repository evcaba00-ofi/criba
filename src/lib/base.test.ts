import { afterEach, describe, expect, it, vi } from "vitest";
import { CHECK_IDS, esCheckId, esEstadoCheck } from "@/lib/types";
import { EnvError, getSupabasePublicEnv } from "@/lib/env";
import { getGithubToken } from "@/lib/env.server";

describe("tipos compartidos", () => {
  it("define las 8 comprobaciones C1–C8", () => {
    expect(CHECK_IDS).toEqual(["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8"]);
  });

  it("reconoce ids y estados válidos", () => {
    expect(esCheckId("C3")).toBe(true);
    expect(esCheckId("C9")).toBe(false);
    expect(esEstadoCheck("aviso")).toBe(true);
    expect(esEstadoCheck("error")).toBe(false);
  });
});

describe("variables de entorno", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("devuelve la configuración pública de Supabase", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ejemplo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "clave-anon-de-prueba");
    expect(getSupabasePublicEnv()).toEqual({
      url: "https://ejemplo.supabase.co",
      anonKey: "clave-anon-de-prueba",
    });
  });

  it("lanza un error claro si falta una variable", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(() => getSupabasePublicEnv()).toThrow(EnvError);
  });

  it("GITHUB_TOKEN es opcional", () => {
    vi.stubEnv("GITHUB_TOKEN", "");
    expect(getGithubToken()).toBeUndefined();
    vi.stubEnv("GITHUB_TOKEN", "valor-de-prueba");
    expect(getGithubToken()).toBe("valor-de-prueba");
  });
});
