import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // The address in tauri.conf.json, so another port would leave the window empty.
  server: { port: 5173, strictPort: true },
  // The content policy refuses data: addresses, so nothing may be inlined as one.
  build: { assetsInlineLimit: 0 },
});
