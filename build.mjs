import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { renderIconPng } from "./scripts/icon.mjs";

await rm("dist", { recursive: true, force: true });
await mkdir("dist/icons", { recursive: true });

await build({
  entryPoints: {
    content: "src/main.js",
    background: "src/background.js",
    popup: "src/popup.js",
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

const styles = await Promise.all(
  ["styles/panel.css", "styles/settings.css", "styles/badges.css"].map((path) =>
    readFile(path, "utf8"),
  ),
);

await Promise.all([
  cp("public/manifest.json", "dist/manifest.json"),
  cp("public/popup.html", "dist/popup.html"),
  cp("styles/popup.css", "dist/popup.css"),
  ...[16, 32, 48, 128].map((size) =>
    writeFile(`dist/icons/icon${size}.png`, renderIconPng(size)),
  ),
  writeFile("dist/panel.css", styles.join("\n")),
]);

console.log("Catalog X-Ray built in dist/");
