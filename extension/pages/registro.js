const $ = (id) => document.getElementById(id);
const T = (k, vars) => (window.LoudStickers && LoudStickers.t ? LoudStickers.t(k, vars) : k);
const THEME_KEY = "loudstickers-tema";
let onlyErrors = false;
let entries = [];

function getTheme() {
  try {
    const saved = JSON.parse(localStorage.getItem(THEME_KEY) || "null");
    if (saved === "dark" || saved === "light") return saved;
  } catch (e) { /* ignora */ }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(mode, persist = false) {
  const dark = mode === "dark";
  document.body.classList.toggle("dark", dark);
  $("themeBtn").textContent = dark ? T("app.themeLight") : T("app.themeDark");
  if (persist) {
    try { localStorage.setItem(THEME_KEY, JSON.stringify(dark ? "dark" : "light")); } catch (e) { /* ignora */ }
  }
}

function applyTexts() {
  $("title").textContent = T("log.title");
  $("desc").textContent = T("log.desc");
  $("dl").textContent = T("log.download");
  $("copy").textContent = T("log.copy");
  $("errors").textContent = onlyErrors ? T("log.showAll") : T("log.onlyErrors");
  $("clear").textContent = T("log.clear");
  render();
}

function render() {
  const box = $("log");
  box.textContent = "";
  const list = (onlyErrors ? entries.filter((e) => e.level !== "info") : entries).slice(-2000);
  for (const e of list) {
    const div = document.createElement("div");
    div.className = e.level === "error" ? "e" : e.level === "warn" ? "w" : "";
    div.textContent = `${e.ts.replace("T", " ").slice(0, 19)} [${e.level}] ${e.event}${e.data != null ? " " + JSON.stringify(e.data) : ""}`;
    box.append(div);
  }
  box.scrollTop = box.scrollHeight;
  const errs = entries.filter((e) => e.level === "error").length;
  const warns = entries.filter((e) => e.level === "warn").length;
  const sessions = new Set(entries.map((e) => e.session)).size;
  $("summary").textContent = T("log.summary", { total: entries.length, errs, warns, sessions });
}

function load() {
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get({ log: [] }, (res) => {
      entries = res.log || [];
      applyTexts();
    });
  } else {
    try {
      entries = JSON.parse(localStorage.getItem("loudstickers-local-log") || "[]");
    } catch (e) {
      entries = [];
    }
    applyTexts();
  }
}

$("themeBtn").addEventListener("click", () => {
  applyTheme(document.body.classList.contains("dark") ? "light" : "dark", true);
});

$("dl").addEventListener("click", () => {
  const version =
    typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getManifest
      ? chrome.runtime.getManifest().version
      : "1.1.0";
  const content = JSON.stringify(
    { exportado: new Date().toISOString(), version, ua: navigator.userAgent, entradas: entries },
    null,
    1
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  a.download = "loudstickers-registro-" + new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + ".json";
  a.click();
});

$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(JSON.stringify(entries, null, 1));
  $("copy").textContent = T("log.copied");
  setTimeout(() => ($("copy").textContent = T("log.copy")), 1500);
});

$("errors").addEventListener("click", () => {
  onlyErrors = !onlyErrors;
  $("errors").textContent = onlyErrors ? T("log.showAll") : T("log.onlyErrors");
  render();
});

$("clear").addEventListener("click", () => {
  if (!confirm(T("log.clearConfirm"))) return;
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ log: [] }, load);
  } else {
    localStorage.removeItem("loudstickers-local-log");
    load();
  }
});

$("studio").addEventListener("click", () => {
  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL) {
    window.open(chrome.runtime.getURL("pages/studio.html"), "_blank");
  } else {
    window.open("studio.html", "_blank");
  }
});

if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.log) {
      entries = changes.log.newValue || [];
      render();
    }
  });
}

applyTheme(getTheme(), false);
load();
