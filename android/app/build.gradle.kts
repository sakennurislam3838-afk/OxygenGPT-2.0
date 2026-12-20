plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.blen.oxygenuni"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.blen.oxygenuni"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "2.0.0"
    }

    androidResources {
        noCompress += "gguf"
    }
}

dependencies {
    implementation(project(":lib"))
}
