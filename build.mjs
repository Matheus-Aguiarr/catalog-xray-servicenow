import { cp, mkdir, rm } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });

await build({
  entryPoints: {
    content: "src/main.js",
    background: "src/background.js",
  },
  outdir: "dist",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome120"],
  sourcemap: false,
  minify: false,
  legalComments: "none",
});

await Promise.all([
  cp("public/manifest.json", "dist/manifest.json"),
  cp("icons", "dist/icons", { recursive: true }),
  cp("styles/panel.css", "dist/panel.css"),
]);

console.log("Catalog X-Ray built in dist/");
