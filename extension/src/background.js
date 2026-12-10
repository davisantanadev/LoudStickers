// Service Worker da extensão LoudStickers:
// Abre/fecha o painel no WhatsApp Web, injeta sob demanda em abas já abertas
// e retransmite envios de figurinhas do Estúdio Local para a aba do WhatsApp Web.
const WA_URL = "https://web.whatsapp.com/";
const pendingOpen = new Set();

const MAIN_FILES = [
  "src/logger.js",
  "src/i18n.js",
  "src/convert.js",
  "src/wa.js",
  "src/ui.js",
  "src/main.js",
];

async function logToStorage(level, event, data) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    run: null,
    session: "background",
    data,
  };
  const { log = [] } = await chrome.storage.local.get({ log: [] });
  log.push(entry);
  await chrome.storage.local.set({ log: log.slice(-5000) });
}

async function ensureInjected(tabId) {
  try {
    const pong = await chrome.tabs.sendMessage(tabId, { loudstickers: "ping" });
    if (pong && pong.ok) return true;
  } catch (e) {
    /* aba aberta antes da extensão ou recarregada — injeta sob demanda */
  }
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["src/bridge.js"],
    world: "ISOLATED",
  });
  await chrome.scripting.executeScript({
    target: { tabId },
    files: MAIN_FILES,
    world: "MAIN",
  });
  await new Promise((r) => setTimeout(r, 350));
  return true;
}

async function togglePanelIn(tabId) {
  try {
    await ensureInjected(tabId);
    await chrome.tabs.sendMessage(tabId, { loudstickers: "togglePanel" });
  } catch (e) {
    await logToStorage("warn", "background:aba-sem-scripts", {
      error: String((e && e.message) || e),
    });
    pendingOpen.add(tabId);
    await chrome.tabs.reload(tabId);
  }
}

async function publishToOpenWhatsApp(msg) {
  const tabs = await chrome.tabs.query({ url: WA_URL + "*" });
  const waTab = tabs.find((t) => t.active) || tabs[0];
  if (!waTab || !waTab.id) {
    return {
      ok: false,
      error: "Nenhuma aba do WhatsApp Web aberta. Abra web.whatsapp.com e tente novamente.",
    };
  }
  try {
    await ensureInjected(waTab.id);
    if (msg.abrirReenviar) {
      await chrome.tabs.update(waTab.id, { active: true });
      await chrome.windows.update(waTab.windowId, { focused: true });
    }
    const res = await chrome.tabs.sendMessage(waTab.id, {
      loudstickers: "publishSticker",
      webpB64: msg.webpB64,
      oggB64: msg.oggB64,
      info: msg.info,
      destino: msg.destino,
      abrirReenviar: msg.abrirReenviar,
    });
    if (res && res.ok) {
      await chrome.tabs.update(waTab.id, { active: true });
      await chrome.windows.update(waTab.windowId, { focused: true });
    }
    return res || { ok: false, error: "Sem resposta da aba do WhatsApp Web." };
  } catch (e) {
    await logToStorage("error", "background:publish-erro", {
      error: String((e && e.stack) || e),
    });
    return { ok: false, error: (e && e.message) || String(e) };
  }
}

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details && details.reason !== "install" && details.reason !== "update") return;
  try {
    const tabs = await chrome.tabs.query({ url: WA_URL + "*" });
    for (const tab of tabs) {
      if (!tab.id) continue;
      try {
        await ensureInjected(tab.id);
      } catch (e) {
        await logToStorage("warn", "background:reinjecao-aba", {
          tabId: tab.id,
          error: String((e && e.message) || e),
        });
      }
    }
  } catch (e) {
    /* ignora */
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  try {
    if (tab && tab.url && tab.url.startsWith(WA_URL)) {
      return await togglePanelIn(tab.id);
    }
    const [waTab] = await chrome.tabs.query({ url: WA_URL + "*" });
    if (waTab) {
      await chrome.tabs.update(waTab.id, { active: true });
      await chrome.windows.update(waTab.windowId, { focused: true });
      return await togglePanelIn(waTab.id);
    }
    await chrome.tabs.create({ url: chrome.runtime.getURL("pages/studio.html") });
  } catch (e) {
    await logToStorage("error", "background:erro-acao", {
      error: String((e && e.stack) || e),
    });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== "object") return;
  if (msg.loudstickers === "openLog") {
    chrome.runtime.openOptionsPage();
  } else if (msg.loudstickers === "openStudio") {
    chrome.tabs.create({ url: chrome.runtime.getURL("pages/studio.html") });
  } else if (msg.loudstickers === "openWhatsApp") {
    chrome.tabs.create({ url: WA_URL }).then((created) => {
      pendingOpen.add(created.id);
    });
  } else if (msg.loudstickers === "pageReady" && sender.tab && pendingOpen.has(sender.tab.id)) {
    pendingOpen.delete(sender.tab.id);
    chrome.tabs.sendMessage(sender.tab.id, { loudstickers: "togglePanel" }).catch(() => {});
  } else if (msg.loudstickers === "publishToWA") {
    publishToOpenWhatsApp(msg).then(sendResponse);
    return true;
  }
});
