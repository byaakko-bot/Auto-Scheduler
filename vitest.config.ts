import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
      // Server modules guard themselves with `import "server-only"`, which
      // only Next's bundler resolves. Point it at a no-op so their real
      // exports can be tested, not just their types.
      "server-only": resolve(__dirname, "test-stubs/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
