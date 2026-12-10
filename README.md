<p align="center">
  <img src="icons/icon-128.png" width="88" alt="Ícone LoudStickers">
</p>

<h1 align="center">LoudStickers</h1>

<p align="center">
  Estúdio local e extensão para Chrome, Edge e Brave para criar <b>figurinhas com som</b> (WebP animado + Ogg/Opus) e enviar pelo <b>WhatsApp Web</b>.<br>
  100% em Português (BR) · processamento local no navegador · sem servidor externo ou deploy.
</p>

<p align="center">
  <a href="https://github.com/davisantanadev/LoudStickers/archive/refs/heads/main.zip"><b>Baixar ZIP direto</b></a> ·
  <a href="MANUAL-CHROME.md"><b>Manual completo no Chrome</b></a> ·
  <a href="https://web.whatsapp.com"><b>Abrir WhatsApp Web</b></a>
</p>

---

## Principais recursos

- **3 modos de criação:**
  - **Vídeo com som:** recorte de vídeo + áudio sincronizados, recorte visual (*Original*, *Livre* ou *1:1*) e tabela de resolução × FPS dentro do limite de **1 MB**.
  - **Imagem + áudio:** imagem fixa com qualquer áudio (MP3, M4A, OGG, WAV ou som de vídeo) e forma de onda interativa.
  - **Animação + áudio:** vídeo mudo ou GIF/WebP/APNG animado combinado com outro áudio, com 3 modos de duração (*cada um com a sua*, *repetir animação* ou *congelar último quadro*).
- **Faixa arrastável limitada a 10 segundos:** ao carregar qualquer vídeo ou áudio, o LoudStickers ajusta automaticamente a seleção para **até 10 s**. Basta **arrastar a barra destacada** para deslizar o trecho inteiro sobre a linha do tempo ou forma de onda.
- **Prévia ampla com Zoom (100%–300%):** área de visualização grande na etapa de trecho com controle de zoom (`−`, slider, `+`, `100%` e `Ctrl + scroll`) acoplado ao recorte interativo.
- **Modo Claro e Modo Escuro com transição suave:** alternância imediata na barra lateral, salva automaticamente.
- **Metadados EXIF WhatsApp (`0x5741`):** personalize **Pacote**, **Autor** e **Emoji** (gravados no `.webp` junto ao `sound-sha256` do Ogg/Opus 48 kHz).
- **Modo duplo (Extensão + Estúdio Local):** envie direto pelo WhatsApp Web como extensão ou baixe `.webp` + `.ogg` rodando localmente via `iniciar-loudstickers.bat`.

---

## Instalação rápida no Google Chrome

> Guia completo passo a passo disponível em **[MANUAL-CHROME.md](MANUAL-CHROME.md)**.

1. **Baixe o projeto:**
   - Download direto: **[LoudStickers (.zip)](https://github.com/davisantanadev/LoudStickers/archive/refs/heads/main.zip)** (descompacte em uma pasta fixa), ou:
   ```bash
   git clone https://github.com/davisantanadev/LoudStickers.git
   ```
2. **Abra as extensões do navegador:** copie e cole na barra de endereços:
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`
3. Ative o **Modo do desenvolvedor** no canto superior direito.
4. Clique em **Carregar sem compactação** e selecione a pasta que contém o arquivo `manifest.json`.
5. Fixe o ícone do **LoudStickers** na barra do navegador e abra o **[WhatsApp Web](https://web.whatsapp.com)**.

---

## Rodar no navegador sem instalar extensão

1. Dê um duplo clique em **`iniciar-loudstickers.bat`**.
2. O navegador abrirá automaticamente em `http://127.0.0.1:8765/index.html`.
3. Crie, visualize e baixe seus arquivos `.webp` e `.ogg` 100% localmente.

---

## Estrutura do projeto

- `manifest.json` — Manifesto V3 da extensão
- `_locales/pt_BR/messages.json` — Nome e descrição em Português (BR)
- `background.js` — Service worker (alterna painel no WhatsApp Web ou abre o Estúdio Local)
- `src/bridge.js` — Ponte isolada para armazenamento local de logs
- `src/logger.js` — Registro de eventos com mascaramento automático de telefones
- `src/i18n.js` — Textos da interface em PT-BR
- `src/convert.js` — Motor local de captura, WebP animado, EXIF `0x5741` e Ogg/Opus (WebCodecs)
- `src/wa.js` — Integração com módulos internos do WhatsApp Web
- `src/ui.js` — Interface Shadow DOM (Framed Sheet, Modo Claro/Escuro, Zoom e faixa 10 s arrastável)
- `src/main.js` — Inicialização no WhatsApp Web
- `index.html` / `studio.js` — Estúdio Local independente no navegador
- `registro.html` / `registro.js` — Visualizador de diagnóstico
- `iniciar-loudstickers.bat` — Atalho para rodar o Estúdio Local sem deploy
- `MANUAL-CHROME.md` — Manual completo de instalação e configuração no Chrome
- `icons/` — Ícones personalizados SVG e PNG do LoudStickers

---

## Aviso

Projeto pessoal e **não oficial**, sem vínculo com WhatsApp ou Meta. Utiliza APIs internas do WhatsApp Web que podem mudar sem aviso. Todo o processamento de mídia ocorre exclusivamente no seu navegador.
