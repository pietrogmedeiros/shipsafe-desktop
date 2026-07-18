// SafeShip Desktop — preload.
// Runs in an isolated world (contextIsolation: true), so it cannot patch the
// page's window.fetch directly. Instead it injects a tiny script into the page's
// MAIN world that wraps fetch and, when a scan POST completes, dispatches a DOM
// CustomEvent. DOM events cross the world boundary, so we listen for it here and
// forward the result to the main process, which fires the native notification.

const { ipcRenderer } = require("electron");

function injectScanDetector() {
  const source = `(() => {
    if (window.__safeshipScanDetector) return;
    window.__safeshipScanDetector = true;

    const flag = (scan) => {
      if (!scan) return;
      window.dispatchEvent(new CustomEvent("safeship:scan-done", {
        detail: { grade: scan.grade, url: scan.url, score: scan.score },
      }));
    };

    const isScanPost = (url, method) =>
      typeof url === "string" &&
      url.includes("/api/scans") &&
      String(method || "GET").toUpperCase() === "POST";

    // Wrap fetch (the client uses fetch for scans).
    const origFetch = window.fetch;
    if (origFetch) {
      window.fetch = async function (...args) {
        const res = await origFetch.apply(this, args);
        try {
          const req = args[0];
          const url = typeof req === "string" ? req : (req && req.url) || "";
          const method = (args[1] && args[1].method) || (req && req.method);
          if (isScanPost(url, method) && res.ok) {
            res.clone().json().then((data) => flag(data && data.scan)).catch(() => {});
          }
        } catch (_) {}
        return res;
      };
    }

    // Also wrap XHR, just in case a code path uses it.
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      this.__ss = { method, url };
      return origOpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function (...args) {
      this.addEventListener("load", () => {
        try {
          const info = this.__ss || {};
          if (isScanPost(info.url, info.method) && this.status >= 200 && this.status < 300) {
            const data = JSON.parse(this.responseText);
            flag(data && data.scan);
          }
        } catch (_) {}
      });
      return origSend.apply(this, args);
    };
  })();`;

  const script = document.createElement("script");
  script.textContent = source;
  const root = document.head || document.documentElement;
  if (root) {
    root.appendChild(script);
    script.remove();
  }
}

// documentElement usually exists at preload time; if not, wait for the DOM.
if (document.documentElement) {
  injectScanDetector();
} else {
  document.addEventListener("DOMContentLoaded", injectScanDetector, { once: true });
}

// Bridge the main-world event to the main process.
window.addEventListener("safeship:scan-done", (event) => {
  ipcRenderer.send("scan-done", (event && event.detail) || {});
});
