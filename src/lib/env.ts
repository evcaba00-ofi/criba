/**
 * Variables de entorno públicas (seguras para el navegador).
 * Next.js sustituye `process.env.NEXT_PUBLIC_*` en tiempo de compilación,
 * por eso se leen con acceso literal y no dinámico.
 *
 * Las variables solo de servidor están en `env.server.ts`.
 */

export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}

export class EnvError extends Error {
  constructor(nombre: string) {
    super(
      `Falta la variable de entorno ${nombre}. Revisa tu archivo .env.local (consulta .env.example).`,
    );
    this.name = "EnvError";
  }
}

export function getSupabasePublicEnv(): SupabasePublicEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url) throw new EnvError("NEXT_PUBLIC_SUPABASE_URL");
  if (!anonKey) throw new EnvError("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  return { url, anonKey };
}
