import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "happy-dom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      include: ["renderer/**/*.{ts,tsx}", "shared/**/*.{ts,tsx}"],
      exclude: [
        "node_modules",
        "dist",
        "dist-renderer",
        "electron/dist",
        "**/*.d.ts",
        "**/types/**",
      ],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./renderer/src"),
      "@renderer": path.resolve(__dirname, "./renderer/src"),
      "@shared": path.resolve(__dirname, "./shared"),
    },
  },
});
