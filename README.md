# Arcadia

Launcher de jogos que reúne emuladores e jogos nativos num só menu.
Feito em HTML, CSS e JavaScript com [Electron](https://www.electronjs.org/), e gera executável para Linux, Windows e macOS.

- Duas abas: **Jogos** e **Emuladores**, cada uma com sua grade de capas.
- Grade de capas com título e plataforma. Clicou, o jogo abre no emulador certo.
- Visualização em grade ou em lista.
- Cada emulador é cadastrado uma vez (caminho + argumentos). Os jogos apontam para ele.
- O emulador também pode ser aberto sozinho, sem ROM, para configurar ou jogar pelo menu dele.
- Jogos nativos de PC (`.exe`, AppImage, script…) funcionam direto, sem emulador.
- Tema preto total (padrão) ou claro.
- Sem login e sem conta. Tudo fica num `library.json` local; a internet só é usada
  quando você clica em **Verificar se há atualização**.
- Busca (`/`), filtro por plataforma, ordenação, tamanho das capas.
- Navegação por teclado e por **controle** (veja [Atalhos](#atalhos)).
- Arraste ROMs/executáveis para a janela para adicionar (várias de uma vez também).
  Na aba Emuladores, arraste o executável do emulador.
- Arraste uma imagem sobre o modal de jogo para definir a capa.
- F11 = tela cheia.

## Rodar em modo desenvolvimento

```bash
npm install
npm start
```

### Linux: erro "SUID sandbox helper binary … not configured correctly"

No Ubuntu recente o Electron em modo dev precisa disso (uma vez só):

```bash
sudo chown root:root node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
```

## Gerar o executável

```bash
npm run dist:linux   # AppImage + .deb   (em dist/)
npm run dist:win     # instalador + portátil .exe
npm run dist:mac     # .dmg  (precisa ser gerado num Mac)
```

O ideal é gerar cada plataforma no próprio sistema (ou num CI tipo GitHub Actions).

### Publicar uma versão

O workflow `.github/workflows/release.yml` gera os executáveis de Linux, Windows e macOS e
cria a release no GitHub quando uma tag `v*` é enviada:

```bash
npm version patch          # ou minor / major: atualiza o package.json e cria a tag
git push && git push --tags
```

A versão da tag precisa bater com a do `package.json`, porque é ela que o botão de
atualização compara com a versão instalada.

## Como usar

1. Aba **Emuladores** → **+ Emulador** (ou arraste o executável para a janela). Escolha um
   modelo (PCSX2, Project64, Dolphin…) ou preencha à mão:
   - **Capa**: imagem opcional do emulador na grade.
   - **Executável**: o binário do emulador.
   - **Argumentos**: `{rom}` vira o caminho do jogo. Ex.: PCSX2 `-fullscreen -batch -- "{rom}"`.
   - **Extensões**: usadas para filtrar o seletor de arquivos e detectar o emulador quando você arrasta uma ROM.
2. Aba **Jogos** → **+ Jogo** → título, emulador (ou "Executável nativo"), arquivo e capa.
3. Clique na capa para jogar. Botão direito (ou `⋯`) abre o menu:
   - Jogo: jogar, editar, abrir a pasta ou excluir.
   - Emulador: abrir o emulador (sem ROM), ver os jogos dele, adicionar jogo, editar, abrir a pasta ou excluir.

Cada jogo pode sobrescrever os argumentos do emulador em **Avançado**.

### Atalhos

| Teclado | Controle | Ação |
|---|---|---|
| Setas | Direcional / analógico | Navegar pela grade |
| `Enter` | A | Jogar / abrir o emulador |
| `1` / `2` ou `Ctrl+Tab` | LB / RB | Aba Jogos / aba Emuladores |
| `/` | | Buscar |
| `E` ou `F2` | | Editar o item selecionado |
| `Delete` | | Excluir o item selecionado |
| `Esc` | | Fechar menu / sair da busca |
| `F11` | | Tela cheia |

## Atualizações

O botão **Verificar se há atualização** (no topo) consulta a última release publicada em
[github.com/jeffdevcoder/arcadia](https://github.com/jeffdevcoder/arcadia/releases). Se houver
versão mais nova, mostra as notas da release e os arquivos certos para o seu sistema
(`.deb`/AppImage no Linux, instalador/portátil no Windows, `.dmg` Intel ou Apple Silicon no Mac).
O download abre no navegador; o app não se atualiza sozinho.

## Logo e ícone

| Arquivo | Onde aparece |
|---|---|
| `src/renderer/assets/logo.png` | topo do menu (altura de 32px, fundo transparente) |
| `src/renderer/assets/icon.png` | ícone da janela durante o uso |
| `build/icon.png` (mín. 512×512) | ícone do executável gerado (Linux, Windows e Mac) |

Sem `logo.png`, o topo mostra só o texto "ARCADIA".
A logo original completa (com o nome) está guardada em `build/originals/logo-original.png`.

## Modo portátil (pendrive)

Crie uma pasta chamada `arcadia-data` ao lado do executável. A biblioteca e as capas passam
a ser salvas nela, e você leva tudo junto com os emuladores.
Sem essa pasta, os dados ficam em:

- Linux: `~/.config/Arcadia/`
- Windows: `%APPDATA%\Arcadia\`
- macOS: `~/Library/Application Support/Arcadia/`

## Estrutura

```
src/
  main/main.js       processo principal: janela, salvar biblioteca, abrir emuladores
  main/preload.js    ponte segura entre a interface e o sistema
  renderer/
    index.html       interface
    styles.css       tema escuro/claro
    app.js           lógica da grade, modais, teclado, controle, arrastar e soltar
    presets.js       modelos de emuladores populares
```
