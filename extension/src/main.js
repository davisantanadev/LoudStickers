// Inicialização da extensão LoudStickers dentro do WhatsApp Web.
(() => {
  const LS = window.LoudStickers;
  if (!LS || LS._started) return;
  LS._started = true;

  function b64ToBlob(b64, type) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type });
  }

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

  // Recebe figurinhas enviadas do Estúdio Local e publica direto no WhatsApp Web
  window.addEventListener("message", async (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (!d || d.__loudstickers !== "publishSticker") return;
    try {
      if (!LS.wa.hasLoader()) await waitForWA(15000);
      const webp = b64ToBlob(d.webpB64, "image/webp");
      const ogg = b64ToBlob(d.oggB64, "audio/ogg; codecs=opus");
      await LS.wa.publish(
        { webp, ogg, info: d.info },
        { destino: d.destino || "abierto", abrirReenviar: !!d.abrirReenviar }
      );
      window.postMessage({ __loudstickers: "publishStickerResult", reqId: d.reqId, ok: true }, location.origin);
    } catch (e) {
      LS.error("wa:publish-remoto-erro", e);
      window.postMessage(
        {
          __loudstickers: "publishStickerResult",
          reqId: d.reqId,
          ok: false,
          error: (e && e.message) || String(e),
        },
        location.origin
      );
    }
  });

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
