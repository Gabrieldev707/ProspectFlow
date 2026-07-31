import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// A porta da API vem do ambiente: 3333 costuma estar ocupada por outro
// projeto na máquina de desenvolvimento, e o proxy precisa acompanhar.
const apiPort = process.env.API_PORT ?? "3333";
const webPort = Number(process.env.WEB_PORT ?? 5173);

export default defineConfig({
  plugins: [react()],
  server: {
    port: webPort,
    proxy: {
      "/api": {
        target: `http://localhost:${apiPort}`,
        changeOrigin: true
      }
    }
  }
});
