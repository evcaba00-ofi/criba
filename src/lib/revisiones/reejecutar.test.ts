import { type Mock, describe, expect, it, vi } from "vitest";
import type { InformeRevision } from "../checks/revision";
import type { ResultadoCheck } from "../types";
import { MENSAJE_TIEMPO } from "./plazo";
import {
  type DependenciasReejecutar,
  MENSAJE_ACTUALIZAR,
  MENSAJE_LEER,
  MENSAJE_NO_ENCONTRADA,
  MENSAJE_URLS_INVALIDAS,
  reejecutarRevisionConDependencias,
} from "./reejecutar";
import { esUuid, validarUrlsRevision } from "./validacion";

const ID = "3f0c2b1e-8a4d-4c3b-9e2f-1a2b3c4d5e6f";
const URLS = { url_app: "https://ana.vercel.app", url_repo: "https://github.com/ana/app" };

const CHECK: ResultadoCheck = { id: "C1", titulo: "App pública", estado: "ok", mensaje: "Bien", evidencia: ["HTTP 200"] };
const INFORME: InformeRevision = { resultado: [CHECK], puntuacion: 10, semaforo: "verde" };

type Leer = DependenciasReejecutar["leer"];
type Ejecutar = DependenciasReejecutar["ejecutar"];
type Actualizar = DependenciasReejecutar["actualizar"];

function deps(
  cambios: { leer?: Mock<Leer>; ejecutar?: Mock<Ejecutar>; actualizar?: Mock<Actualizar>; plazoMs?: number } = {},
) {
  return {
    leer: cambios.leer ?? vi.fn<Leer>(async () => ({ ok: true, valor: URLS })),
    ejecutar: cambios.ejecutar ?? vi.fn<Ejecutar>(async () => INFORME),
    actualizar: cambios.actualizar ?? vi.fn<Actualizar>(async () => ({ ok: true, valor: null })),
    plazoMs: cambios.plazoMs,
    tiempoMaximoMs: 5_000,
  };
}

describe("reejecutarRevisionConDependencias", () => {
  it("ok → lee las URLs, ejecuta con plazo y actualiza la misma fila", async () => {
    const d = deps();
    const r = await reejecutarRevisionConDependencias(ID, d);
    expect(r).toEqual({ ok: true, id: ID });
    expect(d.leer).toHaveBeenCalledWith(ID);
    expect(d.ejecutar).toHaveBeenCalledWith(
      { urlApp: URLS.url_app, urlRepo: URLS.url_repo },
      expect.any(AbortSignal),
    );
    expect(d.actualizar).toHaveBeenCalledWith(ID, { resultado: [CHECK], puntuacion: 10, semaforo: "verde" });
  });

  it("id no válido → no encontrada, sin tocar la base de datos", async () => {
    const d = deps();
    for (const id of ["nueva", "1", null, `${ID}x`, "' or 1=1 --"]) {
      expect(await reejecutarRevisionConDependencias(id, d)).toEqual({ ok: false, mensaje: MENSAJE_NO_ENCONTRADA });
    }
    expect(d.leer).not.toHaveBeenCalled();
  });

  it("fila no encontrada (borrada o de otro usuario) → mensaje claro, no ejecuta", async () => {
    const d = deps({ leer: vi.fn<Leer>(async () => ({ ok: false, tipo: "no_encontrada" })) });
    expect(await reejecutarRevisionConDependencias(ID, d)).toEqual({ ok: false, mensaje: MENSAJE_NO_ENCONTRADA });
    expect(d.ejecutar).not.toHaveBeenCalled();
  });

  it("error de Supabase al leer → su mensaje; si lanza, mensaje general", async () => {
    const conError = deps({ leer: vi.fn<Leer>(async () => ({ ok: false, tipo: "error", mensaje: "X" })) });
    expect(await reejecutarRevisionConDependencias(ID, conError)).toEqual({ ok: false, mensaje: "X" });
    const lanza = deps({
      leer: vi.fn<Leer>(async () => {
        throw new Error("boom");
      }),
    });
    expect(await reejecutarRevisionConDependencias(ID, lanza)).toEqual({ ok: false, mensaje: MENSAJE_LEER });
  });

  it("URLs guardadas no válidas → no ejecuta", async () => {
    const d = deps({
      leer: vi.fn<Leer>(async () => ({ ok: true, valor: { url_app: "http://x.com", url_repo: URLS.url_repo } })),
    });
    expect(await reejecutarRevisionConDependencias(ID, d)).toEqual({ ok: false, mensaje: MENSAJE_URLS_INVALIDAS });
    expect(d.ejecutar).not.toHaveBeenCalled();
  });

  it("update de 0 filas → no es un éxito falso", async () => {
    const d = deps({ actualizar: vi.fn<Actualizar>(async () => ({ ok: false, tipo: "no_encontrada" })) });
    expect(await reejecutarRevisionConDependencias(ID, d)).toEqual({ ok: false, mensaje: MENSAJE_NO_ENCONTRADA });
  });

  it("error de Supabase al actualizar → su mensaje; si lanza, mensaje general", async () => {
    const conError = deps({
      actualizar: vi.fn<Actualizar>(async () => ({ ok: false, tipo: "error", mensaje: MENSAJE_ACTUALIZAR })),
    });
    expect(await reejecutarRevisionConDependencias(ID, conError)).toEqual({ ok: false, mensaje: MENSAJE_ACTUALIZAR });
    const lanza = deps({
      actualizar: vi.fn<Actualizar>(async () => {
        throw new Error("boom");
      }),
    });
    expect(await reejecutarRevisionConDependencias(ID, lanza)).toEqual({ ok: false, mensaje: MENSAJE_ACTUALIZAR });
  });

  it("plazo vencido → se guarda el informe con avisos transitorios que devuelve la revisión", async () => {
    const aviso: ResultadoCheck = { ...CHECK, id: "C4", estado: "aviso", mensaje: "GitHub está tardando demasiado…" };
    const parcial: InformeRevision = { resultado: [CHECK, aviso], puntuacion: 9.4, semaforo: "ambar" };
    let senal: AbortSignal | undefined;
    const d = deps({
      ejecutar: vi.fn<Ejecutar>(
        (_entrada, plazo) =>
          new Promise<InformeRevision>((resolver) => {
            senal = plazo;
            plazo.addEventListener("abort", () => resolver(parcial));
          }),
      ),
      plazoMs: 10,
    });
    expect(await reejecutarRevisionConDependencias(ID, d)).toEqual({ ok: true, id: ID });
    expect(senal?.aborted).toBe(true);
    expect(d.actualizar).toHaveBeenCalledWith(ID, { resultado: [CHECK, aviso], puntuacion: 9.4, semaforo: "ambar" });
  });

  it("si la revisión ignora el plazo, la red de seguridad responde sin actualizar", async () => {
    const d = { ...deps({ ejecutar: vi.fn<Ejecutar>(() => new Promise<InformeRevision>(() => {})), plazoMs: 5 }), tiempoMaximoMs: 10 };
    expect(await reejecutarRevisionConDependencias(ID, d)).toEqual({ ok: false, mensaje: MENSAJE_TIEMPO });
    expect(d.actualizar).not.toHaveBeenCalled();
  });
});

describe("esUuid", () => {
  it("acepta uuid en minúsculas o mayúsculas", () => {
    expect(esUuid(ID)).toBe(true);
    expect(esUuid(ID.toUpperCase())).toBe(true);
  });

  it("rechaza todo lo demás", () => {
    for (const v of ["", "nueva", "123", `${ID}0`, ID.replaceAll("-", ""), `{${ID}}`, ` ${ID}`, null, 1, undefined]) {
      expect(esUuid(v)).toBe(false);
    }
  });
});

describe("validarUrlsRevision", () => {
  it("acepta las URLs válidas y rechaza las que no lo son", () => {
    expect(validarUrlsRevision(URLS)).toEqual({ ok: true, ...URLS });
    expect(validarUrlsRevision({ ...URLS, url_repo: "https://gitlab.com/a/b" })).toEqual({ ok: false });
    expect(validarUrlsRevision({ url_app: null, url_repo: 3 })).toEqual({ ok: false });
  });
});
