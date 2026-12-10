// Service Worker da extensão LoudStickers:
// Abre/fecha o painel no WhatsApp Web ou inicia o Estúdio Local no navegador.
const WA_URL = "https://web.whatsapp.com/";
const pendingOpen = new Set();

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

async function togglePanelIn(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { loudstickers: "togglePanel" });
  } catch (e) {
    await logToStorage("warn", "background:aba-sem-scripts", {
      error: String((e && e.message) || e),
    });
    pendingOpen.add(tabId);
    await chrome.tabs.reload(tabId);
  }
}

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

chrome.runtime.onMessage.addListener((msg, sender) => {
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
  }
});
