import { type Resultado, exito, fallo } from "../net/errores";
import type { ErrorGithub } from "./errores";

export interface RepoGithub {
  owner: string;
  repo: string;
}

const NOMBRE_VALIDO = /^[A-Za-z0-9_.-]+$/;
const ERROR_NO_GITHUB: ErrorGithub = {
  tipo: "url_no_github",
  mensaje: "No es una URL de GitHub. Debe tener la forma https://github.com/usuario/repositorio.",
};

/**
 * Extrae `{ owner, repo }` de una URL de repositorio de GitHub.
 * Admite `.git`, barra final y subrutas (`/tree/main`, `/blob/...`).
 */
export function parsearUrlGithub(texto: string): Resultado<RepoGithub, ErrorGithub> {
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    return fallo(ERROR_NO_GITHUB);
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || (host !== "github.com" && host !== "www.github.com")) {
    return fallo(ERROR_NO_GITHUB);
  }
  if (url.username !== "" || url.password !== "" || url.port !== "") {
    return fallo(ERROR_NO_GITHUB);
  }

  const [owner, repoBruto] = url.pathname.split("/").filter((parte) => parte !== "");
  if (!owner || !repoBruto) return fallo(ERROR_NO_GITHUB);
  const repo = repoBruto.replace(/\.git$/i, "");
  if (!NOMBRE_VALIDO.test(owner) || !NOMBRE_VALIDO.test(repo) || repo === "." || repo === "..") {
    return fallo(ERROR_NO_GITHUB);
  }
  return exito({ owner, repo });
}
