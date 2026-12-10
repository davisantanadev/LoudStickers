// Interface do LoudStickers em Shadow DOM (100% compatível com Trusted Types do WhatsApp Web).
// Estilo Framed Sheet (taste-skill): moldura lateral + folha de trabalho plana, sem sombras em repouso,
// com alternância Claro/Escuro suave, prévia ampliada com zoom e faixa de até 10 s arrastável.
(() => {
  const LS = (window.LoudStickers = window.LoudStickers || {});
  const log = (lvl, ev, data) => (LS.log ? LS.log(lvl, ev, data) : console.log(ev, data));
  const FRAME = 1 / 30;
  const MIN_LEN = 0.3;
  const MAX_LEN = 10;
  const DEFAULT_LEN = 10;
  const THEME_KEY = "loudstickers-tema";

  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }

  .overlay {
    position: fixed; inset: 0; z-index: 2147483001;
    background: rgba(12, 16, 22, .62);
    display: flex; align-items: center; justify-content: center; padding: 14px;
  }
  .overlay.standalone {
    position: static; inset: auto; z-index: auto;
    background: transparent; padding: 0; min-height: 100vh; align-items: stretch;
  }

  /* Framed Sheet tokens — Light (padrão) e Dark com transição suave */
  .frame {
    --ground: #edf1f5;
    --surface: #ffffff;
    --raised: #f5f7fa;
    --active: #e3e9ef;
    --border: #dfe4ea;
    --rule: #edf0f3;
    --control: #c7cfd8;
    --text: #131416;
    --muted: #5d646c;
    --accent: #1b6c80;
    --accent-soft: rgba(27, 108, 128, .13);
    --accent-fg: #ffffff;
    --amber: #e59a28;
    --ok: #1e7b4f;
    --ok-bg: #dcfae5;
    --warn: #92400e;
    --warn-bg: #fffbeb;
    --err: #c4242a;
    --no: #8b949e;
    --stage-bg: #07090d;

    display: grid;
    grid-template-columns: 224px 1fr;
    width: min(1040px, 96vw);
    max-height: 94vh;
    background: var(--ground);
    color: var(--text);
    border-radius: 18px;
    border: 1px solid var(--border);
    overflow: hidden;
    font-size: 14px;
    line-height: 1.45;
    transition: background-color 240ms cubic-bezier(.22,1,.36,1), color 240ms cubic-bezier(.22,1,.36,1), border-color 240ms cubic-bezier(.22,1,.36,1);
  }
  .overlay.standalone .frame {
    width: 100%;
    max-width: 1280px;
    max-height: none;
    min-height: 100vh;
    margin: 0 auto;
    border-radius: 0;
    border: none;
  }
  .frame.dark {
    --ground: #0e1116;
    --surface: #161b22;
    --raised: #1c222b;
    --active: #232b36;
    --border: #27303c;
    --rule: #202833;
    --control: #3a4554;
    --text: #eef2f6;
    --muted: #8b96a6;
    --accent: #2ca6c2;
    --accent-soft: rgba(44, 166, 194, .18);
    --accent-fg: #081318;
    --amber: #eab349;
    --ok: #34d399;
    --ok-bg: rgba(16, 185, 129, .18);
    --warn: #f5b942;
    --warn-bg: rgba(245, 158, 11, .16);
    --err: #f87171;
    --no: #64748b;
    --stage-bg: #05070a;
  }

  .sheet, .block, .summary, input, select, button, .track, .logbox {
    transition: background-color 240ms cubic-bezier(.22,1,.36,1), color 240ms cubic-bezier(.22,1,.36,1), border-color 240ms cubic-bezier(.22,1,.36,1);
  }
  @media (prefers-reduced-motion: reduce) {
    .frame, .sheet, .block, .summary, input, select, button, .track, .logbox { transition: none !important; }
  }

  /* Sidebar (L-frame tintado) */
  .sidebar {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 18px 12px 14px;
    background: var(--ground);
    gap: 16px;
  }
  .overlay.standalone .sidebar {
    position: sticky;
    top: 0;
    height: 100vh;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 8px 10px;
  }
  .brand-mark { width: 32px; height: 32px; flex: none; display: block; }
  .brand-name { font-size: 16px; font-weight: 600; letter-spacing: -0.02em; margin: 0; color: var(--text); }
  .brand-sub { font-size: 11.5px; color: var(--muted); }

  .nav-group { display: flex; flex-direction: column; gap: 3px; }
  .nav-label { font-size: 12px; color: var(--muted); padding: 6px 10px 4px; font-weight: 500; }
  .nav-btn {
    display: flex; align-items: center; gap: 9px; width: 100%;
    text-align: left; border: none; background: transparent; color: var(--muted);
    padding: 8px 10px; border-radius: 8px; font-size: 13.5px; font-weight: 500; cursor: pointer;
  }
  .nav-btn:hover:not(:disabled) { background: var(--active); color: var(--text); }
  .nav-btn.on { background: var(--surface); color: var(--text); font-weight: 600; border: 1px solid var(--border); }
  .nav-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--control); flex: none; }
  .nav-btn.on .nav-dot { background: var(--accent); }

  .side-foot {
    display: flex; flex-direction: column; gap: 6px; padding-top: 10px; border-top: 1px solid var(--rule);
  }
  .side-action {
    display: flex; align-items: center; gap: 8px; width: 100%;
    padding: 7px 10px; border-radius: 8px; border: 1px solid transparent;
    background: transparent; color: var(--muted); font-size: 12.5px; font-weight: 500;
    text-decoration: none; cursor: pointer;
  }
  .side-action:hover { background: var(--active); color: var(--text); }
  .side-action svg { width: 15px; height: 15px; flex: none; }

  /* Folha de trabalho (White/Charcoal sheet inset 8px) */
  .sheet-wrap { padding: 8px 8px 8px 0; display: flex; flex-direction: column; min-width: 0; overflow: hidden; }
  .sheet {
    flex: 1;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 20px 24px 22px;
    overflow: auto;
    min-width: 0;
  }

  .topbar {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
    padding-bottom: 14px; border-bottom: 1px solid var(--rule); margin-bottom: 16px;
  }
  .topbar h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.25; }
  .topbar-desc { margin: 4px 0 0; color: var(--muted); font-size: 13px; max-width: 62ch; }
  .topbar-right { display: flex; align-items: center; gap: 8px; flex: none; }
  .meta-line { font-family: "IBM Plex Mono", ui-monospace, Consolas, monospace; font-size: 11.5px; color: var(--muted); font-variant-numeric: tabular-nums; }

  .close-btn {
    width: 32px; height: 32px; border-radius: 8px; border: 1px solid var(--border);
    background: var(--raised); color: var(--muted); font-size: 18px; line-height: 1; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .close-btn:hover { color: var(--text); background: var(--active); }

  /* Blocos do editor (separação plana por hairline + step de tom) */
  .block {
    background: var(--raised);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px 18px;
    margin: 0 0 14px;
  }
  .block.off > *:not(.stage-shell) { opacity: .48; }
  .block.off { pointer-events: none; }
  .block.off .stage-bar { opacity: .48; }
  .block-hdr {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    margin: 0 0 12px;
  }
  .block-hdr h3 { margin: 0; font-size: 14.5px; font-weight: 600; color: var(--text); }
  .limit-tag {
    font-family: "IBM Plex Mono", ui-monospace, Consolas, monospace;
    font-size: 11.5px; font-variant-numeric: tabular-nums;
    padding: 2px 8px; border-radius: 999px;
    background: var(--accent-soft); color: var(--accent); font-weight: 500;
  }

  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin: 8px 0; }
  .grow { flex: 1; }
  .muted { color: var(--muted); font-size: 12.5px; }
  .mono { font-family: "IBM Plex Mono", ui-monospace, Consolas, monospace; font-variant-numeric: tabular-nums; }
  .note { color: var(--warn); font-size: 12.5px; margin-top: 6px; }

  button { font: inherit; cursor: pointer; }
  button:disabled { opacity: .42; cursor: default; }
  .act {
    height: 34px; padding: 0 16px; border-radius: 6px; border: 1px solid var(--text);
    background: var(--text); color: var(--surface); font-size: 13px; font-weight: 500;
  }
  .act:hover:not(:disabled) { opacity: .88; }
  .act-accent {
    height: 34px; padding: 0 16px; border-radius: 6px; border: 1px solid var(--accent);
    background: var(--accent); color: var(--accent-fg); font-size: 13px; font-weight: 600;
  }
  .act-accent:hover:not(:disabled) { opacity: .9; }
  .sec {
    height: 30px; padding: 0 11px; border-radius: 6px; border: 1px solid var(--control);
    background: var(--surface); color: var(--text); font-size: 12.5px; font-weight: 500;
  }
  .sec:hover:not(:disabled) { background: var(--active); }
  .icon-btn { width: 30px; height: 30px; padding: 0; text-align: center; }

  input[type=text] {
    width: 220px; height: 32px; padding: 0 10px; border-radius: 6px;
    border: 1px solid var(--control); background: var(--surface); color: var(--text); font: inherit;
  }
  input[type=text].emoji-in { width: 76px; text-align: center; }
  input[type=number] {
    width: 82px; height: 30px; padding: 0 8px; border-radius: 6px;
    border: 1px solid var(--control); background: var(--surface); color: var(--text);
    font-family: "IBM Plex Mono", ui-monospace, Consolas, monospace; font-size: 12.5px; font-variant-numeric: tabular-nums;
  }
  input[type=range] { accent-color: var(--accent); cursor: pointer; }
  select {
    height: 32px; padding: 0 10px; border-radius: 6px;
    border: 1px solid var(--control); background: var(--surface); color: var(--text); font: inherit; max-width: 100%;
  }
  .meta { display: grid; grid-template-columns: auto 1fr; gap: 8px 12px; align-items: center; margin: 8px 0 12px; }
  label.chk { display: flex; gap: 8px; align-items: flex-start; margin: 8px 0; cursor: pointer; }

  /* Etapa 2: Campo preto grande com controle de Zoom */
  .stage-shell {
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--stage-bg);
    overflow: hidden;
  }
  .vstage {
    position: relative;
    width: 100%;
    height: 400px;
    min-height: 320px;
    background: var(--stage-bg);
    overflow: auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .vstage-zoom {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transform-origin: center center;
    transition: transform 140ms ease-out;
  }
  .vstage video {
    display: block;
    max-width: 100%;
    max-height: 392px;
    background: var(--stage-bg);
  }
  .crop-layer { position: absolute; pointer-events: none; overflow: hidden; }
  .crop-box {
    position: absolute; border: 2px solid var(--accent);
    box-shadow: 0 0 0 9999px rgba(0,0,0,.58);
    cursor: move; pointer-events: auto; touch-action: none;
  }
  .crop-h {
    position: absolute; width: 11px; height: 11px; background: var(--accent);
    border: 1.5px solid #fff; border-radius: 2px; margin: -5.5px 0 0 -5.5px;
  }
  .stage-bar {
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;
    padding: 8px 12px; background: var(--surface); border-top: 1px solid var(--border);
  }
  .zoom-ctrl { display: flex; align-items: center; gap: 6px; }
  .zoom-range { width: 110px; }
  .zoom-val { min-width: 42px; text-align: right; font-size: 12px; color: var(--muted); }

  .thumb {
    width: 168px; height: 168px; object-fit: contain; border-radius: 8px;
    border: 1px solid var(--border);
    background: repeating-conic-gradient(#cbd5e1 0 25%, #f1f5f9 0 50%) 50% / 16px 16px;
  }
  .frame.dark .thumb {
    background: repeating-conic-gradient(#26303d 0 25%, #18202a 0 50%) 50% / 16px 16px;
  }

  /* Barra de tempo / áudio com janela selecionada ARRASTÁVEL (máx 10 s) */
  .track {
    position: relative; height: 42px; margin: 14px 8px 6px;
    background: var(--surface); border: 1px solid var(--border);
    border-radius: 8px; cursor: pointer; touch-action: none; user-select: none;
  }
  .track.audio { height: 64px; }
  .track canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; border-radius: 7px; }
  .track .sel {
    position: absolute; top: 0; bottom: 0;
    background: var(--accent-soft);
    border-top: 2px solid var(--accent);
    border-bottom: 2px solid var(--accent);
    cursor: grab;
    pointer-events: auto;
    display: flex; align-items: center; justify-content: center;
  }
  .track .sel.dragging { cursor: grabbing; background: rgba(27, 108, 128, .26); }
  .track .sel-grip {
    display: flex; gap: 3px; pointer-events: none; opacity: .75;
  }
  .track .sel-grip i {
    display: block; width: 2px; height: 14px; border-radius: 1px; background: var(--accent);
  }
  .track .handle {
    position: absolute; top: -4px; bottom: -4px; width: 14px; margin-left: -7px;
    background: var(--accent); border-radius: 4px; cursor: ew-resize; z-index: 2;
  }
  .track .handle::after {
    content: ""; position: absolute; left: 4px; top: 12px; bottom: 12px; width: 4px;
    border-left: 1px solid rgba(255,255,255,.85); border-right: 1px solid rgba(255,255,255,.85);
  }
  .track .ph {
    position: absolute; top: -6px; bottom: -6px; width: 2px; margin-left: -1px;
    background: var(--amber); pointer-events: none; z-index: 3;
  }
  .times { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--muted); margin: 0 8px; }
  .trim { display: grid; grid-template-columns: auto auto 1fr; gap: 8px 12px; align-items: center; margin-top: 8px; }

  .seg { display: inline-flex; border: 1px solid var(--control); border-radius: 6px; overflow: hidden; background: var(--surface); }
  .seg button { border: none; padding: 0 11px; height: 28px; background: transparent; color: var(--muted); font-size: 12.5px; font-weight: 500; }
  .seg button.on { background: var(--accent); color: var(--accent-fg); }

  .summary { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 9px 12px; margin: 6px 0; font-size: 13px; }

  table.grid { border-collapse: separate; border-spacing: 3px; margin: 8px 0; font-size: 11.5px; font-family: "IBM Plex Mono", ui-monospace, Consolas, monospace; font-variant-numeric: tabular-nums; }
  table.grid th { color: var(--muted); font-weight: 500; padding: 3px 5px; text-align: center; }
  table.grid th.side { text-align: right; }
  table.grid td button { width: 54px; height: 28px; border-radius: 5px; border: 1px solid transparent; font-size: 11.5px; background: transparent; color: var(--no); }
  table.grid td button.ok { background: var(--ok-bg); color: var(--text); }
  table.grid td button.baja { background: var(--warn-bg); color: var(--text); }
  table.grid td button.no, table.grid td button.fuera { cursor: default; opacity: .55; }
  table.grid td button.sel { border-color: var(--text); font-weight: 600; }

  .legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; color: var(--muted); margin-top: 6px; }
  .legend i { display: inline-block; width: 11px; height: 11px; border-radius: 3px; vertical-align: -1px; margin-right: 5px; }

  .stale { color: var(--warn); font-size: 12.5px; font-weight: 500; }
  .bar { height: 5px; background: var(--border); border-radius: 3px; overflow: hidden; margin-top: 8px; }
  .bar > div { height: 100%; width: 0; background: var(--accent); transition: width .18s; }
  .status { font-size: 13px; margin: 8px 0 0; min-height: 18px; }
  .status.err { color: var(--err); font-weight: 500; }
  .result { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; margin-top: 12px; }

  details { margin-top: 10px; }
  summary { cursor: pointer; color: var(--muted); font-size: 12.5px; font-weight: 500; }
  .logbox {
    max-height: 150px; overflow: auto; font: 11.5px/1.4 "IBM Plex Mono", ui-monospace, Consolas, monospace;
    background: var(--surface); border: 1px solid var(--border); padding: 8px 10px; border-radius: 8px;
    white-space: pre-wrap; margin-top: 8px;
  }
  .logbox .e { color: var(--err); }
  .logbox .w { color: var(--warn); }

  @media (max-width: 780px) {
    .frame { grid-template-columns: 1fr; max-height: 96vh; }
    .sidebar { flex-direction: row; flex-wrap: wrap; align-items: center; padding: 10px 12px; gap: 8px; }
    .nav-group { flex-direction: row; flex-wrap: wrap; }
    .nav-label { display: none; }
    .nav-btn { width: auto; padding: 6px 10px; }
    .side-foot { flex-direction: row; border-top: none; padding-top: 0; }
    .side-action { width: auto; }
    .sheet-wrap { padding: 0 8px 8px; }
    .vstage { height: 280px; min-height: 220px; }
  }
  `;

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === "class") el.className = v;
        else if (k === "style") el.style.cssText = v;
        else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
        else if (k in el) el[k] = v;
        else el.setAttribute(k, v);
      }
    }
    for (const c of children.flat()) {
      if (c != null) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  function svgEl(tag, attrs, ...children) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    for (const c of children.flat()) if (c) el.append(c);
    return el;
  }

  function makeLogoMark() {
    return svgEl(
      "svg",
      { class: "brand-mark", viewBox: "0 0 128 128", "aria-hidden": "true" },
      svgEl("rect", { x: 6, y: 6, width: 116, height: 116, rx: 24, fill: "#1b6c80" }),
      svgEl("path", { d: "M26 24 h64 a10 10 0 0 1 10 10 v44 l-26 26 h-48 a10 10 0 0 1 -10 -10 v-60 a10 10 0 0 1 10 -10 z", fill: "#ffffff" }),
      svgEl("path", { d: "M100 78 l-26 26 v-16 a10 10 0 0 1 10 -10 z", fill: "#b9dce4" }),
      svgEl("rect", { x: 33, y: 54, width: 9, height: 24, rx: 4.5, fill: "#1b6c80" }),
      svgEl("rect", { x: 48, y: 38, width: 9, height: 48, rx: 4.5, fill: "#1b6c80" }),
      svgEl("rect", { x: 63, y: 46, width: 9, height: 36, rx: 4.5, fill: "#e59a28" }),
      svgEl("rect", { x: 78, y: 56, width: 9, height: 20, rx: 4.5, fill: "#1b6c80" })
    );
  }

  function makeThemeIcon(dark) {
    if (dark) {
      return svgEl(
        "svg",
        { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" },
        svgEl("circle", { cx: 12, cy: 12, r: 4 }),
        svgEl("path", { d: "M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" })
      );
    }
    return svgEl(
      "svg",
      { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round" },
      svgEl("path", { d: "M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" })
    );
  }

  function attachStyles(root) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } catch (e) {
      log("warn", "ui:estilos-fallback", e);
      root.append(h("style", { textContent: CSS }));
    }
  }

  function download(blob, name) {
    const a = h("a", { href: URL.createObjectURL(blob), download: name });
    document.body.append(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 2000);
  }

  async function saveLog() {
    const stored = LS.getStoredLog ? await LS.getStoredLog() : LS.entries;
    const entries = stored && stored.length ? stored : LS.entries;
    const content = JSON.stringify(
      { exportado: new Date().toISOString(), version: LS.VERSION, ua: navigator.userAgent, entradas: entries },
      null,
      1
    );
    const blob = new Blob([content], { type: "application/json" });
    const name = "loudstickers-registro-" + new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + ".json";
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: "Registro JSON", accept: { "application/json": [".json"] } }],
        });
        const w = await handle.createWritable();
        await w.write(blob);
        await w.close();
        log("info", "registro:salvo", { nome: handle.name, entradas: entries.length });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
        log("warn", "registro:seletor-falhou", e);
      }
    }
    download(blob, name);
    log("info", "registro:baixado", { nome: name, entradas: entries.length });
  }
  LS.saveLog = saveLog;

  const fmtT = (t) => (t >= 60 ? Math.floor(t / 60) + ":" + (t % 60).toFixed(2).padStart(5, "0") : t.toFixed(2) + " s");
  const fmtB = (b) => (b >= 1e6 ? (b / 1e6).toFixed(2) + " MB" : Math.round(b / 1000) + " KB");

  const store = {
    get(k, def) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? def : JSON.parse(v);
      } catch (e) {
        return def;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
        /* ignora */
      }
    },
  };

  function detectInitialTheme() {
    const saved = store.get(THEME_KEY, null);
    if (saved === "dark" || saved === "light") return saved;
    try {
      if (document.body.classList.contains("dark") || document.documentElement.classList.contains("dark")) return "dark";
      if (matchMedia("(prefers-color-scheme: dark)").matches) return "dark";
    } catch (e) {
      /* ignora */
    }
    return "light";
  }

  const baseName = (f) => (f && f.name.replace(/\.[^.]+$/, "")) || "loudsticker";

  function mount(opts = {}) {
    if (document.getElementById("loudstickers-root")) return;
    const standalone =
      typeof opts.standalone === "boolean" ? opts.standalone : location.hostname !== "web.whatsapp.com";
    const canSendWA = !standalone && !!(LS.wa && LS.wa.hasLoader && LS.wa.hasLoader());
    const mountTarget = opts.container || document.body;

    const host = h("div", { id: "loudstickers-root" });
    mountTarget.append(host);
    const root = host.attachShadow({ mode: "open" });
    attachStyles(root);

    const T = (k, vars) => (LS.t ? LS.t(k, vars) : k);
    const tr = (el, prop, key, vars) => {
      el[prop] = T(key, typeof vars === "function" ? vars() : vars);
      return el;
    };

    const G = { busy: false, forms: [], refreshNav: () => {}, theme: detectInitialTheme() };
    const setBusy = (b) => {
      G.busy = b;
      G.forms.forEach((f) => f.refresh());
      G.refreshNav();
    };
    const run = async (name, fn) => {
      const ac = new AbortController();
      G.abort = ac;
      setBusy(true);
      try {
        return await LS.run(name, () => fn(ac.signal));
      } finally {
        G.abort = null;
        setBusy(false);
      }
    };

    // ============================================================ linha do tempo (máx 10s + arrastar barra)
    function makeTrimmer(kind, hintKey) {
      const isVideo = kind === "video";
      const media = isVideo ? h("video", { playsInline: true, preload: "auto" }) : h("audio", { preload: "auto" });
      const wave = isVideo ? null : h("canvas");
      const selGrip = h("span", { class: "sel-grip" }, h("i"), h("i"), h("i"));
      const selBar = tr(h("div", { class: "sel" }, selGrip), "title", "trim.windowHandle");
      const hS = tr(h("div", { class: "handle" }), "title", "trim.startHandle");
      const hE = tr(h("div", { class: "handle" }), "title", "trim.endHandle");
      const ph = h("div", { class: "ph" });
      const track = tr(
        h("div", { class: "track" + (isVideo ? "" : " audio") }, wave, selBar, ph, hS, hE),
        "title",
        "trim.trackTitle"
      );
      const tLeft = h("span", { class: "mono" }), tRight = h("span", { class: "mono" });
      const playSegBtn = tr(h("button", { class: "sec" }), "textContent", "trim.playSeg");
      const playCurBtn = tr(h("button", { class: "sec" }), "textContent", "trim.playCur");
      const playEndBtn = tr(h("button", { class: "sec" }), "textContent", "trim.playEnd");
      const curLbl = h("span", { class: "muted mono grow", style: "text-align:right" });
      const startNum = h("input", { type: "number", min: 0, step: 0.01 });
      const endNum = h("input", { type: "number", min: 0, step: 0.01 });
      const startCur = tr(tr(h("button", { class: "sec" }), "textContent", "trim.useCursor"), "title", "trim.useCursorStart");
      const endCur = tr(tr(h("button", { class: "sec" }), "textContent", "trim.useCursor"), "title", "trim.useCursorEnd");
      const lenLbl = h("span", { class: "limit-tag" });
      const tState = {
        start: 0, end: 0, playhead: 0, stopAt: null, dur: 0, offset: 0,
        url: null, peaks: null, peakMax: 1, muted: false, cropMode: "off", crop: null, zoom: 1,
      };
      const listeners = new Set();
      const emit = () => listeners.forEach((fn) => fn());
      const mkStep = (txt, titleKey, fn) => tr(h("button", { class: "sec icon-btn", textContent: txt, onclick: fn }), "title", titleKey);
      const hintEl = hintKey ? tr(h("div", { class: "muted", style: "margin-top:8px" }), "textContent", hintKey) : null;

      let stageShell = null, layoutCrop = () => {};
      if (isVideo) {
        const cropLayer = h("div", { class: "crop-layer", style: "display:none" });
        const cropBox = h("div", { class: "crop-box" });
        const handles = [
          ["nw", "0%", "0%", "nwse-resize"], ["n", "50%", "0%", "ns-resize"], ["ne", "100%", "0%", "nesw-resize"],
          ["e", "100%", "50%", "ew-resize"], ["se", "100%", "100%", "nwse-resize"], ["s", "50%", "100%", "ns-resize"],
          ["sw", "0%", "100%", "nesw-resize"], ["w", "0%", "50%", "ew-resize"],
        ];
        for (const [id, lx, ty, cur] of handles) {
          cropBox.append(h("div", { class: "crop-h", "data-h": id, style: `left:${lx};top:${ty};cursor:${cur}` }));
        }
        cropLayer.append(cropBox);

        const zoomWrap = h("div", { class: "vstage-zoom" }, media, cropLayer);
        const vstage = h("div", { class: "vstage" }, zoomWrap);

        // Barra de zoom + recorte acoplada ao campo preto ampliado
        const zOutBtn = tr(h("button", { class: "sec icon-btn", textContent: "−" }), "title", "zoom.out");
        const zRange = h("input", { type: "range", class: "zoom-range", min: 100, max: 300, step: 10, value: 100 });
        const zInBtn = tr(h("button", { class: "sec icon-btn", textContent: "+" }), "title", "zoom.in");
        const zResetBtn = h("button", { class: "sec mono", textContent: "100%", title: "Redefinir zoom para 100%" });

        const setZoom = (pct) => {
          const clamped = Math.max(100, Math.min(300, Math.round(pct / 10) * 10));
          tState.zoom = clamped / 100;
          zRange.value = String(clamped);
          zResetBtn.textContent = clamped + "%";
          zoomWrap.style.transform = `scale(${tState.zoom})`;
          layoutCrop();
        };
        zOutBtn.addEventListener("click", () => setZoom(tState.zoom * 100 - 20));
        zInBtn.addEventListener("click", () => setZoom(tState.zoom * 100 + 20));
        zResetBtn.addEventListener("click", () => setZoom(100));
        zRange.addEventListener("input", () => setZoom(+zRange.value));
        vstage.addEventListener("wheel", (ev) => {
          if (!ev.ctrlKey) return;
          ev.preventDefault();
          setZoom(tState.zoom * 100 + (ev.deltaY < 0 ? 20 : -20));
        }, { passive: false });

        const btnOff = tr(h("button"), "textContent", "crop.off");
        const btnFree = tr(h("button"), "textContent", "crop.free");
        const btnSq = tr(h("button"), "textContent", "crop.square");
        const resetBtn = tr(h("button", { class: "sec", style: "display:none" }), "textContent", "crop.reset");
        const sizeLbl = h("span", { class: "muted mono" });

        const stageBar = h(
          "div",
          { class: "stage-bar" },
          h("div", { class: "row", style: "margin:0" }, tr(h("span", { class: "muted" }), "textContent", "crop.label"), h("span", { class: "seg" }, btnOff, btnFree, btnSq), resetBtn, sizeLbl),
          h("div", { class: "zoom-ctrl" }, tr(h("span", { class: "muted" }), "textContent", "zoom.label"), zOutBtn, zRange, zInBtn, zResetBtn)
        );
        stageShell = h("div", { class: "stage-shell" }, vstage, stageBar);

        const videoRect = () => {
          const cw = media.clientWidth || 0, ch = media.clientHeight || 0;
          const vw = media.videoWidth || 0, vh = media.videoHeight || 0;
          if (!cw || !ch || !vw || !vh) return null;
          const s = Math.min(cw / vw, ch / vh);
          const rw = vw * s, rh = vh * s;
          return { x: (cw - rw) / 2, y: (ch - rh) / 2, w: rw, h: rh, vw, vh };
        };

        const defaultCrop = (mode) => {
          const vw = media.videoWidth || 1, vh = media.videoHeight || 1;
          if (mode === "1:1") {
            const side = Math.min(vw, vh);
            const w = side / vw, hgt = side / vh;
            return { x: (1 - w) / 2, y: (1 - hgt) / 2, w, h: hgt };
          }
          return { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
        };

        layoutCrop = () => {
          const on = tState.cropMode !== "off" && tState.dur > 0;
          btnOff.classList.toggle("on", tState.cropMode === "off");
          btnFree.classList.toggle("on", tState.cropMode === "free");
          btnSq.classList.toggle("on", tState.cropMode === "1:1");
          resetBtn.style.display = on ? "" : "none";
          const vr = on ? videoRect() : null;
          if (!on || !vr || !tState.crop) {
            cropLayer.style.display = "none";
            sizeLbl.textContent = on ? T("crop.hint") : "";
            return;
          }
          cropLayer.style.display = "";
          cropLayer.style.left = vr.x + "px";
          cropLayer.style.top = vr.y + "px";
          cropLayer.style.width = vr.w + "px";
          cropLayer.style.height = vr.h + "px";
          const c = tState.crop;
          cropBox.style.left = c.x * 100 + "%";
          cropBox.style.top = c.y * 100 + "%";
          cropBox.style.width = c.w * 100 + "%";
          cropBox.style.height = c.h * 100 + "%";
          sizeLbl.textContent = `${Math.round(c.w * vr.vw)}×${Math.round(c.h * vr.vh)} px`;
        };

        const setCropMode = (mode) => {
          if (G.busy) return;
          tState.cropMode = mode;
          if (mode === "off") tState.crop = null;
          else if (mode === "1:1") tState.crop = defaultCrop("1:1");
          else if (!tState.crop) tState.crop = defaultCrop("free");
          layoutCrop();
          emit();
        };
        btnOff.addEventListener("click", () => setCropMode("off"));
        btnFree.addEventListener("click", () => setCropMode("free"));
        btnSq.addEventListener("click", () => setCropMode("1:1"));
        resetBtn.addEventListener("click", () => {
          if (G.busy || tState.cropMode === "off") return;
          tState.crop = defaultCrop(tState.cropMode);
          layoutCrop();
          emit();
        });

        let cDrag = null;
        cropBox.addEventListener("pointerdown", (ev) => {
          if (G.busy || !tState.crop) return;
          const vr = videoRect();
          if (!vr) return;
          ev.preventDefault();
          ev.stopPropagation();
          const handle = ev.target && ev.target.dataset ? ev.target.dataset.h : null;
          cDrag = { h: handle || "move", sx: ev.clientX, sy: ev.clientY, start: { ...tState.crop }, vr, scale: tState.zoom || 1 };
          cropBox.setPointerCapture(ev.pointerId);
        });
        cropBox.addEventListener("pointermove", (ev) => {
          if (!cDrag) return;
          const { h: mode, sx, sy, start, vr, scale } = cDrag;
          const dx = (ev.clientX - sx) / (vr.w * scale);
          const dy = (ev.clientY - sy) / (vr.h * scale);
          const MIN = 0.08;
          let { x, y, w, h: hh } = start;
          if (mode === "move") {
            x = Math.max(0, Math.min(1 - w, x + dx));
            y = Math.max(0, Math.min(1 - hh, y + dy));
          } else {
            let r = x + w, b = y + hh;
            if (mode.includes("w")) x = Math.max(0, Math.min(r - MIN, x + dx));
            if (mode.includes("e")) r = Math.min(1, Math.max(x + MIN, r + dx));
            if (mode.includes("n")) y = Math.max(0, Math.min(b - MIN, y + dy));
            if (mode.includes("s")) b = Math.min(1, Math.max(y + MIN, b + dy));
            w = r - x;
            hh = b - y;
            if (tState.cropMode === "1:1") {
              const pxW = w * vr.vw, pxH = hh * vr.vh;
              let sidePx = mode === "n" || mode === "s" ? pxH : mode === "w" || mode === "e" ? pxW : Math.min(pxW, pxH);
              const minPx = Math.min(vr.vw, vr.vh) * MIN;
              sidePx = Math.max(
                minPx,
                Math.min(
                  sidePx,
                  (mode.includes("w") ? start.x + start.w : 1 - x) * vr.vw,
                  (mode.includes("n") ? start.y + start.h : 1 - y) * vr.vh
                )
              );
              const nw = sidePx / vr.vw, nh = sidePx / vr.vh;
              if (mode.includes("w")) x = start.x + start.w - nw;
              if (mode.includes("n")) y = start.y + start.h - nh;
              w = nw;
              hh = nh;
            }
          }
          tState.crop = { x, y, w, h: hh };
          layoutCrop();
          emit();
        });
        const endCDrag = () => { cDrag = null; };
        cropBox.addEventListener("pointerup", endCDrag);
        cropBox.addEventListener("pointercancel", endCDrag);
        media.addEventListener("loadedmetadata", layoutCrop);
        if (typeof ResizeObserver !== "undefined") new ResizeObserver(layoutCrop).observe(media);
      }

      const el = h(
        "div",
        null,
        isVideo ? stageShell : null,
        track,
        h("div", { class: "times" }, tLeft, tRight),
        h("div", { class: "row" }, playSegBtn, playCurBtn, playEndBtn, curLbl),
        h(
          "div",
          { class: "trim" },
          tr(h("span", { class: "muted" }), "textContent", "trim.start"),
          h(
            "span",
            { class: "row", style: "margin:0" },
            mkStep("−", "trim.prevFrame", () => setStart(tState.start - FRAME)),
            startNum,
            mkStep("+", "trim.nextFrame", () => setStart(tState.start + FRAME))
          ),
          h("span", { class: "row", style: "margin:0" }, startCur),
          tr(h("span", { class: "muted" }), "textContent", "trim.end"),
          h(
            "span",
            { class: "row", style: "margin:0" },
            mkStep("−", "trim.prevFrame", () => setEnd(tState.end - FRAME)),
            endNum,
            mkStep("+", "trim.nextFrame", () => setEnd(tState.end + FRAME))
          ),
          h("span", { class: "row", style: "margin:0" }, endCur, lenLbl)
        ),
        hintEl
      );

      const layout = () => {
        const d = tState.dur || 1;
        const pct = (x) => Math.max(0, Math.min(100, (x / d) * 100)) + "%";
        selBar.style.left = pct(tState.start);
        selBar.style.width = Math.max(0, ((tState.end - tState.start) / d) * 100) + "%";
        hS.style.left = pct(tState.start);
        hE.style.left = pct(tState.end);
        ph.style.left = pct(tState.playhead);
        tLeft.textContent = "0.00 s";
        tRight.textContent = fmtT(tState.dur);
        curLbl.textContent = T("trim.cursor", { time: fmtT(tState.playhead) });
        if (root.activeElement !== startNum) startNum.value = tState.start.toFixed(2);
        if (root.activeElement !== endNum) endNum.value = tState.end.toFixed(2);
        lenLbl.textContent = T("trim.duration", { time: fmtT(tState.end - tState.start) });
      };

      const drawWave = () => {
        if (!wave) return;
        const w = track.clientWidth, hh = track.clientHeight;
        if (!w) return;
        const dpr = window.devicePixelRatio || 1;
        wave.width = Math.round(w * dpr);
        wave.height = Math.round(hh * dpr);
        const ctx = wave.getContext("2d");
        ctx.clearRect(0, 0, wave.width, wave.height);
        if (!tState.peaks) return;
        ctx.fillStyle = getComputedStyle(track).getPropertyValue("--muted").trim() || "#5d646c";
        const n = tState.peaks.length, cols = wave.width, mid = wave.height / 2, norm = 1 / (tState.peakMax || 1);
        for (let x = 0; x < cols; x++) {
          const a = Math.floor((x / cols) * n), b = Math.max(a + 1, Math.floor(((x + 1) / cols) * n));
          let p = 0;
          for (let i = a; i < b && i < n; i++) if (tState.peaks[i] > p) p = tState.peaks[i];
          const hgt = Math.max(1, p * norm * (wave.height - 6));
          ctx.fillRect(x, mid - hgt / 2, 1, hgt);
        }
      };
      if (wave && typeof ResizeObserver !== "undefined") new ResizeObserver(drawWave).observe(track);

      let seeking = false, pendingSeek = null;
      const seekTo = (x) => {
        pendingSeek = x;
        if (!seeking) doSeek();
      };
      const doSeek = () => {
        if (pendingSeek == null) return;
        const x = pendingSeek;
        pendingSeek = null;
        seeking = true;
        tState.playhead = x;
        media.currentTime = tState.offset + x;
        layout();
      };
      media.addEventListener("seeked", () => {
        seeking = false;
        if (pendingSeek != null) doSeek();
      });

      const changed = () => {
        layout();
        emit();
      };

      // Limite automático de até 10 segundos em qualquer ajuste ou arraste
      const setStart = (x, doSeekFlag = true) => {
        if (!tState.dur) return;
        let ns = Math.max(0, Math.min(x, tState.dur - MIN_LEN));
        let ne = tState.end;
        if (ne - ns < MIN_LEN) ne = Math.min(tState.dur, ns + MIN_LEN);
        if (ne - ns > MAX_LEN) ne = Math.min(tState.dur, ns + MAX_LEN);
        if (ne - ns < MIN_LEN) ns = Math.max(0, ne - MIN_LEN);
        tState.start = ns;
        tState.end = ne;
        changed();
        if (doSeekFlag) {
          stop();
          seekTo(tState.start);
        }
      };

      const setEnd = (x, doSeekFlag = true) => {
        if (!tState.dur) return;
        let ne = Math.min(tState.dur, Math.max(x, MIN_LEN));
        let ns = tState.start;
        if (ne - ns < MIN_LEN) ns = Math.max(0, ne - MIN_LEN);
        if (ne - ns > MAX_LEN) ns = Math.max(0, ne - MAX_LEN);
        if (ne - ns < MIN_LEN) ne = Math.min(tState.dur, ns + MIN_LEN);
        tState.start = ns;
        tState.end = ne;
        changed();
        if (doSeekFlag) {
          stop();
          seekTo(Math.max(tState.start, tState.end - FRAME));
        }
      };

      const moveWindow = (newStart, winLen) => {
        if (!tState.dur) return;
        const len = Math.min(MAX_LEN, Math.max(MIN_LEN, Math.min(winLen, tState.dur)));
        const ns = Math.max(0, Math.min(newStart, tState.dur - len));
        tState.start = ns;
        tState.end = ns + len;
        changed();
        stop();
        seekTo(ns);
      };

      const tAt = (ev) => {
        const r = track.getBoundingClientRect();
        return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * tState.dur;
      };

      let drag = null;
      track.addEventListener("pointerdown", (ev) => {
        if (!tState.dur || G.busy) return;
        if (ev.target === hS) {
          drag = { mode: "s" };
        } else if (ev.target === hE) {
          drag = { mode: "e" };
        } else if (ev.target === selBar || selBar.contains(ev.target)) {
          const r = track.getBoundingClientRect();
          drag = {
            mode: "win",
            sx: ev.clientX,
            origStart: tState.start,
            winLen: tState.end - tState.start,
            pxToSec: tState.dur / Math.max(1, r.width),
          };
          selBar.classList.add("dragging");
        } else {
          drag = { mode: "p" };
        }
        track.setPointerCapture(ev.pointerId);
        stop();
        applyDrag(ev);
      });
      track.addEventListener("pointermove", (ev) => {
        if (drag) applyDrag(ev);
      });
      const endDrag = () => {
        drag = null;
        selBar.classList.remove("dragging");
      };
      track.addEventListener("pointerup", endDrag);
      track.addEventListener("pointercancel", endDrag);

      const applyDrag = (ev) => {
        if (!drag) return;
        if (drag.mode === "win") {
          const deltaSec = (ev.clientX - drag.sx) * drag.pxToSec;
          moveWindow(drag.origStart + deltaSec, drag.winLen);
          return;
        }
        const x = tAt(ev);
        if (drag.mode === "s") setStart(x);
        else if (drag.mode === "e") setEnd(x);
        else seekTo(x);
      };

      startNum.addEventListener("change", () => setStart(+startNum.value || 0));
      endNum.addEventListener("change", () => setEnd(+endNum.value || 0));
      startCur.addEventListener("click", () => setStart(tState.playhead));
      endCur.addEventListener("click", () => setEnd(tState.playhead));

      let raf = 0;
      const tick = () => {
        tState.playhead = Math.max(0, media.currentTime - tState.offset);
        layout();
        if (tState.stopAt != null && media.currentTime >= tState.offset + tState.stopAt) {
          stop();
          return;
        }
        if (!media.paused) raf = requestAnimationFrame(tick);
      };
      function stop() {
        cancelAnimationFrame(raf);
        if (!media.paused) media.pause();
        tState.stopAt = null;
      }
      const play = (from, to, muted = tState.muted) => {
        stop();
        tState.stopAt = to;
        media.muted = muted;
        seeking = false;
        pendingSeek = null;
        media.currentTime = tState.offset + from;
        return media
          .play()
          .then(() => {
            raf = requestAnimationFrame(tick);
          })
          .catch((e) => log("warn", "ui:reproduzir", e));
      };
      const toggleRange = (from, to) => {
        if (!media.paused) stop();
        else play(from, to);
      };
      playSegBtn.addEventListener("click", () => toggleRange(tState.start, tState.end));
      playCurBtn.addEventListener("click", () =>
        toggleRange(tState.playhead >= tState.start && tState.playhead < tState.end - 0.1 ? tState.playhead : tState.start, tState.end)
      );
      playEndBtn.addEventListener("click", () => toggleRange(Math.max(tState.start, tState.end - 2), tState.end));

      const load = (file, { duration, offset = 0, peaks = null, peakMax = 1 }) => {
        stop();
        if (tState.url) URL.revokeObjectURL(tState.url);
        tState.url = URL.createObjectURL(file);
        Object.assign(tState, {
          dur: duration,
          offset,
          start: 0,
          end: Math.min(duration, DEFAULT_LEN),
          playhead: 0,
          peaks,
          peakMax,
          cropMode: "off",
          crop: null,
          zoom: 1,
        });
        media.addEventListener("loadeddata", () => seekTo(0), { once: true });
        media.src = tState.url;
        changed();
        layoutCrop();
        requestAnimationFrame(drawWave);
      };
      const clear = () => {
        stop();
        if (tState.url) URL.revokeObjectURL(tState.url);
        tState.url = null;
        media.removeAttribute("src");
        Object.assign(tState, { dur: 0, start: 0, end: 0, playhead: 0, peaks: null, cropMode: "off", crop: null, zoom: 1 });
        changed();
        layoutCrop();
        drawWave();
      };

      layout();
      return {
        el, media, load, clear, stop, play, layout, drawWave,
        onChange: (fn) => listeners.add(fn),
        setMuted: (m) => {
          tState.muted = m;
          media.muted = m;
        },
        get loaded() { return tState.dur > 0; },
        get start() { return tState.start; },
        get end() { return tState.end; },
        get len() { return tState.end - tState.start; },
        get crop() { return tState.cropMode === "off" ? null : tState.crop; },
        get key() { return tState.start.toFixed(3) + "-" + tState.end.toFixed(3); },
      };
    }

    // ============================================================ blocos do editor
    const block = (titleKey, tagText, ...body) =>
      h(
        "div",
        { class: "block off" },
        h("div", { class: "block-hdr" }, tr(h("h3"), "textContent", titleKey), tagText ? h("span", { class: "limit-tag" }, tagText) : null),
        ...body
      );

    function makePicker(labelKey, accept, hintKey) {
      const input = h("input", { type: "file", accept, style: "display:none" });
      const btn = tr(h("button", { class: "act" }), "textContent", labelKey);
      const info = h("span", { class: "muted" }, T(hintKey));
      btn.addEventListener("click", () => input.click());
      return {
        el: h("div", { class: "row" }, btn, info, input),
        btn,
        info,
        setInfo: (key, vars) => { info.textContent = T(key, vars); },
        setRaw: (txt) => { info.textContent = txt; },
        onPick: (fn) =>
          input.addEventListener("change", () => {
            const f = input.files && input.files[0];
            input.value = "";
            if (f) fn(f);
          }),
      };
    }

    function makeAudioSource(onChange) {
      const picker = makePicker("pick.audio", "audio/*,video/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac,.mp4,.mov,.webm", "pick.audioHint");
      const trimmer = makeTrimmer("audio", "trim.hintAudio");
      const wrap = h("div", { style: "display:none" }, trimmer.el);
      const s = { file: null };
      picker.onPick(async (f) => {
        picker.setInfo("pick.reading", { name: f.name });
        await run("audio", async () => {
          try {
            const a = await LS.probeAudio(f);
            s.file = f;
            trimmer.load(f, { duration: a.duration, peaks: a.peaks, peakMax: a.peakMax });
            wrap.style.display = "";
            picker.setRaw(`${f.name} · ${fmtT(a.duration)}${a.peakMax < 0.001 ? T("pick.noSound") : ""}`);
            log("info", "ui:audio-escolhido", {
              nome: f.name,
              tipo: f.type,
              bytes: f.size,
              duracao: a.duration,
              canais: a.channels,
              pico: +a.peakMax.toFixed(4),
            });
          } catch (e) {
            log("error", "ui:audio-erro", e);
            picker.setInfo("pick.readErr", { msg: e.message });
            s.file = null;
            trimmer.clear();
            wrap.style.display = "none";
          }
        });
        onChange();
      });
      trimmer.onChange(onChange);
      return {
        els: [picker.el, wrap],
        trimmer,
        picker,
        get ready() { return !!s.file && trimmer.loaded; },
        get params() { return s.file ? { file: s.file, start: trimmer.start, dur: trimmer.len } : null; },
        get key() { return s.file ? s.file.name + s.file.size + "|" + trimmer.key : ""; },
      };
    }

    function makeFormat({ getParams, grid = true, sync = true, still = false, extras = [] }) {
      const f = { mode: "ajustar", an: null, anKey: null, sel: null };
      const segAjustar = tr(h("button", { class: "on" }), "textContent", "fmt.fit");
      const segRecortar = tr(h("button"), "textContent", "fmt.crop");
      const calcBtn = tr(h("button", { class: "act-accent" }), "textContent", "fmt.calc");
      const calcInfo = h("span", { class: "muted" }, T("fmt.calcHint"));
      const staleLbl = tr(h("div", { class: "stale", style: "display:none" }), "textContent", "fmt.stale");
      const calcBarIn = h("div");
      const calcBar = h("div", { class: "bar", style: "display:none" }, calcBarIn);
      const gridHost = h("div");
      const selLbl = h("div", { class: "row mono", style: "font-weight:500;font-size:12.5px" });
      const fpsNote = tr(h("div", { class: "note", style: "display:none" }), "textContent", "fmt.fpsWarn");
      const legend = h(
        "div",
        { class: "legend" },
        h("span", null, h("i", { style: "background:var(--ok-bg);border:1px solid var(--ok)" }), tr(h("span"), "textContent", "fmt.legendOk")),
        h("span", null, h("i", { style: "background:var(--warn-bg);border:1px solid var(--warn)" }), tr(h("span"), "textContent", "fmt.legendLow")),
        h("span", null, h("i", { style: "border:1px solid var(--control)" }), tr(h("span"), "textContent", "fmt.legendNo")),
        tr(h("span"), "textContent", "fmt.legendRec")
      );
      const syncNum = h("input", { type: "number", min: 0, max: 1000, step: 10, value: store.get("loudstickers-compensacao-ms", 0) });
      syncNum.addEventListener("change", () => {
        store.set("loudstickers-compensacao-ms", +syncNum.value || 0);
        api.onUpdate();
      });
      const stillChk = h("input", { type: "checkbox", onchange: () => api.onUpdate() });
      const stereoChk = h("input", { type: "checkbox", onchange: () => api.onUpdate() });
      const advRows = [];
      if (sync) {
        advRows.push(h("div", { class: "row" }, tr(h("span"), "textContent", "fmt.syncLabel"), syncNum, tr(h("span", { class: "muted" }), "textContent", "fmt.syncHint")));
      }
      if (still) {
        advRows.push(h("label", { class: "chk" }, stillChk, h("span", null, tr(h("span"), "textContent", "fmt.stillLabel"), tr(h("div", { class: "muted" }), "textContent", "fmt.stillHint"))));
      }
      const stereoNote = h("div", { class: "note", style: "display:none" });
      const updateStereoNote = () => {
        const p = getParams();
        if (!stereoChk.checked || !p || !LS.audioPlan) {
          stereoNote.style.display = "none";
          return;
        }
        const st = LS.audioPlan(p.audio.dur, 2);
        stereoNote.textContent = st.fits ? T("fmt.stereoWarn", { stereo: fmtB(st.bytes) }) : T("fmt.stereoNoFit");
        stereoNote.style.display = "";
      };
      const stereoRow = h("label", { class: "chk" }, stereoChk, h("span", null, tr(h("span"), "textContent", "fmt.stereoLabel"), stereoNote));
      const advanced = advRows.length ? h("details", null, tr(h("summary"), "textContent", "fmt.advanced"), ...advRows) : null;

      const fileId = (x) => (x ? x.name + "|" + x.size + "|" + x.lastModified : "");
      const key = () => {
        const p = getParams();
        if (!p) return null;
        const v = p.visual;
        const followsAudio = v.kind === "image" || p.fit !== "independiente";
        return JSON.stringify([v.kind, fileId(v.file), v.start, v.dur, v.crop || null, followsAudio ? p.fit : "", followsAudio ? +p.audio.dur.toFixed(3) : "", f.mode]);
      };
      const fullKey = () => {
        const p = getParams();
        if (!p) return null;
        return JSON.stringify([key(), fileId(p.audio.file), +p.audio.start.toFixed(3), +p.audio.dur.toFixed(3), p.fit, f.sel, api.options()]);
      };
      const fresh = () => !!f.an && f.anKey === key();
      const reset = () => {
        if (f.an) LS.release(f.an);
        f.an = null;
        f.sel = null;
        gridHost.textContent = "";
        selLbl.textContent = "";
        fpsNote.style.display = "none";
        calcInfo.textContent = T("fmt.calcHint");
      };

      const renderGrid = () => {
        gridHost.textContent = "";
        const an = f.an;
        if (!an) return;
        const L = LS.limits;
        const thead = h("tr", null, h("th", { class: "side" }, "px \\ fps"), L.FPS_LIST.map((x) => h("th", null, String(x))));
        const rows = L.SIDES.map((side) =>
          h(
            "tr",
            null,
            h("th", { class: "side" }, String(side)),
            L.FPS_LIST.map((fps) => {
              const c = an.cells.find((x) => x.side === side && x.fps === fps);
              const isAuto = an.auto && an.auto.side === side && an.auto.fps === fps;
              const isSel = f.sel && f.sel.side === side && f.sel.fps === fps;
              const can = !!c && (c.estado === "ok" || c.estado === "baja");
              const label = !c || c.estado === "fuera" ? "·" : c.estado === "no" ? "✕" : (isAuto ? "★" : "") + Math.round(c.est / 1000);
              const title =
                !c || c.estado === "fuera"
                  ? T("fmt.cellNa")
                  : c.estado === "no"
                  ? T("fmt.cellNo", { size: fmtB(c.estMin) })
                  : c.estado === "baja"
                  ? T("fmt.cellLow", { size: fmtB(c.est) })
                  : `≈ ${fmtB(c.est)}`;
              return h(
                "td",
                null,
                h("button", {
                  class: (c ? c.estado : "fuera") + (isSel ? " sel" : ""),
                  textContent: label,
                  title,
                  disabled: !can,
                  onclick: () => {
                    f.sel = { side, fps };
                    renderGrid();
                    api.onUpdate();
                  },
                })
              );
            })
          )
        );
        gridHost.append(h("table", { class: "grid" }, thead, rows));
        const c = f.sel && an.cells.find((x) => x.side === f.sel.side && x.fps === f.sel.fps);
        selLbl.textContent = c
          ? T("fmt.chosen", { side: c.side, fps: c.fps, size: fmtB(c.est), low: c.estado === "baja" ? T("fmt.chosenLow") : "" })
          : T("fmt.noneFits");
        fpsNote.style.display = c && c.fps > 25 ? "" : "none";
      };

      segAjustar.addEventListener("click", () => { f.mode = "ajustar"; api.onUpdate(); });
      segRecortar.addEventListener("click", () => { f.mode = "recortar"; api.onUpdate(); });
      calcBtn.addEventListener("click", async () => {
        const p = getParams();
        if (!p) return;
        reset();
        const k = key();
        api.onUpdate();
        try {
          const an = await run("analisar", (signal) =>
            LS.analyze({
              ...p,
              mode: f.mode,
              signal,
              onProgress: (txt, frac) => {
                calcInfo.textContent = txt;
                api.setProgress(frac);
              },
            })
          );
          f.an = an;
          f.anKey = k;
          f.sel = an.auto ? { side: an.auto.side, fps: an.auto.fps } : null;
          calcInfo.textContent = T("fmt.ready", { sec: (an.ms / 1000).toFixed(1) });
          renderGrid();
        } catch (e) {
          calcInfo.textContent = e.name === "AbortError" ? T("fmt.cancelled") : T("fmt.error", { msg: e.message });
        }
        api.setProgress(0);
        api.onUpdate();
      });

      const body = [...extras, h("div", { class: "row" }, tr(h("span", { class: "muted" }), "textContent", "fmt.frame"), h("span", { class: "seg" }, segAjustar, segRecortar)), stereoRow];
      if (grid) body.push(h("div", { class: "row" }, calcBtn, calcInfo), calcBar, staleLbl, gridHost, selLbl, fpsNote, legend);
      if (advanced) body.push(advanced);

      const api = {
        body,
        onUpdate: () => {},
        setProgress: (frac) => {
          calcBar.style.display = frac > 0 ? "" : "none";
          calcBarIn.style.width = Math.round(frac * 100) + "%";
        },
        refresh() {
          const has = !!getParams();
          updateStereoNote();
          const stale = !!f.an && !fresh();
          staleLbl.style.display = stale ? "" : "none";
          gridHost.style.opacity = stale ? ".35" : "";
          gridHost.style.pointerEvents = stale ? "none" : "";
          calcBtn.disabled = G.busy || !has;
          segAjustar.disabled = segRecortar.disabled = G.busy;
          segAjustar.classList.toggle("on", f.mode === "ajustar");
          segRecortar.classList.toggle("on", f.mode === "recortar");
        },
        get ready() { return grid ? fresh() && !!f.sel : !!getParams(); },
        reset,
        fullKey,
        options: () => ({ syncMs: sync ? +syncNum.value || 0 : 0, still: still && stillChk.checked, stereo: stereoChk.checked }),
        async prepare(signal, onProgress) {
          const p = getParams();
          if (grid) return { an: f.an, side: f.sel.side, fps: f.sel.fps, audio: p.audio, temp: false };
          const an = await LS.analyze({ ...p, mode: f.mode, signal, onProgress });
          return { an, side: an.auto.side, fps: an.auto.fps, audio: p.audio, temp: true };
        },
      };
      return api;
    }

    function makeCreate({ fmt, getBase }) {
      const META_KEY = "loudstickers-metadatos";
      const packInput = tr(h("input", { type: "text", maxLength: 128 }), "placeholder", "create.packPh");
      const authorInput = tr(h("input", { type: "text", maxLength: 128 }), "placeholder", "create.authorPh");
      const emojiInput = tr(h("input", { type: "text", maxLength: 24, class: "emoji-in" }), "placeholder", "create.emojiPh");
      const loadMeta = () => {
        const m = store.get(META_KEY, {}) || {};
        packInput.value = m.paquete || "";
        authorInput.value = m.autor || "";
        emojiInput.value = m.emoji || "🔊";
      };
      const saveMeta = () => store.set(META_KEY, { paquete: packInput.value, autor: authorInput.value, emoji: emojiInput.value || "🔊" });
      loadMeta();
      packInput.addEventListener("change", saveMeta);
      authorInput.addEventListener("change", saveMeta);
      emojiInput.addEventListener("change", saveMeta);

      const createBtn = h("button", { class: "act-accent" });
      const cancelBtn = tr(h("button", { class: "sec", style: "display:none" }), "textContent", "create.cancel");
      const barIn = h("div");
      const status = h("div", { class: "status" });
      const resImg = tr(h("img", { class: "thumb" }), "alt", "create.previewAlt");
      const resAudio = h("audio", { controls: true });
      const resInfo = h("div", { class: "muted mono", style: "max-width:440px" });
      const togetherBtn = tr(h("button", { class: "sec" }), "textContent", "create.together");
      const destSel = h(
        "select",
        null,
        tr(h("option", { value: "abierto-solo" }), "textContent", "create.destOpen"),
        tr(h("option", { value: "abierto" }), "textContent", "create.destOpenFwd"),
        tr(h("option", { value: "propio" }), "textContent", "create.destSelf")
      );
      const sendBtn = tr(h("button", { class: "act-accent" }), "textContent", "create.send");
      const dlBtn = tr(h("button", { class: canSendWA ? "sec" : "act" }), "textContent", "create.download");
      const localNote = canSendWA ? null : tr(h("div", { class: "muted", style: "margin-top:8px" }), "textContent", "create.localHint");
      const staleNote = tr(h("div", { class: "stale", style: "display:none;margin-top:8px" }), "textContent", "create.stale");
      const resultBox = h("div", { class: "result" }, resImg, h("div", null, resAudio, h("div", { class: "row" }, togetherBtn), resInfo));
      const actionRow = canSendWA
        ? h("div", { class: "row", style: "margin-top:10px" }, destSel, sendBtn, dlBtn)
        : h("div", { class: "row", style: "margin-top:10px" }, dlBtn);
      const result = h("div", { style: "display:none" }, staleNote, resultBox, actionRow, localNote);

      const c = { result: null, key: null, urls: [] };
      const updateResInfo = () => {
        if (!c.result) return;
        const i = c.result.info;
        const durTxt = Math.abs(i.duracion - i.duracionAudio) > 0.05 ? T("create.infoImgAudio", { img: fmtT(i.duracion), aud: fmtT(i.duracionAudio) }) : fmtT(i.duracion);
        resInfo.textContent = T("create.infoLine", {
          dur: durTxt,
          side: i.lado,
          fps: i.fps ? " · " + i.fps + " fps" : "",
          still: i.isAnimated ? "" : T("create.infoStill"),
          q: Math.round(i.calidad * 100),
          webp: fmtB(i.webpBytes),
          est: i.estimado ? T("create.infoEst", { est: fmtB(i.estimado) }) : "",
          ogg: fmtB(i.oggBytes),
          kbps: i.audioKbps,
          ch: i.canalesAudio === 2 ? T("create.infoStereo") : "",
        });
      };

      const setStatus = (txt, frac, isErr) => {
        status.textContent = txt || "";
        status.className = "status" + (isErr ? " err" : "");
        if (frac != null) barIn.style.width = Math.round(frac * 100) + "%";
      };
      const revoke = () => { c.urls.forEach((u) => URL.revokeObjectURL(u)); c.urls = []; };
      const clear = () => { c.result = null; c.key = null; result.style.display = "none"; revoke(); setStatus("", 0); };

      async function syncMetaIfChanged() {
        if (!c.result) return;
        const i = c.result.info;
        const curEmoji = (emojiInput.value || "🔊").trim();
        const prevEmoji = (i.emojis || ["🔊"]).join(" ");
        if (packInput.value.trim() !== (i.paquete || "") || authorInput.value.trim() !== (i.autor || "") || curEmoji !== prevEmoji) {
          c.result.webp = await LS.retagWebp(c.result.webp, {
            packName: packInput.value,
            publisher: authorInput.value,
            emoji: curEmoji,
            soundSha: i.soundSha256,
          });
          i.paquete = packInput.value.trim();
          i.autor = authorInput.value.trim();
          i.emojis = curEmoji.split(/\s+/).filter(Boolean).slice(0, 3);
          if (!i.emojis.length) i.emojis = ["🔊"];
          log("info", "metadatos:atualizados", { pacote: i.paquete, autor: i.autor, emojis: i.emojis, webpBytes: c.result.webp.size });
        }
        saveMeta();
      }

      createBtn.addEventListener("click", async () => {
        if (!fmt.ready) return;
        result.style.display = "none";
        try {
          const k = fmt.fullKey();
          const res = await run("criar", async (signal) => {
            const p = await fmt.prepare(signal, (t, f) => setStatus(t, f * 0.3));
            try {
              saveMeta();
              return await LS.create(p.an, {
                side: p.side,
                fps: p.fps,
                audio: p.audio,
                ...fmt.options(),
                packName: packInput.value,
                publisher: authorInput.value,
                emoji: emojiInput.value || "🔊",
                onProgress: (t, f) => setStatus(t, f),
                signal,
              });
            } finally {
              if (p.temp) LS.release(p.an);
            }
          });
          c.result = res;
          c.key = k;
          revoke();
          const u1 = URL.createObjectURL(res.webp), u2 = URL.createObjectURL(res.ogg);
          c.urls.push(u1, u2);
          resImg.src = u1;
          resAudio.src = u2;
          updateResInfo();
          result.style.display = "";
          setStatus(T("create.ready"), 1, false);
        } catch (e) {
          setStatus(e.name === "AbortError" ? T("fmt.cancelled") : T("fmt.error", { msg: e.message }), 0, e.name !== "AbortError");
        }
        api.onUpdate();
      });
      cancelBtn.addEventListener("click", () => { if (G.abort) G.abort.abort(); });

      togetherBtn.addEventListener("click", () => {
        if (!c.result) return;
        const u = resImg.src;
        resImg.src = "";
        resImg.src = u;
        resAudio.currentTime = 0;
        resAudio.play().catch((e) => log("warn", "ui:reproduzir", e));
      });

      sendBtn.addEventListener("click", async () => {
        if (!c.result || !canSendWA) return;
        const dest = destSel.value;
        try {
          await run("enviar", async () => {
            await syncMetaIfChanged();
            await LS.wa.publish(c.result, {
              destino: dest === "propio" ? "propio" : "abierto",
              abrirReenviar: dest !== "abierto-solo",
              onProgress: (t) => setStatus(t),
            });
          });
          setStatus(T(dest === "abierto-solo" ? "create.sent" : "create.sentFwd"), 1, false);
          api.onSent();
        } catch (e) {
          setStatus(T("create.sendErr", { msg: e.message }), 0, true);
        }
      });

      dlBtn.addEventListener("click", async () => {
        if (!c.result) return;
        await syncMetaIfChanged();
        const base = getBase();
        download(c.result.webp, base + ".webp");
        download(c.result.ogg, base + ".ogg");
        log("info", "ui:download-arquivos", { base });
      });

      const api = {
        body: [
          h(
            "div",
            null,
            tr(h("div", { class: "muted" }), "textContent", "create.metaHint"),
            h(
              "div",
              { class: "meta" },
              tr(h("span", { class: "muted" }), "textContent", "create.pack"),
              packInput,
              tr(h("span", { class: "muted" }), "textContent", "create.author"),
              authorInput,
              tr(h("span", { class: "muted" }), "textContent", "create.emoji"),
              emojiInput
            )
          ),
          h("div", { class: "row" }, createBtn, cancelBtn),
          h("div", { class: "bar" }, barIn),
          status,
          result,
        ],
        onSent: () => {},
        onUpdate: () => {},
        setStatus,
        clear,
        loadMeta,
        get hasResult() { return !!c.result; },
        refresh() {
          const stale = !!c.result && c.key !== fmt.fullKey();
          const done = !!c.result && !stale;
          createBtn.textContent = done ? T("create.btnDone") : c.result ? T("create.btnChanged") : T("create.btn");
          createBtn.disabled = G.busy || !fmt.ready || done;
          staleNote.style.display = stale ? "" : "none";
          resultBox.style.opacity = stale ? ".45" : "";
          sendBtn.disabled = G.busy || !c.result;
          cancelBtn.style.display = G.busy && api.isActive() ? "" : "none";
        },
        isActive: () => true,
      };
      return api;
    }

    function makeForm({ id, titleKey, descKey, sources, fmt, getBase, onShow, stop }) {
      const create = makeCreate({ fmt, getBase });
      const secs = sources.map((s) => block(s.titleKey, s.tag || null, ...s.body));
      const secFmt = block("sec.format", "máx. 1 MB", ...fmt.body);
      const secCreate = block(canSendWA ? "sec.createSend" : "sec.createLocal", null, ...create.body);
      const el = h("div", { style: "display:none" }, ...secs, secFmt, secCreate);
      const form = {
        id,
        titleKey,
        descKey,
        el,
        create,
        stop,
        refresh() {
          sources.forEach((s, i) => secs[i].classList.toggle("off", G.busy || (s.enabled ? !s.enabled() : false)));
          secFmt.classList.toggle("off", !sources.every((s) => s.ready()));
          secCreate.classList.toggle("off", !fmt.ready && !create.hasResult);
          fmt.refresh();
          create.refresh();
        },
        show(on) {
          el.style.display = on ? "" : "none";
          if (on) {
            create.loadMeta();
            if (onShow) onShow();
          } else {
            stop();
          }
        },
      };
      fmt.onUpdate = () => form.refresh();
      create.onUpdate = () => form.refresh();
      create.isActive = () => el.style.display !== "none";
      create.onSent = () => { if (!standalone) close(true); };
      return form;
    }

    // ============================================================ 3 modos
    function videoForm() {
      const picker = makePicker("pick.video", "video/*,.mov,.mp4,.webm,.mkv", "pick.videoHint");
      const trimmer = makeTrimmer("video", "trim.hintVideo");
      const s = { file: null };
      const changed = () => form.refresh();
      const fmt = makeFormat({
        getParams: () =>
          s.file && trimmer.loaded
            ? {
                visual: { kind: "video", file: s.file, start: trimmer.start, dur: trimmer.len, crop: trimmer.crop },
                audio: { file: s.file, start: trimmer.start, dur: trimmer.len },
                fit: "repetir",
              }
            : null,
      });
      picker.onPick(async (f) => {
        trimmer.stop();
        fmt.reset();
        form.create.clear();
        picker.setInfo("pick.reading", { name: f.name });
        await run("video", async () => {
          try {
            const meta = await LS.probeVideo(f);
            s.file = f;
            trimmer.load(f, meta);
            picker.setRaw(`${f.name} · ${fmtT(meta.duration)} · ${meta.width}×${meta.height}`);
            log("info", "ui:video-escolhido", { nome: f.name, tipo: f.type, bytes: f.size, ...meta });
          } catch (e) {
            log("error", "ui:video-erro", e);
            picker.setInfo("pick.readErr", { msg: e.message });
            s.file = null;
            trimmer.clear();
          }
        });
        changed();
      });
      trimmer.onChange(changed);
      const form = makeForm({
        id: "video",
        titleKey: "tab.video",
        descKey: "tab.video.desc",
        sources: [
          { titleKey: "sec.video", body: [picker.el], ready: () => !!s.file },
          { titleKey: "sec.trim", tag: "até 10 s · zoom", body: [trimmer.el], ready: () => trimmer.loaded, enabled: () => trimmer.loaded },
        ],
        fmt,
        getBase: () => baseName(s.file),
        stop: () => trimmer.stop(),
      });
      return form;
    }

    function imageForm() {
      const picker = makePicker("pick.image", "image/*", "pick.imageHint");
      const thumb = tr(h("img", { class: "thumb", style: "display:none" }), "alt", "pick.chosenImageAlt");
      const animNote = tr(h("div", { class: "note", style: "display:none" }), "textContent", "pick.animNote");
      const s = { file: null, url: null };
      const changed = () => form.refresh();
      const audio = makeAudioSource(changed);
      const fmt = makeFormat({
        grid: false,
        sync: false,
        still: true,
        getParams: () => (s.file && audio.ready ? { visual: { kind: "image", file: s.file }, audio: audio.params, fit: "repetir" } : null),
      });
      picker.onPick(async (f) => {
        form.create.clear();
        picker.setInfo("pick.reading", { name: f.name });
        await run("imagem", async () => {
          try {
            const meta = await LS.probeImage(f);
            s.file = f;
            if (s.url) URL.revokeObjectURL(s.url);
            s.url = URL.createObjectURL(f);
            thumb.src = s.url;
            thumb.style.display = "";
            animNote.style.display = meta.animated ? "" : "none";
            picker.setRaw(`${f.name} · ${meta.width}×${meta.height}`);
            log("info", "ui:imagem-escolhida", { nome: f.name, tipo: f.type, bytes: f.size, ...meta });
          } catch (e) {
            log("error", "ui:imagem-erro", e);
            picker.setInfo("pick.readErr", { msg: e.message });
            s.file = null;
            thumb.style.display = "none";
            animNote.style.display = "none";
          }
        });
        changed();
      });
      const form = makeForm({
        id: "imagem",
        titleKey: "tab.image",
        descKey: "tab.image.desc",
        sources: [
          { titleKey: "sec.image", body: [picker.el, thumb, animNote], ready: () => !!s.file },
          { titleKey: "sec.audio", tag: "arraste a faixa · máx 10 s", body: audio.els, ready: () => audio.ready },
        ],
        fmt,
        getBase: () => baseName(s.file),
        stop: () => audio.trimmer.stop(),
      });
      return form;
    }

    function mixForm() {
      const picker = makePicker("pick.mix", "video/*,image/gif,image/webp,image/apng,.gif,.mov,.mp4,.webm,.mkv", "pick.mixHint");
      const vTrim = makeTrimmer("video", "trim.hintMixVideo");
      vTrim.setMuted(true);
      const vWrap = h("div", { style: "display:none" }, vTrim.el);
      const gifImg = tr(h("img", { class: "thumb", style: "display:none" }), "alt", "pick.chosenGifAlt");
      const s = { file: null, kind: null, gif: null, url: null };
      const changed = () => { updateSummary(); form.refresh(); };
      const audio = makeAudioSource(changed);

      const FIT_KEY = "loudstickers-ajuste-duracao";
      const fitSel = h(
        "select",
        null,
        tr(h("option", { value: "independiente" }), "textContent", "mix.fitIndependent"),
        tr(h("option", { value: "repetir" }), "textContent", "mix.fitRepeat"),
        tr(h("option", { value: "congelar" }), "textContent", "mix.fitFreeze")
      );
      fitSel.value = store.get(FIT_KEY, "independiente");
      fitSel.addEventListener("change", () => { store.set(FIT_KEY, fitSel.value); changed(); });
      const summary = h("div", { class: "summary" });
      const fitRow = h("div", null, h("div", { class: "row" }, tr(h("span", { class: "muted" }), "textContent", "mix.fitLabel"), fitSel));
      const testBtn = tr(h("button", { class: "sec" }), "textContent", "mix.testTogether");
      const vDur = () => (s.kind === "gif" ? s.gif.duration : vTrim.len);

      function updateSummary() {
        summary.textContent = "";
        if (!s.file || !audio.ready) {
          summary.append(T("mix.needBoth"));
          fitRow.style.display = "none";
          return;
        }
        const v = vDur(), a = audio.params.dur;
        const same = Math.abs(v - a) < 0.05;
        fitRow.style.display = same ? "none" : "";
        if (same) {
          summary.append(T("mix.sameDur", { dur: fmtT(a) }));
          return;
        }
        const fit = fitSel.value;
        let txt = T("mix.summaryHead", { v: fmtT(v), a: fmtT(a) });
        if (fit === "independiente") txt += T("mix.summaryIndep");
        else if (v > a) txt += T("mix.summaryCut", { a: fmtT(a) });
        else if (fit === "repetir") {
          const nStr = (a / v).toFixed(1).replace(".", ",");
          txt += T("mix.summaryRepeat", { a: fmtT(a), n: nStr });
        } else txt += T("mix.summaryFreeze", { a: fmtT(a), v: fmtT(v) });
        summary.append(txt);
      }

      testBtn.addEventListener("click", () => {
        if (!s.file || !audio.ready) return;
        const a = audio.params;
        if (s.kind === "gif") {
          const u = gifImg.src;
          gifImg.src = "";
          gifImg.src = u;
        } else {
          vTrim.play(vTrim.start, vTrim.end, true);
        }
        audio.trimmer.play(a.start, a.start + a.dur, false);
      });

      const fmt = makeFormat({
        extras: [summary, fitRow, h("div", { class: "row" }, testBtn, tr(h("span", { class: "muted" }), "textContent", "mix.previewHint"))],
        getParams: () => {
          if (!s.file || !audio.ready) return null;
          const visual =
            s.kind === "gif"
              ? { kind: "gif", file: s.file, start: 0, dur: s.gif.duration }
              : { kind: "video", file: s.file, start: vTrim.start, dur: vTrim.len, crop: vTrim.crop };
          return { visual, audio: audio.params, fit: fitSel.value };
        },
      });

      picker.onPick(async (f) => {
        vTrim.stop();
        fmt.reset();
        form.create.clear();
        picker.setInfo("pick.reading", { name: f.name });
        await run("animacao", async () => {
          try {
            if (s.url) { URL.revokeObjectURL(s.url); s.url = null; }
            if (LS.isAnimationFile(f) || (f.type || "").startsWith("image/")) {
              const g = await LS.probeAnimation(f);
              if (!g.animated) throw new Error(T("pick.staticGifErr"));
              s.file = f; s.kind = "gif"; s.gif = g;
              s.url = URL.createObjectURL(f);
              gifImg.src = s.url; gifImg.style.display = ""; vWrap.style.display = "none";
              vTrim.clear();
              picker.setInfo("pick.gifInfo", { name: f.name, dur: fmtT(g.duration), frames: g.frames, w: g.width, h: g.height });
              log("info", "ui:gif-escolhido", { nome: f.name, tipo: f.type, bytes: f.size, quadros: g.frames, duracao: g.duration, largura: g.width, altura: g.height });
            } else {
              const meta = await LS.probeVideo(f);
              s.file = f; s.kind = "video"; s.gif = null;
              vTrim.load(f, meta);
              vWrap.style.display = ""; gifImg.style.display = "none";
              picker.setRaw(`${f.name} · ${fmtT(meta.duration)} · ${meta.width}×${meta.height}`);
              log("info", "ui:video-escolhido", { nome: f.name, tipo: f.type, bytes: f.size, semAudioOriginal: true, ...meta });
            }
          } catch (e) {
            log("error", "ui:animacao-erro", e);
            picker.setInfo("pick.useErr", { msg: e.message });
            s.file = null; s.kind = null; s.gif = null;
            vTrim.clear(); vWrap.style.display = "none"; gifImg.style.display = "none";
          }
        });
        changed();
      });
      vTrim.onChange(changed);
      updateSummary();

      const form = makeForm({
        id: "mezcla",
        titleKey: "tab.mix",
        descKey: "tab.mix.desc",
        sources: [
          { titleKey: "sec.animation", tag: "até 10 s · zoom", body: [picker.el, vWrap, gifImg], ready: () => !!s.file },
          { titleKey: "sec.audio", tag: "arraste a faixa · máx 10 s", body: audio.els, ready: () => audio.ready },
        ],
        fmt,
        getBase: () => baseName(s.file),
        stop: () => { vTrim.stop(); audio.trimmer.stop(); },
      });
      return form;
    }

    // ============================================================ shell Framed Sheet
    G.forms = [videoForm(), imageForm(), mixForm()];
    const TAB_KEY = "loudstickers-aba";
    let active = Math.max(0, G.forms.findIndex((f) => f.id === store.get(TAB_KEY, "video")));

    const pageTitle = h("h1");
    const pageDesc = h("p", { class: "topbar-desc" });
    const navBtns = G.forms.map((f, i) =>
      h("button", { class: "nav-btn", onclick: () => selectTab(i) }, h("span", { class: "nav-dot" }), tr(h("span"), "textContent", f.titleKey))
    );

    function selectTab(i) {
      if (G.busy) return;
      active = i;
      store.set(TAB_KEY, G.forms[i].id);
      G.forms.forEach((f, j) => f.show(j === i));
      pageTitle.textContent = T(G.forms[i].titleKey);
      pageDesc.textContent = T(G.forms[i].descKey);
      G.refreshNav();
      G.forms[i].refresh();
      log("info", "ui:aba", { aba: G.forms[i].id });
    }
    G.refreshNav = () =>
      navBtns.forEach((b, i) => {
        b.classList.toggle("on", i === active);
        b.disabled = G.busy && i !== active;
      });

    // Botão de alternância Modo Claro / Modo Escuro com transição suave
    const themeBtn = tr(h("button", { class: "side-action", id: "ls-theme-btn" }), "title", "app.themeToggle");
    const applyTheme = (mode, persist = true) => {
      G.theme = mode === "dark" ? "dark" : "light";
      frame.classList.toggle("dark", G.theme === "dark");
      themeBtn.textContent = "";
      themeBtn.append(makeThemeIcon(G.theme === "dark"), document.createTextNode(G.theme === "dark" ? T("app.themeLight") : T("app.themeDark")));
      if (persist) store.set(THEME_KEY, G.theme);
      window.dispatchEvent(new CustomEvent("loudstickers:theme", { detail: { theme: G.theme } }));
    };
    themeBtn.addEventListener("click", () => applyTheme(G.theme === "dark" ? "light" : "dark", true));

    const sideLink = standalone
      ? tr(h("a", { class: "side-action", href: "https://web.whatsapp.com/", target: "_blank", rel: "noopener" }, document.createTextNode(T("app.waBtn"))), "title", "app.waTitle")
      : tr(h("button", { class: "side-action", onclick: () => window.postMessage({ __loudstickers: "openStudio" }, location.origin) }, document.createTextNode(T("app.studioBtn"))), "title", "app.studioTitle");

    const logBox = h("div", { class: "logbox" });
    const runDiag = async () => {
      try {
        if (LS.wa && LS.wa.diagnose) await LS.wa.diagnose();
        else log("info", "diagnostico:navegador", await LS.capabilities());
      } catch (e) {
        log("error", "diagnostico:erro", e);
      }
    };
    const toolsRow = h(
      "div",
      { class: "row" },
      tr(h("button", { class: "sec", onclick: runDiag }), "textContent", "tools.diagnose"),
      tr(h("button", { class: "sec", onclick: () => saveLog().catch((e) => log("error", "registro:erro", e)) }), "textContent", "tools.saveLog"),
      standalone
        ? null
        : tr(h("button", { class: "sec", onclick: () => window.postMessage({ __loudstickers: "openLog" }, location.origin) }), "textContent", "tools.openLog")
    );
    const tools = h("details", null, tr(h("summary"), "textContent", "tools.summary"), toolsRow, logBox);

    const closeBtn = standalone ? null : tr(h("button", { class: "close-btn", textContent: "×" }), "title", "app.close");

    const sidebar = h(
      "aside",
      { class: "sidebar" },
      h(
        "div",
        null,
        h(
          "div",
          { class: "brand" },
          makeLogoMark(),
          h("div", null, h("div", { class: "brand-name" }, T("app.name")), h("div", { class: "brand-sub" }, T("app.tagline")))
        ),
        h("div", { class: "nav-group" }, tr(h("div", { class: "nav-label" }), "textContent", "nav.modes"), navBtns)
      ),
      h("div", { class: "side-foot" }, themeBtn, sideLink)
    );

    const topbar = h(
      "div",
      { class: "topbar" },
      h("div", null, pageTitle, pageDesc),
      h("div", { class: "topbar-right" }, h("span", { class: "meta-line" }, T("app.meta", { version: LS.VERSION })), closeBtn)
    );

    const sheet = h("main", { class: "sheet" }, topbar, G.forms.map((f) => f.el), tools);
    const frame = h("div", { class: "frame" }, sidebar, h("div", { class: "sheet-wrap" }, sheet));
    const overlay = h("div", { class: "overlay" + (standalone ? " standalone" : ""), style: standalone ? "" : "display:none" }, frame);
    root.append(overlay);

    applyTheme(G.theme, false);

    const showEntry = (e) => {
      logBox.append(
        h(
          "div",
          { class: e.level === "error" ? "e" : e.level === "warn" ? "w" : "" },
          e.ts.slice(11, 19) + " " + e.event + (e.data != null ? " " + JSON.stringify(e.data).slice(0, 260) : "")
        )
      );
      while (logBox.childNodes.length > 200) logBox.firstChild.remove();
      logBox.scrollTop = logBox.scrollHeight;
    };
    LS.entries.slice(-30).forEach(showEntry);
    LS.onLog(showEntry);

    const open = () => {
      overlay.style.display = "";
      G.forms[active].show(true);
      log("info", "ui:abrir", null);
    };
    function close(force) {
      if (standalone || (G.busy && force !== true)) return;
      G.forms.forEach((f) => f.stop());
      overlay.style.display = "none";
    }
    const toggle = () => (overlay.style.display === "none" ? open() : close());

    if (!standalone) {
      window.addEventListener("message", (ev) => {
        if (ev.source === window && ev.data && ev.data.__loudstickers === "togglePanel") toggle();
      });
      closeBtn.addEventListener("click", close);
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) close();
      });
    }

    LS.togglePanel = toggle;
    LS.setTheme = (m) => applyTheme(m, true);
    selectTab(active);
    log("info", "ui:montada", { standalone, tema: G.theme });
    try {
      if (location.origin && location.origin !== "null") {
        window.postMessage({ __loudstickers: "uiReady" }, location.origin);
      }
    } catch (e) {
      /* ignora */
    }
  }

  LS.mountUI = mount;
})();
