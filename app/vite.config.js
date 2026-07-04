import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── Security headers for production preview server ──────────────────────────
// Note: In production, set these headers at the CDN/reverse-proxy level.
// The meta-tag CSP in index.html provides a secondary layer for SPA delivery.
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(self), microphone=(self), geolocation=()",
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com https://apis.google.com https://cdn.jsdelivr.net https://raw.githubusercontent.com",
    "style-src 'self' 'unsafe-inline' https://api.fontshare.com",
    "font-src 'self' https://api.fontshare.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' http://localhost:8080 ws://localhost:8080 http://localhost:8081 https://*.interviewace.in wss://*.interviewace.in https://accounts.google.com https://raw.githubusercontent.com",
    "frame-src https://accounts.google.com",
    "worker-src blob:",
    "media-src blob: https:",
  ].join("; "),
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // sockjs-client expects Node's `global`; polyfill it for the browser bundle.
  define: {
    global: "globalThis",
  },
  server: {
    port: 5173,
    host: true,
    open: true,
    // Allow cloud dev sandboxes (v0/vercel.run, Codespaces, etc.) to reach the
    // dev server. No effect on the production build (static files).
    allowedHosts: true,
    // Serve security headers during development so they can be tested locally
    headers: SECURITY_HEADERS,
  },
  preview: {
    port: 4173,
    host: true,
    allowedHosts: true,
    headers: SECURITY_HEADERS,
  },
  build: {
    // Improve chunk splitting for better caching. Function form — Vite 8's
    // rolldown bundler doesn't accept the old object form of manualChunks.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          // Keep React runtime in a stable vendor chunk
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) {
            return "vendor-react";
          }
          // Keep GSAP + Lenis together — only used on landing
          if (/node_modules\/(gsap|lenis)\//.test(id)) return "vendor-animation";
          // STOMP + SockJS for interview rooms
          if (/node_modules\/(@stomp\/stompjs|sockjs-client)\//.test(id)) return "vendor-stomp";
          return undefined;
        },
      },
    },
  },
});
