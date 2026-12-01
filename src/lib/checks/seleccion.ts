import type { EntradaArbol } from "../github";
import { esDeDependenciasOGit, esRutaIgnorada, nombreBase } from "./comun";

/**
 * Selección pura de archivos del árbol del repositorio: qué hay que leer
 * para cada comprobación. Sin red.
 */

/** Carpetas donde se buscan los agentes (C4/C5). `.codex/` cuenta entera. */
export function esMdDeAgente(ruta: string): boolean {
  const r = ruta.toLowerCase();
  if (!r.endsWith(".md")) return false;
  return r.startsWith(".claude/agents/") || r.startsWith(".codex/");
}

/** `CLAUDE.md` o `AGENTS.md` en la raíz (sin distinguir mayúsculas). */
export function esInstruccionRaiz(ruta: string): boolean {
  const r = ruta.toLowerCase();
  return r === "claude.md" || r === "agents.md";
}

/** README en la raíz: README, README.md, readme.markdown, README.txt… */
export function encontrarReadme(rutas: string[]): string | null {
  const candidatos = rutas.filter((r) => /^readme(\.(md|markdown|txt|rst))?$/i.test(r));
  // Se prefiere el .md si hay varios.
  return candidatos.find((r) => /\.md$/i.test(r)) ?? candidatos[0] ?? null;
}

/**
 * `package.json` de la raíz. Si no hay, el menos profundo (máx. 2 carpetas,
 * fuera de node_modules) para admitir apps dentro de una subcarpeta.
 */
export function encontrarPackageJson(rutas: string[]): string | null {
  if (rutas.includes("package.json")) return "package.json";
  const otros = rutas
    .filter((r) => nombreBase(r) === "package.json" && !esRutaIgnorada(r) && r.split("/").length <= 3)
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
  return otros[0] ?? null;
}

const SUFIJOS_EJEMPLO = [".example", ".sample", ".template", ".dist"];

/**
 * Archivos `.env*` subidos. Se consideran ejemplos (no fallo) los que acaban
 * en `.example`, `.sample`, `.template` o `.dist` (p. ej. `.env.local.example`).
 * Solo se excluyen `node_modules` y `.git`: un `build/.env` también cuenta.
 */
export function archivosEnv(rutas: string[]): string[] {
  return rutas.filter((r) => {
    if (esDeDependenciasOGit(r)) return false;
    const base = nombreBase(r).toLowerCase();
    if (base !== ".env" && !base.startsWith(".env.")) return false;
    return !SUFIJOS_EJEMPLO.some((s) => base.endsWith(s));
  });
}

const EXT_CODIGO = /\.(ts|tsx|js|jsx|mjs|cjs|mts|cts|py|rb|go|rs|java|kt|php|cs|sh|ps1|vue|svelte|astro|sql)$/i;
const EXT_CONFIG = /\.(json|jsonc|ya?ml|toml|ini|cfg|conf|properties|xml|tf|tfvars)$/i;
const EXT_TEXTO = /\.(md|mdx|txt|html|css|scss|graphql|gql|prisma|csv)$/i;
const NOMBRES_CONFIG = /^(\.env.*|dockerfile|makefile|\.npmrc|\.yarnrc|procfile|\.netrc)$/i;
/** Archivos donde suelen guardarse claves privadas y certificados. */
const ARCHIVOS_CLAVE = /(\.(pem|key|p8|crt|cer)|^id_(rsa|dsa|ecdsa|ed25519))$/i;
const LOCKFILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  "bun.lock",
  "composer.lock",
  "poetry.lock",
  "cargo.lock",
  "gemfile.lock",
]);
const MINIFICADO = /\.min\.(js|css)$/i;

/**
 * Prioridad de escaneo para C6 (menor = antes): 0 config, `.env*` y archivos
 * de claves (`.pem`, `.key`, `.p8`, `.crt`, `.cer`, `id_rsa`, `id_ed25519`…),
 * 1 código, 2 otros textos. `null` = no se escanea (binarios, imágenes,
 * lockfiles, minificados, node_modules, .git). `build/`, `dist/` y `vendor/`
 * sí se escanean: también pueden contener claves.
 */
export function prioridadEscaneo(ruta: string): number | null {
  if (esDeDependenciasOGit(ruta)) return null;
  const base = nombreBase(ruta);
  if (LOCKFILES.has(base.toLowerCase()) || MINIFICADO.test(base)) return null;
  if (NOMBRES_CONFIG.test(base) || EXT_CONFIG.test(base) || ARCHIVOS_CLAVE.test(base)) return 0;
  if (EXT_CODIGO.test(base)) return 1;
  if (EXT_TEXTO.test(base)) return 2;
  return null;
}

/** Candidatos de C6 ordenados por prioridad y ruta. */
export function candidatosEscaneo(entradas: EntradaArbol[]): string[] {
  return entradas
    .filter((e) => e.tipo === "archivo")
    .map((e) => ({ ruta: e.ruta, prioridad: prioridadEscaneo(e.ruta) }))
    .filter((e): e is { ruta: string; prioridad: number } => e.prioridad !== null)
    .sort((a, b) => a.prioridad - b.prioridad || a.ruta.localeCompare(b.ruta))
    .map((e) => e.ruta);
}
