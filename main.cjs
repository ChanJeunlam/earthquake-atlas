const { app, BrowserWindow, shell, protocol, net } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "atlas",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);
app.whenReady().then(() => {
  const root = path.join(__dirname, "www");
  protocol.handle("atlas", (req) => {
    const u = new URL(req.url);
    const file = path.resolve(root, "." + decodeURIComponent(u.pathname));
    if (u.host !== "app" || !file.startsWith(root + path.sep))
      return new Response(null, { status: 403 });
    return net.fetch(pathToFileURL(file).href);
  });
  const win = new BrowserWindow({
    width: 1360,
    height: 900,
    backgroundColor: "#07111c",
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (
      /^https:\/\/(earthquake\.usgs\.gov|www\.openstreetmap\.org|github\.com)\//.test(
        url,
      )
    )
      shell.openExternal(url);
    return { action: "deny" };
  });
  win.loadURL("atlas://app/index.html");
});
app.on("window-all-closed", () => app.quit());
