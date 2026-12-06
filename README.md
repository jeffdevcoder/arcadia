# Arcadia

Launcher de jogos que reúne emuladores e jogos nativos num só menu.
Feito em HTML, CSS e JavaScript com [Electron](https://www.electronjs.org/), e gera executável para Linux, Windows e macOS.

- Grade de capas com título e plataforma. Clicou, o jogo abre no emulador certo.
- Cada emulador é cadastrado uma vez (caminho + argumentos). Os jogos apontam para ele.
- Jogos nativos de PC (`.exe`, AppImage, script…) funcionam direto, sem emulador.
- Tema preto total (padrão) ou claro.
- Sem login, sem internet. Tudo fica num `library.json` local.
- Busca (`/`), filtro por plataforma, ordenação, tamanho das capas.
- Navegação por teclado (setas + Enter) e por **controle** (direcional + A).
- Arraste ROMs/executáveis para a janela para adicionar (várias de uma vez também).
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

## Como usar

1. **Emuladores** → escolha um modelo (PCSX2, Project64, Dolphin…) ou preencha à mão:
   - **Executável**: o binário do emulador.
   - **Argumentos**: `{rom}` vira o caminho do jogo. Ex.: PCSX2 `-fullscreen -batch -- "{rom}"`.
   - **Extensões**: usadas para filtrar o seletor de arquivos e detectar o emulador quando você arrasta uma ROM.
2. **+ Jogo** → título, emulador (ou "Executável nativo"), arquivo e capa.
3. Clique na capa para jogar. Botão direito (ou `⋯`) para editar, abrir a pasta ou excluir.

Cada jogo pode sobrescrever os argumentos do emulador em **Avançado**.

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
