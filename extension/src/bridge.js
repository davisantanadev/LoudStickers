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
  const pendingPublish = new Map();

  function flush() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const batch = queue;
    queue = [];
    if (!batch.length) return writing;
    writing = writing.then(
      () =>
        new Promise((resolve) => {
          chrome.storage.local.get({ log: [] }, (res) => {
            let log = (res.log || []).concat(batch);
            if (log.length > MAX_ENTRIES) {
              log = log.slice(log.length - MAX_ENTRIES);
            }
            chrome.storage.local.set({ log }, resolve);
          });
        })
    );
    return writing;
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (!d || typeof d !== "object") return;

    if (d.__loudstickers === "log" && d.entry) {
      queue.push(d.entry);
      if (!timer) timer = setTimeout(flush, 400);
    } else if (d.__loudstickers === "getLog") {
      flush().then(() => {
        chrome.storage.local.get({ log: [] }, (res) => {
          window.postMessage(
            { __loudstickers: "logResponse", reqId: d.reqId, log: res.log || [] },
            location.origin
          );
        });
      });
    } else if (d.__loudstickers === "clearLog") {
      queue = [];
      writing = writing.then(
        () => new Promise((resolve) => chrome.storage.local.set({ log: [] }, resolve))
      );
    } else if (d.__loudstickers === "openLog") {
      chrome.runtime.sendMessage({ loudstickers: "openLog" }).catch(() => {});
    } else if (d.__loudstickers === "openStudio") {
      chrome.runtime.sendMessage({ loudstickers: "openStudio" }).catch(() => {});
    } else if (d.__loudstickers === "uiReady") {
      chrome.runtime.sendMessage({ loudstickers: "pageReady" }).catch(() => {});
    } else if (d.__loudstickers === "publishToWA") {
      chrome.runtime
        .sendMessage({
          loudstickers: "publishToWA",
          webpB64: d.webpB64,
          oggB64: d.oggB64,
          info: d.info,
          destino: d.destino,
          abrirReenviar: d.abrirReenviar,
        })
        .then((res) => {
          window.postMessage(
            { __loudstickers: "publishToWAResult", reqId: d.reqId, ...(res || { ok: false, error: "Sem resposta" }) },
            location.origin
          );
        })
        .catch((err) => {
          window.postMessage(
            { __loudstickers: "publishToWAResult", reqId: d.reqId, ok: false, error: String((err && err.message) || err) },
            location.origin
          );
        });
    } else if (d.__loudstickers === "publishStickerResult" && pendingPublish.has(d.reqId)) {
      const done = pendingPublish.get(d.reqId);
      pendingPublish.delete(d.reqId);
      done({ ok: !!d.ok, error: d.error || null });
    }
  });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== "object") return;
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

  window.addEventListener("pagehide", () => {
    flush();
  });
})();
