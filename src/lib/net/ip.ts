import { isIP } from "node:net";

/**
 * Detección de IPs privadas, locales o reservadas (protección SSRF, D-03).
 * Trabaja con el texto de la IP ya normalizado (sin corchetes).
 */

type Rango4 = readonly [base: string, prefijo: number];

/** Rangos IPv4 bloqueados. Además de los de D-03 se añaden otros no enrutables. */
const RANGOS_IPV4: readonly Rango4[] = [
  ["0.0.0.0", 8], // "esta red"
  ["10.0.0.0", 8], // privada
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local (metadatos de nube)
  ["172.16.0.0", 12], // privada
  ["192.0.0.0", 24], // reservada IETF
  ["192.168.0.0", 16], // privada
  ["198.18.0.0", 15], // pruebas de rendimiento
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reservada + broadcast
];

function ipv4ANumero(ip: string): number | null {
  const partes = ip.split(".");
  if (partes.length !== 4) return null;
  let valor = 0;
  for (const parte of partes) {
    if (!/^\d{1,3}$/.test(parte)) return null;
    const n = Number(parte);
    if (n > 255) return null;
    valor = valor * 256 + n;
  }
  return valor;
}

function enRango4(valor: number, [base, prefijo]: Rango4): boolean {
  const baseNum = ipv4ANumero(base);
  if (baseNum === null) return false;
  const tam = 2 ** (32 - prefijo);
  return Math.floor(valor / tam) === Math.floor(baseNum / tam);
}

export function esIpv4Privada(ip: string): boolean {
  const valor = ipv4ANumero(ip);
  if (valor === null) return true; // ante la duda, bloquear
  return RANGOS_IPV4.some((rango) => enRango4(valor, rango));
}

/** Expande una IPv6 (admite `::` y sufijo IPv4) a 8 grupos de 16 bits. */
export function expandirIpv6(ip: string): number[] | null {
  let texto = ip.toLowerCase();
  const zona = texto.indexOf("%");
  if (zona !== -1) texto = texto.slice(0, zona);

  const ultimo = texto.lastIndexOf(":");
  const cola = texto.slice(ultimo + 1);
  if (cola.includes(".")) {
    const v4 = ipv4ANumero(cola);
    if (v4 === null) return null;
    const alto = Math.floor(v4 / 65536).toString(16);
    const bajo = (v4 % 65536).toString(16);
    texto = `${texto.slice(0, ultimo + 1)}${alto}:${bajo}`;
  }

  const mitades = texto.split("::");
  if (mitades.length > 2) return null;
  const leer = (s: string): string[] => (s === "" ? [] : s.split(":"));
  const izquierda = leer(mitades[0]);
  const derecha = mitades.length === 2 ? leer(mitades[1]) : [];
  const faltan = 8 - izquierda.length - derecha.length;
  if (mitades.length === 1 && faltan !== 0) return null;
  if (mitades.length === 2 && faltan < 1) return null;

  const grupos = [...izquierda, ...Array<string>(Math.max(faltan, 0)).fill("0"), ...derecha];
  const numeros: number[] = [];
  for (const grupo of grupos) {
    if (!/^[0-9a-f]{1,4}$/.test(grupo)) return null;
    numeros.push(parseInt(grupo, 16));
  }
  return numeros.length === 8 ? numeros : null;
}

function ipv4Embebida(alto: number, bajo: number): string {
  return [alto >> 8, alto & 255, bajo >> 8, bajo & 255].join(".");
}

export function esIpv6Privada(ip: string): boolean {
  const g = expandirIpv6(ip);
  if (g === null) return true; // ante la duda, bloquear

  const primerosCeros = (n: number) => g.slice(0, n).every((x) => x === 0);
  // :: (sin especificar) y ::1 (loopback)
  if (primerosCeros(7) && (g[7] === 0 || g[7] === 1)) return true;
  // ::ffff:a.b.c.d (mapeada) y ::a.b.c.d (compatible, obsoleta)
  if (primerosCeros(5) && (g[5] === 0xffff || g[5] === 0)) {
    return esIpv4Privada(ipv4Embebida(g[6], g[7]));
  }
  // ::ffff:0:a.b.c.d (::ffff:0:0/96, SIIT)
  if (primerosCeros(4) && g[4] === 0xffff && g[5] === 0) {
    return esIpv4Privada(ipv4Embebida(g[6], g[7]));
  }
  // 64:ff9b::/96 (NAT64): se valida la IPv4 embebida
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return esIpv4Privada(ipv4Embebida(g[6], g[7]));
  }
  // 2002::/16 (6to4): IPv4 embebida en los grupos 1 y 2
  if (g[0] === 0x2002) return esIpv4Privada(ipv4Embebida(g[1], g[2]));
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 (ULA)
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 (link-local)
  if ((g[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 (site-local, obsoleta)
  if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 (multicast)
  return false;
}

/** `true` si el texto es una IP (v4 o v6) privada, local o reservada. */
export function esIpPrivada(ip: string): boolean {
  const limpia = ip.replace(/^\[|\]$/g, "");
  const version = isIP(limpia.split("%")[0]);
  if (version === 4) return esIpv4Privada(limpia);
  if (version === 6) return esIpv6Privada(limpia);
  return true; // no es una IP válida: no se puede confiar en ella
}
