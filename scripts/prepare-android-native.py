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
service_src = root / "native/android/QwenPreloadService.java"
receiver_src = root / "native/android/QwenBootReceiver.java"
java_dir = main_java.parent
cpp_dir = app / "src/main/cpp"
cpp_dir.mkdir(parents=True, exist_ok=True)
shutil.copy2(plugin_src, java_dir / "LlamaCppPlugin.java")
shutil.copy2(cpp_src, cpp_dir / "llama_jni.cpp")
shutil.copy2(cmake_src, cpp_dir / "CMakeLists.txt")
shutil.copy2(service_src, java_dir / "QwenPreloadService.java")
shutil.copy2(receiver_src, java_dir / "QwenBootReceiver.java")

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


# Start the resident model service while the app is visible, and request notification permission.
source = main_java.read_text()
if "QwenPreloadService.class" not in source:
    source = source.replace("super.onCreate(savedInstanceState);", """super.onCreate(savedInstanceState);
        if (android.os.Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 4104);
        }
        try {
            android.content.Intent qwenService = new android.content.Intent(this, QwenPreloadService.class);
            if (android.os.Build.VERSION.SDK_INT >= 26) startForegroundService(qwenService);
            else startService(qwenService);
        } catch (RuntimeException ignored) { }""")
    main_java.write_text(source)



# Declare the boot receiver and persistent model foreground service.
manifest = app / "src/main/AndroidManifest.xml"
manifest_text = manifest.read_text()
if "xmlns:android=" not in manifest_text:
    manifest_text = manifest_text.replace("<manifest", '<manifest xmlns:android="http://schemas.android.com/apk/res/android"', 1)
for permission in [
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_SPECIAL_USE",
    "android.permission.POST_NOTIFICATIONS"
]:
    if permission not in manifest_text:
        manifest_text = re.sub(r"(<manifest[^>]*>)", r'\1\n    <uses-permission android:name="' + permission + '" />', manifest_text, count=1)
if "QwenPreloadService" not in manifest_text:
    manifest_text = manifest_text.replace("</application>", """
        <service
            android:name=".QwenPreloadService"
            android:exported="false"
            android:stopWithTask="false"
            android:foregroundServiceType="specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Keep the user's on-device Qwen3 language model loaded for OxygenGPT." />
        </service>
        <receiver
            android:name=".QwenBootReceiver"
            android:enabled="true"
            android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
            </intent-filter>
        </receiver>
    </application>""")
manifest.write_text(manifest_text)


gradle = app / "build.gradle"
text = gradle.read_text()
if "externalNativeBuild" not in text:
    m = re.search(r"defaultConfig\s*\{", text)
    if not m:
        raise SystemExit("Could not find defaultConfig in android/app/build.gradle")
    start = m.end()
    depth, end = 1, start
    while depth and end < len(text):
        if text[end] == "{":
            depth += 1
        elif text[end] == "}":
            depth -= 1
        end += 1
    block = text[start:end - 1]
    if "abiFilters" not in block:
        block += "\n        ndk { abiFilters 'arm64-v8a' }\n    "
        text = text[:start] + block + text[end - 1:]

    m = re.search(r"\bandroid\s*\{", text)
    if not m:
        raise SystemExit("Could not find android block in android/app/build.gradle")
    start = m.end()
    depth, end = 1, start
    while depth and end < len(text):
        if text[end] == "{":
            depth += 1
        elif text[end] == "}":
            depth -= 1
        end += 1
    text = text[:end - 1] + """
    externalNativeBuild {
        cmake {
            path file("src/main/cpp/CMakeLists.txt")
            version "3.22.1"
        }
    }
""" + text[end - 1:]

# Set Android versionName/versionCode using real newlines (not escaped backslash-n).
if re.search(r"versionCode\s+\d+", text):
    text = re.sub(r"versionCode\s+\d+", "versionCode 15", text, count=1)
else:
    text = re.sub(r"defaultConfig\s*\{", 'defaultConfig {\n        versionCode 15', text, count=1)

if re.search(r'versionName\s+["\'][^"\']*["\']', text):
    text = re.sub(r'versionName\s+["\'][^"\']*["\']', 'versionName "1.5"', text, count=1)
else:
    text = re.sub(r'(defaultConfig\s*\{)', r'\1\n        versionName "1.4"', text, count=1)

gradle.write_text(text)
print("Prepared Android Capacitor project with the native llama.cpp plugin (version 1.4).")
