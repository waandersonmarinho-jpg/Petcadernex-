import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  envDir: "../../",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "favicon.ico"],
      manifest: {
        name: "PetCadernex",
        short_name: "PetCadernex",
        description: "Área do tutor: encontre cuidadoras, pague com Pix e acompanhe seu cão ao vivo.",
        lang: "pt-BR",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#ffffff",
        theme_color: "#1E5BB8",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        importScripts: ["/push-sw.js"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/(robots\.txt|sitemap\.xml|og-image\.jpg|sobre\.html)$/],
        globPatterns: ["**/*.{js,css,html,png,svg,ico,jpg,mp3}"],
        runtimeCaching: [
          {
            // azulejos do mapa ficam em cache para abrir mais rápido
            urlPattern: /^https:\/\/(.*\.)?(tile\.openstreetmap\.org|opentopomap\.org|arcgisonline\.com|basemaps\.cartocdn\.com)\/.*/,
            handler: "CacheFirst",
            options: { cacheName: "mapa", expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 14 } },
          },
        ],
      },
    }),
  ],
});
