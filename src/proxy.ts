import type { NextRequest } from "next/server";
import { actualizarSesion } from "@/lib/supabase/proxy";

/**
 * Proxy (antes `middleware`): refresca la sesión y manda a `/login`
 * a quien no la tiene. Es solo la primera barrera: las páginas y las
 * Server Actions vuelven a comprobar el usuario con `requireUser()`.
 */
export async function proxy(request: NextRequest) {
  return actualizarSesion(request);
}

export const config = {
  matcher: [
    // Todo salvo estáticos, optimización de imágenes, favicon e imágenes.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|avif)$).*)",
  ],
};
