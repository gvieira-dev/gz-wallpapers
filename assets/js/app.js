/* ==========================================================================
   GZ Wallpapers — app.js
   Catalog loading, filtering, search, modal preview, downloads, themes and snow.
   ========================================================================== */

(() => {
  'use strict';

  const CONFIG = {
    repoUrl: 'https://github.com/gvieira-dev/gz-wallpapers',
    repoBranch: 'main',
    catalogUrl: 'wallpapers.json',
  };

  const CATEGORY_LABELS = Object.freeze({
    anime: 'Anime',
    minimalist: 'Minimalist',
    nature: 'Nature',
  });

  const VALID_FILTERS = ['all', ...Object.keys(CATEGORY_LABELS)];
  const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
  const THEME_STORAGE_KEY = 'gz-wallpapers-theme';
  const DEFAULT_THEME = 'original';
  const THEMES = Object.freeze({
    original: { color: '#171522' },
    'rose-pine': { color: '#191724' },
    nord: { color: '#2e3440' },
    dracula: { color: '#21222c' },
    midnight: { color: '#070b18' },
    amoled: { color: '#000000' },
  });
  const SKELETON_COUNT = 8;

  const ICONS = {
    download:
      '<svg class="icon-download" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>',
    check:
      '<svg class="icon-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    monitor:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>',
    file:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>',
    zoom:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M11 8v6"/><path d="M8 11h6"/></svg>',
  };

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));

  const els = {
    snowCanvas: $('#snow-canvas'),
    themePicker: $('#theme-picker'),
    themeToggle: $('#theme-toggle'),
    themeMenu: $('#theme-menu'),
    themeOptions: $$('[data-theme-option]'),
    themeColorMeta: $('meta[name="theme-color"]'),
    repoLinks: $$('[data-repo-link]'),
    readmeLinks: $$('[data-readme-link]'),
    searchForm: $('#search-form'),
    searchBox: $('.search-box'),
    searchInput: $('#search-input'),
    searchClear: $('#search-clear'),
    filterButtons: $$('.filter-btn'),
    filterCounts: $$('[data-count]'),
    resultCount: $('#result-count'),
    collectionSummary: $('#collection-summary'),
    grid: $('#gallery-grid'),
    statePanel: $('#empty-state'),
    stateTitle: $('#empty-title'),
    stateText: $('#empty-text'),
    stateAction: $('#reset-filters'),
    modal: $('#wallpaper-modal'),
    modalClose: $('#modal-close'),
    modalCloseSecondary: $('#modal-close-secondary'),
    modalImage: $('#modal-image'),
    modalMediaStatus: $('#modal-media-status'),
    modalCategory: $('#modal-category'),
    modalTitle: $('#modal-title'),
    modalResolution: $('#modal-resolution'),
    modalFormat: $('#modal-format'),
    modalCategoryMeta: $('#modal-category-meta'),
    modalDownload: $('#modal-download'),
    currentYear: $('#current-year'),
  };

  const state = {
    loaded: false,
    wallpapers: [],
    cards: new Map(),
    filter: 'all',
    query: '',
  };

  let catalogRequest = 0;

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => {
      switch (char) {
        case '&':
          return '&amp;';
        case '<':
          return '&lt;';
        case '>':
          return '&gt;';
        case '"':
          return '&quot;';
        default:
          return '&#39;';
      }
    });
  }

  function normalizeText(value) {
    return String(value ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[-_/]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function formatName(name) {
    return String(name)
      .split(/[-_\s]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  function getFilename(filePath) {
    const parts = String(filePath).split('/');
    return parts[parts.length - 1] || 'wallpaper';
  }

  function pluralize(count, singular, plural = `${singular}s`) {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  function isTypingTarget(target) {
    if (!(target instanceof Element)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function applySiteLinks() {
    els.repoLinks.forEach((link) => {
      link.href = CONFIG.repoUrl;
    });
    els.readmeLinks.forEach((link) => {
      const anchor = link.dataset.readmeLink;
      link.href = `${CONFIG.repoUrl}/blob/${CONFIG.repoBranch}/README.md#${anchor}`;
    });
  }

  /* ------------------------------------------------------------------------
     Catalog
     ------------------------------------------------------------------------ */

  function sanitizeCatalog(rawList) {
    const seen = new Set();
    const clean = [];

    for (const raw of rawList) {
      if (!raw || typeof raw !== 'object') continue;

      const path = String(raw.path || '').replace(/^\.?\//, '');
      const category = String(raw.category || '').toLowerCase();

      if (!path || !CATEGORY_LABELS[category] || !path.startsWith('wallpapers/') || path.includes('..')) {
        continue;
      }

      const dedupeKey = path.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const width = Number(raw.width) || 0;
      const height = Number(raw.height) || 0;
      const name = String(raw.name || getFilename(path).replace(/\.[^.]+$/, ''));
      const format = String(raw.format || path.split('.').pop() || '').toUpperCase();
      const resolution = width > 0 && height > 0 ? `${width} × ${height}` : String(raw.resolution || 'Unknown');
      const label = CATEGORY_LABELS[category];

      clean.push({
        id: `wallpaper-${clean.length + 1}`,
        name,
        path,
        category,
        format,
        width,
        height,
        resolution,
        searchText: normalizeText(`${name} ${label} ${format} ${resolution}`),
      });
    }

    return clean;
  }

  async function loadCatalog() {
    const requestId = ++catalogRequest;
    showLoadingState();

    try {
      const response = await fetch(CONFIG.catalogUrl, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`Catalog request failed with HTTP ${response.status}`);

      const data = await response.json();
      const rawList = Array.isArray(data) ? data : data && Array.isArray(data.wallpapers) ? data.wallpapers : null;
      if (!rawList) throw new Error('Unexpected catalog format');

      if (requestId !== catalogRequest) return;

      state.wallpapers = sanitizeCatalog(rawList);
      state.loaded = true;

      buildGallery();
      updateCounts();
      applyFilters();
    } catch (error) {
      if (requestId !== catalogRequest) return;
      console.warn('[GZ Wallpapers] Could not load the catalog:', error);
      showErrorState();
    }
  }

  function skeletonMarkup() {
    return (
      '<div class="skeleton-card" aria-hidden="true">' +
      '<div class="skeleton skeleton-media"></div>' +
      '<div class="skeleton-body">' +
      '<div class="skeleton skeleton-line"></div>' +
      '<div class="skeleton skeleton-line wide"></div>' +
      '<div class="skeleton skeleton-button"></div>' +
      '</div></div>'
    );
  }

  function showLoadingState() {
    state.loaded = false;
    state.wallpapers = [];
    state.cards.clear();

    hideStatePanel();
    els.grid.innerHTML = skeletonMarkup().repeat(SKELETON_COUNT);
    els.grid.setAttribute('aria-busy', 'true');
    els.resultCount.textContent = 'Loading wallpapers…';
    els.collectionSummary.textContent =
      'A growing collection of hand-picked wallpapers in three moods — anime, minimalist and nature.';
    els.filterCounts.forEach((el) => {
      el.textContent = '–';
    });
  }

  function showErrorState() {
    state.loaded = false;
    state.wallpapers = [];
    state.cards.clear();

    els.grid.innerHTML = '';
    els.grid.setAttribute('aria-busy', 'false');
    els.resultCount.textContent = 'Catalog unavailable';
    els.collectionSummary.textContent = 'The collection is temporarily unavailable. Please try again.';
    els.filterCounts.forEach((el) => {
      el.textContent = '–';
    });

    setStatePanel(
      'error',
      "Couldn't load the gallery",
      'The wallpaper catalog could not be loaded. Check your connection and try again.',
      'Try again'
    );
  }

  /* ------------------------------------------------------------------------
     Gallery rendering
     ------------------------------------------------------------------------ */

  function buildGallery() {
    els.grid.innerHTML = '';
    state.cards.clear();

    if (state.wallpapers.length === 0) {
      els.grid.setAttribute('aria-busy', 'false');
      return;
    }

    const fragment = document.createDocumentFragment();

    state.wallpapers.forEach((wallpaper, index) => {
      const card = createCard(wallpaper, index);
      state.cards.set(wallpaper.id, card);
      fragment.appendChild(card);
    });

    els.grid.appendChild(fragment);
    els.grid.setAttribute('aria-busy', 'false');
  }

  function createCard(wallpaper, index) {
    const label = CATEGORY_LABELS[wallpaper.category];
    const displayName = formatName(wallpaper.name);
    const safePath = escapeHtml(wallpaper.path);
    const filename = escapeHtml(getFilename(wallpaper.path));
    const dimensionAttrs =
      wallpaper.width > 0 && wallpaper.height > 0
        ? ` width="${wallpaper.width}" height="${wallpaper.height}"`
        : '';

    const card = document.createElement('article');
    card.className = 'card';
    card.dataset.wallpaperId = wallpaper.id;
    card.style.setProperty('--delay', `${Math.min(index, 11) * 35}ms`);

    card.innerHTML = `
      <button class="card-preview" type="button" data-preview="${escapeHtml(wallpaper.id)}" aria-label="Preview ${escapeHtml(displayName)}">
        <img class="card-image" src="${safePath}" alt="${escapeHtml(`${displayName} — ${label} wallpaper`)}"${dimensionAttrs} loading="lazy" decoding="async" draggable="false">
        <span class="card-preview-overlay" aria-hidden="true">
          <span class="preview-pill">${ICONS.zoom} Preview</span>
        </span>
      </button>
      <div class="card-body">
        <div class="card-top">
          <h3 class="card-title">${escapeHtml(displayName)}</h3>
          <span class="category-badge">${escapeHtml(label)}</span>
        </div>
        <div class="card-meta">
          <span class="meta-item">${ICONS.monitor}${escapeHtml(wallpaper.resolution)}</span>
          <span class="meta-item">${ICONS.file}${escapeHtml(wallpaper.format)}</span>
        </div>
        <a class="card-download" href="${safePath}" download="${filename}" data-download aria-label="Download ${escapeHtml(displayName)} — ${escapeHtml(wallpaper.format)}, ${escapeHtml(wallpaper.resolution)}">
          ${ICONS.download}${ICONS.check}
          <span class="download-label" data-default-label="Download">Download</span>
        </a>
      </div>
    `;

    return card;
  }

  function updateCounts() {
    const counts = { all: state.wallpapers.length };
    Object.keys(CATEGORY_LABELS).forEach((key) => {
      counts[key] = 0;
    });

    state.wallpapers.forEach((wallpaper) => {
      counts[wallpaper.category] += 1;
    });

    els.filterCounts.forEach((el) => {
      const key = el.dataset.count;
      el.textContent = String(counts[key] ?? 0);
    });

    const total = state.wallpapers.length;
    const presentCategories = Object.keys(CATEGORY_LABELS).filter((key) => counts[key] > 0).length;

    els.collectionSummary.textContent =
      total > 0
        ? `${pluralize(total, 'wallpaper')} across ${pluralize(presentCategories, 'curated collection')} — free to download in original resolution.`
        : 'A growing collection of hand-picked wallpapers in three moods — anime, minimalist and nature.';
  }

  function setStatePanel(mode, title, text, actionLabel) {
    els.statePanel.dataset.mode = mode;
    els.stateTitle.textContent = title;
    els.stateText.textContent = text;

    if (actionLabel) {
      els.stateAction.textContent = actionLabel;
      els.stateAction.hidden = false;
    } else {
      els.stateAction.hidden = true;
    }

    els.statePanel.hidden = false;
  }

  function hideStatePanel() {
    els.statePanel.hidden = true;
  }

  function applyFilters() {
    if (!state.loaded) return;

    const queryTokens = normalizeText(state.query).split(' ').filter(Boolean);
    let visible = 0;

    state.wallpapers.forEach((wallpaper) => {
      const card = state.cards.get(wallpaper.id);
      if (!card) return;

      const matchesCategory = state.filter === 'all' || wallpaper.category === state.filter;
      const matchesQuery =
        queryTokens.length === 0 || queryTokens.every((token) => wallpaper.searchText.includes(token));
      const show = matchesCategory && matchesQuery;

      card.hidden = !show;
      if (show) visible += 1;
    });

    const total = state.wallpapers.length;
    const trimmedQuery = els.searchInput.value.trim();
    const isFiltered = state.filter !== 'all' || trimmedQuery !== '';

    if (isFiltered) {
      els.resultCount.textContent = `Showing ${visible} of ${pluralize(total, 'wallpaper')}`;
    } else {
      els.resultCount.textContent = pluralize(total, 'wallpaper');
    }

    if (total === 0) {
      setStatePanel(
        'empty',
        'The collection is empty',
        'New wallpapers will show up here as soon as they are added to the repository.',
        ''
      );
      return;
    }

    if (visible === 0) {
      if (trimmedQuery) {
        const categoryHint = state.filter !== 'all' ? ` in ${CATEGORY_LABELS[state.filter]}` : '';
        setStatePanel(
          'empty',
          'No wallpapers found',
          `Nothing matches “${trimmedQuery}”${categoryHint}. Try a different search or clear the filters.`,
          'Clear search & filters'
        );
      } else {
        setStatePanel(
          'empty',
          `No ${CATEGORY_LABELS[state.filter]} wallpapers yet`,
          'This collection is waiting for its first wallpapers. Explore another category in the meantime.',
          'View all wallpapers'
        );
      }
      return;
    }

    hideStatePanel();
  }

  function setFilter(filter) {
    if (!VALID_FILTERS.includes(filter)) return;

    state.filter = filter;

    els.filterButtons.forEach((button) => {
      const active = button.dataset.filter === filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    applyFilters();
  }

  function handleSearchInput() {
    state.query = els.searchInput.value;
    const hasValue = state.query.length > 0;

    els.searchClear.hidden = !hasValue;
    els.searchBox.classList.toggle('has-value', hasValue);

    applyFilters();
  }

  function clearSearch({ focus = true } = {}) {
    els.searchInput.value = '';
    state.query = '';
    els.searchClear.hidden = true;
    els.searchBox.classList.remove('has-value');
    applyFilters();

    if (focus) els.searchInput.focus({ preventScroll: true });
  }

  function resetFiltersAndSearch() {
    els.searchInput.value = '';
    state.query = '';
    els.searchClear.hidden = true;
    els.searchBox.classList.remove('has-value');
    setFilter('all');
  }

  /* ------------------------------------------------------------------------
     Download feedback
     ------------------------------------------------------------------------ */

  const downloadFeedback = new WeakMap();

  function resetDownloadFeedback(link) {
    const entry = downloadFeedback.get(link);
    if (entry) {
      entry.timers.forEach((timer) => window.clearTimeout(timer));
      downloadFeedback.delete(link);
    }

    const label = $('.download-label', link);
    if (label) {
      label.textContent = label.dataset.defaultLabel || label.textContent;
    }

    link.classList.remove('is-downloading', 'is-downloaded');
    link.removeAttribute('aria-busy');
  }

  function handleDownloadClick(link) {
    const label = $('.download-label', link);
    if (!label) return;

    const previous = downloadFeedback.get(link);
    if (previous) {
      previous.timers.forEach((timer) => window.clearTimeout(timer));
    }

    const defaultLabel = label.dataset.defaultLabel || label.textContent;

    link.classList.remove('is-downloaded');
    link.classList.add('is-downloading');
    link.setAttribute('aria-busy', 'true');
    label.textContent = 'Starting…';

    const timers = [
      window.setTimeout(() => {
        link.classList.remove('is-downloading');
        link.classList.add('is-downloaded');
        link.setAttribute('aria-busy', 'false');
        label.textContent = 'Download started';
      }, 1200),
      window.setTimeout(() => {
        link.classList.remove('is-downloaded');
        link.removeAttribute('aria-busy');
        label.textContent = defaultLabel;
        downloadFeedback.delete(link);
      }, 3200),
    ];

    downloadFeedback.set(link, { timers });
  }

  /* ------------------------------------------------------------------------
     Modal preview
     ------------------------------------------------------------------------ */

  const modalState = {
    wallpaper: null,
    lastTrigger: null,
    closeTimer: null,
  };

  function openModalById(id, trigger) {
    const wallpaper = state.wallpapers.find((item) => item.id === id);
    if (wallpaper) openModal(wallpaper, trigger);
  }

  function handleModalImageLoad() {
    els.modalImage.classList.add('is-loaded');
    els.modalMediaStatus.hidden = true;
  }

  function handleModalImageError() {
    if (!els.modalImage.getAttribute('src')) return;
    els.modalImage.classList.remove('is-loaded');
    els.modalMediaStatus.hidden = false;
    els.modalMediaStatus.textContent = 'Preview unavailable right now. You can still download the original wallpaper.';
  }

  function openModal(wallpaper, trigger) {
    window.clearTimeout(modalState.closeTimer);
    modalState.wallpaper = wallpaper;
    modalState.lastTrigger =
      trigger instanceof HTMLElement
        ? trigger
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;

    const label = CATEGORY_LABELS[wallpaper.category];
    const displayName = formatName(wallpaper.name);

    els.modal.classList.remove('is-closing');

    els.modalTitle.textContent = displayName;
    els.modalCategory.textContent = label;
    els.modalResolution.textContent = wallpaper.resolution;
    els.modalFormat.textContent = wallpaper.format;
    els.modalCategoryMeta.textContent = label;

    resetDownloadFeedback(els.modalDownload);
    els.modalDownload.href = wallpaper.path;
    els.modalDownload.setAttribute('download', getFilename(wallpaper.path));

    els.modalImage.classList.remove('is-loaded');
    els.modalImage.alt = `${displayName} — ${label} wallpaper`;
    els.modalMediaStatus.hidden = false;
    els.modalMediaStatus.textContent = 'Loading preview…';
    els.modalImage.src = wallpaper.path;

    if (els.modalImage.complete) {
      if (els.modalImage.naturalWidth > 0) handleModalImageLoad();
      else handleModalImageError();
    }

    document.body.classList.add('modal-open');

    if (typeof els.modal.showModal === 'function') {
      if (!els.modal.open) els.modal.showModal();
    } else {
      els.modal.setAttribute('open', '');
    }

    els.modalClose.focus({ preventScroll: true });
  }

  function closeModal() {
    if (!els.modal.open || els.modal.classList.contains('is-closing')) return;

    els.modal.classList.add('is-closing');
    document.body.classList.remove('modal-open');

    const prefersReducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    const delay = prefersReducedMotion ? 0 : 200;

    modalState.closeTimer = window.setTimeout(() => {
      els.modal.classList.remove('is-closing');

      if (typeof els.modal.close === 'function') {
        if (els.modal.open) els.modal.close();
      } else {
        els.modal.removeAttribute('open');
      }

      modalState.wallpaper = null;

      if (modalState.lastTrigger && document.contains(modalState.lastTrigger)) {
        modalState.lastTrigger.focus({ preventScroll: true });
      }
      modalState.lastTrigger = null;
    }, delay);
  }

  /* ------------------------------------------------------------------------
     Snow effect (Canvas 2D)
     ------------------------------------------------------------------------ */

  function initSnow() {
    const canvas = els.snowCanvas;
    const ctx = canvas && canvas.getContext ? canvas.getContext('2d', { alpha: true }) : null;

    if (!ctx) return;

    const motionQuery = window.matchMedia(REDUCED_MOTION_QUERY);

    let enabled = !motionQuery.matches;
    let width = Math.max(1, window.innerWidth);
    let height = Math.max(1, window.innerHeight);
    let particles = [];
    let rafId = null;
    let running = false;
    let lastTimestamp = 0;
    let elapsed = 0;
    let resizeTimer = null;

    const sprites = [createSnowSprite(32, true), createSnowSprite(32, false)];

    function createSnowSprite(size, crisp) {
      const sprite = document.createElement('canvas');
      sprite.width = size;
      sprite.height = size;

      const spriteCtx = sprite.getContext('2d');
      const half = size / 2;
      const gradient = spriteCtx.createRadialGradient(half, half, 0, half, half, half);

      if (crisp) {
        gradient.addColorStop(0, 'rgba(245, 242, 255, 0.95)');
        gradient.addColorStop(0.35, 'rgba(224, 216, 255, 0.68)');
        gradient.addColorStop(0.7, 'rgba(190, 178, 245, 0.16)');
        gradient.addColorStop(1, 'rgba(190, 178, 245, 0)');
      } else {
        gradient.addColorStop(0, 'rgba(245, 242, 255, 0.48)');
        gradient.addColorStop(0.4, 'rgba(206, 194, 255, 0.26)');
        gradient.addColorStop(1, 'rgba(190, 178, 245, 0)');
      }

      spriteCtx.fillStyle = gradient;
      spriteCtx.beginPath();
      spriteCtx.arc(half, half, half, 0, Math.PI * 2);
      spriteCtx.fill();

      return sprite;
    }

    function getParticleTarget() {
      const area = width * height;
      if (width < 640) {
        return Math.max(18, Math.min(42, Math.round(area / 20000)));
      }
      return Math.max(32, Math.min(110, Math.round(area / 22000)));
    }

    function createParticle(randomY) {
      const depth = Math.random();
      const isSoft = Math.random() < 0.2;

      return {
        baseX: Math.random() * width,
        y: randomY ? Math.random() * height : -20 - Math.random() * 40,
        radius: isSoft ? 2.2 + Math.random() * 2.2 : 0.65 + depth * 1.15 + Math.random() * 0.4,
        speed: 9 + depth * 26 + Math.random() * 7,
        driftAmp: 6 + Math.random() * 18 + depth * 6,
        driftSpeed: 0.25 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        alpha: isSoft ? 0.18 + Math.random() * 0.22 : 0.32 + Math.random() * 0.48,
        sprite: isSoft ? 1 : 0,
        windFactor: 0.45 + depth * 0.55,
      };
    }

    function resetParticle(particle, randomY) {
      particle.baseX = Math.random() * width;
      particle.y = randomY ? Math.random() * height : -16 - Math.random() * 30;
    }

    function syncParticles() {
      const target = getParticleTarget();

      if (particles.length > target) {
        particles.length = target;
      }
      while (particles.length < target) {
        particles.push(createParticle(true));
      }

      particles.forEach((particle) => {
        if (particle.baseX > width) particle.baseX = Math.random() * width;
        if (particle.y > height) particle.y = Math.random() * height;
      });
    }

    function resizeCanvas() {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      syncParticles();

      if (!running) {
        ctx.clearRect(0, 0, width, height);
      }
    }

    function drawFrame(timestamp) {
      if (!running) return;

      if (!lastTimestamp) lastTimestamp = timestamp;
      const delta = Math.min(Math.max((timestamp - lastTimestamp) / 1000, 0), 0.05);
      lastTimestamp = timestamp;
      elapsed += delta;

      ctx.clearRect(0, 0, width, height);

      const wind = Math.sin(elapsed * 0.22) * 0.65 + Math.sin(elapsed * 0.07 + 1.7) * 0.35;

      for (let i = 0; i < particles.length; i += 1) {
        const particle = particles[i];

        particle.y += particle.speed * delta;
        particle.baseX += wind * particle.windFactor * 10 * delta;

        if (particle.y - particle.radius * 3 > height) {
          resetParticle(particle, false);
        }
        if (particle.baseX < -40) {
          particle.baseX = width + 30 + Math.random() * 30;
        } else if (particle.baseX > width + 40) {
          particle.baseX = -30 - Math.random() * 30;
        }

        const x = particle.baseX + Math.sin(elapsed * particle.driftSpeed + particle.phase) * particle.driftAmp;
        const size = particle.radius * 4.8;

        ctx.globalAlpha = particle.alpha;
        ctx.drawImage(sprites[particle.sprite], x - size / 2, particle.y - size / 2, size, size);
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(drawFrame);
    }

    function start() {
      if (running || !enabled || document.hidden) return;
      running = true;
      lastTimestamp = 0;
      rafId = window.requestAnimationFrame(drawFrame);
    }

    function stop() {
      running = false;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      ctx.clearRect(0, 0, width, height);
    }

    function setEnabled(value) {
      enabled = Boolean(value);

      if (enabled) {
        start();
      } else {
        stop();
      }
    }

    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resizeCanvas, 150);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stop();
      } else if (enabled) {
        start();
      }
    });

    const handleMotionPreference = (event) => {
      setEnabled(!event.matches);
    };

    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', handleMotionPreference);
    } else if (typeof motionQuery.addListener === 'function') {
      motionQuery.addListener(handleMotionPreference);
    }

    resizeCanvas();
    setEnabled(enabled);
  }

  /* ------------------------------------------------------------------------
     Theme selector
     ------------------------------------------------------------------------ */

  function getStoredTheme() {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved && Object.prototype.hasOwnProperty.call(THEMES, saved)) return saved;
    } catch (_) {
      /* Ignore storage failures. */
    }
    return DEFAULT_THEME;
  }

  function initTheme() {
    const { themePicker, themeToggle, themeMenu, themeOptions, themeColorMeta } = els;
    if (!themePicker || !themeToggle || !themeMenu || themeOptions.length === 0) return;

    function applyTheme(themeId, persist) {
      const theme = Object.prototype.hasOwnProperty.call(THEMES, themeId) ? themeId : DEFAULT_THEME;

      document.documentElement.setAttribute('data-theme', theme);
      if (themeColorMeta) themeColorMeta.setAttribute('content', THEMES[theme].color);

      themeOptions.forEach((option) => {
        const selected = option.dataset.themeOption === theme;
        option.setAttribute('aria-checked', String(selected));
        option.classList.toggle('is-selected', selected);
      });

      if (persist) {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, theme);
        } catch (_) {
          /* Ignore storage failures. */
        }
      }
    }

    function isMenuOpen() {
      return themeToggle.getAttribute('aria-expanded') === 'true';
    }

    function getSelectedOption() {
      return (
        themeOptions.find((option) => option.getAttribute('aria-checked') === 'true') || themeOptions[0]
      );
    }

    function openMenu(moveFocus) {
      themeMenu.hidden = false;
      themeToggle.setAttribute('aria-expanded', 'true');
      if (moveFocus) getSelectedOption().focus();
    }

    function closeMenu(returnFocus) {
      if (!isMenuOpen() && themeMenu.hidden) return;
      themeMenu.hidden = true;
      themeToggle.setAttribute('aria-expanded', 'false');
      if (returnFocus) themeToggle.focus();
    }

    themeToggle.addEventListener('click', () => {
      if (isMenuOpen()) {
        closeMenu(false);
      } else {
        openMenu(false);
      }
    });

    themeToggle.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!isMenuOpen()) {
          openMenu(true);
        } else {
          getSelectedOption().focus();
        }
      } else if (event.key === 'Escape' && isMenuOpen()) {
        event.preventDefault();
        closeMenu(false);
      }
    });

    themeOptions.forEach((option, index) => {
      option.addEventListener('click', () => {
        applyTheme(option.dataset.themeOption || DEFAULT_THEME, true);
        closeMenu(true);
      });

      option.addEventListener('keydown', (event) => {
        let nextIndex = null;

        if (event.key === 'ArrowDown') {
          nextIndex = (index + 1) % themeOptions.length;
        } else if (event.key === 'ArrowUp') {
          nextIndex = (index - 1 + themeOptions.length) % themeOptions.length;
        } else if (event.key === 'Home') {
          nextIndex = 0;
        } else if (event.key === 'End') {
          nextIndex = themeOptions.length - 1;
        } else if (event.key === 'Escape') {
          event.preventDefault();
          closeMenu(true);
          return;
        } else if (event.key === 'Tab') {
          closeMenu(false);
          return;
        }

        if (nextIndex !== null) {
          event.preventDefault();
          themeOptions[nextIndex].focus();
        }
      });
    });

    document.addEventListener('pointerdown', (event) => {
      if (!isMenuOpen()) return;
      if (event.target instanceof Node && !themePicker.contains(event.target)) {
        closeMenu(false);
      }
    });

    themePicker.addEventListener('focusout', () => {
      if (!isMenuOpen()) return;
      window.setTimeout(() => {
        if (isMenuOpen() && !themePicker.contains(document.activeElement)) {
          closeMenu(false);
        }
      }, 0);
    });

    window.addEventListener('storage', (event) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const stored = event.newValue;
      const theme =
        stored && Object.prototype.hasOwnProperty.call(THEMES, stored) ? stored : DEFAULT_THEME;
      applyTheme(theme, false);
    });

    applyTheme(getStoredTheme(), false);
  }

  /* ------------------------------------------------------------------------
     Events & initialization
     ------------------------------------------------------------------------ */

  function bindEvents() {
    els.searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
    });

    els.searchInput.addEventListener('input', handleSearchInput);

    els.searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && els.searchInput.value) {
        event.preventDefault();
        clearSearch();
      }
    });

    els.searchClear.addEventListener('click', () => {
      clearSearch();
    });

    els.filterButtons.forEach((button) => {
      button.addEventListener('click', () => {
        setFilter(button.dataset.filter);
      });
    });

    els.grid.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      const previewButton = target.closest('[data-preview]');
      if (previewButton) {
        openModalById(previewButton.dataset.preview, previewButton);
        return;
      }

      const downloadLink = target.closest('[data-download]');
      if (downloadLink) {
        handleDownloadClick(downloadLink);
      }
    });

    els.stateAction.addEventListener('click', () => {
      if (els.statePanel.dataset.mode === 'error') {
        loadCatalog();
      } else {
        resetFiltersAndSearch();
      }
    });

    els.modalClose.addEventListener('click', closeModal);
    els.modalCloseSecondary.addEventListener('click', closeModal);

    els.modalDownload.addEventListener('click', () => {
      handleDownloadClick(els.modalDownload);
    });

    els.modalImage.addEventListener('load', handleModalImageLoad);
    els.modalImage.addEventListener('error', handleModalImageError);

    els.modal.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeModal();
    });

    els.modal.addEventListener('click', (event) => {
      if (event.target === els.modal) closeModal();
    });

    els.modal.addEventListener('close', () => {
      window.clearTimeout(modalState.closeTimer);
      els.modal.classList.remove('is-closing');
      document.body.classList.remove('modal-open');
      modalState.wallpaper = null;
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === '/' && !isTypingTarget(event.target) && !els.modal.open) {
        event.preventDefault();
        els.searchInput.focus();
      }
    });
  }

  function init() {
    els.currentYear.textContent = String(new Date().getFullYear());
    applySiteLinks();
    initTheme();
    bindEvents();
    initSnow();
    loadCatalog();
  }

  init();
})();
