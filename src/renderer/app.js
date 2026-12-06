'use strict';

const api = window.arcadia;
const $ = (s, el = document) => el.querySelector(s);

const state = {
  lib: null,
  info: null,
  filter: 'all',
  query: '',
  selected: -1,
  visible: [] // jogos atualmente exibidos (após filtro/ordem)
};

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'];
const NATIVE_EXT = ['exe', 'appimage', 'sh', 'bat', 'cmd', 'lnk', 'app', 'x86_64', 'desktop'];

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const extOf = (p) => (p.split(/[\\/]/).pop().match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
const baseName = (p) => p.split(/[\\/]/).pop();
const coverUrl = (name) => `cover://img/${encodeURIComponent(name)}`;
const parseExts = (s) => (s || '').split(/[\s,;]+/).map((e) => e.replace(/^\./, '').toLowerCase()).filter(Boolean);

function titleFromFile(p) {
  return baseName(p)
    .replace(/\.[^.]+$/, '')
    .replace(/[\[(][^\])]*[\])]/g, '') // remove (USA), [!], (Rev 1)...
    .replace(/[_.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function initials(title) {
  const skip = new Set(['the', 'a', 'an', 'o', 'os', 'as', 'of', 'de', 'do', 'da', 'and', 'e']);
  let words = title.replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const main = words.filter((w) => !skip.has(w.toLowerCase()));
  if (main.length) words = main;
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function emuById(id) {
  return state.lib.emulators.find((e) => e.id === id);
}

function platformOf(game) {
  if (game.type === 'native') return 'PC';
  return emuById(game.emulatorId)?.platform || 'Sem emulador';
}

function guessEmulator(path) {
  const ext = extOf(path);
  return state.lib.emulators.find((e) => parseExts(e.extensions).includes(ext));
}

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), type === 'error' ? 6000 : 2600);
}

async function save() {
  await api.saveLibrary(state.lib);
}

// ---------------------------------------------------------------------------
// Tema / tamanho
// ---------------------------------------------------------------------------
function applySettings() {
  const s = state.lib.settings;
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.style.setProperty('--card', s.cardSize + 'px');
  $('#sort').value = s.sort;
  $('#size').value = s.cardSize;
  $('#btn-theme').innerHTML =
    s.theme === 'dark'
      ? '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>'
      : '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
}

// ---------------------------------------------------------------------------
// Renderização
// ---------------------------------------------------------------------------
function renderFilters() {
  const counts = new Map();
  for (const g of state.lib.games) {
    const p = platformOf(g);
    counts.set(p, (counts.get(p) || 0) + 1);
  }
  if (state.filter !== 'all' && !counts.has(state.filter)) state.filter = 'all';

  const nav = $('#filters');
  nav.innerHTML = '';
  if (counts.size < 2) return;

  const mk = (value, label, n) => {
    const b = document.createElement('button');
    b.className = 'chip' + (state.filter === value ? ' active' : '');
    b.textContent = label;
    const s = document.createElement('span');
    s.className = 'n';
    s.textContent = n;
    b.appendChild(s);
    b.onclick = () => {
      state.filter = value;
      state.selected = -1;
      render();
    };
    nav.appendChild(b);
  };
  mk('all', 'Todos', state.lib.games.length);
  [...counts.keys()].sort((a, b) => a.localeCompare(b)).forEach((p) => mk(p, p, counts.get(p)));
}

function sortedGames() {
  const q = state.query.trim().toLowerCase();
  let list = state.lib.games.filter((g) => {
    if (state.filter !== 'all' && platformOf(g) !== state.filter) return false;
    if (q && !g.title.toLowerCase().includes(q) && !platformOf(g).toLowerCase().includes(q)) return false;
    return true;
  });
  const byTitle = (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
  switch (state.lib.settings.sort) {
    case 'recent':
      list.sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || byTitle(a, b));
      break;
    case 'added':
      list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
      break;
    case 'platform':
      list.sort((a, b) => platformOf(a).localeCompare(platformOf(b)) || byTitle(a, b));
      break;
    default:
      list.sort(byTitle);
  }
  return list;
}

function render() {
  renderFilters();
  const grid = $('#grid');
  grid.innerHTML = '';
  state.visible = sortedGames();

  state.visible.forEach((g, i) => {
    const card = document.createElement('div');
    card.className = 'card' + (i === state.selected ? ' selected' : '');
    card.tabIndex = 0;
    card.dataset.id = g.id;

    const cover = document.createElement('div');
    cover.className = 'cover';
    if (g.cover) {
      const img = document.createElement('img');
      img.src = coverUrl(g.cover);
      img.loading = 'lazy';
      img.onerror = () => img.replaceWith(placeholder(g.title));
      cover.appendChild(img);
    } else {
      cover.appendChild(placeholder(g.title));
    }
    cover.insertAdjacentHTML(
      'beforeend',
      '<div class="play"><span><svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg></span></div>'
    );

    const more = document.createElement('button');
    more.className = 'more';
    more.title = 'Opções';
    more.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>';
    more.onclick = (e) => {
      e.stopPropagation();
      const r = more.getBoundingClientRect();
      openCtx(g.id, r.left, r.bottom + 4);
    };
    cover.appendChild(more);

    const meta = document.createElement('div');
    meta.className = 'meta';
    const t = document.createElement('div');
    t.className = 'title';
    t.textContent = g.title;
    const p = document.createElement('div');
    p.className = 'platform';
    p.textContent = platformOf(g);
    meta.append(t, p);

    card.append(cover, meta);
    card.onclick = () => launch(g.id);
    card.oncontextmenu = (e) => {
      e.preventDefault();
      openCtx(g.id, e.clientX, e.clientY);
    };
    card.onfocus = () => select(i, false);
    grid.appendChild(card);
  });

  renderEmpty();
}

function placeholder(title) {
  const d = document.createElement('div');
  d.className = 'placeholder';
  d.textContent = initials(title);
  return d;
}

function renderEmpty() {
  const el = $('#empty');
  const { games, emulators } = state.lib;
  if (state.visible.length) return el.classList.add('hidden');
  el.classList.remove('hidden');

  if (games.length) {
    el.innerHTML = '<div><h2>Nada encontrado</h2><p>Nenhum jogo corresponde à busca.</p></div>';
    return;
  }
  el.innerHTML = `
    <div>
      <img class="hero-logo on-dark" src="assets/logo-full.png" alt="Arcadia" />
      <img class="hero-logo on-light" src="assets/logo-full-light.png" alt="Arcadia" />
      <h2>Sua biblioteca está vazia</h2>
      <p>${emulators.length
        ? 'Adicione um jogo pelo botão abaixo ou arraste ROMs e executáveis para esta janela.'
        : 'Comece cadastrando seus emuladores (PCSX2, Project64…). Jogos nativos de PC podem ser adicionados direto.'}</p>
      <button class="btn ${emulators.length ? '' : 'primary'}" data-go="emus">Configurar emuladores</button>
      <button class="btn ${emulators.length ? 'primary' : ''}" data-go="add">+ Adicionar jogo</button>
    </div>`;
  el.querySelector('[data-go=emus]').onclick = openEmus;
  el.querySelector('[data-go=add]').onclick = () => openGame();
}

// ---------------------------------------------------------------------------
// Seleção / navegação (teclado e controle)
// ---------------------------------------------------------------------------
function select(i, focus = true) {
  const cards = $('#grid').children;
  if (!cards.length) return;
  i = Math.max(0, Math.min(cards.length - 1, i));
  if (cards[state.selected]) cards[state.selected].classList.remove('selected');
  state.selected = i;
  cards[i].classList.add('selected');
  if (focus) {
    cards[i].focus({ preventScroll: true });
    cards[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function columns() {
  return getComputedStyle($('#grid')).gridTemplateColumns.split(' ').length;
}

function move(dir) {
  if (!state.visible.length) return;
  if (state.selected < 0) return select(0);
  const c = columns();
  const delta = { left: -1, right: 1, up: -c, down: c }[dir];
  select(state.selected + delta);
}

function selectedGame() {
  return state.visible[state.selected];
}

function anyModalOpen() {
  return $('#dlg-game').open || $('#dlg-emus').open;
}

document.addEventListener('keydown', (e) => {
  if (anyModalOpen()) return;
  const inInput = e.target.matches('input, select, textarea');

  if (e.key === 'Escape') {
    closeCtx();
    if (inInput) e.target.blur();
    return;
  }
  if (e.key === '/' && !inInput) {
    e.preventDefault();
    $('#search').focus();
    return;
  }
  if (inInput) {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      e.target.blur();
      select(0);
    }
    return;
  }

  const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  if (map[e.key]) {
    e.preventDefault();
    move(map[e.key]);
  } else if (e.key === 'Enter' && selectedGame()) {
    e.preventDefault();
    launch(selectedGame().id);
  } else if ((e.key === 'e' || e.key === 'F2') && selectedGame()) {
    openGame(selectedGame().id);
  } else if (e.key === 'Delete' && selectedGame()) {
    deleteGame(selectedGame().id);
  }
});

// Controle (Gamepad API): direcional/analógico navega, A abre o jogo
(function gamepadLoop() {
  let last = 0;
  let prevA = false;
  function tick(t) {
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (pad && document.hasFocus() && !anyModalOpen()) {
      const b = (i) => pad.buttons[i]?.pressed;
      const ax = pad.axes[0] || 0;
      const ay = pad.axes[1] || 0;
      let dir = null;
      if (b(14) || ax < -0.5) dir = 'left';
      else if (b(15) || ax > 0.5) dir = 'right';
      else if (b(12) || ay < -0.5) dir = 'up';
      else if (b(13) || ay > 0.5) dir = 'down';

      if (dir && t - last > 160) {
        move(dir);
        last = t;
      } else if (!dir) {
        last = 0;
      }
      const a = b(0);
      if (a && !prevA && selectedGame()) launch(selectedGame().id);
      prevA = a;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();

// ---------------------------------------------------------------------------
// Abrir jogo
// ---------------------------------------------------------------------------
let launching = false;
async function launch(id) {
  if (launching) return;
  const game = state.lib.games.find((g) => g.id === id);
  if (!game) return;
  launching = true;
  const card = $(`.card[data-id="${id}"]`);
  card?.classList.add('launching');
  try {
    const res = await api.launchGame(id);
    if (res.ok) {
      toast(`Abrindo ${game.title}…`);
      state.lib = await api.loadLibrary(); // pega lastPlayed atualizado
      if (state.lib.settings.sort === 'recent') render();
    } else {
      toast(res.error, 'error');
    }
  } finally {
    launching = false;
    setTimeout(() => card?.classList.remove('launching'), 1200);
  }
}

// ---------------------------------------------------------------------------
// Menu de contexto
// ---------------------------------------------------------------------------
let ctxId = null;
function openCtx(id, x, y) {
  ctxId = id;
  const m = $('#ctx');
  m.classList.remove('hidden');
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
}
function closeCtx() {
  $('#ctx').classList.add('hidden');
  ctxId = null;
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('#ctx')) closeCtx();
});
$('#ctx').addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  const id = ctxId;
  closeCtx();
  if (!act || !id) return;
  const game = state.lib.games.find((g) => g.id === id);
  if (act === 'play') launch(id);
  if (act === 'edit') openGame(id);
  if (act === 'delete') deleteGame(id);
  if (act === 'reveal' && game) api.reveal(game.path);
});

async function deleteGame(id) {
  const game = state.lib.games.find((g) => g.id === id);
  if (!game || !confirm(`Remover "${game.title}" da biblioteca?\n(O arquivo do jogo não é apagado.)`)) return;
  state.lib.games = state.lib.games.filter((g) => g.id !== id);
  if (game.cover) api.deleteCover(game.cover);
  await save();
  render();
}

// ---------------------------------------------------------------------------
// Modal: jogo
// ---------------------------------------------------------------------------
const gameDlg = $('#dlg-game');
const gameForm = $('#form-game');
const gm = { id: null, cover: null, original: null, temp: [] };

function fillEmuSelect(selectedId) {
  const sel = gameForm.emulatorId;
  sel.innerHTML = '';
  if (!state.lib.emulators.length) {
    sel.innerHTML = '<option value="">— nenhum emulador cadastrado —</option>';
    return;
  }
  for (const e of state.lib.emulators) {
    const o = document.createElement('option');
    o.value = e.id;
    o.textContent = `${e.name} — ${e.platform}`;
    sel.appendChild(o);
  }
  if (selectedId) sel.value = selectedId;
}

function setGameType(type) {
  gameForm.querySelector(`input[name=type][value=${type}]`).checked = true;
  const native = type === 'native';
  gameForm.querySelectorAll('.only-emu').forEach((el) => el.classList.toggle('hidden', native));
  $('#path-label').textContent = native ? 'Executável do jogo' : 'Arquivo da ROM';
  gameForm.args.placeholder = native
    ? 'Argumentos para o executável (opcional)'
    : 'Vazio = usar os do emulador. Use {rom} para o caminho do jogo';
}

function renderCoverPreview() {
  const box = $('#cover-preview');
  box.innerHTML = '';
  if (gm.cover) {
    const img = document.createElement('img');
    img.src = coverUrl(gm.cover);
    box.appendChild(img);
  } else {
    box.textContent = 'Clique ou arraste uma imagem';
  }
}

function openGame(id = null, prefill = {}) {
  const game = id ? state.lib.games.find((g) => g.id === id) : null;
  gm.id = id;
  gm.cover = game?.cover || null;
  gm.original = gm.cover;
  gm.temp = [];

  $('#game-dlg-title').textContent = game ? 'Editar jogo' : 'Adicionar jogo';
  $('#game-delete').classList.toggle('hidden', !game);

  const data = { ...(game || {}), ...prefill };
  gameForm.title.value = data.title || '';
  gameForm.path.value = data.path || '';
  gameForm.args.value = data.args || '';
  gameForm.querySelector('details').open = !!data.args;
  fillEmuSelect(data.emulatorId);
  setGameType(data.type || (state.lib.emulators.length ? 'emulator' : 'native'));
  renderCoverPreview();
  gameDlg.showModal();
  gameForm.title.focus();
}

function closeGame(saved) {
  // apaga capas importadas que acabaram não sendo usadas
  for (const c of gm.temp) if (c !== (saved ? gm.cover : null)) api.deleteCover(c);
  if (saved && gm.original && gm.original !== gm.cover) api.deleteCover(gm.original);
  gameDlg.close();
}

async function setCoverFromPath(p) {
  const name = await api.importCover(p);
  if (!name) return toast('Não foi possível usar esta imagem.', 'error');
  gm.temp.push(name);
  gm.cover = name;
  renderCoverPreview();
}

async function chooseCover() {
  const p = await api.pickFile({
    title: 'Escolher capa',
    filters: [{ name: 'Imagens', extensions: IMAGE_EXT }]
  });
  if (p) setCoverFromPath(p);
}
$('#cover-choose').onclick = chooseCover;
$('#cover-preview').onclick = chooseCover;
$('#cover-clear').onclick = () => {
  gm.cover = null;
  renderCoverPreview();
};

gameForm.querySelectorAll('input[name=type]').forEach((r) =>
  r.addEventListener('change', () => setGameType(r.value))
);

$('#path-choose').onclick = async () => {
  const type = gameForm.type.value;
  let filters;
  if (type === 'emulator') {
    const emu = emuById(gameForm.emulatorId.value);
    const exts = parseExts(emu?.extensions);
    if (exts.length) filters = [{ name: `ROMs ${emu.platform}`, extensions: exts }, { name: 'Todos', extensions: ['*'] }];
  } else if (state.info.platform === 'win32') {
    filters = [{ name: 'Executáveis', extensions: ['exe', 'bat', 'cmd', 'lnk'] }, { name: 'Todos', extensions: ['*'] }];
  }
  const p = await api.pickFile({ title: type === 'native' ? 'Executável do jogo' : 'Arquivo da ROM', filters });
  if (!p) return;
  gameForm.path.value = p;
  if (!gameForm.title.value.trim()) gameForm.title.value = titleFromFile(p);
  if (type === 'emulator') {
    const guess = guessEmulator(p);
    if (guess) gameForm.emulatorId.value = guess.id;
  }
};

$('#game-cancel').onclick = () => closeGame(false);
gameDlg.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeGame(false);
});
$('#game-delete').onclick = async () => {
  const id = gm.id;
  closeGame(false);
  await deleteGame(id);
};

gameForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const type = gameForm.type.value;
  if (type === 'emulator' && !gameForm.emulatorId.value) {
    toast('Cadastre um emulador primeiro (botão "Emuladores").', 'error');
    return;
  }
  const data = {
    title: gameForm.title.value.trim(),
    type,
    emulatorId: type === 'emulator' ? gameForm.emulatorId.value : null,
    path: gameForm.path.value.trim(),
    args: gameForm.args.value.trim(),
    cover: gm.cover
  };
  if (gm.id) {
    Object.assign(state.lib.games.find((g) => g.id === gm.id), data);
  } else {
    state.lib.games.push({ id: uid(), addedAt: Date.now(), ...data });
  }
  await save();
  closeGame(true);
  render();
});

// ---------------------------------------------------------------------------
// Modal: emuladores
// ---------------------------------------------------------------------------
const emuDlg = $('#dlg-emus');
const emuForm = $('#form-emu');
let editingEmu = null;

function renderEmuList() {
  const list = $('#emu-list');
  list.innerHTML = '';
  if (!state.lib.emulators.length) {
    list.innerHTML = '<div class="muted small">Nenhum emulador cadastrado ainda.</div>';
  }
  for (const e of state.lib.emulators) {
    const n = state.lib.games.filter((g) => g.emulatorId === e.id).length;
    const item = document.createElement('div');
    item.className = 'emu-item';
    item.innerHTML = `
      <div class="info"><div class="name"></div><div class="path"></div></div>
      <div class="count"></div>
      <button class="btn small" data-a="edit">Editar</button>
      <button class="btn small danger ghost" data-a="del">Excluir</button>`;
    item.querySelector('.name').textContent = `${e.name} · ${e.platform}`;
    item.querySelector('.path').textContent = e.path;
    item.querySelector('.path').title = e.path;
    item.querySelector('.count').textContent = `${n} jogo${n === 1 ? '' : 's'}`;
    item.querySelector('[data-a=edit]').onclick = () => editEmu(e.id);
    item.querySelector('[data-a=del]').onclick = () => deleteEmu(e.id);
    list.appendChild(item);
  }

  // sugestões de plataforma
  const dl = $('#platforms');
  dl.innerHTML = '';
  new Set([...EMU_PRESETS.map((p) => p.platform), ...state.lib.emulators.map((e) => e.platform)]).forEach((p) => {
    const o = document.createElement('option');
    o.value = p;
    dl.appendChild(o);
  });
}

function resetEmuForm() {
  editingEmu = null;
  emuForm.reset();
  $('#emu-form-title').textContent = 'Novo emulador';
  $('#emu-submit').textContent = 'Adicionar emulador';
  $('#emu-cancel-edit').classList.add('hidden');
}

function editEmu(id) {
  const e = emuById(id);
  editingEmu = id;
  emuForm.name.value = e.name;
  emuForm.platform.value = e.platform;
  emuForm.path.value = e.path;
  emuForm.args.value = e.args || '';
  emuForm.extensions.value = e.extensions || '';
  $('#emu-form-title').textContent = `Editando ${e.name}`;
  $('#emu-submit').textContent = 'Salvar alterações';
  $('#emu-cancel-edit').classList.remove('hidden');
  emuForm.name.focus();
}

async function deleteEmu(id) {
  const e = emuById(id);
  const n = state.lib.games.filter((g) => g.emulatorId === id).length;
  const msg = n
    ? `Excluir ${e.name}? ${n} jogo(s) ficarão sem emulador até você associar outro.`
    : `Excluir ${e.name}?`;
  if (!confirm(msg)) return;
  state.lib.emulators = state.lib.emulators.filter((x) => x.id !== id);
  if (editingEmu === id) resetEmuForm();
  await save();
  renderEmuList();
  render();
}

function openEmus() {
  resetEmuForm();
  renderEmuList();
  $('#data-dir').textContent = `Dados salvos em: ${state.info.dataDir}`;
  emuDlg.showModal();
}

$('#presets').append(
  ...EMU_PRESETS.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = p.name;
    b.title = p.platform;
    b.onclick = () => {
      emuForm.name.value = p.name;
      emuForm.platform.value = p.platform;
      emuForm.args.value = p.args;
      emuForm.extensions.value = p.extensions;
      if (!emuForm.path.value) $('#emu-path-choose').click();
    };
    return b;
  })
);

$('#emu-path-choose').onclick = async () => {
  const filters =
    state.info.platform === 'win32'
      ? [{ name: 'Executáveis', extensions: ['exe', 'bat', 'cmd'] }, { name: 'Todos', extensions: ['*'] }]
      : undefined;
  const p = await api.pickFile({ title: 'Executável do emulador', filters });
  if (!p) return;
  emuForm.path.value = p;
  if (!emuForm.name.value.trim()) emuForm.name.value = titleFromFile(p);
};

$('#emu-cancel-edit').onclick = resetEmuForm;
$('#emus-close').onclick = () => emuDlg.close();
emuDlg.addEventListener('close', () => render());

emuForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = {
    name: emuForm.name.value.trim(),
    platform: emuForm.platform.value.trim(),
    path: emuForm.path.value.trim(),
    args: emuForm.args.value.trim() || '"{rom}"',
    extensions: parseExts(emuForm.extensions.value).join(', ')
  };
  if (editingEmu) {
    Object.assign(emuById(editingEmu), data);
    toast(`${data.name} atualizado.`);
  } else {
    state.lib.emulators.push({ id: uid(), ...data });
    toast(`${data.name} adicionado.`);
  }
  await save();
  resetEmuForm();
  renderEmuList();
});

// ---------------------------------------------------------------------------
// Arrastar e soltar
// ---------------------------------------------------------------------------
let dragDepth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');

window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  if (!anyModalOpen()) $('#drop').classList.remove('hidden');
});
window.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) {
    dragDepth = 0;
    $('#drop').classList.add('hidden');
  }
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('#drop').classList.add('hidden');
  const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
  if (!paths.length) return;

  // Com o modal de jogo aberto: imagem vira capa, outro arquivo vira o caminho
  if (gameDlg.open) {
    const p = paths[0];
    if (IMAGE_EXT.includes(extOf(p))) setCoverFromPath(p);
    else {
      gameForm.path.value = p;
      if (!gameForm.title.value.trim()) gameForm.title.value = titleFromFile(p);
    }
    return;
  }
  if (emuDlg.open) {
    emuForm.path.value = paths[0];
    return;
  }

  if (paths.length === 1) {
    const p = paths[0];
    const emu = guessEmulator(p);
    const native = !emu && NATIVE_EXT.includes(extOf(p));
    openGame(null, {
      title: titleFromFile(p),
      path: p,
      type: emu || !native ? 'emulator' : 'native',
      emulatorId: emu?.id
    });
    return;
  }

  // Vários arquivos: adiciona em lote os que forem reconhecidos
  let added = 0;
  const skipped = [];
  for (const p of paths) {
    const emu = guessEmulator(p);
    const native = NATIVE_EXT.includes(extOf(p));
    if (!emu && !native) {
      skipped.push(baseName(p));
      continue;
    }
    state.lib.games.push({
      id: uid(),
      addedAt: Date.now(),
      title: titleFromFile(p),
      type: emu ? 'emulator' : 'native',
      emulatorId: emu?.id || null,
      path: p,
      args: '',
      cover: null
    });
    added++;
  }
  if (added) {
    await save();
    render();
    toast(`${added} jogo(s) adicionado(s).`);
  }
  if (skipped.length) {
    toast(`Sem emulador para a extensão de:\n${skipped.slice(0, 5).join('\n')}${skipped.length > 5 ? '\n…' : ''}`, 'error');
  }
});

// ---------------------------------------------------------------------------
// Topo
// ---------------------------------------------------------------------------
$('#search').addEventListener('input', (e) => {
  state.query = e.target.value;
  state.selected = -1;
  render();
});
$('#sort').addEventListener('change', async (e) => {
  state.lib.settings.sort = e.target.value;
  await save();
  render();
});
$('#size').addEventListener('input', (e) => {
  state.lib.settings.cardSize = +e.target.value;
  document.documentElement.style.setProperty('--card', e.target.value + 'px');
});
$('#size').addEventListener('change', save);
$('#btn-theme').onclick = async () => {
  state.lib.settings.theme = state.lib.settings.theme === 'dark' ? 'light' : 'dark';
  applySettings();
  await save();
};
$('#btn-emus').onclick = openEmus;
$('#btn-add').onclick = () => openGame();

// ---------------------------------------------------------------------------
// Início
// ---------------------------------------------------------------------------
// Logo: mostra assets/logo.png ao lado do nome, se o arquivo existir
(function loadLogo() {
  const img = $('#logo');
  const show = () => img.classList.remove('hidden');
  if (img.complete && img.naturalWidth) show();
  else img.addEventListener('load', show, { once: true });
})();

(async function init() {
  [state.lib, state.info] = await Promise.all([api.loadLibrary(), api.info()]);
  applySettings();
  render();
})();
