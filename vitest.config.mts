import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    // The tests cover server-side logic, so no browser environment is needed.
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
