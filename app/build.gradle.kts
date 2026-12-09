import org.gradle.api.tasks.Exec
import org.gradle.api.tasks.Sync

plugins {
  id("com.android.application")
}

val buildWebDist by tasks.registering(Exec::class) {
  workingDir = rootDir
  inputs.dir(file("${rootDir}/src"))
  inputs.dir(file("${rootDir}/public"))
  inputs.file(file("${rootDir}/index.html"))
  inputs.file(file("${rootDir}/package.json"))
  outputs.dir(file("${rootDir}/dist"))
  onlyIf {
    file("${rootDir}/package.json").exists() &&
      (file("${rootDir}/node_modules").exists() || !file("${rootDir}/dist/index.html").exists())
  }
  commandLine("bash", "-lc", "if [ ! -d node_modules ]; then npm install --no-audit --no-fund; fi && npm run build")
}

val syncWebAssets by tasks.registering(Sync::class) {
  dependsOn(buildWebDist)
  from(file("${rootDir}/dist"))
  into(layout.projectDirectory.dir("src/main/assets/www"))
}

android {
  namespace = "com.example"
  compileSdk = 36

  defaultConfig {
    applicationId = "com.aistudio.silentconnect.krtmpx"
    minSdk = 24
    targetSdk = 36
    versionCode = 1
    versionName = "1.0"
  }

  // Do not remove or modify these signingConfigs. They are necessary for building, installing,
  // and updating Android apps in AI Studio.
  signingConfigs {
    create("release") {
      val keystorePath = System.getenv("KEYSTORE_PATH") ?: "${rootDir}/my-upload-key.jks"
      storeFile = file(keystorePath)
      storePassword = System.getenv("STORE_PASSWORD")
      keyAlias = "upload"
      keyPassword = System.getenv("KEY_PASSWORD")
    }
    create("debugConfig") {
      storeFile = file("${rootDir}/debug.keystore")
      storePassword = "android"
      keyAlias = "androiddebugkey"
      keyPassword = "android"
    }
  }

  buildTypes {
    release {
      isCrunchPngs = false
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("release")
    }
    debug {
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("debugConfig")
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
  }

  lint {
    abortOnError = true
    checkReleaseBuilds = false
  }
}

tasks.named("preBuild") {
  dependsOn(syncWebAssets)
}
