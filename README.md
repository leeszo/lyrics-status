<div align="center">

<img src="docs/banner.svg" alt="Lyrics Status — letras do Spotify em tempo real no status do Discord" width="100%">

<br>

**Letras do Spotify em tempo real no seu status personalizado do Discord.**

[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-1ed760?style=for-the-badge)](LICENSE)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-5865f2?style=for-the-badge&logo=windows11&logoColor=white)](https://www.microsoft.com/windows)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-0b1418?style=for-the-badge&logo=nodedotjs&logoColor=9cf0bc)](https://nodejs.org)
[![Temas](https://img.shields.io/badge/loja-38%20temas-9cf0bc?style=for-the-badge&labelColor=0b1418)](#loja-de-temas)
[![Token só local](https://img.shields.io/badge/privacidade-token%20s%C3%B3%20na%20sua%20m%C3%A1quina-1ed760?style=for-the-badge&labelColor=0b1418)](#seu-token-nunca-sai-da-sua-máquina)
[![Baixar exe](https://img.shields.io/badge/baixar-lyrics--status.exe-5865f2?style=for-the-badge&logo=github)](https://github.com/leeszo/lyrics-status/releases/latest)

[Baixar e usar](#baixar-e-usar) · [Visão geral](#visão-geral) · [Token e fonte](#antes-de-começar-token-e-fonte) · [Capturas](#capturas-de-tela) · [Como funciona](#como-funciona) · [Fontes](#fontes-de-mídia-allowlist) · [Build](#build-do-exe) · [Licença](#créditos-e-licença)

</div>

---

## Visão geral

O **Lyrics Status** lê a música que está tocando no Spotify pelo Windows SMTC,
busca a letra sincronizada no [LRCLIB](https://lrclib.net) e atualiza o seu
status personalizado do Discord linha por linha, no ritmo certo da música.

Sem chave de API do Spotify. Sem precisar de Spotify Premium. Sem instalar
dependências: o app é distribuído como um único `lyrics-status.exe`.

Além do núcleo de letras, o projeto traz uma interface de **Ajustes em PT-BR**
servida em `http://localhost`, uma **allowlist de fontes de mídia** e uma
**loja de temas** com 38 visuais, cada um com fundo real, paleta própria,
ícones SVG, detalhes em neon e uma página "Saiba mais" com origem e créditos.

> **Aviso:** usar um token de usuário do Discord para alterar o próprio status
> vai contra os Termos de Serviço do Discord. Use com consciência e por sua conta
> e risco. Nunca compartilhe seu token.

---

## Antes de começar: token e fonte

Duas coisas fazem o app funcionar — e as duas ficam só na sua máquina.

| Token do Discord | Fonte de mídia |
| --- | --- |
| É o login que autoriza o app a escrever no **seu** status. Sem ele, a música é lida, mas nada é publicado. | É o player que o app pode ler. O **Spotify** e o **navegador padrão** (com o filtro **Só música**, para Spotify Web) já vêm habilitados. |

### Seu token nunca sai da sua máquina

O Lyrics Status **não tem servidor, conta, cadastro nem telemetria**. O token é
gravado apenas em `%APPDATA%\lyrics-status\config.json` e a única coisa que o usa
é a conexão direta com **discord.com**, por HTTPS, para publicar as letras. Nada
é enviado, copiado ou registrado em outro lugar — nem pelo projeto.

- O token **não** passa pelo LRCLIB nem por qualquer outro serviço.
- O app **não** envia o token para quem desenvolveu, para um bot de terceiros ou
  para um painel na web. Não existe esse painel.
- Trate o token como uma senha: **nunca** cole em sites, bots ou mensagens. Quem
  tem o token pode controlar a sua conta.
- Para remover o token da máquina, use **`--reset`** ou apague o `config.json`.

### Ouvindo Spotify no navegador?

O Windows trata o navegador como um player **separado** do app do Spotify. Se
você escuta **Spotify Web** no Brave, Chrome, Edge ou Firefox, o Lyrics Status só
consegue publicar a letra se a **fonte do navegador** estiver ativa em
**Ajustes → Fontes**.

Por isso, o app detecta o seu **navegador padrão** do Windows e o habilita junto
com o Spotify, já com o filtro **Só música** ligado. Esse filtro aceita apenas
sessões com título, artista e álbum — TikTok, Shorts, YouTube e outras abas de
vídeo ficam de fora. Você pode desligar o filtro, desligar a fonte ou removê-la
quando quiser. Para adicionar outro navegador ou player, use **Players →
Habilitar fonte**.

> **Limite honesto:** o Windows não informa qual site tocou no navegador. O
> filtro **Só música** usa os metadados da sessão (título, artista e álbum), então
> TikTok, Shorts e vídeos comuns do YouTube são ignorados, mas outro serviço de
> música no navegador (como YouTube Music) pode passar. Se isso acontecer,
> desligue a fonte do navegador ou o filtro em **Fontes**. Apps de desktop
> (Spotify, Deezer, TIDAL, Apple Music) ficam isolados.

---

## Capturas de tela

<div align="center">

| Ajustes — Fontes (tema Gojo) | Token e privacidade (tema Astolfo) |
| --- | --- |
| ![Ajustes do Lyrics Status com o tema Gojo](docs/screenshots/ajustes.webp) | ![Aba Token destacando que o token fica só na sua máquina](docs/screenshots/privacidade.webp) |

| Loja de temas (tema Akame) | Página "Saiba mais" (tema Toji Fushiguro) |
| --- | --- |
| ![Loja de temas do Lyrics Status com o tema Akame](docs/screenshots/loja.webp) | ![Página de detalhes do tema Toji Fushiguro](docs/screenshots/tema.webp) |

</div>

---

## Destaques

- **Letras em tempo real** — cada linha é disparada no timestamp exato do LRC.
- **Fila que não perde linhas** — em rate limit, a mesma linha é tentada de novo
  em vez de ser descartada.
- **Spotify + navegador por padrão** — leitura via Windows SMTC, sem API key. O
  **navegador padrão** entra habilitado com o filtro **Só música** ligado, porque
  o Spotify Web aparece no Windows como o navegador, não como o Spotify.
- **Allowlist de fontes** — só o player permitido vira status; nada de fallback
  silencioso para "qualquer app aberto". Em **Players**, o botão **Habilitar
  fonte** libera um navegador ou player em um clique, e o filtro **Só música**
  ignora TikTok, Shorts e vídeos comuns do YouTube.
- **Ajustes modernos em PT-BR** — abas de Aparência, Token, Fontes, Players,
  Logs, Sugestões e Tutorial, com opções avançadas de fundo, vidro, desfoque e cor.
- **Console de logs integrado** — a aba **Logs** mostra ao vivo as mesmas linhas
  do terminal (letras enviadas, troca de faixa, erros), com pausa, limpeza e
  filtro "Só linhas de letra".
- **Loja de temas** — página própria em `/themes`, com busca, categorias,
  ordenação, prévia real e botão "Usar tema".
- **38 temas com fundo real** — artes em WebP embutidas no executável, com
  carregamento offline pelo próprio servidor local (`/theme-bg/<id>.webp`).
- **Páginas "Saiba mais"** — origem, autor, data, estatísticas, adaptação,
  créditos e links para o VSThemes e para o autor original.
- **Privacidade em primeiro lugar** — o token fica só no seu computador e só é
  usado para falar com o Discord. O projeto não tem backend, conta nem
  telemetria; nenhum dado seu é registrado fora da máquina.

---

## Baixar e usar

**Baixe o executável aqui:** [lyrics-status.exe — última versão](https://github.com/leeszo/lyrics-status/releases/latest).
É um arquivo único para Windows 10/11; não precisa instalar Node.js nem nada.

1. Baixe o `lyrics-status.exe` na página de Releases.
2. Dê dois cliques no `lyrics-status.exe`. Na primeira vez, os Ajustes abrem em
   `http://localhost` (se a porta 80 estiver ocupada, o app usa `6768` e depois
   uma porta livre). Em navegadores Chromium (Chrome, Edge, Brave, Vivaldi,
   Opera) a página abre em uma janela própria, sem barra de endereço.
3. Na aba **Token**, cole seu token do Discord, salve e clique em
   **Concluir e iniciar o app**. O token fica só em
   `%APPDATA%\lyrics-status\config.json` e é usado apenas para falar com o
   Discord. O monitoramento começa na hora e a janela continua utilizável —
   clicar não fecha nem reinicia o app.
4. Se você ouve Spotify **no navegador**, confira em **Fontes** se o seu
   navegador padrão está ativo com **Só música** ligado. Ele já vem habilitado
   por padrão; se não estiver, use **Players → Habilitar fonte**.
5. (Opcional) Escolha um tema na aba **Aparência** ou na loja de temas.
6. Dê play no Spotify e a letra aparece no status do Discord.

Com o token já salvo, as próximas execuções abrem a **janela do app junto com o
console** e já começam a monitorar. O app foi feito para ficar em segundo plano:
fechar a janela do app **não** para o monitoramento nem encerra o processo — ele
continua rodando com o ícone do Lyrics Status na bandeja do Windows. Para abrir a
janela de novo, clique no ícone da bandeja (ou dê dois cliques no `.exe`, que
reaproveita a instância já aberta em vez de duplicar).

**Para encerrar de verdade:** use **Sair do app** no rodapé dos Ajustes (com
confirmação), **Sair do Lyrics Status** no menu do ícone da bandeja, ou feche o
console. Ao sair, o status no Discord é limpo e o monitoramento para.

**Para abrir os Ajustes de novo depois:**

```powershell
lyrics-status.exe --settings
```

**Para encerrar pelo terminal:**

```powershell
lyrics-status.exe --quit
```

> Para iniciar direto em segundo plano, sem abrir a janela, ative **Iniciar em
> segundo plano** em **Aparência → Opções avançadas**, ou use
> `lyrics-status.exe --background` / `--no-window` (ou
> `LYRICS_STATUS_NO_WINDOW=1`). O `.exe` e o ícone da bandeja abrem a janela
> quando você quiser. O app roda em instância única; `--no-tray` ou
> `LYRICS_STATUS_NO_TRAY=1` desativam o ícone da bandeja.

> **Aviso do Windows:** o executável não tem assinatura digital, então o
> SmartScreen pode pedir confirmação. Clique em **Mais informações** e depois
> em **Executar assim mesmo**.

O arquivo de configuração fica em:

```
%APPDATA%\lyrics-status\config.json
```

Se preferir rodar do código-fonte ou compilar, veja [Rodando do código](#rodando-do-código)
e [Build do `.exe`](#build-do-exe).

---

## Como obter seu token do Discord

> **Cuidado:** o token da sua conta dá acesso total ao Discord. Nunca envie esse
> valor para ninguém e não cole em sites ou apps desconhecidos.

1. Abra o [Discord no navegador](https://discord.com/app) (não use o app desktop).
2. Pressione `F12` e vá na aba **Network**.
3. Faça qualquer ação (trocar de servidor, enviar uma mensagem etc.).
4. Clique em qualquer requisição, abra **Request Headers** e copie o valor de
   `Authorization`.
5. Cole esse valor no campo **Token de usuário** dos Ajustes do Lyrics Status.

### Outras formas de obter o token

- **Extensões de navegador:** existem extensões para Chrome Web Store, Microsoft
  Edge Add-ons e Firefox Add-ons (e lojas equivalentes) que exibem o token da
  sua sessão do Discord. Instale apenas de fontes confiáveis, de preferência com
  código aberto, e remova a extensão depois de copiar o token.
- **Userscript no Tampermonkey (ou Violentmonkey/Greasemonkey):** scripts que
  mostram o token na própria página do Discord também funcionam. Leia o código
  antes de instalar e use só scripts de autores conhecidos.

> **Atenção:** qualquer extensão ou userscript tem acesso ao conteúdo das páginas
> que você abre no navegador. Um script malicioso pode roubar seu token sem
> aviso. Nunca instale ferramentas desconhecidas, não cole o token em sites
> externos e, se puder, use o método manual do `F12` acima. Depois de obter o
> token, desative ou remova a extensão/script.

Se preferir pular a tela inicial no desenvolvimento, crie um `.env` baseado em
`.env.example` com `DISCORD_USER_TOKEN=...`.

---

## Como funciona

```
Spotify desktop
      |
      v
Windows SMTC ........ lê título, artista, álbum e posição da reprodução
      |
      v
LRCLIB API .......... busca letras sincronizadas em LRC (grátis, sem chave)
      |
      v
LyricScheduler ...... agenda cada linha no timestamp correto
      |
      v
Discord PATCH API ... atualiza o status personalizado com fila e retry
```

- `src/media.js` escolhe apenas a sessão cujo app id está na allowlist.
- `src/lyrics.js` busca e guarda em cache as letras do LRCLIB.
- `src/status.js` envia o status em uma fila sequencial, respeitando rate limit.
- `src/scheduler.js` cuida do sincronismo, incluindo detecção de seek.

---

## Ajustes e loja de temas

Os Ajustes rodam em um servidor Express local, acessível em `http://localhost`
(ou `http://localhost:6768` como fallback). Eles incluem:

| Aba | O que faz |
| --- | --- |
| **Aparência** | Galeria de temas, link para a loja e opções avançadas (fundo, desfoque, escurecimento, opacidade dos painéis, cor de destaque e imagem personalizada). |
| **Token** | Salva e valida o token do Discord localmente. |
| **Fontes** | Gerencia a allowlist de players/apps que podem virar status, com o filtro **Só música** para navegadores. |
| **Players** | Lista as sessões SMTC abertas agora (com aviso quando uma sessão é barrada pelo filtro) e permite habilitá-las como fonte. |
| **Sugestões** | Caixa local para anotar sites ou players que você gostaria de ver no futuro. |
| **Tutorial** | Passo a passo para liberar outras fontes e avisos honestos sobre navegadores. |

### Loja de temas

A loja fica em `/themes` e cada tema tem sua própria página em `/themes/<id>`:

- busca por nome, personagem, jogo, autor ou tag;
- filtros por categoria (anime, games, dark, original) com contagem;
- ordenação por ordem da loja, nome, categoria ou downloads;
- botão **Usar tema** que salva a preferência na hora;
- botão **Saiba mais** que abre a página do tema na mesma janela.

Os 38 temas incluem visuais como Midnight, Aurora, NERV, Darling Kirby, Zero Two,
Sword Art, Pretty Dark, Solyanka, Gojo, Kobayashi, Blue Sphere, Anime Blue,
Your Name, Toji Fushiguro, Spirit Blossom, Black City, Evangelion, Horizon Zero
Dawn, Nervozeus, Ken Kaneki, Miku, Date A Live, CSGO, Gojo Blue, Hisoka, Akame,
Rem, Miku Winter, Levi, Akane Kurokawa, Stockings, Kanna, Hollow Knight Art,
Hollow Knight Blue, Hu Tao, Satoru Gojo, Dazai e Astolfo.

Cada página de tema traz:

- prévia da arte e paleta de cores;
- autor, categoria, data de publicação, downloads, visualizações e curtidas;
- texto extenso sobre a origem e o contexto da arte;
- como o tema foi adaptado para os Ajustes do Lyrics Status;
- ficha original com link para o VSThemes e para o perfil do autor;
- aviso de créditos e direitos;
- navegação para o tema anterior e o próximo.

Os temas de terceiros foram publicados originalmente no
[VSThemes.org](https://vsthemes.org) e pertencem aos seus respectivos autores.
As imagens ficam embutidas no executável e são servidas localmente, sem
requisições externas em tempo de execução.

---

## Fontes de mídia (allowlist)

O Lyrics Status não usa "qualquer player ativo": ele só transmite sessões cujo app
id esteja na lista `sources` do config local. Por padrão entram o **Spotify** e o
**navegador padrão do Windows** — porque o Spotify Web chega ao SMTC como o
navegador, não como o Spotify. A fonte do navegador nasce com o filtro **Só
música** ligado.

Se você ouve Spotify **no navegador**:

1. Dê play no Spotify Web.
2. Abra os Ajustes (`lyrics-status.exe --settings` ou `npm run settings`) e vá em **Fontes**.
3. Confira se o seu navegador está ativo e com **Só música** ligado. Se ele não
   estiver na lista, abra **Players** e clique em **Habilitar fonte** na linha
   do navegador.
4. Se uma sessão do navegador aparecer como **ignorado pelo filtro** em
   **Players**, é porque faltam título, artista ou álbum — ou é uma aba de vídeo
   que o filtro está barrando de propósito.

Para liberar qualquer outro player ou site:

1. Dê play em algo nesse player.
2. Abra os Ajustes e vá em **Players**.
3. Clique em **Habilitar fonte** na linha correspondente.
4. Se quiser, desligue o Spotify ou o navegador na lista de **Fontes**.

> **Atenção honesta:** navegadores (Chrome, Edge, Firefox, Opera, Vivaldi e
> outros) reportam uma única sessão para todas as abas e o Windows não diz qual
> site tocou. O filtro **Só música** resolve TikTok, Shorts e vídeos comuns do
> YouTube ao exigir título, artista e álbum, mas não consegue distinguir com
> certeza Spotify Web de outro serviço de música (ex.: YouTube Music). Se outro
> serviço passar, desligue a fonte do navegador ou o filtro **Só música** em
> **Fontes**. Apps de desktop (Spotify, Deezer, TIDAL, Apple Music) expõem um app
> id próprio e ficam isolados.

Para descobrir o app id exato de um player:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\debug-smtc.ps1
```

Sessões bloqueadas são ignoradas em silêncio por padrão; rode com `--verbose`
(ou `DEBUG_SOURCES=1`) para ver o que foi descartado e por que o status está
vazio.

> **Janela dos Ajustes:** em navegadores Chromium, `--settings` abre os Ajustes
> em uma janela própria (modo app). Para abrir em uma aba normal, use
> `lyrics-status.exe --settings --browser-tab` ou defina
> `LYRICS_STATUS_APP_WINDOW=0`.

---

## Rodando do código

**Requisitos:** Node.js 18+, Windows 10/11 e o app desktop do Spotify.

```bash
git clone https://github.com/leeszo/lyrics-status.git
cd lyrics-status
npm install
npm start
```

Para abrir os Ajustes diretamente (também funciona no executável: `lyrics-status.exe --settings`):

```bash
npm run settings
```

Para desenvolvimento com auto-restart:

```bash
npm run dev
```

Variáveis úteis:

| Variável | Para que serve |
| --- | --- |
| `DISCORD_USER_TOKEN` | Pula a configuração inicial usando um token do `.env`. |
| `LYRICS_STATUS_CONFIG_DIR` | Aponta o config para outra pasta (usado nos testes). |
| `LYRICS_STATUS_PORT` | Força uma porta para os Ajustes (ou use `--port`). |
| `LYRICS_STATUS_NO_BROWSER=1` | Não abre o navegador automaticamente (ou `--no-browser`). |
| `DEBUG_SOURCES=1` | Mostra fontes ignoradas no console (ou `--verbose`). |

---

## Build do `.exe`

O build usa esbuild para gerar um bundle CJS e `pkg` para empacotar tudo em um
executável standalone com Node.js embutido.

```bash
npm install
npm run build
# Saída: dist/lyrics-status.exe
```

O executável não precisa de Node.js instalado na máquina de destino.

---

## Estrutura do projeto

```
src/
  index.js          loop principal, poll e orquestração
  smtc.js           sessões de mídia do Windows (SMTC/PowerShell)
  sources.js        allowlist de fontes, presets e matching de app id
  media.js          escolhe a sessão permitida e normaliza a faixa
  lyrics.js         busca e cache de letras sincronizadas no LRCLIB
  scheduler.js      dispara cada linha no timestamp correto
  status.js         atualiza o status do Discord (fila + retry)
  config.js         lê e grava token, fontes, sugestões e preferências
  setup.js          servidor Express, rotas e UI dos Ajustes
  instance.js       instância única (trava atômica) e sondagem da API local
  tray.js           ícone da bandeja com Abrir e Sair
  logs.js           captura do console e transmissão ao vivo para a aba Logs
  themes.js         catálogo de 38 temas, categorias e paletas
  theme-info.js     fichas de origem, créditos e links dos temas
  theme-assets.js   fundos WebP embutidos no bundle
  pages/
    shared.js       CSS, ícones SVG e JS compartilhados das páginas
    store.js        loja de temas (/themes)
    theme.js        página "Saiba mais" (/themes/:id)
  assets/themes/    imagens WebP dos temas
test/               suíte de testes com node:test
scripts/            utilitários de diagnóstico (debug-smtc.ps1)
docs/               banner e capturas de tela do README
build.mjs           script de build (esbuild + pkg)
```

---

## Testes

```bash
npm test
```

A suíte cobre parser de LRC, IDs de faixa, allowlist de fontes, sanitização de
preferências, HTML/JS das páginas, os 38 temas, a loja e todas as páginas
"Saiba mais". Os testes usam `LYRICS_STATUS_CONFIG_DIR` com pastas temporárias e
nunca tocam no config real do usuário.

---

## Privacidade e segurança

- O token do Discord fica **apenas** em `%APPDATA%\lyrics-status\config.json`
  (ou na pasta definida por `LYRICS_STATUS_CONFIG_DIR`) e só é enviado para a
  API do Discord, por HTTPS.
- O projeto **não tem servidor nem backend**: não existe cadastro, painel na web
  ou serviço que receba, veja ou registre o seu token. O único destino do token é
  `discord.com`.
- O app não tem telemetria, analytics ou coleta de dados. Nada do seu uso é
  registrado fora da sua máquina.
- As letras são buscadas no LRCLIB; nenhum outro servidor recebe seus dados.
- Temas, fundos e imagens personalizadas ficam no seu computador. A loja e as
  páginas de tema funcionam offline dentro do executável.
- O token é uma credencial sensível: nunca compartilhe, nunca cole em sites ou
  bots de terceiros. Se desconfiar que vazou, troque a senha do Discord.
- Nunca commite `.env`, `config.json` ou qualquer token. O `.gitignore` já cobre
  os arquivos comuns.

---

## FAQ

**Funciona sem Spotify Premium?**
Sim. O app lê a reprodução pelo Windows SMTC, não pela API do Spotify.

**Meu status fica vazio. Por quê?**
Confira se o Spotify está tocando, se ele está habilitado em **Fontes** e se o
token foi salvo. Rode com `--verbose` para ver sessões ignoradas.

**A letra está errada ou não aparece.**
O LRCLIB pode não ter a faixa. Nesse caso o status mostra uma prévia com o nome
da música e do artista.

**O `.exe` abre a janela do app e o console juntos?**
Sim. Com o token salvo, ele abre a janela dos Ajustes em modo app junto com o
console de logs e já começa a monitorar. Se quiser iniciar sem a janela, use
`--background` / `--no-window` (ou `LYRICS_STATUS_NO_WINDOW=1`), ou ligue
**Iniciar em segundo plano** em Aparência.

**Fechei a janela e o app continua rodando. Como encerro?**
É o comportamento esperado: fechar a janela só esconde o app, que segue
monitorando em segundo plano. Escolha **Sair do app** nos Ajustes, **Sair do
Lyrics Status** no menu do ícone da bandeja, ou rode `lyrics-status.exe --quit`.

**Cliquei em “Concluir e iniciar o app” e nada fechou. É normal?**
Sim. O botão salva a configuração, inicia o monitoramento e mantém a janela
aberta para você continuar mexendo nas abas. Ele não derruba o servidor nem a
interface.

**Abri o `.exe` de novo e não apareceu outra janela. Por quê?**
O app roda em instância única: uma segunda execução só reabre a janela da
instância que já está em segundo plano, sem duplicar o monitoramento.

**Como resetar o token?**
Apague `%APPDATA%\lyrics-status\config.json` e abra o app de novo, ou rode com
`--reset`.

**Vocês registram ou recebem meu token?**
Não. O Lyrics Status não tem servidor: o token é gravado só no `config.json`
local e usado apenas para chamar a API do Discord. Nada é enviado para o
projeto, para um bot ou para um painel na web.

**Uso Spotify no navegador. O que preciso habilitar?**
A fonte do navegador com o filtro **Só música** ligado. O Windows reporta o
Spotify Web como o navegador, então em **Ajustes → Fontes** o navegador precisa
estar ativo. Ele já vem habilitado por padrão; se não estiver, abra **Players** e
clique em **Habilitar fonte**.

**O app leu meu TikTok ou um vídeo do YouTube. Por quê?**
Esse era o comportamento antigo, quando a fonte do navegador aceitava qualquer
aba. A partir da 1.0.9 o navegador entra por padrão com o filtro **Só música**:
sessões sem título, artista e álbum são ignoradas. Confira em **Fontes** se o
filtro está ligado e, em **Players**, veja se a sessão aparece como **ignorado
pelo filtro**. Se outro serviço de música ainda passar, desligue a fonte do
navegador em **Fontes**.

**Posso usar outro player?**
Sim, desde que ele apareça em **Players** e você adicione o app id à allowlist.
Navegadores funcionam com o filtro **Só música** por padrão; sem o filtro, valem
a limitação de sessão única e o aviso acima.

---

## Créditos e licença

- **Lyrics Status** é um fork independente, com nova identidade visual, interface
  de Ajustes em PT-BR, allowlist de fontes, loja de temas e páginas de créditos.
- O núcleo original de leitura de letras via SMTC/LRCLIB foi criado por
  **Shiin2ii** e está sob a licença MIT. O aviso de copyright original foi
  mantido no arquivo [LICENSE](LICENSE), como exige a licença.
- Os temas de terceiros exibidos na loja foram publicados no **VSThemes.org** e
  pertencem aos seus autores; cada página "Saiba mais" lista a origem e os links
  de crédito.

Este projeto está licenciado sob a [MIT License](LICENSE).
