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
    // Sem `strictPort`, o Vite anda para a proxima porta livre quando a dele
    // esta ocupada e avisa numa linha do log. Na pratica isso significou o app
    // aparecer em 5175, 5177, 5180, 5182... e o operador abrir localhost:5173
    // achando que era o ProspectFlow — era outro projeto.
    //
    // Falhar alto e melhor: se a porta esta ocupada, ou sobrou instancia viva
    // (encerre antes) ou outro projeto a tomou (mude WEB_PORT no .env).
    strictPort: true,
    proxy: {
      "/api": {
        target: `http://localhost:${apiPort}`,
        changeOrigin: true
      }
    }
  }
});
