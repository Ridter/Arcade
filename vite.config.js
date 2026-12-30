import { defineConfig } from "vite";
import { resolve, dirname } from "node:path";
import { readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

function discoverEntries() {
  const inputs = {
    main: resolve(__dirname, "index.html")
  };
  const gamesDir = resolve(__dirname, "games");
  if (existsSync(gamesDir)) {
    for (const entry of readdirSync(gamesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const htmlPath = resolve(gamesDir, entry.name, "index.html");
      if (existsSync(htmlPath)) {
        inputs[`game_${entry.name}`] = htmlPath;
      }
    }
  }
  return inputs;
}

export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rolldownOptions: {
      input: discoverEntries()
    }
  },
  server: {
    port: 5173,
    open: true
  }
});
