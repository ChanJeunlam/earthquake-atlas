const fs = require("node:fs");
fs.mkdirSync("www", { recursive: true });
for (const file of ["app.js", "styles.css", "config.js", "data"])
  fs.cpSync(file, "www/" + file, { recursive: true });
fs.cpSync("node_modules/cesium/Build/Cesium", "www/Cesium", {
  recursive: true,
});
fs.copyFileSync("node_modules/cesium/LICENSE.md", "www/Cesium/LICENSE.md");
fs.writeFileSync(
  "www/index.html",
  fs
    .readFileSync("index.html", "utf8")
    .replaceAll(
      "https://cesium.com/downloads/cesiumjs/releases/1.145/Build/Cesium/",
      "./Cesium/",
    )
    .replace('<link rel="preconnect" href="https://cesium.com">', ""),
);
