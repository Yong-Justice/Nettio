plugins {
  id("com.android.application"); id("org.jetbrains.kotlin.android"); id("org.jetbrains.kotlin.plugin.compose")
}
val nettioApiBaseUrl = providers.gradleProperty("NETTIO_API_BASE_URL")
  .orElse(providers.environmentVariable("NETTIO_API_BASE_URL"))
  .orElse("https://nettio-api-git-feat-customer-email-profile-green-map-areniq.vercel.app")
  .get()

android {
  namespace = "com.nettio.app"; compileSdk = 35
  defaultConfig {
    applicationId = "com.nettio.app"
    minSdk = 26
    targetSdk = 35
    versionCode = 2
    versionName = "0.2.0"
    buildConfigField("String", "NETTIO_API_BASE_URL", "\"$nettioApiBaseUrl\"")
  }
  compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
  kotlinOptions { jvmTarget = "17" }
  buildFeatures { compose = true; buildConfig = true }
}
dependencies {
  implementation(platform("androidx.compose:compose-bom:2024.12.01"))
  implementation("androidx.compose.material3:material3")
  implementation("androidx.compose.material:material-icons-core")
  implementation("androidx.activity:activity-compose:1.9.3")
}
