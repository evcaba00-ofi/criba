import type { ResultadoCheck } from "../types";
import { type ArchivoRepo, esRutaIgnorada, mensajeLimite, minutosLimiteEn, nombreBase, resultado } from "./comun";
import { esMdDeAgente } from "./seleccion";

/**
 * C5 — Directrices de testing. Pura.
 *
 * Heurística:
 * 1. Un `.md` en cualquier carpeta (fuera de node_modules) cuyo nombre
 *    contenga «directrices», «guidelines», «testing», «quality» o «calidad».
 * 2. O un agente (`.md` en `.claude/agents/` o `.codex/`) cuyo nombre
 *    contenga «test», «revis», «review», «qa» o «calidad»/«quality», o cuyo
 *    contenido hable de testing/revisión/QA («testing», «tests», «revisor»,
 *    «reviewer», «QA», «calidad», «quality»).
 * Si existe → ✅; si no → ❌ (⚠️ si algún agente no se pudo leer).
 */

const NOMBRE_DIRECTRICES = /(directrices|guidelines|testing|quality|calidad)/i;
const NOMBRE_AGENTE_TESTING = /(test|revis|review|(^|[^a-z])qa([^a-z]|$)|calidad|quality)/i;
const CONTENIDO_TESTING = /\b(testing|tests?|tester|revisor(a|es)?|reviewer|qa|calidad|quality)\b/i;

export function buscarDirectrices(rutas: string[], agentes: ArchivoRepo[]): string | null {
  const porNombre = rutas.find(
    (r) => !esRutaIgnorada(r) && /\.md$/i.test(r) && NOMBRE_DIRECTRICES.test(nombreBase(r)),
  );
  if (porNombre) return porNombre;

  const agenteNombre = rutas.find((r) => esMdDeAgente(r) && NOMBRE_AGENTE_TESTING.test(nombreBase(r)));
  if (agenteNombre) return agenteNombre;

  const agenteContenido = agentes.find(
    (a) => esMdDeAgente(a.ruta) && a.lectura.ok && CONTENIDO_TESTING.test(a.lectura.texto),
  );
  return agenteContenido?.ruta ?? null;
}

export function comprobarDirectrices(rutas: string[], agentes: ArchivoRepo[]): ResultadoCheck {
  const encontrado = buscarDirectrices(rutas, agentes);
  if (encontrado) {
    return resultado("C5", "ok", "El repositorio incluye directrices o un agente de testing.", [
      `Archivo encontrado: ${encontrado}`,
    ]);
  }
  const ev = ["Ningún .md de directrices ni agente de testing"];
  const sinLeer = agentes.filter((a) => !a.lectura.ok).map((a) => a.ruta);
  if (sinLeer.length > 0) {
    // No es culpa del candidato: puede que el agente de testing esté entre ellos.
    ev.push(`No se pudieron leer: ${sinLeer.join(", ")}`);
    const minutos = minutosLimiteEn(agentes);
    if (minutos !== null) return resultado("C5", "aviso", mensajeLimite(minutos), ev);
    return resultado("C5", "aviso", "No se pudieron leer todos los agentes; vuelve a ejecutar la revisión.", ev);
  }
  return resultado(
    "C5",
    "fallo",
    "No hay directrices de testing. Añade un .md con las reglas de calidad (p. ej. docs/DIRECTRICES.md) o un agente de testing en .claude/agents/.",
    ev,
  );
}
