// Copia o worker e o CSS do MapLibre para public/vendor (servidos pelo próprio site, sem CDN).
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const pkgPath = require.resolve("maplibre-gl/package.json");
const dist = path.join(path.dirname(pkgPath), "dist");
const { version } = JSON.parse(readFileSync(pkgPath, "utf8"));
const out = path.resolve("public/vendor/maplibre");
mkdirSync(out, { recursive: true });
for (const f of ["maplibre-gl-worker.mjs", "maplibre-gl.css"])
  copyFileSync(path.join(dist, f), path.join(out, f));
process.stdout.write(`MapLibre ${version} copiado para public/vendor/maplibre\n`);
