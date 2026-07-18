// SafeShip Desktop — main process.
// The app is a thin native client of the deployed SaaS at safeship.space.
// It renders the same web UI (so login, Elasticsearch and the scan engine all
// stay server-side, secrets never ship in the .dmg) and layers native niceties
// on top: dock icon, menu, scan-complete notifications, deep links, auto-update.

const {
  app,
  BrowserWindow,
  Menu,
  shell,
  Notification,
  ipcMain,
  dialog,
} = require("electron");
const path = require("node:path");
const { autoUpdater } = require("electron-updater");

const APP_URL = "https://safeship.space";
const APP_ORIGIN = new URL(APP_URL).origin;
const PROTOCOL = "safeship";

let mainWindow = null;

// --- single instance -------------------------------------------------------
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, argv) => {
    focusWindow();
    const deepLink = argv.find((a) => a.startsWith(`${PROTOCOL}://`));
    if (deepLink) handleDeepLink(deepLink);
  });
  bootstrap();
}

function bootstrap() {
  registerProtocol();

  app.whenReady().then(() => {
    createWindow();
    buildMenu();

    if (app.isPackaged) {
      autoUpdater.autoDownload = true;
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else focusWindow();
    });
  });

  // macOS delivers deep links via open-url.
  app.on("open-url", (event, url) => {
    event.preventDefault();
    handleDeepLink(url);
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  ipcMain.on("scan-done", (_event, payload) => {
    console.log("[safeship] scan-done recebido:", JSON.stringify(payload));
    notifyScanDone(payload);
  });
}

function registerProtocol() {
  if (process.defaultApp && process.argv.length >= 2) {
    // dev: point the protocol at this script so `npm start` still registers it
    app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [
      path.resolve(process.argv[1]),
    ]);
  } else {
    app.setAsDefaultProtocolClient(PROTOCOL);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 940,
    minHeight: 640,
    backgroundColor: "#0d0f13", // matches the SafeShip dark theme — no white flash
    // Standard macOS title bar: safeship.space isn't built for an overlaid
    // title bar, so a hidden/inset one made the traffic lights collide with the
    // page header and pushed the content up. The default bar reserves its own
    // space and keeps the web layout intact.
    titleBarStyle: "default",
    title: "SafeShip",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      // sandbox off so the preload can inject the scan-completion detector into
      // the page's main world. nodeIntegration stays off, so the remote page
      // still has no Node access.
      sandbox: false,
      spellcheck: true,
    },
  });

  mainWindow.loadURL(APP_URL);

  // External links (anything not on safeship.space) open in the real browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternal(url)) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isInternal(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function isInternal(url) {
  try {
    return new URL(url).origin === APP_ORIGIN;
  } catch {
    return false;
  }
}

function focusWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
}

// safeship://<path>?<query>  ->  https://safeship.space/<path>?<query>
// Falls back to the home page if the target can't be built.
function handleDeepLink(deepLink) {
  focusWindow();
  try {
    const u = new URL(deepLink);
    const suffix = `${u.host}${u.pathname}`.replace(/^\/+|\/+$/g, "");
    const target = `${APP_URL}/${suffix}${u.search || ""}`.replace(/\/+$/, "");
    if (mainWindow) {
      mainWindow.loadURL(target).catch(() => mainWindow.loadURL(APP_URL));
    }
  } catch {
    if (mainWindow) mainWindow.loadURL(APP_URL);
  }
}

function notifyScanDone(payload = {}) {
  if (!Notification.isSupported()) return;
  const grade = payload.grade || "?";
  const notification = new Notification({
    title: `Scan concluído — nota ${grade}`,
    body: payload.url
      ? `${payload.url} — relatório pronto no SafeShip.`
      : "Seu relatório de segurança está pronto.",
    silent: false,
  });
  notification.on("click", () => focusWindow());
  notification.on("show", () => console.log("[safeship] notificação exibida"));
  notification.show();
  console.log(`[safeship] Notification.show() chamado (nota ${grade})`);
}

function newScan() {
  focusWindow();
  if (mainWindow) mainWindow.loadURL(APP_URL);
}

async function checkForUpdatesInteractive() {
  if (!app.isPackaged) {
    dialog.showMessageBox({
      type: "info",
      message: "Atualizações",
      detail: "A verificação de updates só roda no app empacotado (.dmg).",
    });
    return;
  }
  try {
    const result = await autoUpdater.checkForUpdates();
    if (!result || !result.updateInfo) return;
  } catch (err) {
    dialog.showMessageBox({
      type: "error",
      message: "Não foi possível verificar atualizações",
      detail: String(err && err.message ? err.message : err),
    });
  }
}

function buildMenu() {
  const isMac = process.platform === "darwin";
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about", label: "Sobre o SafeShip" },
              {
                label: "Verificar atualizações…",
                click: () => checkForUpdatesInteractive(),
              },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide", label: "Ocultar SafeShip" },
              { role: "hideOthers", label: "Ocultar outros" },
              { role: "unhide", label: "Mostrar tudo" },
              { type: "separator" },
              { role: "quit", label: "Sair do SafeShip" },
            ],
          },
        ]
      : []),
    {
      label: "Arquivo",
      submenu: [
        {
          label: "Novo scan",
          accelerator: "CmdOrCtrl+N",
          click: () => newScan(),
        },
        isMac ? { role: "close", label: "Fechar janela" } : { role: "quit" },
      ],
    },
    {
      label: "Editar",
      submenu: [
        { role: "undo", label: "Desfazer" },
        { role: "redo", label: "Refazer" },
        { type: "separator" },
        { role: "cut", label: "Recortar" },
        { role: "copy", label: "Copiar" },
        { role: "paste", label: "Colar" },
        { role: "selectAll", label: "Selecionar tudo" },
      ],
    },
    {
      label: "Visualizar",
      submenu: [
        { role: "reload", label: "Recarregar" },
        { role: "forceReload", label: "Forçar recarga" },
        { type: "separator" },
        { role: "resetZoom", label: "Zoom padrão" },
        { role: "zoomIn", label: "Aumentar zoom" },
        { role: "zoomOut", label: "Diminuir zoom" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Tela cheia" },
        { role: "toggleDevTools", label: "Ferramentas de desenvolvedor" },
      ],
    },
    {
      label: "Janela",
      submenu: [
        { role: "minimize", label: "Minimizar" },
        { role: "zoom", label: "Zoom" },
        ...(isMac ? [{ type: "separator" }, { role: "front" }] : []),
      ],
    },
    {
      role: "help",
      label: "Ajuda",
      submenu: [
        {
          label: "Abrir safeship.space no navegador",
          click: () => shell.openExternal(APP_URL),
        },
        {
          label: "Reportar um problema",
          click: () =>
            shell.openExternal(
              "https://github.com/pietrogmedeiros/shipsafe-desktop/issues/new",
            ),
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
