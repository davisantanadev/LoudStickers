// Registro de eventos e diagnóstico do LoudStickers.
(() => {
  const LS = (window.LoudStickers = window.LoudStickers || {});
  if (LS.log) return;

  LS.VERSION = "1.1.0";
  LS.sessionId = Math.random().toString(36).slice(2, 10);
  LS.entries = [];
  LS.activeRun = null;

  const MAX_MEM = 3000;
  const LOCAL_LOG_KEY = "loudstickers-local-log";
  const listeners = new Set();
  const isStandalone = () => location.hostname !== "web.whatsapp.com";

  function maskIds(s) {
    return String(s).replace(/\d{7,}/g, (m) => "…" + m.slice(-3));
  }

  function sanitize(value, depth = 0) {
    if (value == null) return value;
    if (depth > 4) return "[profundidade máxima]";
    if (
      value instanceof Error ||
      (value && typeof value === "object" && "stack" in value && "message" in value)
    ) {
      return {
        name: value.name,
        message: maskIds(String(value.message)),
        stack: maskIds(String(value.stack || "")).slice(0, 4000),
      };
    }
    if (typeof Blob !== "undefined" && value instanceof Blob) {
      return { blob: true, size: value.size, type: value.type };
    }
    if (value instanceof ArrayBuffer) return { arrayBuffer: value.byteLength };
    if (ArrayBuffer.isView(value)) return { bytes: value.byteLength };
    if (typeof value === "string") {
      return maskIds(value.length > 3000 ? value.slice(0, 3000) + "…" : value);
    }
    if (typeof value === "number" || typeof value === "boolean") return value;
    if (typeof value === "bigint") return String(value);
    if (typeof value === "function") return "[função " + (value.name || "anônima") + "]";
    if (Array.isArray(value)) return value.slice(0, 50).map((v) => sanitize(v, depth + 1));
    if (typeof value === "object") {
      const out = {};
      let n = 0;
      for (const k of Object.keys(value)) {
        if (n++ > 60) {
          out["…"] = "mais chaves omitidas";
          break;
        }
        try {
          out[k] = sanitize(value[k], depth + 1);
        } catch (e) {
          out[k] = "[ilegível]";
        }
      }
      return out;
    }
    return String(value);
  }

  function persistLocal(entry) {
    if (!isStandalone()) return;
    try {
      const raw = localStorage.getItem(LOCAL_LOG_KEY);
      const list = raw ? JSON.parse(raw) : [];
      list.push(entry);
      localStorage.setItem(LOCAL_LOG_KEY, JSON.stringify(list.slice(-500)));
    } catch (e) {
      /* ignora cota */
    }
  }

  function log(level, event, data) {
    const entry = {
      ts: new Date().toISOString(),
      level,
      event,
      run: LS.activeRun,
      session: LS.sessionId,
      data: sanitize(data),
    };
    LS.entries.push(entry);
    if (LS.entries.length > MAX_MEM) {
      LS.entries.splice(0, LS.entries.length - MAX_MEM);
    }
    try {
      if (!LS._bridgeDead && location.origin && location.origin !== "null") {
        window.postMessage({ __loudstickers: "log", entry }, location.origin);
      }
    } catch (e) {
      /* sem bridge */
    }
    persistLocal(entry);
    console.debug("[LoudStickers]", level, event, entry.data ?? "");
    for (const l of listeners) {
      try {
        l(entry);
      } catch (e) {
        /* ignora */
      }
    }
    return entry;
  }

  LS.log = log;
  LS.info = (event, data) => log("info", event, data);
  LS.warn = (event, data) => log("warn", event, data);
  LS.error = (event, data) => log("error", event, data);
  LS.onLog = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  };
  LS.maskIds = maskIds;

  LS.run = async function (name, fn) {
    const prev = LS.activeRun;
    const id = name + "-" + Date.now().toString(36);
    LS.activeRun = id;
    const t0 = performance.now();
    log("info", name + ":inicio", null);
    try {
      const r = await fn();
      log("info", name + ":fim", { ms: Math.round(performance.now() - t0) });
      return r;
    } catch (err) {
      log("error", name + ":erro", {
        ms: Math.round(performance.now() - t0),
        error: err,
      });
      throw err;
    } finally {
      LS.activeRun = prev;
    }
  };

  const EXT_MARK = "chrome-extension://";
  window.addEventListener(
    "error",
    (ev) => {
      const stack = (ev.error && ev.error.stack) || "";
      const fromExt =
        (ev.filename || "").startsWith(EXT_MARK) || stack.includes(EXT_MARK);
      if (!fromExt && !LS.activeRun) return;
      log("error", fromExt ? "erro-global-extensao" : "erro-global-pagina", {
        message: ev.message,
        file: ev.filename,
        line: ev.lineno,
        col: ev.colno,
        error: ev.error,
      });
    },
    true
  );

  window.addEventListener("unhandledrejection", (ev) => {
    const r = ev.reason;
    const stack = (r && r.stack) || "";
    const fromExt = stack.includes(EXT_MARK);
    if (!fromExt && !LS.activeRun) return;
    log("error", fromExt ? "promessa-rejeitada-extensao" : "promessa-rejeitada-pagina", {
      reason: r,
    });
  });

  LS.getStoredLog = function () {
    if (isStandalone()) {
      try {
        const raw = localStorage.getItem(LOCAL_LOG_KEY);
        return Promise.resolve(raw ? JSON.parse(raw) : LS.entries);
      } catch (e) {
        return Promise.resolve(LS.entries);
      }
    }
    if (LS._bridgeDead) return Promise.resolve(LS.entries);
    return new Promise((resolve) => {
      const reqId = Math.random().toString(36).slice(2);
      const timer = setTimeout(() => {
        window.removeEventListener("message", onMsg);
        resolve(null);
      }, 3000);
      function onMsg(ev) {
        const d = ev.data;
        if (
          ev.source !== window ||
          !d ||
          d.__loudstickers !== "logResponse" ||
          d.reqId !== reqId
        ) {
          return;
        }
        clearTimeout(timer);
        window.removeEventListener("message", onMsg);
        resolve(d.log || []);
      }
      window.addEventListener("message", onMsg);
      window.postMessage({ __loudstickers: "getLog", reqId }, location.origin);
    });
  };

  log("info", "logger:pronto", {
    version: LS.VERSION,
    url: location.href,
    ua: navigator.userAgent,
  });
})();
