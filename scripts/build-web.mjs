import { mkdir, copyFile, cp } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const output = resolve(root, "dist");
await mkdir(output, { recursive: true });
for (const file of ["index.html", "app.js", "styles.css", "sw.js", "manifest.webmanifest", "icon.svg"]) {
  await copyFile(resolve(root, file), resolve(output, file));
}
console.log("OxygenGPT web assets copied to dist/.");

// Ship Capacitor core runtime modules so the app can register its custom native plugin.
await cp(resolve(root, "node_modules/@capacitor/core/dist"), resolve(output, "capacitor-core"), { recursive: true });
