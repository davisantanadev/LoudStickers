// Ponte no mundo isolado da extensão LoudStickers:
// - Persiste logs em chrome.storage.local
// - Encaminha comandos entre a página (mundo MAIN) e o service worker
(() => {
  const MAX_ENTRIES = 5000;
  let queue = [];
  let timer = null;
  let writing = Promise.resolve();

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
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.loudstickers === "togglePanel") {
      window.postMessage({ __loudstickers: "togglePanel" }, location.origin);
    }
  });

  window.addEventListener("pagehide", () => {
    flush();
  });
})();
