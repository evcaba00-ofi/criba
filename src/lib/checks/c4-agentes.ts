import type { ResultadoCheck } from "../types";
import { resultado } from "./comun";
import { esInstruccionRaiz, esMdDeAgente } from "./seleccion";

/**
 * C4 — Agentes definidos. Pura: solo mira las rutas del árbol.
 *
 * - Instrucciones raíz: `CLAUDE.md` o `AGENTS.md` en la raíz.
 * - Agentes: archivos `.md` dentro de `.claude/agents/` o de `.codex/`
 *   (cualquier subcarpeta, p. ej. `.codex/agents/`); hacen falta al menos 2.
 * ✅ las dos cosas, ⚠️ solo una, ❌ ninguna.
 */

export const MIN_AGENTES = 2;

export function comprobarAgentes(rutas: string[]): ResultadoCheck {
  const raiz = rutas.filter(esInstruccionRaiz);
  const agentes = rutas.filter(esMdDeAgente);
  const tieneRaiz = raiz.length > 0;
  const tieneAgentes = agentes.length >= MIN_AGENTES;

  const ev = [
    tieneRaiz ? `Instrucciones en la raíz: ${raiz.join(", ")}` : "Sin CLAUDE.md ni AGENTS.md en la raíz",
    agentes.length > 0
      ? `Agentes (${agentes.length}): ${agentes.join(", ")}`
      : "Sin archivos .md en .claude/agents/ ni en .codex/",
  ];

  if (tieneRaiz && tieneAgentes) {
    return resultado("C4", "ok", "El repositorio define las instrucciones del proyecto y sus agentes.", ev);
  }
  if (tieneRaiz) {
    return resultado(
      "C4",
      "aviso",
      `Hay instrucciones en la raíz, pero faltan agentes: añade al menos ${MIN_AGENTES} archivos .md en .claude/agents/ (o en .codex/).`,
      ev,
    );
  }
  if (tieneAgentes) {
    return resultado(
      "C4",
      "aviso",
      "Hay agentes definidos, pero falta CLAUDE.md o AGENTS.md en la raíz del repositorio.",
      ev,
    );
  }
  return resultado(
    "C4",
    "fallo",
    `No hay agentes definidos. Añade CLAUDE.md o AGENTS.md en la raíz y al menos ${MIN_AGENTES} archivos .md en .claude/agents/.`,
    ev,
  );
}
