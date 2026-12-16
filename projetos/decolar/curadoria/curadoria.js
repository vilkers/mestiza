const byId = id => document.getElementById(id);
const gallery = byId('gallery');
const project = byId('project');
const format = byId('format');
const search = byId('search');
const only = byId('only');
const more = byId('more');
const exportButton = byId('export');
const dialog = byId('preview');
const player = byId('player');
const status = byId('status');
const key = 'mestiza.decolar.curadoria.v1';
const pageSize = 48;
const groupOrder = ['Hotel musical', 'Passaporte Pet', 'Check-in Local', 'Pacote Infiel', 'Passeata pet', 'Carmed × Decolar', 'Dona Maria', 'iFood Benefícios × Decolar', 'Outros estudos Decolar'];

let catalog = [];
let matches = [];
let limit = pageSize;
let selected = new Set();
try {
  const stored = JSON.parse(localStorage.getItem(key) || '[]');
  if (Array.isArray(stored)) selected = new Set(stored);
} catch {}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function updateCount() {
  byId('picked').textContent = selected.size === 1 ? '1 escolhida' : selected.size + ' escolhidas';
  exportButton.disabled = selected.size === 0;
}

function openPreview(item) {
  byId('preview-title').textContent = item.title;
  byId('original').href = item.link;
  player.replaceChildren();
  const unavailable = () => {
    const message = element('p', 'Prévia indisponível. Abra o original no Magnific para ver a peça.');
    if (item.thumb?.startsWith('data:image/jpeg;base64,')) {
      const thumbnail = element('img');
      thumbnail.src = item.thumb;
      thumbnail.alt = item.title;
      player.replaceChildren(thumbnail, message);
    } else player.replaceChildren(message);
  };
  if (!item.media) unavailable();
  else {
    const tag = { 'Imagem': 'img', 'Vídeo': 'video', 'Áudio': 'audio' }[item.type];
    const media = element(tag);
    if (tag === 'img') media.alt = item.title;
    else {
      media.controls = true;
      media.playsInline = true;
      media.preload = 'metadata';
      media.setAttribute('aria-label', item.title);
      if (tag === 'video' && item.thumb) media.poster = item.thumb;
    }
    media.addEventListener('error', unavailable, { once: true });
    media.src = item.media;
    player.append(media);
  }
  dialog.showModal();
}

dialog.addEventListener('close', () => player.replaceChildren());

function cardFor(item) {
  const card = element('article', '', 'card');
  card.classList.toggle('is-selected', selected.has(item.id));
  const preview = element('button', '', 'preview');
  preview.type = 'button';
  preview.setAttribute('aria-label', 'Ver prévia de ' + item.title);
  let previewAvailable = true;
  const badge = element('span', item.thumb ? item.type : 'Ouvir áudio');
  if (item.thumb) {
    const img = element('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    img.addEventListener('error', () => {
      img.hidden = true;
      badge.textContent = 'Ver no Magnific';
      previewAvailable = false;
    }, { once: true });
    img.src = item.thumb;
    preview.append(img);
  }
  preview.append(badge);
  preview.addEventListener('click', () => {
    if (previewAvailable) openPreview(item);
    else window.open(item.link, '_blank', 'noopener,noreferrer');
  });

  const meta = element('div', '', 'meta');
  const [year, month, day] = item.date.split('-');
  meta.append(element('p', item.group + ' · ' + [day, month, year].join('/'), 'group'), element('h2', item.title));

  const footer = element('footer');
  const checkbox = element('input');
  checkbox.type = 'checkbox';
  checkbox.checked = selected.has(item.id);
  checkbox.setAttribute('aria-label', 'Escolher ' + item.title);
  const label = element('label');
  const labelText = element('span', checkbox.checked ? 'Escolhida' : 'Escolher');
  label.append(checkbox, labelText);
  checkbox.addEventListener('change', () => {
    if (checkbox.checked) selected.add(item.id);
    else selected.delete(item.id);
    card.classList.toggle('is-selected', checkbox.checked);
    labelText.textContent = checkbox.checked ? 'Escolhida' : 'Escolher';
    try {
      localStorage.setItem(key, JSON.stringify([...selected]));
    } catch {
      status.textContent = 'Seu navegador bloqueou o armazenamento. Baixe a seleção antes de fechar a página.';
    }
    updateCount();
    if (only.checked && !checkbox.checked) {
      filter();
      gallery.querySelector('input')?.focus();
    }
  });
  const link = element('a', 'Magnific');
  link.href = item.link;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', 'Abrir ' + item.title + ' no Magnific');
  footer.append(label, link);
  card.append(preview, meta, footer);
  return card;
}

function renderNext() {
  const visible = Math.min(limit, matches.length);
  const start = gallery.children.length;
  const fragment = document.createDocumentFragment();
  matches.slice(start, visible).forEach(item => fragment.append(cardFor(item)));
  gallery.append(fragment);
  more.hidden = visible >= matches.length;
  const label = matches.length === 1 ? 'peça' : 'peças';
  byId('results').textContent = matches.length
    ? visible + ' de ' + matches.length + ' ' + label
    : 'Nenhuma peça encontrada.';
  return start;
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function filter() {
  const query = normalize(search.value.trim());
  matches = catalog.filter(item =>
    (!project.value || item.group === project.value) &&
    (!format.value || item.type === format.value) &&
    (!only.checked || selected.has(item.id)) &&
    (!query || item.searchText.includes(query))
  );
  limit = pageSize;
  gallery.replaceChildren();
  renderNext();
}
[project, format, only].forEach(control => control.addEventListener('change', filter));
search.addEventListener('input', filter);
more.addEventListener('click', () => {
  limit += pageSize;
  const firstNewCard = renderNext();
  gallery.children[firstNewCard]?.querySelector('button')?.focus({ preventScroll: true });
});
exportButton.addEventListener('click', () => {
  const items = catalog.filter(item => selected.has(item.id));
  const rows = items.map(item => '- ' + item.group + ' · ' + item.type + ' · ' + item.title + '\n  ' + item.link);
  const file = new Blob(['Seleção Decolar · Mestiza\n\n' + rows.join('\n\n') + '\n'], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const download = element('a');
  download.href = url;
  download.download = 'Selecao-Decolar-Mestiza.txt';
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

async function loadCatalog(keyHex) {
  const rawKey = Uint8Array.from(keyHex.match(/../g), value => parseInt(value, 16));
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  const response = await fetch('catalogo-protegido.json');
  if (!response.ok) throw new Error('Catálogo indisponível.');
  const { iv, parts } = await response.json();
  const blocks = await Promise.all(parts.map(async name => {
    const part = await fetch(name);
    if (!part.ok) throw new Error('Catálogo incompleto.');
    return part.text();
  }));
  const data = blocks.join('');
  const fromBase64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const compressed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, key, fromBase64(data));
  const contents = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(contents).json();
}

const accessParameter = new URLSearchParams(location.hash.slice(1)).get('acesso');
const keyFormat = /^[0-9a-f]{64}$/;
const accessStorage = 'mestiza.decolar.acesso.v1';
let catalogKey = accessParameter;
try {
  if (!catalogKey) catalogKey = sessionStorage.getItem(accessStorage);
} catch {}
if (keyFormat.test(catalogKey || '')) {
  loadCatalog(catalogKey)
    .then(items => {
      try { sessionStorage.setItem(accessStorage, catalogKey); } catch {}
      if (accessParameter) history.replaceState(null, '', location.pathname + location.search);
      byId('filters').hidden = false;
      catalog = items.map(item => ({ ...item, searchText: normalize([item.title, item.group, item.type, item.date].join(' ')) }));
      const known = new Set(catalog.map(item => item.id));
      selected = new Set([...selected].filter(id => known.has(id)));
      for (const group of groupOrder) {
        if (!catalog.some(item => item.group === group)) continue;
        const option = element('option', group);
        option.value = group;
        project.append(option);
      }
      updateCount();
      filter();
    })
    .catch(() => {
      byId('results').textContent = 'Não deu para abrir a galeria. Confira o link privado e tente novamente.';
    });
} else {
  byId('results').textContent = 'Abra o link privado de curadoria para ver o catálogo.';
}
