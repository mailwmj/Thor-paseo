const { withAppBuildGradle } = require("expo/config-plugins");
const keys = [
  "THOR_RELEASE_KEYSTORE",
  "THOR_RELEASE_KEYSTORE_PASSWORD",
  "THOR_RELEASE_KEY_ALIAS",
  "THOR_RELEASE_KEY_PASSWORD",
];
function configureThorSigning(source, env) {
  for (const key of keys) if (!env[key] || !env[key].trim()) throw new Error(`Missing ${key}`);
  const config = `signingConfigs {
        thorRelease {
            def requiredEnv = { name ->
                def value = System.getenv(name)
                if (value == null || value.trim().isEmpty()) throw new GradleException("Missing " + name)
                return value
            }
            storeFile file(requiredEnv("THOR_RELEASE_KEYSTORE"))
            storePassword requiredEnv("THOR_RELEASE_KEYSTORE_PASSWORD")
            keyAlias requiredEnv("THOR_RELEASE_KEY_ALIAS")
            keyPassword requiredEnv("THOR_RELEASE_KEY_PASSWORD")
        }`;
  if (source.includes("signingConfig signingConfigs.thorRelease")) return source;
  const releaseSigning = /(release\s*\{[^{}]*?)signingConfig signingConfigs\.debug/;
  if (!source.includes("signingConfigs {") || !releaseSigning.test(source))
    throw new Error("Unexpected Android signing configuration");
  return source
    .replace("signingConfigs {", config)
    .replace(releaseSigning, "$1signingConfig signingConfigs.thorRelease");
}
module.exports = function withThorReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = configureThorSigning(mod.modResults.contents, process.env);
    return mod;
  });
};
module.exports.configureThorSigning = configureThorSigning;
