import { mkdir, copyFile, readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const app = join(root, "android/app");
const javaRoot = join(app, "src/main/java");
async function findFile(dir, name) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) { const found = await findFile(p, name); if (found) return found; }
    else if (entry.name === name) return p;
  }
  return null;
}
const pkg = join(javaRoot, "com/blen/oxygengpt");
await mkdir(join(pkg), { recursive: true });
await copyFile(join(root, "native/android/LlamaCppPlugin.kt"), join(pkg, "LlamaCppPlugin.kt"));
const cppDir = join(app, "src/main/cpp");
await mkdir(cppDir, { recursive: true });
await copyFile(join(root, "native/android/CMakeLists.txt"), join(cppDir, "CMakeLists.txt"));
await copyFile(join(root, "native/android/llama_jni.cpp"), join(cppDir, "llama_jni.cpp"));

const activity = await findFile(javaRoot, "MainActivity.kt") || await findFile(javaRoot, "MainActivity.java");
if (!activity) throw new Error("Capacitor MainActivity not found");
let source = await readFile(activity, "utf8");
if (activity.endsWith(".kt")) {
  if (!source.includes("LlamaCppPlugin::class.java")) {
    const classPattern = /class MainActivity\s*:\s*BridgeActivity\s*(?:\(\s*\))?\s*\{?/;
    if (!classPattern.test(source)) throw new Error("Could not locate Kotlin MainActivity; native plugin registration is mandatory");
    source = source.replace(classPattern, `class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: android.os.Bundle?) {
        registerPlugin(LlamaCppPlugin::class.java)
        super.onCreate(savedInstanceState)
    }`);
  }
  if (!source.includes("LlamaCppPlugin::class.java")) throw new Error("LlamaCppPlugin registration missing from Kotlin MainActivity");
} else if (activity.endsWith(".java")) {
  if (!source.includes("LlamaCppPlugin.class")) {
    const classPattern = /public class MainActivity extends BridgeActivity\s*\{?/;
    if (!classPattern.test(source)) throw new Error("Could not locate Java MainActivity; native plugin registration is mandatory");
    source = source.replace(classPattern, `public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(LlamaCppPlugin.class);
        super.onCreate(savedInstanceState);
    }`);
    source = source.replace(/^package ([^;]+);/m, "source = source.replace(/^package ([^;]+);/m, ""$&\\n\\nimport com.blen.oxygengpt.LlamaCppPlugin;"\n\nimport com.blen.oxygengpt.LlamaCppPlugin;");\n\nimport com.blen.oxygengpt.LlamaCppPlugin;");
  }
  if (!source.includes("LlamaCppPlugin.class")) throw new Error("LlamaCppPlugin registration missing from Java MainActivity");
} else {
  throw new Error("Unsupported MainActivity source format");
}
await writeFile(activity, source);

// Enable Kotlin compilation for the native Capacitor plugin.
const rootGradle = join(root, "android/build.gradle");
let rootBuild = await readFile(rootGradle, "utf8");
if (!rootBuild.includes("kotlin-gradle-plugin")) {
  const deps = rootBuild.indexOf("dependencies {");
  if (deps < 0) throw new Error("Root Gradle dependencies block not found for Kotlin plugin");
  const insertAt = deps + "dependencies {".length;
  rootBuild = rootBuild.slice(0, insertAt) + '\n        classpath "org.jetbrains.kotlin:kotlin-gradle-plugin:2.0.21"' + rootBuild.slice(insertAt);
  await writeFile(rootGradle, rootBuild);
}

const gradle = join(app, "build.gradle");
let g = await readFile(gradle, "utf8");
if (!g.includes("kotlin-android") && !g.includes("org.jetbrains.kotlin.android")) {
  const pluginLine = g.match(/^apply plugin: ['"]com\.android\.application['"]\s*$/m);
  if (pluginLine) g = g.replace(pluginLine[0], pluginLine[0] + '\napply plugin: "kotlin-android"');
  else {
    const pluginsBlock = g.indexOf("plugins {");
    if (pluginsBlock < 0) throw new Error("App Gradle plugin block not found for Kotlin plugin");
    const insertAt = pluginsBlock + "plugins {".length;
    g = g.slice(0, insertAt) + '\n    id "org.jetbrains.kotlin.android"' + g.slice(insertAt);
  }
}
function insertIntoBlock(text, marker, addition) {
  const start = text.indexOf(marker);
  if (start < 0) throw new Error("Gradle block not found: " + marker);
  const open = text.indexOf("{", start);
  let depth = 0, quote = null, escaped = false;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (quote) { if (escaped) escaped = false; else if (ch === "\\\\") escaped = true; else if (ch === quote) quote = null; continue; }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) return text.slice(0, i) + addition + "\n" + text.slice(i);
  }
  throw new Error("Unclosed Gradle block: " + marker);
}
if (!g.includes("externalNativeBuild { cmake { path file(\"src/main/cpp/CMakeLists.txt\") } }")) {
  g = insertIntoBlock(g, "android {", "\n    externalNativeBuild { cmake { path file(\"src/main/cpp/CMakeLists.txt\") } }");
}
if (!g.includes("abiFilters 'arm64-v8a'") && !g.includes('abiFilters "arm64-v8a"')) {
  g = insertIntoBlock(g, "defaultConfig {", "\n        ndk { abiFilters 'arm64-v8a' }\n        externalNativeBuild { cmake { cppFlags '-std=c++17'; arguments '-DANDROID_STL=c++_shared' } }");
}
await writeFile(gradle, g);
console.log("Native llama.cpp plugin, JNI sources and CMake configured for arm64-v8a.");
