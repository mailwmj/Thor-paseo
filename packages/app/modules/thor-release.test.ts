// THOR(release): protect the independent release identity and signing configuration.
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

function config(variant: string) {
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        "-e",
        `console.log(JSON.stringify(require('@expo/config').getConfig(process.cwd(), { skipSDKVersionRequirement: true }).exp))`,
      ],
      {
        cwd: require("node:path").resolve(__dirname, ".."),
        env: { ...process.env, APP_VARIANT: variant },
      },
    ).toString(),
  );
}
describe("Thor release", () => {
  let originalVersionCode: string | undefined;
  beforeEach(() => {
    originalVersionCode = process.env.THOR_VERSION_CODE;
    delete process.env.THOR_VERSION_CODE;
  });
  afterEach(() => {
    if (originalVersionCode === undefined) delete process.env.THOR_VERSION_CODE;
    else process.env.THOR_VERSION_CODE = originalVersionCode;
  });
  it("uses an independent release identity", () => {
    const app = config("thor");
    expect([app.name, app.version, app.android.package, app.android.versionCode]).toEqual([
      "Paseo Thor",
      "0.4.2",
      "sh.paseo.thor",
      402,
    ]);
  });
  it("allows overriding the release version code", () => {
    process.env.THOR_VERSION_CODE = "902";
    const app = config("thor");
    expect([app.version, app.android.versionCode]).toEqual(["0.4.2", 902]);
  });
  it("preserves development identity", () => {
    const development = config("development");
    process.env.THOR_VERSION_CODE = "902";
    const app = config("development");
    expect([app.name, app.android.package, app.version, app.android.versionCode]).toEqual([
      "Paseo Debug",
      "sh.paseo.debug",
      development.version,
      development.android.versionCode,
    ]);
  });
  it("injects signing references and rejects missing variables", () => {
    const { configureThorSigning } = require("../plugins/with-thor-release-signing");
    const source =
      "android {\n    signingConfigs {\n    }\n    buildTypes {\n        debug { signingConfig signingConfigs.debug }\n        release {\n            signingConfig signingConfigs.debug\n        }\n    }\n}";
    const env = {
      THOR_RELEASE_KEYSTORE: "/outside/key",
      THOR_RELEASE_KEYSTORE_PASSWORD: "secret",
      THOR_RELEASE_KEY_ALIAS: "alias",
      THOR_RELEASE_KEY_PASSWORD: "secret",
    };
    expect(configureThorSigning(source, env)).toContain('requiredEnv("THOR_RELEASE_KEYSTORE")');
    expect(configureThorSigning(source, env)).toContain("signingConfig signingConfigs.thorRelease");
    expect(configureThorSigning(source, env)).toContain(
      "debug { signingConfig signingConfigs.debug }",
    );
    for (const key of Object.keys(env))
      expect(() => configureThorSigning(source, { ...env, [key]: "" })).toThrow(key);
  });
});
