# Contribuindo com o Lyrics Status

Obrigado pelo interesse em contribuir! O projeto é um app desktop para Windows
que mostra as letras da música atual do Spotify no status personalizado do
Discord, com Ajustes em PT-BR e uma loja de temas local.

## Ambiente de desenvolvimento

Requisitos: Node.js 18+, Windows 10/11 e o app desktop do Spotify.

```bash
git clone https://github.com/leeszo/lyrics-status.git
cd lyrics-status
npm install
npm test
npm run dev
```

Para abrir direto os Ajustes:

```bash
npm run settings
```

Opcionalmente, crie um `.env` a partir de `.env.example` para pular a tela de
configuração inicial durante o desenvolvimento.

## Estrutura do projeto

```
src/
  index.js          loop principal e orquestração
  smtc.js           sessões de mídia do Windows (SMTC via PowerShell)
  sources.js        allowlist de fontes, presets e matching de app id
  media.js          escolhe a sessão permitida e normaliza a faixa
  lyrics.js         busca e cache de letras sincronizadas no LRCLIB
  scheduler.js      dispara cada linha no timestamp correto
  status.js         atualiza o status do Discord (fila + retry)
  config.js         lê e grava token, fontes e preferências
  setup.js          servidor Express e UI dos Ajustes
  themes.js         catálogo de temas, categorias e paletas
  theme-info.js     fichas de origem e créditos dos temas
  theme-assets.js   fundos WebP embutidos no bundle
  pages/            loja de temas e páginas "Saiba mais"
  assets/themes/    imagens WebP dos temas
test/               suíte node:test (npm test)
scripts/            utilitários de diagnóstico
docs/               banner e capturas de tela do README
build.mjs           build esbuild + pkg
```

## Diretrizes

- Mantenha os PRs focados: uma feature ou correção por PR.
- Siga o estilo existente (ESM, JavaScript puro, sem TypeScript).
- Teste no Windows 10/11 com o Spotify desktop tocando.
- Nunca commite `.env`, tokens reais, `%APPDATA%` ou caminhos pessoais.
- Use `LYRICS_STATUS_CONFIG_DIR` para isolar testes em uma pasta temporária.
- A interface não usa emojis: prefira ícones SVG e CSS.

## Testes e build

```bash
npm test
npm run build
# Saída: dist/lyrics-status.exe
```

Ao abrir uma issue, inclua a versão do Windows, o player usado, se o Spotify
estava tocando e os logs do console (execute `npm start` para ver a saída).
