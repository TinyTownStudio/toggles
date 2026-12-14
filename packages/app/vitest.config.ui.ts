import { defineConfig } from "vitest/config";
import preact from "@preact/preset-vite";

export default defineConfig({
  plugins: [preact()],
  test: {
    name: "ui",
    environment: "happy-dom",
    include: ["src/**/*.smoke.test.tsx"],
    setupFiles: ["src/test/setup.ts"],
  },
});
