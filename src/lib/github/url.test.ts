import { describe, expect, it } from "vitest";
import { parsearUrlGithub } from "./url";

describe("parsearUrlGithub", () => {
  it.each([
    ["https://github.com/acme/criba"],
    ["https://github.com/acme/criba/"],
    ["https://github.com/acme/criba.git"],
    ["https://github.com/acme/criba/tree/main"],
    ["https://github.com/acme/criba/blob/main/README.md"],
    ["https://www.github.com/acme/criba"],
    ["  https://GitHub.com/acme/criba  "],
  ])("extrae owner y repo de %s", (url) => {
    const r = parsearUrlGithub(url);
    expect(r).toEqual({ ok: true, valor: { owner: "acme", repo: "criba" } });
  });

  it("conserva puntos, guiones y guiones bajos del nombre", () => {
    const r = parsearUrlGithub("https://github.com/mi-org/mi_repo.v2");
    expect(r).toEqual({ ok: true, valor: { owner: "mi-org", repo: "mi_repo.v2" } });
  });

  it.each([
    ["no es url"],
    ["http://github.com/acme/criba"],
    ["https://gitlab.com/acme/criba"],
    ["https://github.com.evil.com/acme/criba"],
    ["https://github.com/acme"],
    ["https://github.com/"],
    ["https://user:pass@github.com/acme/criba"],
    ["https://github.com/acme/.."],
  ])("rechaza %s", (url) => {
    const r = parsearUrlGithub(url);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("url_no_github");
      expect(r.error.mensaje).toContain("No es una URL de GitHub");
    }
  });
});
