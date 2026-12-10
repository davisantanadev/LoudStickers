# Manual de Instalação e Configuração no Chrome — LoudStickers

Este guia mostra como baixar, instalar e configurar a extensão **LoudStickers** no **Google Chrome** (também compatível com **Microsoft Edge** e **Brave**), rodando 100% localmente sem precisar de servidor externo ou deploy.

---

## Links diretos

| Recurso | Link direto |
|---|---|
| Repositório oficial no GitHub | https://github.com/davisantanadev/LoudStickers |
| Download direto do projeto (.zip) | https://github.com/davisantanadev/LoudStickers/archive/refs/heads/main.zip |
| WhatsApp Web | https://web.whatsapp.com |
| Página de extensões do Chrome | `chrome://extensions` *(copie e cole na barra de endereços)* |
| Página de extensões do Edge | `edge://extensions` *(copie e cole na barra de endereços)* |
| Página de extensões do Brave | `brave://extensions` *(copie e cole na barra de endereços)* |

> Por política de segurança dos navegadores, links `chrome://extensions` não abrem ao clicar dentro de páginas web — basta copiar `chrome://extensions` e colar na barra de endereços do Chrome.

---

## Passo 1 — Baixar o LoudStickers no computador

Escolha uma das duas opções:

### Opção A — Baixar pelo navegador (mais fácil)
1. Clique no link direto: **[Baixar LoudStickers (.zip)](https://github.com/davisantanadev/LoudStickers/archive/refs/heads/main.zip)**.
2. Extraia o arquivo `.zip` em uma pasta fixa (por exemplo `Documentos\LoudStickers` ou `Desktop\LoudStickers`).
3. **Importante:** não apague nem mova a pasta depois de instalar — o Chrome carrega a extensão diretamente dela.

### Opção B — Clonar com Git
```bash
git clone https://github.com/davisantanadev/LoudStickers.git
```

---

## Passo 2 — Carregar a extensão no Google Chrome

1. Abra uma nova aba no Chrome e digite **`chrome://extensions`** na barra de endereços, depois pressione **Enter**.
2. No canto superior direito, ative a chave **Modo do desenvolvedor** (*Developer mode*).
3. Clique no botão **Carregar sem compactação** (*Load unpacked*) no canto superior esquerdo.
4. Selecione a pasta **`extension`** dentro do projeto (ela contém diretamente o arquivo `manifest.json`).
5. O cartão **LoudStickers — Figurinhas com Som** aparecerá ativo na lista.

---

## Passo 3 — Fixar o ícone na barra do Chrome

1. Clique no ícone de **quebra-cabeça (Extensões)** no canto superior direito da barra do Chrome.
2. Encontre **LoudStickers — Figurinhas com Som** e clique no ícone de **alfinete (Fixar)**.
3. O ícone personalizado do LoudStickers ficará sempre visível ao lado da barra de endereços.

---

## Passo 4 — Configuração inicial e uso

1. Acesse o **[WhatsApp Web](https://web.whatsapp.com)** e abra a conversa de destino.
   - *Se o WhatsApp Web já estava aberto antes de instalar a extensão, pressione **F5** para recarregar a aba.*
2. Clique no ícone do **LoudStickers** na barra do Chrome para abrir o painel.
3. Personalize do seu jeito:
   - **Tema Claro / Escuro:** clique em **Modo escuro** / **Modo claro** na barra lateral esquerda (a preferência fica salva automaticamente).
   - **Metadados da figurinha:** preencha **Pacote**, **Autor** e **Emoji** (padrão `🔊`) na etapa final — os dados ficam salvos para as próximas figurinhas.
   - **Trecho de até 10 segundos:** ao selecionar um vídeo ou áudio, a janela é configurada automaticamente para **até 10 s**. Você pode **arrastar a barra destacada inteira** sobre a linha do tempo ou forma de onda sem precisar ajustar as duas pontas manualmente.
   - **Visualização ampliada com zoom:** na etapa de trecho de vídeo, use a barra de **Zoom (100% a 300%)** ou `Ctrl + Roda do mouse` para ampliar a prévia e ajustar o recorte com precisão.

---

## Modo Estúdio Local (sem instalar extensão)

Se quiser apenas criar e baixar arquivos `.webp` e `.ogg` direto no navegador:

1. Abra a pasta do projeto.
2. Dê um duplo clique em **`iniciar-loudstickers.bat`**.
3. O navegador abrirá automaticamente em `http://127.0.0.1:8765/pages/studio.html`.

---

## Resolução rápida de problemas

- **Erro "Arquivo de manifesto ausente ou ilegível":** você selecionou a pasta raiz em vez da subpasta **`extension`**. Entre na pasta `LoudStickers-main` e selecione a subpasta **`extension`** (que contém `manifest.json`).
- **Clique no ícone não abre o painel no WhatsApp Web:** recarregue a aba do WhatsApp Web (`F5`).
- **Atualizar para uma nova versão:** baixe o novo `.zip`, substitua os arquivos na mesma pasta e clique no botão **Recarregar (↻)** no cartão do LoudStickers em `chrome://extensions`.
- **Diagnóstico:** clique em **Diagnóstico e registro** no rodapé do painel (ou botão direito no ícone da extensão → **Opções**) para visualizar ou baixar o arquivo `.json` de diagnóstico.
