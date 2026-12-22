/// <reference types="vitest" />
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const staticRoutesPlugin = {
  name: "static-spa-routes",
  closeBundle() {
    const outputDir = resolve(process.cwd(), "../../dist");
    const indexFile = resolve(outputDir, "index.html");
    const html = readFileSync(indexFile, "utf8");
    for (const route of [
      "login", "forgot-password", "reset-password", "unauthorized", "change-password",
      "teachers", "classes", "students", "transfers", "subjects", "attendance",
      "exams", "timetable", "fees", "announcements", "reports", "settings", "audit",
    ]) {
      const routeDir = resolve(outputDir, route);
      mkdirSync(routeDir, { recursive: true });
      writeFileSync(resolve(routeDir, "index.html"), html);
    }
  },
};

export default defineConfig({
  plugins: [react(), staticRoutesPlugin],
  build: {
    outDir: "../../dist",
    emptyOutDir: true,
  },
  server: { port: 5173 },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    env: { VITE_SUPABASE_URL: "https://test.supabase.co", VITE_SUPABASE_ANON_KEY: "test-anon-key" },
  },
});
