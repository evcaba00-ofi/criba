import { describe, expect, it } from "vitest";
import { esIpPrivada, expandirIpv6 } from "./ip";

describe("esIpPrivada — IPv4", () => {
  it.each([
    ["127.0.0.1"],
    ["127.255.255.254"],
    ["10.0.0.1"],
    ["10.255.255.255"],
    ["172.16.0.1"],
    ["172.31.255.255"],
    ["192.168.1.1"],
    ["169.254.169.254"],
    ["0.0.0.0"],
    ["0.1.2.3"],
    ["100.64.0.1"],
    ["224.0.0.1"],
    ["255.255.255.255"],
  ])("bloquea %s", (ip) => {
    expect(esIpPrivada(ip)).toBe(true);
  });

  it.each([["8.8.8.8"], ["76.76.21.21"], ["172.15.255.255"], ["172.32.0.1"], ["192.169.0.1"], ["11.0.0.1"]])(
    "permite la IP pública %s",
    (ip) => {
      expect(esIpPrivada(ip)).toBe(false);
    },
  );
});

describe("esIpPrivada — IPv6", () => {
  it.each([
    ["::1"],
    ["::"],
    ["[::1]"],
    ["fc00::1"],
    ["fd12:3456:789a::1"],
    ["fe80::1"],
    ["fe80::1%eth0"],
    ["febf::1"],
    ["ff02::1"],
    ["::ffff:127.0.0.1"],
    ["::ffff:7f00:1"],
    ["::ffff:10.0.0.1"],
    ["::ffff:192.168.0.1"],
    ["::ffff:a9fe:a9fe"],
    ["::ffff:0:7f00:1"],
    ["::ffff:0:10.0.0.1"],
    ["[::ffff:0:a9fe:a9fe]"],
    ["64:ff9b::10.0.0.1"],
    ["2002:7f00:1::"],
  ])("bloquea %s", (ip) => {
    expect(esIpPrivada(ip)).toBe(true);
  });

  it.each([["2606:4700:4700::1111"], ["2001:4860:4860::8888"], ["::ffff:8.8.8.8"], ["::ffff:0:8.8.8.8"], ["2a00::1"]])(
    "permite la IP pública %s",
    (ip) => {
      expect(esIpPrivada(ip)).toBe(false);
    },
  );

  it("trata como privado lo que no es una IP", () => {
    expect(esIpPrivada("no-es-ip")).toBe(true);
  });

  it("expande correctamente una IPv6 abreviada", () => {
    expect(expandirIpv6("2001:db8::1")).toEqual([0x2001, 0xdb8, 0, 0, 0, 0, 0, 1]);
    expect(expandirIpv6("::ffff:1.2.3.4")).toEqual([0, 0, 0, 0, 0, 0xffff, 0x102, 0x304]);
    expect(expandirIpv6("1::2::3")).toBeNull();
  });
});
