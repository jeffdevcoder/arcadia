// Modelos de emuladores populares. Só preenchem o formulário:
// o caminho do executável é sempre escolhido por você.
// {rom} é substituído pelo caminho do jogo (já com espaços tratados).
window.EMU_PRESETS = [
  { name: 'PCSX2',       platform: 'PlayStation 2',     args: '-fullscreen -batch -- "{rom}"', extensions: 'iso, chd, cso, bin, gz' },
  { name: 'DuckStation', platform: 'PlayStation',       args: '-fullscreen -batch "{rom}"',    extensions: 'cue, chd, bin, iso, pbp, m3u' },
  { name: 'PPSSPP',      platform: 'PSP',               args: '--fullscreen "{rom}"',          extensions: 'iso, cso, pbp, chd' },
  { name: 'RPCS3',       platform: 'PlayStation 3',     args: '--no-gui "{rom}"',              extensions: 'bin, self, elf' },
  { name: 'Project64',   platform: 'Nintendo 64',       args: '"{rom}"',                       extensions: 'z64, n64, v64' },
  { name: 'simple64',    platform: 'Nintendo 64',       args: '"{rom}"',                       extensions: 'z64, n64, v64' },
  { name: 'Dolphin',     platform: 'GameCube / Wii',    args: '-b -e "{rom}"',                 extensions: 'iso, gcm, rvz, wbfs, ciso' },
  { name: 'Snes9x',      platform: 'Super Nintendo',    args: '"{rom}"',                       extensions: 'sfc, smc' },
  { name: 'mGBA',        platform: 'Game Boy Advance',  args: '-f "{rom}"',                    extensions: 'gba, gb, gbc' },
  { name: 'melonDS',     platform: 'Nintendo DS',       args: '"{rom}"',                       extensions: 'nds' },
  { name: 'Mesen',       platform: 'NES',               args: '"{rom}"',                       extensions: 'nes' },
  { name: 'Flycast',     platform: 'Dreamcast',         args: '"{rom}"',                       extensions: 'gdi, cdi, chd' },
  { name: 'xemu',        platform: 'Xbox',              args: '-full-screen -dvd_path "{rom}"', extensions: 'iso, xiso' },
  { name: 'RetroArch',   platform: 'Multi',             args: '-f -L "/caminho/do/core" "{rom}"', extensions: '' }
];
