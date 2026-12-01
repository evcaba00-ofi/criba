import { describe, expect, it } from "vitest";
import { leerCuerpoLimitado } from "./cuerpo";

describe("leerCuerpoLimitado", () => {
  it("lee entero un cuerpo pequeño", async () => {
    const r = await leerCuerpoLimitado(new Response("hola ñ"));
    expect(r).toEqual({ texto: "hola ñ", truncado: false, bytes: 7 });
  });

  it("corta exactamente en el límite indicado", async () => {
    const r = await leerCuerpoLimitado(new Response("a".repeat(50)), 10);
    expect(r.texto).toBe("a".repeat(10));
    expect(r.truncado).toBe(true);
    expect(r.bytes).toBe(10);
  });

  it("no marca como truncado un cuerpo del tamaño justo", async () => {
    const r = await leerCuerpoLimitado(new Response("a".repeat(10)), 10);
    expect(r.truncado).toBe(false);
  });

  it("devuelve vacío si no hay cuerpo", async () => {
    const r = await leerCuerpoLimitado(new Response(null, { status: 204 }));
    expect(r).toEqual({ texto: "", truncado: false, bytes: 0 });
  });
});
