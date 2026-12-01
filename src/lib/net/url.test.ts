import { describe, expect, it } from "vitest";
import { validarUrl } from "./url";
import { type ResolverDns, validarDestino } from "./destino";

const publico: ResolverDns = async () => [{ address: "76.76.21.21", family: 4 }];

describe("validarUrl", () => {
  it.each([
    ["https://proyecto.vercel.app"],
    ["https://ejemplo.com/ruta?x=1"],
    ["https://ejemplo.com:443/"],
    ["  https://ejemplo.com  "],
  ])("acepta %s", (url) => {
    expect(validarUrl(url).ok).toBe(true);
  });

  it.each([
    ["", "Escribe una URL."],
    ["no es una url", "no es válida"],
    ["http://ejemplo.com", "https://"],
    ["ftp://ejemplo.com", "https://"],
    ["file:///etc/passwd", "https://"],
    ["javascript:alert(1)", "https://"],
    ["https://usuario:clave@ejemplo.com", "usuario ni contraseña"],
    ["https://usuario@ejemplo.com", "usuario ni contraseña"],
    ["https://ejemplo.com:8080", "puerto"],
  ])("rechaza %s con un mensaje claro", (url, fragmento) => {
    const r = validarUrl(url);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("url_invalida");
      expect(r.error.mensaje).toContain(fragmento);
    }
  });

  it.each([
    ["https://localhost"],
    ["https://LOCALHOST./"],
    ["https://app.localhost"],
    ["https://127.0.0.1"],
    ["https://0x7f.1"],
    ["https://2130706433"],
    ["https://10.1.2.3"],
    ["https://172.20.0.1"],
    ["https://192.168.0.10"],
    ["https://169.254.169.254/latest/meta-data"],
    ["https://0.0.0.0"],
    ["https://[::1]"],
    ["https://[::]"],
    ["https://[fd00::1]"],
    ["https://[fe80::1]"],
    ["https://[::ffff:127.0.0.1]"],
    ["https://[::ffff:192.168.1.1]"],
    ["https://[::ffff:0:7f00:1]/"],
  ])("bloquea el destino local o privado %s", (url) => {
    const r = validarUrl(url);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.tipo).toBe("bloqueado");
  });

  it("permite una IP pública literal", () => {
    expect(validarUrl("https://8.8.8.8").ok).toBe(true);
  });
});

describe("validarDestino (DNS simulado)", () => {
  it("acepta un dominio que resuelve a IPs públicas", async () => {
    const r = await validarDestino("https://proyecto.vercel.app", publico);
    expect(r.ok).toBe(true);
  });

  it("bloquea un dominio que resuelve a una IP privada", async () => {
    const r = await validarDestino("https://trampa.ejemplo.com", async () => [{ address: "10.0.0.5", family: 4 }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.tipo).toBe("bloqueado");
  });

  it("bloquea si CUALQUIERA de las IPs resueltas es privada", async () => {
    const r = await validarDestino("https://mixto.ejemplo.com", async () => [
      { address: "76.76.21.21", family: 4 },
      { address: "::ffff:127.0.0.1", family: 6 },
    ]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.tipo).toBe("bloqueado");
  });

  it("bloquea un dominio que resuelve a IPv6 local", async () => {
    const r = await validarDestino("https://v6.ejemplo.com", async () => [{ address: "::1", family: 6 }]);
    expect(r.ok).toBe(false);
  });

  it("no consulta el DNS para IPs literales", async () => {
    let llamadas = 0;
    const r = await validarDestino("https://8.8.8.8", async () => {
      llamadas++;
      return [];
    });
    expect(r.ok).toBe(true);
    expect(llamadas).toBe(0);
  });

  it("devuelve un error de DNS legible si el dominio no existe", async () => {
    const r = await validarDestino("https://no-existe.ejemplo", async () => {
      throw Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" });
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("dns");
      expect(r.error.mensaje).toBe("El dominio no existe o no tiene dirección asociada.");
    }
  });

  it("devuelve error si el DNS no da ninguna IP", async () => {
    const r = await validarDestino("https://vacio.ejemplo.com", async () => []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.tipo).toBe("dns");
  });

  it("devuelve un error de timeout si el DNS no responde", async () => {
    const nuncaResponde: ResolverDns = () => new Promise(() => undefined);
    const r = await validarDestino("https://colgado.ejemplo.com", nuncaResponde, 20);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.tipo).toBe("timeout");
      expect(r.error.mensaje).toBe("El DNS no respondió en 8 segundos.");
    }
  });

  it("no consulta el DNS si la URL ya es inválida", async () => {
    let llamadas = 0;
    const r = await validarDestino("http://ejemplo.com", async () => {
      llamadas++;
      return [];
    });
    expect(r.ok).toBe(false);
    expect(llamadas).toBe(0);
  });
});
