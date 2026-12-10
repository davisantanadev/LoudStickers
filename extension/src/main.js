// Inicialização da extensão LoudStickers dentro do WhatsApp Web.
(() => {
  const LS = window.LoudStickers;
  if (!LS || LS._started) return;
  LS._started = true;

  async function waitForWA(maxMs = 180000) {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      try {
        if (LS.wa.hasLoader()) {
          const CC = LS.wa.ns("WAWebChatCollection");
          if (CC && CC.ChatCollection) return Date.now() - t0;
        }
      } catch (e) {
        /* carregando */
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error(LS.t ? LS.t("wa.loadTimeout") : "WhatsApp Web não carregou em 3 minutos.");
  }

  (async () => {
    try {
      LS.mountUI({ standalone: false });
    } catch (e) {
      LS.error("ui:erro-montagem", e);
    }
    try {
      const ms = await waitForWA();
      LS.info("wa:pronto", { ms });
      await new Promise((r) => setTimeout(r, 8000));
      await LS.wa.diagnose();
    } catch (e) {
      LS.error("wa:nao-pronto", e);
    }
  })();
})();
