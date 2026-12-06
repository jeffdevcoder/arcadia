'use strict';

const api = window.arcadia;
const $ = (s, el = document) => el.querySelector(s);

const state = {
  lib: null,
  info: null,
  tab: 'games', // 'games' | 'emus'
  filter: 'all', // plataforma selecionada na aba Jogos
  status: 'all', // 'all' | 'played' | 'never' | 'favorites'
  query: { games: '', emus: '' },
  selected: -1,
  visible: [] // itens atualmente exibidos na aba ativa (após filtro/ordem)
};

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'];
const NATIVE_EXT = ['exe', 'appimage', 'sh', 'bat', 'cmd', 'lnk', 'app', 'x86_64', 'desktop'];

const ICONS = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r=".5"/><circle cx="3.5" cy="12" r=".5"/><circle cx="3.5" cy="18" r=".5"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
};

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const extOf = (p) => (p.split(/[\\/]/).pop().match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
const baseName = (p) => p.split(/[\\/]/).pop();
const coverUrl = (name) => `cover://img/${encodeURIComponent(name)}`;
const parseExts = (s) => (s || '').split(/[\s,;]+/).map((e) => e.replace(/^\./, '').toLowerCase()).filter(Boolean);
const byText = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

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

function timeAgo(ts) {
  if (!ts) return 'Nunca jogado';
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return 'Jogado agora';
  if (min < 60) return `Jogado há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Jogado há ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return `Jogado há ${plural(d, 'dia', 'dias')}`;
  return 'Jogado em ' + new Date(ts).toLocaleDateString();
}

function emuById(id) {
  return state.lib.emulators.find((e) => e.id === id);
}

function gameById(id) {
  return state.lib.games.find((g) => g.id === id);
}

function gamesOfEmu(id) {
  return state.lib.games.filter((g) => g.emulatorId === id && g.type !== 'native');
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
// Tema / tamanho / visualização
// ---------------------------------------------------------------------------
function applySettings() {
  const s = state.lib.settings;
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.style.setProperty('--card', s.cardSize + 'px');
  $('#sort').value = s.sort;
  $('#size').value = s.cardSize;
  $('#btn-theme').innerHTML = s.theme === 'dark' ? ICONS.moon : ICONS.sun;
  // o botão mostra o modo para o qual vai alternar
  $('#btn-view').innerHTML = s.view === 'list' ? ICONS.grid : ICONS.list;
  $('#btn-view').title = s.view === 'list' ? 'Ver em grade' : 'Ver em lista';
  $('#grid').classList.toggle('list', s.view === 'list');
  $('#size').classList.toggle('hidden', s.view === 'list');
}

// ---------------------------------------------------------------------------
// Abas
// ---------------------------------------------------------------------------
function setTab(tab, persist = true) {
  if (tab !== 'games' && tab !== 'emus') tab = 'games';
  state.tab = tab;
  state.selected = -1;
  document.querySelectorAll('.tab').forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on);
  });
  const games = tab === 'games';
  $('#search').value = state.query[tab];
  $('#search').placeholder = games ? 'Buscar jogo…  ( / )' : 'Buscar emulador…  ( / )';
  $('#sort').classList.toggle('hidden', !games);
  $('#btn-add').textContent = games ? '+ Jogo' : '+ Emulador';
  $('#drop-text').textContent = games
    ? 'Solte a ROM / executável para adicionar'
    : 'Solte o executável do emulador para adicionar';
  $('#grid').scrollTop = 0;
  if (persist && state.lib.settings.tab !== tab) {
    state.lib.settings.tab = tab;
    save();
  }
  render();
}

document.querySelectorAll('.tab').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));

// ---------------------------------------------------------------------------
// Filtros (aba Jogos)
// ---------------------------------------------------------------------------
const STATUS = [
  ['all', 'Todos'],
  ['played', 'Já jogados'],
  ['never', 'Nunca jogados']
];

function chip(label, n, active, onclick) {
  const b = document.createElement('button');
  b.className = 'chip' + (active ? ' active' : '');
  b.textContent = label;
  if (n != null) {
    const s = document.createElement('span');
    s.className = 'n';
    s.textContent = n;
    b.appendChild(s);
  }
  b.onclick = onclick;
  return b;
}

function renderFilters() {
  const nav = $('#filters');
  nav.innerHTML = '';
  const { games } = state.lib;
  if (state.tab !== 'games' || !games.length) return;

  const counts = new Map();
  for (const g of games) {
    const p = platformOf(g);
    counts.set(p, (counts.get(p) || 0) + 1);
  }
  if (state.filter !== 'all' && !counts.has(state.filter)) state.filter = 'all';

  const apply = (key, value) => () => {
    state[key] = value;
    state.selected = -1;
    render();
  };

  // Plataforma / emulador
  const plat = document.createElement('div');
  plat.className = 'chip-group';
  plat.append(chip('Todas as plataformas', games.length, state.filter === 'all', apply('filter', 'all')));
  [...counts.keys()].sort(byText).forEach((p) =>
    plat.append(chip(p, counts.get(p), state.filter === p, apply('filter', p)))
  );

  // Status de jogo
  const inPlat = games.filter((g) => state.filter === 'all' || platformOf(g) === state.filter);
  const statusN = {
    all: inPlat.length,
    played: inPlat.filter((g) => g.lastPlayed).length,
    never: inPlat.filter((g) => !g.lastPlayed).length
  };
  const st = document.createElement('div');
  st.className = 'chip-group';
  STATUS.forEach(([v, label]) => st.append(chip(label, statusN[v], state.status === v, apply('status', v))));

  const sep = document.createElement('span');
  sep.className = 'chip-sep';
  nav.append(plat, sep, st);
}

// ---------------------------------------------------------------------------
// Listas
// ---------------------------------------------------------------------------
function sortedGames() {
  const q = state.query.games.trim().toLowerCase();
  const list = state.lib.games.filter((g) => {
    if (state.filter !== 'all' && platformOf(g) !== state.filter) return false;
    if (state.status === 'played' && !g.lastPlayed) return false;
    if (state.status === 'never' && g.lastPlayed) return false;
    if (q && !g.title.toLowerCase().includes(q) && !platformOf(g).toLowerCase().includes(q)) return false;
    return true;
  });
  const byTitle = (a, b) => byText(a.title, b.title);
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

function sortedEmus() {
  const q = state.query.emus.trim().toLowerCase();
  return state.lib.emulators
    .filter((e) => !q || e.name.toLowerCase().includes(q) || e.platform.toLowerCase().includes(q))
    .sort((a, b) => byText(a.name, b.name));
}

// Descreve um item da aba ativa de forma uniforme para o card
function viewModel(item) {
  if (state.tab === 'games') {
    return {
      kind: 'game',
      id: item.id,
      title: item.title,
      cover: item.cover,
      sub: platformOf(item),
      extra: timeAgo(item.lastPlayed)
    };
  }
  const n = gamesOfEmu(item.id).length;
  return {
    kind: 'emu',
    id: item.id,
    title: item.name,
    cover: item.cover,
    sub: item.platform,
    extra: plural(n, 'jogo', 'jogos')
  };
}

function updateTabCounts() {
  $('#n-games').textContent = state.lib.games.length || '';
  $('#n-emus').textContent = state.lib.emulators.length || '';
}

function render() {
  updateTabCounts();
  renderFilters();
  const grid = $('#grid');
  grid.innerHTML = '';
  grid.classList.toggle('emus', state.tab === 'emus');
  state.visible = state.tab === 'games' ? sortedGames() : sortedEmus();
  if (state.selected >= state.visible.length) state.selected = -1;

  state.visible.forEach((item, i) => grid.appendChild(renderCard(viewModel(item), i)));
  renderEmpty();
}

function renderCard(vm, i) {
  const card = document.createElement('div');
  card.className = `card ${vm.kind}` + (i === state.selected ? ' selected' : '');
  card.tabIndex = 0;
  card.dataset.id = vm.id;
  card.title = vm.kind === 'emu' ? `${vm.title} — clique para abrir o emulador` : vm.title;

  const cover = document.createElement('div');
  cover.className = 'cover';
  if (vm.cover) {
    const img = document.createElement('img');
    img.src = coverUrl(vm.cover);
    img.loading = 'lazy';
    img.onerror = () => img.replaceWith(placeholder(vm.title));
    cover.appendChild(img);
  } else {
    cover.appendChild(placeholder(vm.title));
  }
  cover.insertAdjacentHTML('beforeend', `<div class="play"><span>${ICONS.play}</span></div>`);

  const more = document.createElement('button');
  more.className = 'more';
  more.title = 'Opções';
  more.innerHTML = ICONS.more;
  more.onclick = (e) => {
    e.stopPropagation();
    const r = more.getBoundingClientRect();
    openCtx(vm.kind, vm.id, r.left, r.bottom + 4);
  };

  const meta = document.createElement('div');
  meta.className = 'meta';
  const t = document.createElement('div');
  t.className = 'title';
  t.textContent = vm.title;
  const p = document.createElement('div');
  p.className = 'platform';
  p.textContent = vm.kind === 'emu' ? `${vm.sub} · ${vm.extra}` : vm.sub;
  meta.append(t, p);

  // coluna extra, só aparece no modo lista
  const extra = document.createElement('div');
  extra.className = 'extra';
  extra.textContent = vm.kind === 'emu' ? '' : vm.extra;

  card.append(cover, meta, extra, more);
  // o botão "..." fica dentro da capa na grade e no fim da linha na lista
  if (state.lib.settings.view !== 'list') cover.appendChild(more);

  card.onclick = () => activate(vm.kind, vm.id);
  card.oncontextmenu = (e) => {
    e.preventDefault();
    openCtx(vm.kind, vm.id, e.clientX, e.clientY);
  };
  card.onfocus = () => select(i, false);
  return card;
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

  if (state.tab === 'emus') {
    if (emulators.length) {
      el.innerHTML = '<div><h2>Nada encontrado</h2><p>Nenhum emulador corresponde à busca.</p></div>';
      return;
    }
    el.innerHTML = `
      <div>
        <h2>Nenhum emulador cadastrado</h2>
        <p>Cadastre cada emulador uma vez (PCSX2, Project64…) e depois é só associar os jogos a ele.
           Você também pode arrastar o executável do emulador para esta janela.</p>
        <button class="btn primary" data-go="add-emu">+ Adicionar emulador</button>
      </div>`;
    el.querySelector('[data-go=add-emu]').onclick = () => openEmu();
    return;
  }

  if (games.length) {
    el.innerHTML = '<div><h2>Nada encontrado</h2><p>Nenhum jogo corresponde à busca ou aos filtros.</p><button class="btn" data-go="clear">Limpar filtros</button></div>';
    el.querySelector('[data-go=clear]').onclick = clearFilters;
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
  el.querySelector('[data-go=emus]').onclick = () => (emulators.length ? setTab('emus') : openEmu());
  el.querySelector('[data-go=add]').onclick = () => openGame();
}

function clearFilters() {
  state.filter = 'all';
  state.status = 'all';
  state.query.games = '';
  $('#search').value = '';
  render();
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

function selectedItem() {
  const item = state.visible[state.selected];
  return item ? { kind: state.tab === 'games' ? 'game' : 'emu', id: item.id } : null;
}

function anyModalOpen() {
  return $('#dlg-game').open || $('#dlg-emu').open || $('#dlg-update').open;
}

function activate(kind, id) {
  if (kind === 'game') launch(id);
  else launchEmu(id);
}

function editItem(kind, id) {
  if (kind === 'game') openGame(id);
  else openEmu(id);
}

function deleteItem(kind, id) {
  if (kind === 'game') deleteGame(id);
  else deleteEmu(id);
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

  // Ctrl+Tab / 1 / 2 alternam entre as abas
  if ((e.key === 'Tab' && e.ctrlKey) || e.key === '1' || e.key === '2') {
    e.preventDefault();
    if (e.key === '1') setTab('games');
    else if (e.key === '2') setTab('emus');
    else setTab(state.tab === 'games' ? 'emus' : 'games');
    return;
  }

  const sel = selectedItem();
  const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  if (map[e.key]) {
    e.preventDefault();
    move(map[e.key]);
  } else if (e.key === 'Enter' && sel) {
    e.preventDefault();
    activate(sel.kind, sel.id);
  } else if ((e.key === 'e' || e.key === 'F2') && sel) {
    editItem(sel.kind, sel.id);
  } else if (e.key === 'Delete' && sel) {
    deleteItem(sel.kind, sel.id);
  }
});

// Controle (Gamepad API): direcional/analógico navega, A abre, LB/RB trocam de aba
(function gamepadLoop() {
  let last = 0;
  const prev = {};
  function tick(t) {
    const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
    if (pad && document.hasFocus() && !anyModalOpen()) {
      const b = (i) => pad.buttons[i]?.pressed;
      const pressed = (i) => {
        const now = b(i);
        const edge = now && !prev[i];
        prev[i] = now;
        return edge;
      };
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
      if (pressed(0)) {
        const sel = selectedItem();
        if (sel) activate(sel.kind, sel.id);
      }
      if (pressed(4)) setTab('games');
      if (pressed(5)) setTab('emus');
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();

// ---------------------------------------------------------------------------
// Abrir jogo / emulador
// ---------------------------------------------------------------------------
let launching = false;
async function runLaunch(id, label, fn) {
  if (launching) return;
  launching = true;
  const card = $(`.card[data-id="${id}"]`);
  card?.classList.add('launching');
  try {
    const res = await fn();
    if (res.ok) toast(`Abrindo ${label}…`);
    else toast(res.error, 'error');
    return res.ok;
  } finally {
    launching = false;
    setTimeout(() => card?.classList.remove('launching'), 1200);
  }
}

async function launch(id) {
  const game = gameById(id);
  if (!game) return;
  const ok = await runLaunch(id, game.title, () => api.launchGame(id));
  if (ok) {
    state.lib = await api.loadLibrary(); // pega lastPlayed atualizado
    render();
  }
}

async function launchEmu(id) {
  const emu = emuById(id);
  if (emu) await runLaunch(id, emu.name, () => api.launchEmulator(id));
}

// ---------------------------------------------------------------------------
// Menu de contexto
// ---------------------------------------------------------------------------
const CTX_ITEMS = {
  game: [
    ['play', '▶ Jogar'],
    ['edit', 'Editar'],
    ['reveal', 'Abrir pasta'],
    ['delete', 'Excluir', 'danger']
  ],
  emu: [
    ['play', '▶ Abrir emulador'],
    ['games', 'Ver jogos'],
    ['add-game', '+ Adicionar jogo'],
    ['edit', 'Editar'],
    ['reveal', 'Abrir pasta'],
    ['delete', 'Excluir', 'danger']
  ]
};

let ctx = null;
function openCtx(kind, id, x, y) {
  ctx = { kind, id };
  const m = $('#ctx');
  m.innerHTML = '';
  for (const [act, label, cls] of CTX_ITEMS[kind]) {
    const b = document.createElement('button');
    b.dataset.act = act;
    b.textContent = label;
    if (cls) b.className = cls;
    m.appendChild(b);
  }
  m.classList.remove('hidden');
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
}
function closeCtx() {
  $('#ctx').classList.add('hidden');
  ctx = null;
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('#ctx')) closeCtx();
});
$('#ctx').addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  const cur = ctx;
  closeCtx();
  if (!act || !cur) return;
  const { kind, id } = cur;
  if (act === 'play') activate(kind, id);
  if (act === 'edit') editItem(kind, id);
  if (act === 'delete') deleteItem(kind, id);
  if (act === 'reveal') {
    const item = kind === 'game' ? gameById(id) : emuById(id);
    if (item) api.reveal(item.path);
  }
  if (act === 'games') {
    state.filter = emuById(id)?.platform || 'all';
    state.status = 'all';
    state.query.games = '';
    setTab('games');
  }
  if (act === 'add-game') openGame(null, { type: 'emulator', emulatorId: id });
});

async function deleteGame(id) {
  const game = gameById(id);
  if (!game || !confirm(`Remover "${game.title}" da biblioteca?\n(O arquivo do jogo não é apagado.)`)) return;
  state.lib.games = state.lib.games.filter((g) => g.id !== id);
  if (game.cover) api.deleteCover(game.cover);
  await save();
  render();
}

async function deleteEmu(id) {
  const e = emuById(id);
  if (!e) return;
  const n = gamesOfEmu(id).length;
  const msg = n
    ? `Excluir ${e.name}? ${n} jogo(s) ficarão sem emulador até você associar outro.`
    : `Excluir ${e.name}?`;
  if (!confirm(msg)) return;
  state.lib.emulators = state.lib.emulators.filter((x) => x.id !== id);
  if (e.cover) api.deleteCover(e.cover);
  await save();
  render();
}

// ---------------------------------------------------------------------------
// Seletor de capa (usado nos dois modais)
// ---------------------------------------------------------------------------
function coverPicker(prefix, emptyText) {
  const box = $(`#${prefix}cover-preview`);
  const cp = { cover: null, original: null, temp: [] };

  const paint = () => {
    box.innerHTML = '';
    if (cp.cover) {
      const img = document.createElement('img');
      img.src = coverUrl(cp.cover);
      box.appendChild(img);
    } else {
      box.textContent = emptyText;
    }
  };

  cp.reset = (cover) => {
    cp.cover = cover || null;
    cp.original = cp.cover;
    cp.temp = [];
    paint();
  };

  // apaga capas importadas que acabaram não sendo usadas
  cp.finish = (saved) => {
    for (const c of cp.temp) if (c !== (saved ? cp.cover : null)) api.deleteCover(c);
    if (saved && cp.original && cp.original !== cp.cover) api.deleteCover(cp.original);
  };

  cp.fromPath = async (p) => {
    const name = await api.importCover(p);
    if (!name) return toast('Não foi possível usar esta imagem.', 'error');
    cp.temp.push(name);
    cp.cover = name;
    paint();
  };

  const choose = async () => {
    const p = await api.pickFile({
      title: 'Escolher capa',
      filters: [{ name: 'Imagens', extensions: IMAGE_EXT }]
    });
    if (p) cp.fromPath(p);
  };
  box.onclick = choose;
  $(`#${prefix}cover-choose`).onclick = choose;
  $(`#${prefix}cover-clear`).onclick = () => {
    cp.cover = null;
    paint();
  };
  return cp;
}

// ---------------------------------------------------------------------------
// Modal: jogo
// ---------------------------------------------------------------------------
const gameDlg = $('#dlg-game');
const gameForm = $('#form-game');
const gameCover = coverPicker('', 'Clique ou arraste uma imagem');
let editingGame = null;

function fillEmuSelect(selectedId) {
  const sel = gameForm.emulatorId;
  sel.innerHTML = '';
  if (!state.lib.emulators.length) {
    sel.innerHTML = '<option value="">— nenhum emulador cadastrado —</option>';
    return;
  }
  for (const e of [...state.lib.emulators].sort((a, b) => byText(a.name, b.name))) {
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

function openGame(id = null, prefill = {}) {
  const game = id ? gameById(id) : null;
  editingGame = id;
  gameCover.reset(game?.cover);

  $('#game-dlg-title').textContent = game ? 'Editar jogo' : 'Adicionar jogo';
  $('#game-delete').classList.toggle('hidden', !game);

  const data = { ...(game || {}), ...prefill };
  gameForm.title.value = data.title || '';
  gameForm.path.value = data.path || '';
  gameForm.args.value = data.args || '';
  gameForm.querySelector('details').open = !!data.args;
  fillEmuSelect(data.emulatorId);
  setGameType(data.type || (state.lib.emulators.length ? 'emulator' : 'native'));
  gameDlg.showModal();
  gameForm.title.focus();
}

function closeGame(saved) {
  gameCover.finish(saved);
  gameDlg.close();
}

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
  const id = editingGame;
  closeGame(false);
  await deleteGame(id);
};

gameForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const type = gameForm.type.value;
  if (type === 'emulator' && !gameForm.emulatorId.value) {
    toast('Cadastre um emulador primeiro (aba "Emuladores").', 'error');
    return;
  }
  const data = {
    title: gameForm.title.value.trim(),
    type,
    emulatorId: type === 'emulator' ? gameForm.emulatorId.value : null,
    path: gameForm.path.value.trim(),
    args: gameForm.args.value.trim(),
    cover: gameCover.cover
  };
  if (editingGame) {
    Object.assign(gameById(editingGame), data);
  } else {
    state.lib.games.push({ id: uid(), addedAt: Date.now(), ...data });
  }
  await save();
  closeGame(true);
  render();
});

// ---------------------------------------------------------------------------
// Modal: emulador
// ---------------------------------------------------------------------------
const emuDlg = $('#dlg-emu');
const emuForm = $('#form-emu');
const emuCover = coverPicker('emu-', 'Clique ou arraste um ícone / imagem');
let editingEmu = null;

function fillPlatforms() {
  const dl = $('#platforms');
  dl.innerHTML = '';
  new Set([...EMU_PRESETS.map((p) => p.platform), ...state.lib.emulators.map((e) => e.platform)]).forEach((p) => {
    const o = document.createElement('option');
    o.value = p;
    dl.appendChild(o);
  });
}

function openEmu(id = null, prefill = {}) {
  const emu = id ? emuById(id) : null;
  editingEmu = id;
  emuForm.reset();
  emuCover.reset(emu?.cover);

  const data = { ...(emu || {}), ...prefill };
  emuForm.name.value = data.name || '';
  emuForm.platform.value = data.platform || '';
  emuForm.path.value = data.path || '';
  emuForm.args.value = data.args || '';
  emuForm.extensions.value = data.extensions || '';

  $('#emu-dlg-title').textContent = emu ? `Editar ${emu.name}` : 'Adicionar emulador';
  $('#emu-delete').classList.toggle('hidden', !emu);
  $('#presets-row').classList.toggle('hidden', !!emu);
  $('#data-dir').textContent = `Dados salvos em: ${state.info.dataDir}`;
  fillPlatforms();
  emuDlg.showModal();
  emuForm.name.focus();
}

function closeEmu(saved) {
  emuCover.finish(saved);
  emuDlg.close();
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

$('#emu-cancel').onclick = () => closeEmu(false);
emuDlg.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeEmu(false);
});
$('#emu-delete').onclick = async () => {
  const id = editingEmu;
  closeEmu(false);
  await deleteEmu(id);
};

emuForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = {
    name: emuForm.name.value.trim(),
    platform: emuForm.platform.value.trim(),
    path: emuForm.path.value.trim(),
    args: emuForm.args.value.trim() || '"{rom}"',
    extensions: parseExts(emuForm.extensions.value).join(', '),
    cover: emuCover.cover
  };
  if (editingEmu) {
    Object.assign(emuById(editingEmu), data);
    toast(`${data.name} atualizado.`);
  } else {
    state.lib.emulators.push({ id: uid(), addedAt: Date.now(), ...data });
    toast(`${data.name} adicionado.`);
  }
  await save();
  closeEmu(true);
  render();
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
  const p = paths[0];
  const isImage = IMAGE_EXT.includes(extOf(p));

  // Com um modal aberto: imagem vira capa, outro arquivo vira o caminho
  if (gameDlg.open) {
    if (isImage) gameCover.fromPath(p);
    else {
      gameForm.path.value = p;
      if (!gameForm.title.value.trim()) gameForm.title.value = titleFromFile(p);
    }
    return;
  }
  if (emuDlg.open) {
    if (isImage) emuCover.fromPath(p);
    else {
      emuForm.path.value = p;
      if (!emuForm.name.value.trim()) emuForm.name.value = titleFromFile(p);
    }
    return;
  }

  // Aba Emuladores: o arquivo solto é o executável do emulador
  if (state.tab === 'emus') {
    openEmu(null, { name: titleFromFile(p), path: p });
    return;
  }

  if (paths.length === 1) {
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
  state.query[state.tab] = e.target.value;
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
$('#btn-view').onclick = async () => {
  state.lib.settings.view = state.lib.settings.view === 'list' ? 'grid' : 'list';
  applySettings();
  render();
  await save();
};
$('#btn-update').onclick = checkUpdate;

// ---------------------------------------------------------------------------
// Atualizações
// ---------------------------------------------------------------------------
function formatSize(bytes) {
  if (!bytes) return '';
  return (bytes / 1024 / 1024).toFixed(0) + ' MB';
}

async function checkUpdate() {
  const btn = $('#btn-update');
  if (btn.disabled) return;
  btn.disabled = true;
  btn.classList.add('loading');
  try {
    const res = await api.checkUpdate();
    if (!res.ok) return toast(`Não foi possível verificar atualizações.\n${res.error}`, 'error');
    if (!res.hasUpdate) return toast(`Você já está na versão mais recente (v${res.current}).`);
    showUpdate(res);
  } finally {
    btn.disabled = false;
    btn.classList.remove('loading');
  }
}

function showUpdate(info) {
  $('#upd-current').textContent = 'v' + info.current;
  $('#upd-latest').textContent = 'v' + info.latest;

  // Notas da release (sem a tabela de downloads padrão)
  const notes = info.notes.split(/^## Downloads/m)[0].trim();
  $('#upd-notes').textContent = notes;
  $('#upd-notes').classList.toggle('hidden', !notes);

  const box = $('#upd-assets');
  box.innerHTML = '';
  info.assets.forEach((a, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn' + (i === 0 ? ' primary' : '');
    b.textContent = `Baixar ${a.label}`;
    const size = formatSize(a.size);
    if (size) b.title = `${a.name} · ${size}`;
    b.onclick = () => api.openUpdate(a.url);
    box.appendChild(b);
  });
  if (!info.assets.length) {
    const p = document.createElement('p');
    p.className = 'muted small';
    p.textContent = 'Nenhum arquivo para o seu sistema nesta versão — veja a página da release.';
    box.appendChild(p);
  }

  $('#upd-page').onclick = () => api.openUpdate(info.page);
  $('#dlg-update').showModal();
}

$('#btn-add').onclick = () => (state.tab === 'games' ? openGame() : openEmu());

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
  setTab(state.lib.settings.tab, false);
})();
