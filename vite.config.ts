import { setNote } from "./set-note";
import { videos } from "./videos";
import { polarRoute } from "./polar/route.mjs";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    { name: "set-note", configureServer: setNote },
    { name: "video-search", configureServer: videos },
    { name: "polar", configureServer: polarRoute },
  ],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    hmr: false,
    proxy: {
      "^/api/speech$": {
        target: "http://127.0.0.1:18764",
        changeOrigin: false,
        timeout: 5000,
        proxyTimeout: 5000,
      },
    },
  },
  build: { target: "esnext" },
});
