const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const run = (cmd, ...args) =>
  execFileSync(cmd, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
const target = process.argv[2];
fs.mkdirSync("packages", { recursive: true });
if (["ios", "android"].includes(target)) {
  if (!fs.existsSync(target)) run("npx", "cap", "add", target);
  run("npx", "cap", "sync", target);
  if (target === "android") {
    process.chdir("android");
    run("bash", "gradlew", "assembleDebug");
    fs.copyFileSync(
      "app/build/outputs/apk/debug/app-debug.apk",
      "../packages/Atlas-Android-debug.apk",
    );
  } else {
    run(
      "xcodebuild",
      "-project",
      "ios/App/App.xcodeproj",
      "-scheme",
      "App",
      "-configuration",
      "Release",
      "-destination",
      "generic/platform=iOS",
      "-derivedDataPath",
      "dist",
      "CODE_SIGNING_ALLOWED=NO",
      "build",
    );
    fs.mkdirSync("dist/Payload");
    fs.renameSync(
      "dist/Build/Products/Release-iphoneos/App.app",
      "dist/Payload/App.app",
    );
    process.chdir("dist");
    run("zip", "-qr", "../packages/Atlas-iOS-unsigned.ipa", "Payload");
    process.chdir("..");
    run(
      "zip",
      "-qr",
      "packages/Atlas-iOS-project.zip",
      "ios",
      "package.json",
      "package-lock.json",
      "capacitor.config.json",
      "-x",
      "*/xcuserdata/*",
    );
  }
} else {
  run(
    "npx",
    "electron-builder",
    "--" + { windows: "win", mac: "mac", linux: "linux" }[target],
    "--publish",
    "never",
  );
  for (const f of fs.readdirSync("dist"))
    if (/\.(exe|dmg|AppImage)$/.test(f))
      fs.copyFileSync("dist/" + f, "packages/" + f);
}
