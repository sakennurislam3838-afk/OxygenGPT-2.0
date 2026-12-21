from pathlib import Path
import re
import shutil

root = Path(__file__).resolve().parents[1]
android = root / "android"
app = android / "app"
main_java = next((app / "src/main/java").rglob("MainActivity.java"))
plugin_src = root / "native/android/LlamaCppPlugin.java"
cpp_src = root / "native/android/llama_jni.cpp"
cmake_src = root / "native/android/CMakeLists.txt"
java_dir = main_java.parent
cpp_dir = app / "src/main/cpp"
cpp_dir.mkdir(parents=True, exist_ok=True)
shutil.copy2(plugin_src, java_dir / "LlamaCppPlugin.java")
shutil.copy2(cpp_src, cpp_dir / "llama_jni.cpp")
shutil.copy2(cmake_src, cpp_dir / "CMakeLists.txt")

source = main_java.read_text()
if "LlamaCppPlugin.class" not in source:
    source = re.sub(
        r"public class MainActivity extends BridgeActivity\s*\{\s*\}",
        """public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(LlamaCppPlugin.class);
        super.onCreate(savedInstanceState);
    }
}""",
        source,
        count=1
    )
main_java.write_text(source)

gradle = app / "build.gradle"
text = gradle.read_text()
if "externalNativeBuild" not in text:
    # Add ABI restriction inside defaultConfig.
    m = re.search(r"defaultConfig\s*\{", text)
    if not m:
        raise SystemExit("Could not find defaultConfig in android/app/build.gradle")
    start = m.end()
    depth, end = 1, start
    while depth and end < len(text):
        if text[end] == "{": depth += 1
        elif text[end] == "}": depth -= 1
        end += 1
    block = text[start:end-1]
    if "abiFilters" not in block:
        block += "\n        ndk { abiFilters 'arm64-v8a' }\n    "
        text = text[:start] + block + text[end-1:]
    # Find the android block and append externalNativeBuild before its closing brace.
    m = re.search(r"\bandroid\s*\{", text)
    start = m.end()
    depth, end = 1, start
    while depth and end < len(text):
        if text[end] == "{": depth += 1
        elif text[end] == "}": depth -= 1
        end += 1
    text = text[:end-1] + """
    externalNativeBuild {
        cmake {
            path file("src/main/cpp/CMakeLists.txt")
            version "3.22.1"
        }
    }
""" + text[end-1:]
# Set the Android app version for the 1.3 release.
text = re.sub(r'versionCode\\s+\\d+', 'versionCode 13', text)
if re.search(r'versionName\\s+[\"\\\'].*?[\"\\\']', text):
    text = re.sub(r'versionName\\s+[\"\\\'].*?[\"\\\']', 'versionName "1.3"', text)
else:
    text = text.replace("defaultConfig {", 'defaultConfig {\\n        versionCode 13\\n        versionName "1.3"', 1)
gradle.write_text(text)
print("Prepared Android Capacitor project with the native llama.cpp plugin.")
