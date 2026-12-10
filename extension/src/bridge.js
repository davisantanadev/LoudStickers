// Ponte no mundo isolado da extensão LoudStickers:
// - Persiste logs em chrome.storage.local
// - Encaminha comandos entre a página (mundo MAIN) e o service worker
// - Permite enviar figurinhas do Estúdio Local diretamente para uma aba já aberta do WhatsApp Web
// - Encerra timers, fila e listeners de forma segura se a extensão for recarregada
(() => {
  if (window.__loudstickersBridge) return;
  window.__loudstickersBridge = true;
  document.documentElement.dataset.loudstickersBridge = "1";

  const MAX_ENTRIES = 5000;
  const RELOAD_MSG = "A extensão foi atualizada. Recarregue a aba do WhatsApp Web (F5) e tente novamente.";
  let queue = [];
  let timer = null;
  let writing = Promise.resolve();
  let disposed = false;
  const pendingPublish = new Map(); // reqId -> { done, timeout }

  function isContextValid() {
    if (disposed) return false;
    try {
      return !!(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
    } catch (e) {
      return false;
    }
  }

  function safeLastError() {
    try {
      return chrome.runtime && chrome.runtime.lastError ? chrome.runtime.lastError : null;
    } catch (e) {
      return e;
    }
  }

  function teardown() {
    if (disposed) return;
    disposed = true;
    queue = [];
    try {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    } catch (e) {
      /* ignora */
    }
    try {
      window.removeEventListener("message", onWindowMessage);
      window.removeEventListener("pagehide", onPageHide);
    } catch (e) {
      /* ignora */
    }
    try {
      delete window.__loudstickersBridge;
      delete document.documentElement.dataset.loudstickersBridge;
    } catch (e) {
      /* ignora */
    }
    for (const [reqId, item] of pendingPublish.entries()) {
      pendingPublish.delete(reqId);
      try {
        if (item.timeout) clearTimeout(item.timeout);
      } catch (e) {
        /* ignora */
      }
      try {
        item.done({ ok: false, error: RELOAD_MSG });
      } catch (e) {
        /* ignora */
      }
    }
    try {
      if (location.origin && location.origin !== "null") {
        window.postMessage({ __loudstickers: "extensionReloaded" }, location.origin);
      }
    } catch (e) {
      /* ignora */
    }
    console.debug("[LoudStickers] bridge encerrada após recarregamento da extensão.");
  }

  function safeSend(msg) {
    if (!isContextValid()) {
      teardown();
      return Promise.resolve({ ok: false, error: RELOAD_MSG });
    }
    try {
      const p = chrome.runtime.sendMessage(msg);
      if (p && typeof p.then === "function") {
        return p.catch((err) => {
          const text = String((err && err.message) || err || "");
          if (/context invalidated/i.test(text) || !isContextValid()) {
            teardown();
            return { ok: false, error: RELOAD_MSG };
          }
          return { ok: false, error: text || "Sem resposta da extensão." };
        });
      }
      return Promise.resolve(null);
    } catch (e) {
      teardown();
      return Promise.resolve({ ok: false, error: RELOAD_MSG });
    }
  }

  function flush() {
    try {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    } catch (e) {
      /* ignora */
    }
    if (!isContextValid()) {
      teardown();
      return writing;
    }
    const batch = queue;
    queue = [];
    if (!batch.length) return writing;
    writing = writing
      .then(
        () =>
          new Promise((resolve) => {
            if (!isContextValid()) {
              teardown();
              return resolve();
            }
            try {
              chrome.storage.local.get({ log: [] }, (res) => {
                if (!isContextValid() || safeLastError()) {
                  if (!isContextValid()) teardown();
                  return resolve();
                }
                try {
                  let log = ((res && res.log) || []).concat(batch);
                  if (log.length > MAX_ENTRIES) {
                    log = log.slice(log.length - MAX_ENTRIES);
                  }
                  if (!isContextValid()) {
                    teardown();
                    return resolve();
                  }
                  chrome.storage.local.set({ log }, () => {
                    if (!isContextValid()) teardown();
                    else safeLastError();
                    resolve();
                  });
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
      )
      .catch(() => {
        teardown();
      });
    return writing;
  }

  function onWindowMessage(ev) {
    if (ev.source !== window || disposed) return;
    const d = ev.data;
    if (!d || typeof d !== "object") return;

    if (!isContextValid()) {
      teardown();
      if (d.__loudstickers === "publishToWA" && d.reqId) {
        try {
          window.postMessage(
            { __loudstickers: "publishToWAResult", reqId: d.reqId, ok: false, error: RELOAD_MSG },
            location.origin
          );
        } catch (e) {
          /* ignora */
        }
      }
      return;
    }

    if (d.__loudstickers === "log" && d.entry) {
      queue.push(d.entry);
      if (!timer) timer = setTimeout(flush, 400);
    } else if (d.__loudstickers === "getLog") {
      flush()
        .then(() => {
          if (!isContextValid()) return teardown();
          try {
            chrome.storage.local.get({ log: [] }, (res) => {
              if (!isContextValid() || safeLastError()) return;
              window.postMessage(
                { __loudstickers: "logResponse", reqId: d.reqId, log: (res && res.log) || [] },
                location.origin
              );
            });
          } catch (e) {
            teardown();
          }
        })
        .catch(() => teardown());
    } else if (d.__loudstickers === "clearLog") {
      queue = [];
      writing = writing
        .then(
          () =>
            new Promise((resolve) => {
              if (!isContextValid()) {
                teardown();
                return resolve();
              }
              try {
                chrome.storage.local.set({ log: [] }, () => {
                  if (!isContextValid()) teardown();
                  else safeLastError();
                  resolve();
                });
              } catch (e) {
                teardown();
                resolve();
              }
            })
        )
        .catch(() => teardown());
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
        try {
          window.postMessage(
            {
              __loudstickers: "publishToWAResult",
              reqId: d.reqId,
              ...(res || { ok: false, error: RELOAD_MSG }),
            },
            location.origin
          );
        } catch (e) {
          /* ignora */
        }
      });
    } else if (d.__loudstickers === "publishStickerResult" && pendingPublish.has(d.reqId)) {
      const item = pendingPublish.get(d.reqId);
      pendingPublish.delete(d.reqId);
      try {
        if (item.timeout) clearTimeout(item.timeout);
      } catch (e) {
        /* ignora */
      }
      item.done({ ok: !!d.ok, error: d.error || null });
    }
  }

  function onPageHide() {
    flush();
  }

  window.addEventListener("message", onWindowMessage);
  window.addEventListener("pagehide", onPageHide);

  if (isContextValid()) {
    try {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (!isContextValid() || !msg || typeof msg !== "object") return;
        if (msg.loudstickers === "ping") {
          try {
            sendResponse({ ok: true });
          } catch (e) {
            teardown();
          }
          return;
        }
        if (msg.loudstickers === "togglePanel") {
          window.postMessage({ __loudstickers: "togglePanel" }, location.origin);
          try {
            sendResponse({ ok: true });
          } catch (e) {
            teardown();
          }
          return;
        }
        if (msg.loudstickers === "publishSticker") {
          const reqId = "pub_" + Date.now() + "_" + Math.random().toString(36).slice(2);
          const reply = (res) => {
            if (!isContextValid()) return;
            try {
              sendResponse(res);
            } catch (e) {
              teardown();
            }
          };
          const timeout = setTimeout(() => {
            if (!pendingPublish.has(reqId)) return;
            pendingPublish.delete(reqId);
            if (!isContextValid()) {
              teardown();
              return;
            }
            reply({ ok: false, error: "Tempo esgotado ao enviar no WhatsApp Web." });
          }, 60000);
          pendingPublish.set(reqId, { done: reply, timeout });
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
    } catch (e) {
      teardown();
    }
  }
})();
