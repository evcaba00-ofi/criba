import { type Mock, describe, expect, it, vi } from "vitest";
import type { InformeRevision } from "../checks/revision";
import type { ResultadoCheck } from "../types";
import {
  MENSAJE_GUARDAR,
  MENSAJE_INESPERADO,
  MENSAJE_SESION,
  MENSAJE_TIEMPO,
  type DependenciasCrear,
  crearRevisionConDependencias,
  mensajeErrorGuardar,
} from "./crear";

const ENTRADA = {
  candidato: "Ana Pérez",
  url_app: "https://proyecto.vercel.app",
  url_repo: "https://github.com/ana/proyecto",
  notas: "",
};

const CHECK: ResultadoCheck = {
  id: "C1",
  titulo: "App pública",
  estado: "ok",
  mensaje: "La app responde.",
  evidencia: ["HTTP 200"],
};

const INFORME: InformeRevision = { resultado: [CHECK], puntuacion: 10, semaforo: "verde" };

type Ejecutar = DependenciasCrear["ejecutar"];
type Guardar = DependenciasCrear["guardar"];

function deps(
  cambios: {
    ejecutar?: Mock<Ejecutar>;
    guardar?: Mock<Guardar>;
    plazoMs?: number;
    tiempoMaximoMs?: number;
  } = {},
) {
  return {
    ejecutar: cambios.ejecutar ?? vi.fn<Ejecutar>(async () => INFORME),
    guardar: cambios.guardar ?? vi.fn<Guardar>(async () => ({ ok: true, id: "id-1" })),
    plazoMs: cambios.plazoMs,
    tiempoMaximoMs: cambios.tiempoMaximoMs,
  };
}

describe("crearRevisionConDependencias", () => {
  it("con datos válidos ejecuta la revisión y guarda la fila sin user_id", async () => {
    const d = deps();
    const r = await crearRevisionConDependencias(ENTRADA, d);
    expect(r).toEqual({ ok: true, id: "id-1" });
    expect(d.ejecutar).toHaveBeenCalledWith(
      { urlApp: ENTRADA.url_app, urlRepo: ENTRADA.url_repo },
      expect.any(AbortSignal),
    );
    const fila = d.guardar.mock.calls[0]?.[0];
    expect(fila).toEqual({
      candidato: "Ana Pérez",
      url_app: ENTRADA.url_app,
      url_repo: ENTRADA.url_repo,
      notas: null,
      resultado: [CHECK],
      puntuacion: 10,
      semaforo: "verde",
    });
    expect(fila).not.toHaveProperty("user_id");
  });

  it("con datos inválidos devuelve errores por campo y lo escrito, sin revisar ni guardar", async () => {
    const d = deps();
    const r = await crearRevisionConDependencias(
      { ...ENTRADA, candidato: "<script>alert(1)</script>", url_app: "http://x.com" },
      d,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.estado.errores?.url_app).toMatch(/https/);
      expect(r.estado.valores?.candidato).toBe("<script>alert(1)</script>");
      expect(r.estado.valores?.url_app).toBe("http://x.com");
    }
    expect(d.ejecutar).not.toHaveBeenCalled();
    expect(d.guardar).not.toHaveBeenCalled();
  });

  it("si Supabase devuelve un error, muestra su mensaje y conserva lo escrito", async () => {
    const d = deps({
      guardar: vi.fn<DependenciasCrear["guardar"]>(async () => ({ ok: false, mensaje: MENSAJE_GUARDAR })),
    });
    const r = await crearRevisionConDependencias({ ...ENTRADA, notas: "nota" }, d);
    expect(r).toEqual({
      ok: false,
      estado: { mensaje: MENSAJE_GUARDAR, valores: { ...ENTRADA, notas: "nota" } },
    });
  });

  it("si guardar lanza una excepción, devuelve un mensaje general", async () => {
    const d = deps({
      guardar: vi.fn<DependenciasCrear["guardar"]>(async () => {
        throw new Error("boom");
      }),
    });
    const r = await crearRevisionConDependencias(ENTRADA, d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.estado.mensaje).toBe(MENSAJE_GUARDAR);
  });

  it("si la revisión lanza, devuelve un mensaje claro y no guarda", async () => {
    const d = deps({
      ejecutar: vi.fn<DependenciasCrear["ejecutar"]>(async () => {
        throw new Error("inesperado");
      }),
    });
    const r = await crearRevisionConDependencias(ENTRADA, d);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.estado.mensaje).toBe(MENSAJE_INESPERADO);
    expect(d.guardar).not.toHaveBeenCalled();
  });

  it("al vencer el plazo aborta la señal y guarda el informe que devuelve la revisión", async () => {
    const parcial: InformeRevision = { ...INFORME, resultado: [{ ...CHECK, estado: "aviso" }], semaforo: "ambar" };
    let senal: AbortSignal | undefined;
    const d = deps({
      // Como `ejecutarRevision`: no termina hasta que se aborta el plazo.
      ejecutar: vi.fn<Ejecutar>(
        (_entrada, plazo) =>
          new Promise<InformeRevision>((resolver) => {
            senal = plazo;
            plazo.addEventListener("abort", () => resolver(parcial));
          }),
      ),
      plazoMs: 10,
      tiempoMaximoMs: 5_000,
    });
    const r = await crearRevisionConDependencias(ENTRADA, d);
    expect(r).toEqual({ ok: true, id: "id-1" });
    expect(senal?.aborted).toBe(true);
    expect(d.guardar.mock.calls[0]?.[0].semaforo).toBe("ambar");
  });

  it("si la revisión termina a tiempo, no aborta la señal", async () => {
    const d = deps({ plazoMs: 5_000 });
    await crearRevisionConDependencias(ENTRADA, d);
    expect(d.ejecutar.mock.calls[0]?.[1].aborted).toBe(false);
  });

  it("red de seguridad: si la revisión ignora el plazo, avisa sin guardar ni perder lo escrito", async () => {
    const d = deps({
      ejecutar: vi.fn<Ejecutar>(() => new Promise<InformeRevision>(() => {})),
      plazoMs: 5,
      tiempoMaximoMs: 10,
    });
    const r = await crearRevisionConDependencias(ENTRADA, d);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.estado.mensaje).toBe(MENSAJE_TIEMPO);
      expect(r.estado.valores?.candidato).toBe("Ana Pérez");
    }
    expect(d.guardar).not.toHaveBeenCalled();
  });

  it("quita caracteres nulos de los textos externos antes de guardar", async () => {
    const sucio: ResultadoCheck = { ...CHECK, mensaje: "a\u0000b", evidencia: ["x\u0000"] };
    const d = deps({
      ejecutar: vi.fn<DependenciasCrear["ejecutar"]>(async () => ({ ...INFORME, resultado: [sucio] })),
    });
    await crearRevisionConDependencias(ENTRADA, d);
    const fila = d.guardar.mock.calls[0]?.[0];
    expect(fila?.resultado[0]).toMatchObject({ mensaje: "ab", evidencia: ["x"] });
  });
});

describe("mensajeErrorGuardar", () => {
  it("sin sesión válida pide volver a entrar", () => {
    expect(mensajeErrorGuardar({ code: "42501" })).toBe(MENSAJE_SESION);
    expect(mensajeErrorGuardar({ code: "PGRST301" })).toBe(MENSAJE_SESION);
    expect(mensajeErrorGuardar({ status: 401 })).toBe(MENSAJE_SESION);
  });

  it("cualquier otro error da el mensaje general", () => {
    expect(mensajeErrorGuardar({ code: "23514", status: 400 })).toBe(MENSAJE_GUARDAR);
    expect(mensajeErrorGuardar({})).toBe(MENSAJE_GUARDAR);
  });
});
