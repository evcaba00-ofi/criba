import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

function ruta(relativa: string): string {
  return fileURLToPath(new URL(relativa, import.meta.url));
}

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: ruta("./src/") },
      // `server-only` lanza un error fuera de React Server Components;
      // en los tests (Node) se sustituye por un módulo vacío.
      { find: /^server-only$/, replacement: ruta("./src/test/server-only-stub.ts") },
    ],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
