import { MAX_BYTES } from "./errores";

export interface CuerpoLeido {
  texto: string;
  /** `true` si el cuerpo superaba el límite y se ha cortado. */
  truncado: boolean;
  bytes: number;
}

/**
 * Lee el cuerpo de una respuesta como texto, como máximo `maxBytes` (D-07).
 * Lee el stream y corta: no se fía de `content-length`. Puede lanzar si la
 * conexión se corta o vence el timeout; el llamador lo captura.
 */
export async function leerCuerpoLimitado(
  respuesta: Response,
  maxBytes: number = MAX_BYTES,
): Promise<CuerpoLeido> {
  if (respuesta.body === null) return { texto: "", truncado: false, bytes: 0 };

  const lector = respuesta.body.getReader();
  const trozos: Uint8Array[] = [];
  let bytes = 0;
  let truncado = false;

  while (true) {
    const { done, value } = await lector.read();
    if (done) break;
    const restante = maxBytes - bytes;
    if (value.byteLength > restante) {
      trozos.push(value.subarray(0, restante));
      bytes += restante;
      truncado = true;
      break;
    }
    trozos.push(value);
    bytes += value.byteLength;
  }

  if (truncado) {
    // Se cancela el resto de la descarga; un fallo al cancelar no importa.
    await lector.cancel().catch(() => undefined);
  }

  const total = new Uint8Array(bytes);
  let posicion = 0;
  for (const trozo of trozos) {
    total.set(trozo, posicion);
    posicion += trozo.byteLength;
  }
  // `fatal: false`: un carácter multibyte cortado al final se sustituye, no rompe.
  return { texto: new TextDecoder("utf-8").decode(total), truncado, bytes };
}
