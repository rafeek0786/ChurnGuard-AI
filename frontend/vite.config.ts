import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
// The source is readable, but Node's native realpath fails in some Windows
// OneDrive/tool contexts. Preserve authorized source paths using Vite's supported
// option; this changes no ACLs, API boundaries or filesystem permissions.
export default defineConfig({
  plugins: [react()],
  resolve: { preserveSymlinks: true },
  server: {
    host: "127.0.0.1",
    port: 5171,
    proxy: { "/api": { target: "http://127.0.0.1:8601", changeOrigin: false } },
  },
  test: { environment: "jsdom", setupFiles: "./src/test-setup.ts" },
});
