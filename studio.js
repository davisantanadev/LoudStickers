// Inicialização do Estúdio Local do LoudStickers no navegador.
(() => {
  window.addEventListener("loudstickers:theme", (ev) => {
    const dark = ev.detail && ev.detail.theme === "dark";
    document.body.classList.toggle("dark", dark);
  });

  const warn = document.getElementById("secure-warn");
  const missingAudio = typeof AudioEncoder === "undefined";
  const missingCrypto = typeof crypto === "undefined" || !crypto.subtle;
  if (warn && (missingAudio || missingCrypto)) {
    warn.style.display = "block";
    warn.textContent =
      "Atenção: este endereço bloqueou WebCodecs (AudioEncoder) ou WebCrypto. " +
      "Execute iniciar-loudstickers.bat (abre em http://127.0.0.1:8765) ou carregue esta pasta como extensão no Chrome.";
  }

  if (window.LoudStickers && window.LoudStickers.mountUI) {
    window.LoudStickers.mountUI({
      standalone: true,
      container: document.getElementById("studio-host") || document.body,
    });
  }
})();
