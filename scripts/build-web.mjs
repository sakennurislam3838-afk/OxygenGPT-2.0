import { mkdir, copyFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const output = resolve(root, "dist");
await mkdir(output, { recursive: true });
for (const file of ["index.html", "app.js", "styles.css", "sw.js", "manifest.webmanifest", "icon.svg"]) {
  await copyFile(resolve(root, file), resolve(output, file));
}
console.log("OxygenGPT web assets copied to dist/.");
