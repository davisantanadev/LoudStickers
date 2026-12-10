// Ponte no mundo isolado da extensão LoudStickers:
// - Persiste logs em chrome.storage.local
// - Encaminha comandos entre a página (mundo MAIN) e o service worker
// - Permite enviar figurinhas do Estúdio Local diretamente para uma aba já aberta do WhatsApp Web
(() => {
  if (window.__loudstickersBridge) return;
  window.__loudstickersBridge = true;
  document.documentElement.dataset.loudstickersBridge = "1";

  const MAX_ENTRIES = 5000;
  let queue = [];
  let timer = null;
  let writing = Promise.resolve();
  let disposed = false;
  const pendingPublish = new Map();

  function isContextValid() {
    if (disposed) return false;
    try {
      return !!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
    } catch (e) {
      return false;
    }
  }

  function teardown() {
    if (disposed) return;
    disposed = true;
    queue = [];
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    window.removeEventListener("message", onWindowMessage);
    window.removeEventListener("pagehide", onPageHide);
  }

  function safeSend(msg) {
    if (!isContextValid()) {
      teardown();
      return Promise.resolve(null);
    }
    try {
      const p = chrome.runtime.sendMessage(msg);
      return p && typeof p.catch === "function" ? p.catch(() => null) : Promise.resolve(null);
    } catch (e) {
      teardown();
      return Promise.resolve(null);
    }
  }

  function flush() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (!isContextValid()) {
      teardown();
      return writing;
    }
    const batch = queue;
    queue = [];
    if (!batch.length) return writing;
    writing = writing.then(
      () =>
        new Promise((resolve) => {
          if (!isContextValid()) {
            teardown();
            return resolve();
          }
          try {
            chrome.storage.local.get({ log: [] }, (res) => {
              if (!isContextValid() || chrome.runtime.lastError) {
                if (!isContextValid()) teardown();
                return resolve();
              }
              try {
                let log = ((res && res.log) || []).concat(batch);
                if (log.length > MAX_ENTRIES) {
                  log = log.slice(log.length - MAX_ENTRIES);
                }
                chrome.storage.local.set({ log }, () => resolve());
              } catch (e) {
                teardown();
                resolve();
              }
            });
          } catch (e) {
            teardown();
            resolve();
          }
        })
    );
    return writing;
  }

  function onWindowMessage(ev) {
    if (ev.source !== window) return;
    if (!isContextValid()) {
      teardown();
      return;
    }
    const d = ev.data;
    if (!d || typeof d !== "object") return;

    if (d.__loudstickers === "log" && d.entry) {
      queue.push(d.entry);
      if (!timer) timer = setTimeout(flush, 400);
    } else if (d.__loudstickers === "getLog") {
      flush().then(() => {
        if (!isContextValid()) return teardown();
        try {
          chrome.storage.local.get({ log: [] }, (res) => {
            if (!isContextValid() || chrome.runtime.lastError) return;
            window.postMessage(
              { __loudstickers: "logResponse", reqId: d.reqId, log: (res && res.log) || [] },
              location.origin
            );
          });
        } catch (e) {
          teardown();
        }
      });
    } else if (d.__loudstickers === "clearLog") {
      queue = [];
      writing = writing.then(
        () =>
          new Promise((resolve) => {
            if (!isContextValid()) {
              teardown();
              return resolve();
            }
            try {
              chrome.storage.local.set({ log: [] }, () => resolve());
            } catch (e) {
              teardown();
              resolve();
            }
          })
      );
    } else if (d.__loudstickers === "openLog") {
      safeSend({ loudstickers: "openLog" });
    } else if (d.__loudstickers === "openStudio") {
      safeSend({ loudstickers: "openStudio" });
    } else if (d.__loudstickers === "uiReady") {
      safeSend({ loudstickers: "pageReady" });
    } else if (d.__loudstickers === "publishToWA") {
      safeSend({
        loudstickers: "publishToWA",
        webpB64: d.webpB64,
        oggB64: d.oggB64,
        info: d.info,
        destino: d.destino,
        abrirReenviar: d.abrirReenviar,
      }).then((res) => {
        window.postMessage(
          { __loudstickers: "publishToWAResult", reqId: d.reqId, ...(res || { ok: false, error: "Sem resposta da extensão. Recarregue a página." }) },
          location.origin
        );
      });
    } else if (d.__loudstickers === "publishStickerResult" && pendingPublish.has(d.reqId)) {
      const done = pendingPublish.get(d.reqId);
      pendingPublish.delete(d.reqId);
      done({ ok: !!d.ok, error: d.error || null });
    }
  }

  function onPageHide() {
    flush();
  }

  window.addEventListener("message", onWindowMessage);
  window.addEventListener("pagehide", onPageHide);

  if (isContextValid()) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!isContextValid() || !msg || typeof msg !== "object") return;
      if (msg.loudstickers === "ping") {
        sendResponse({ ok: true });
        return;
      }
      if (msg.loudstickers === "togglePanel") {
        window.postMessage({ __loudstickers: "togglePanel" }, location.origin);
        sendResponse({ ok: true });
        return;
      }
      if (msg.loudstickers === "publishSticker") {
        const reqId = "pub_" + Date.now() + "_" + Math.random().toString(36).slice(2);
        const timeout = setTimeout(() => {
          if (pendingPublish.has(reqId)) {
            pendingPublish.delete(reqId);
            sendResponse({ ok: false, error: "Tempo esgotado ao enviar no WhatsApp Web." });
          }
        }, 60000);
        pendingPublish.set(reqId, (res) => {
          clearTimeout(timeout);
          sendResponse(res);
        });
        window.postMessage(
          {
            __loudstickers: "publishSticker",
            reqId,
            webpB64: msg.webpB64,
            oggB64: msg.oggB64,
            info: msg.info,
            destino: msg.destino,
            abrirReenviar: msg.abrirReenviar,
          },
          location.origin
        );
        return true;
      }
    });
  }
})();
