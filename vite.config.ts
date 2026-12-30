import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import fs from "fs";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

function siteUrlHtml() {
  const site = (process.env.VITE_SITE_URL || "https://skyhedge.app").replace(/\/$/, "");
  return {
    name: "site-url-html",
    transformIndexHtml(html: string) {
      return html.replaceAll("https://skyhedge.app", site);
    },
  };
}

const DEMO_NOT_FOUND_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Not found — SkyHedge</title>
  </head>
  <body>
    <h1>Not found</h1>
    <p>This path does not exist.</p>
    <p><a href="/">SkyHedge</a> · <a href="/app">Devnet app</a></p>
  </body>
</html>
`;

function demoHostNotFoundPage() {
  return {
    name: "demo-host-not-found-page",
    closeBundle() {
      if (process.env.VITE_DEMO_HOST !== "true") return;
      const outDir = path.resolve(import.meta.dirname, process.env.VITE_STATIC_PREVIEW === "true" ? "dist" : "dist/public");
      fs.writeFileSync(path.join(outDir, "404.html"), DEMO_NOT_FOUND_HTML);
      // Do not rewrite /app to /index.html on the demo host: with a top-level
      // 404.html, Pages canonicalizes that rewrite to a 308 toward "/".
      // Demo Pages Functions serve the shell for /app, /developers, and /preview.
      fs.writeFileSync(
        path.join(outDir, "_redirects"),
        "# Demo host: SPA routes are served by Pages Functions. Missing files use 404.html.\n",
      );
    },
  };
}



export default defineConfig({
  plugins: [
    nodePolyfills({ include: ["buffer", "process", "stream", "crypto", "util", "events", "assert", "http", "https", "os", "url", "zlib", "path"] }),
    siteUrlHtml(),
    demoHostNotFoundPage(),
    react(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  envDir: path.resolve(import.meta.dirname),
  optimizeDeps: { exclude: ["maplibre-gl"] },
  build: {
    // Sites serves the SPA directly from dist. The standard production build
    // remains unchanged so the Express server can continue to serve dist/public.
    outDir: path.resolve(import.meta.dirname, process.env.VITE_STATIC_PREVIEW === "true" ? "dist" : "dist/public"),
    emptyOutDir: true,
  },
  server: {
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
    },
  },
});
