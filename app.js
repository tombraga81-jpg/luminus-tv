/**
 * LuminUs TV — Aplicativo Web 10-Foot UI para Samsung Tizen Smart TV
 * Arquitetura Modular Vanilla ES6+ (Zero Frameworks)
 * Suporte: Navegação Espacial Tizen, M3U/M3U8, Arquivo Local, Xtream Codes, XMLTV EPG e Player Universal
 */
(function () {
  'use strict';

  /* ========================================================================
     1. Utilitários Gerais & Formatação
     ======================================================================== */

  const STORAGE_SOURCES_KEY = 'luminus_tv_sources_v1';
  const STORAGE_ACTIVE_KEY = 'luminus_tv_active_source_v1';
  const STORAGE_DEMO_ENABLED_KEY = 'luminus_tv_demo_enabled_v1';
  const STORAGE_WATCHED_KEY = 'luminus_tv_watched_v1';
  const STORAGE_RECENT_KEY = 'luminus_tv_recent_v1';
  const STORAGE_THEME_KEY = 'luminus_tv_theme_v1';
  const STORAGE_FAVORITES_KEY = 'luminus_tv_favorites_v1';
  const STORAGE_LIVE_CATS_KEY = 'luminus_tv_live_cats_v1';
  const LEGACY_STORAGE_SOURCES_KEY = 'lumina_tv_sources_v1';
  const LEGACY_STORAGE_ACTIVE_KEY = 'lumina_tv_active_source_v1';
  const LEGACY_STORAGE_DEMO_ENABLED_KEY = 'lumina_tv_demo_enabled_v1';
  const FAVORITES_CATEGORY_NAME = '★ Favoritos';
  const CAROUSEL_INITIAL_SLICE = 10;
  const CAROUSEL_STEP_SLICE = 10;
  const CATALOG_PAGE_SIZE = 24;

  function $(id) {
    return document.getElementById(id);
  }

  function formatImdbRating(raw, rating5) {
    let num = parseFloat(String(raw || '').replace(',', '.'));
    if (!Number.isFinite(num) || num <= 0) {
      const r5 = parseFloat(String(rating5 || '').replace(',', '.'));
      if (Number.isFinite(r5) && r5 > 0) {
        num = r5 * 2;
      }
    }
    if (!Number.isFinite(num) || num <= 0) return '';
    if (num > 10) num = num / 10;
    return num.toFixed(1);
  }

  const WatchedStore = {
    map: {},

    init() {
      try {
        const raw = localStorage.getItem(STORAGE_WATCHED_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        this.map = parsed && typeof parsed === 'object' ? parsed : {};
      } catch (e) {
        this.map = {};
      }
    },

    save() {
      try {
        const keys = Object.keys(this.map);
        if (keys.length > 1500) {
          keys.slice(0, keys.length - 1500).forEach((k) => {
            delete this.map[k];
          });
        }
        localStorage.setItem(STORAGE_WATCHED_KEY, JSON.stringify(this.map));
      } catch (e) {}
    },

    getEpisodeKey(seriesItem, ep) {
      if (!ep) return '';
      const baseId = seriesItem
        ? String(seriesItem.seriesId || seriesItem.id || seriesItem.title || 'ser')
        : 'ser';
      if (ep.id) return `${baseId}:id:${ep.id}`;
      const s = String(ep.season || '1');
      const e = String(ep.episodeNum || '0');
      if (e !== '0') return `${baseId}:S${s}E${e}`;
      return `${baseId}:u:${ep.url || ep.title || ''}`;
    },

    isWatched(seriesItem, ep) {
      const key = this.getEpisodeKey(seriesItem, ep);
      return Boolean(key && this.map[key]);
    },

    markWatched(seriesItem, ep) {
      const key = this.getEpisodeKey(seriesItem, ep);
      if (!key) return false;
      if (this.map[key]) return false;
      this.map[key] = Date.now();
      this.save();
      return true;
    },

    countWatched(seriesItem, episodes) {
      if (!Array.isArray(episodes) || !episodes.length) return 0;
      let count = 0;
      for (let i = 0; i < episodes.length; i++) {
        if (this.isWatched(seriesItem, episodes[i])) count++;
      }
      return count;
    }
  };

  const RecentStore = {
    entries: [],

    init() {
      try {
        const raw = localStorage.getItem(STORAGE_RECENT_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        this.entries = Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        this.entries = [];
      }
    },

    save() {
      try {
        if (this.entries.length > 36) {
          this.entries = this.entries.slice(0, 36);
        }
        localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(this.entries));
      } catch (e) {}
    },

    record(item, seriesContext) {
      const target = seriesContext && seriesContext.seriesItem ? seriesContext.seriesItem : item;
      if (!target) return;
      const key = FavoritesStore.getKey(target);
      if (!key) return;
      let epTitle = '';
      if (seriesContext && Array.isArray(seriesContext.episodes)) {
        const curEp = seriesContext.episodes[seriesContext.episodeIndex];
        if (curEp && curEp.title) epTitle = curEp.title;
      }
      this.entries = this.entries.filter((e) => e && e.key !== key);
      this.entries.unshift({
        key,
        id: target.id || '',
        title: target.title || '',
        type: target.type || 'live',
        group: target.group || '',
        epTitle,
        watchedAt: Date.now()
      });
      this.save();
    },

    getRecentItems(allItems) {
      if (!this.entries.length || !Array.isArray(allItems) || !allItems.length) return [];
      const byKey = new Map();
      const byId = new Map();
      for (let i = 0; i < allItems.length; i++) {
        const it = allItems[i];
        const k = FavoritesStore.getKey(it);
        if (k && !byKey.has(k)) byKey.set(k, it);
        if (it.id && !byId.has(it.id)) byId.set(it.id, it);
      }
      const result = [];
      const seen = new Set();
      for (let i = 0; i < this.entries.length; i++) {
        const entry = this.entries[i];
        if (!entry) continue;
        const found = byKey.get(entry.key) || (entry.id ? byId.get(entry.id) : null);
        if (found) {
          const fk = FavoritesStore.getKey(found);
          if (!seen.has(fk)) {
            seen.add(fk);
            result.push(found);
          }
        }
      }
      return result;
    },

    getLastEpisodeTitle(item) {
      if (!item) return '';
      const key = FavoritesStore.getKey(item);
      const found = this.entries.find((e) => e && e.key === key);
      return found && found.epTitle ? found.epTitle : '';
    }
  };

  const ThemeManager = {
    current: 'dark',
    themes: [
      {
        id: 'dark',
        name: 'Dark (OLED)',
        desc: 'Preto puro de alto contraste. Ideal para assistir à noite.',
        bg: '#000000',
        card: '#15151A',
        accent: '#FFFFFF',
        accentText: '#000000',
        themeColor: '#000000'
      },
      {
        id: 'midnight',
        name: 'Midnight',
        desc: 'Azul cinema profundo com brilho suave.',
        bg: '#090C14',
        card: '#171D2E',
        accent: '#93C5FD',
        accentText: '#090C14',
        themeColor: '#090C14'
      },
      {
        id: 'amber',
        name: 'Cinema Gold',
        desc: 'Obsidiana aquecida com destaque dourado.',
        bg: '#0D0B09',
        card: '#1F1914',
        accent: '#F5B841',
        accentText: '#120E09',
        themeColor: '#0D0B09'
      },
      {
        id: 'emerald',
        name: 'Floresta',
        desc: 'Verde noturno confortável para maratonas.',
        bg: '#070D0B',
        card: '#14221D',
        accent: '#34D399',
        accentText: '#051610',
        themeColor: '#070D0B'
      },
      {
        id: 'light',
        name: 'Claro',
        desc: 'Superfícies claras de alta nitidez para salas iluminadas.',
        bg: '#EEF1F6',
        card: '#FFFFFF',
        accent: '#141824',
        accentText: '#FFFFFF',
        themeColor: '#EEF1F6'
      }
    ],

    init() {
      let saved = 'dark';
      try {
        const raw = localStorage.getItem(STORAGE_THEME_KEY);
        if (raw && this.themes.some((t) => t.id === raw)) {
          saved = raw;
        }
      } catch (e) {}
      this.apply(saved, false);
    },

    apply(themeId, notify = true) {
      const target = this.themes.find((t) => t.id === themeId) || this.themes[0];
      this.current = target.id;
      document.documentElement.setAttribute('data-theme', target.id);
      const metaTheme = $('meta-theme-color');
      if (metaTheme) metaTheme.setAttribute('content', target.themeColor);
      try {
        localStorage.setItem(STORAGE_THEME_KEY, target.id);
      } catch (e) {}
      if (!$('modal-themes').hidden) {
        this.renderModal(target.id);
      }
      if (notify) {
        showToast(`Tema aplicado: ${target.name}`);
      }
    },

    renderModal(preserveThemeId) {
      const grid = $('themes-grid');
      if (!grid) return;
      grid.innerHTML = '';
      const frag = document.createDocumentFragment();
      let focusTarget = null;

      this.themes.forEach((theme) => {
        const isActive = theme.id === this.current;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `theme-card focusable${isActive ? ' is-active' : ''}`;
        btn.dataset.focusZone = 'modal';
        btn.dataset.themeId = theme.id;

        btn.innerHTML = `
          <div class="theme-card__preview" style="background: ${theme.bg};">
            <div class="theme-card__swatches">
              <span class="theme-card__dot" style="background: ${theme.bg};"></span>
              <span class="theme-card__dot" style="background: ${theme.card};"></span>
              <span class="theme-card__dot" style="background: ${theme.accent};"></span>
            </div>
            <span class="theme-card__pill" style="background: ${theme.accent}; color: ${theme.accentText};">Aa</span>
          </div>
          <div class="theme-card__top">
            <span class="theme-card__name">${escapeHtml(theme.name)}</span>
            ${isActive ? '<span class="theme-card__badge">Ativo</span>' : ''}
          </div>
          <p class="theme-card__desc">${escapeHtml(theme.desc)}</p>
        `;

        btn.addEventListener('click', () => {
          this.apply(theme.id, true);
        });

        if (preserveThemeId && theme.id === preserveThemeId) {
          focusTarget = btn;
        } else if (!preserveThemeId && isActive) {
          focusTarget = btn;
        }
        frag.appendChild(btn);
      });

      grid.appendChild(frag);
      if (focusTarget) {
        NavManager.focusElement(focusTarget);
      }
    }
  };

  const FavoritesStore = {
    map: {},

    init() {
      try {
        const raw = localStorage.getItem(STORAGE_FAVORITES_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        this.map = parsed && typeof parsed === 'object' ? parsed : {};
      } catch (e) {
        this.map = {};
      }
    },

    save() {
      try {
        localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(this.map));
      } catch (e) {}
    },

    getKey(item) {
      if (!item) return '';
      const type = item.type || 'live';
      if (item.streamId) return `${type}:sid:${item.streamId}`;
      if (item.seriesId) return `${type}:ser:${item.seriesId}`;
      if (item.tvgId) return `${type}:tvg:${normalizeKey(item.tvgId)}`;
      const titleKey = normalizeKey(item.title);
      if (titleKey) return `${type}:t:${titleKey}`;
      return `${type}:id:${item.id || ''}`;
    },

    isFavorite(item) {
      const key = this.getKey(item);
      return Boolean(key && this.map[key]);
    },

    toggle(item) {
      const key = this.getKey(item);
      if (!key) return false;
      if (this.map[key]) {
        delete this.map[key];
        this.save();
        return false;
      }
      this.map[key] = Date.now();
      this.save();
      return true;
    },

    getFavoriteItems(items, typeFilter) {
      if (!Array.isArray(items) || !items.length) return [];
      const seen = new Set();
      const result = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (typeFilter && it.type !== typeFilter) continue;
        const key = this.getKey(it);
        if (key && this.map[key] && !seen.has(key)) {
          seen.add(key);
          result.push(it);
        }
      }
      result.sort((a, b) => (this.map[this.getKey(b)] || 0) - (this.map[this.getKey(a)] || 0));
      return result;
    }
  };

  const CategoryPrefsStore = {
    order: [],
    hidden: [],

    init() {
      try {
        const raw = localStorage.getItem(STORAGE_LIVE_CATS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        this.order = Array.isArray(parsed && parsed.order) ? parsed.order : [];
        this.hidden = Array.isArray(parsed && parsed.hidden) ? parsed.hidden : [];
      } catch (e) {
        this.order = [];
        this.hidden = [];
      }
    },

    save() {
      try {
        localStorage.setItem(
          STORAGE_LIVE_CATS_KEY,
          JSON.stringify({ order: this.order, hidden: this.hidden })
        );
      } catch (e) {}
    },

    isHidden(catName) {
      return this.hidden.indexOf(catName) !== -1;
    },

    getRawLiveCategories() {
      const seen = new Set();
      const list = [];
      for (let i = 0; i < AppState.items.length; i++) {
        const it = AppState.items[i];
        if (it.type !== 'live') continue;
        const g = it.group || 'Geral';
        if (!seen.has(g)) {
          seen.add(g);
          list.push(g);
        }
      }
      return list;
    },

    getAllLiveCategories() {
      const raw = this.getRawLiveCategories();
      if (!this.order.length) return raw;
      const rawSet = new Set(raw);
      const ordered = [];
      const added = new Set();
      for (let i = 0; i < this.order.length; i++) {
        const c = this.order[i];
        if (rawSet.has(c) && !added.has(c)) {
          ordered.push(c);
          added.add(c);
        }
      }
      for (let i = 0; i < raw.length; i++) {
        if (!added.has(raw[i])) {
          ordered.push(raw[i]);
        }
      }
      return ordered;
    },

    getVisibleLiveCategories() {
      return this.getAllLiveCategories().filter((c) => !this.isHidden(c));
    },

    moveCategory(catName, delta) {
      const list = this.getAllLiveCategories().slice();
      const idx = list.indexOf(catName);
      if (idx < 0) return false;
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= list.length) return false;
      const tmp = list[idx];
      list[idx] = list[nextIdx];
      list[nextIdx] = tmp;
      this.order = list;
      this.save();
      return true;
    },

    toggleHidden(catName) {
      const idx = this.hidden.indexOf(catName);
      if (idx >= 0) {
        this.hidden.splice(idx, 1);
      } else {
        this.hidden.push(catName);
      }
      this.save();
    },

    sortAlphabetical() {
      const list = this.getAllLiveCategories().slice();
      list.sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
      this.order = list;
      this.save();
    },

    showAll() {
      this.hidden = [];
      this.save();
    },

    reset() {
      this.order = [];
      this.hidden = [];
      this.save();
    }
  };

  const SmoothScroller = {
    rafMap: new WeakMap(),

    scrollTo(container, targetLeft, targetTop, durationMs = 170) {
      if (!container) return;
      const prevRaf = this.rafMap.get(container);
      if (prevRaf) {
        cancelAnimationFrame(prevRaf);
      }

      const maxLeft = Math.max(0, container.scrollWidth - container.clientWidth);
      const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
      const destLeft = Math.max(0, Math.min(maxLeft, targetLeft));
      const destTop = Math.max(0, Math.min(maxTop, targetTop));
      const startLeft = container.scrollLeft;
      const startTop = container.scrollTop;
      const diffLeft = destLeft - startLeft;
      const diffTop = destTop - startTop;

      if (Math.abs(diffLeft) < 2 && Math.abs(diffTop) < 2) {
        container.scrollLeft = destLeft;
        container.scrollTop = destTop;
        return;
      }

      const startTime = performance.now();
      const step = (now) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        container.scrollLeft = startLeft + diffLeft * eased;
        container.scrollTop = startTop + diffTop * eased;
        if (t < 1) {
          const id = requestAnimationFrame(step);
          this.rafMap.set(container, id);
        } else {
          this.rafMap.delete(container);
        }
      };

      const id = requestAnimationFrame(step);
      this.rafMap.set(container, id);
    },

    ensureVisible(container, el, opts = {}) {
      if (!container || !el) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      if (!cRect.width || !cRect.height) return;

      // Compensa qualquer escala CSS aplicada ao #app-shell
      const scaleX = cRect.width / (container.clientWidth || cRect.width) || 1;
      const scaleY = cRect.height / (container.clientHeight || cRect.height) || 1;

      const relLeft = (eRect.left - cRect.left) / scaleX + container.scrollLeft;
      const relTop = (eRect.top - cRect.top) / scaleY + container.scrollTop;
      const elW = eRect.width / scaleX;
      const elH = eRect.height / scaleY;

      let targetLeft = container.scrollLeft;
      let targetTop = container.scrollTop;

      if (opts.axis !== 'y') {
        if (opts.inline === 'center') {
          targetLeft = relLeft - (container.clientWidth - elW) / 2;
        } else {
          const padX = opts.padX || 48;
          if (relLeft - padX < container.scrollLeft) {
            targetLeft = relLeft - padX;
          } else if (relLeft + elW + padX > container.scrollLeft + container.clientWidth) {
            targetLeft = relLeft + elW + padX - container.clientWidth;
          }
        }
      }

      if (opts.axis !== 'x') {
        if (opts.block === 'center') {
          targetTop = relTop - (container.clientHeight - elH) / 2;
        } else {
          const padTop = opts.padTop || 36;
          const padBottom = opts.padBottom || 44;
          if (relTop - padTop < container.scrollTop) {
            targetTop = relTop - padTop;
          } else if (relTop + elH + padBottom > container.scrollTop + container.clientHeight) {
            targetTop = relTop + elH + padBottom - container.clientHeight;
          }
        }
      }

      this.scrollTo(container, targetLeft, targetTop, opts.duration || 165);
    }
  };

  function promiseAllSettled(promises) {
    if (typeof Promise.allSettled === 'function') {
      return Promise.allSettled(promises);
    }
    return Promise.all(
      promises.map((p) =>
        Promise.resolve(p).then(
          (value) => ({ status: 'fulfilled', value }),
          (reason) => ({ status: 'rejected', reason })
        )
      )
    );
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function decodeXmlEntities(str) {
    if (!str) return '';
    return str
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'");
  }

  function normalizeKey(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  function formatTimeHM(ms) {
    const d = new Date(ms);
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  function formatDurationSeconds(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function getInitials(name) {
    const parts = String(name || 'TV').trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return String(name || 'TV').slice(0, 2).toUpperCase();
  }

  function sanitizeCategoryName(name) {
    const raw = String(name || '').trim();
    if (!raw) return 'Geral';
    const cleaned = raw
      .replace(/^(?:[:;]-?[)DPpO]|<3)\s*/g, '')
      .replace(/^[\s\uFE0E\uFE0F\u200D\u20E3\u2190-\u2BFF\u2600-\u27BF\u3000-\u303F\uD83C-\uDBFF\uDC00-\uDFFF★☆•●▪▫▶►◆◇➤➔|+\-–—:]+/g, '')
      .trim();
    return cleaned || raw;
  }

  function makeSvgLogoDataUri(label, accent) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
      <rect width="320" height="180" rx="16" fill="#14151B"/>
      <circle cx="160" cy="64" r="24" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="2"/>
      <text x="160" y="71" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="18" font-weight="700">${escapeHtml(getInitials(label))}</text>
      <text x="160" y="126" text-anchor="middle" fill="#F5F5F7" font-family="sans-serif" font-size="18" font-weight="700" letter-spacing="1">${escapeHtml(label)}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  let toastTimer = null;
  function showToast(message) {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  let backendProxyAvailable = false;

  function isTizenBrewEnv() {
    const host = (location && location.hostname) || '';
    const pathname = (location && location.pathname) || '';
    const port = (location && location.port) || '';
    return Boolean(
      window.TizenBrew ||
      port === '8081' ||
      /\/module\//i.test(pathname) ||
      /cdn\.jsdelivr\.net|raw\.githubusercontent\.com|github\.io/i.test(host)
    );
  }

  function isTizenDeviceEnv() {
    const ua = (navigator && navigator.userAgent) || '';
    return Boolean(
      window.tizen ||
      isTizenBrewEnv() ||
      location.protocol === 'file:' ||
      /tizen/i.test(ua)
    );
  }

  function isBrowserPreviewEnv() {
    return backendProxyAvailable;
  }

  async function detectBackendProxy() {
    if (
      window.tizen ||
      isTizenBrewEnv() ||
      (location.protocol !== 'http:' && location.protocol !== 'https:')
    ) {
      backendProxyAvailable = false;
      return false;
    }

    try {
      const resp = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), 1800);
        fetch('/api/health', { cache: 'no-store' }).then(
          (r) => {
            clearTimeout(timer);
            resolve(r);
          },
          (err) => {
            clearTimeout(timer);
            reject(err);
          }
        );
      });
      if (!resp || !resp.ok) {
        backendProxyAvailable = false;
        return false;
      }
      const data = await resp.json();
      backendProxyAvailable = Boolean(data && data.proxy === true);
    } catch (err) {
      backendProxyAvailable = false;
    }
    return backendProxyAvailable;
  }

  async function smartFetch(url) {
    if (!isBrowserPreviewEnv()) {
      return fetch(url);
    }

    const proxyUrl = `/api/proxy?url=${encodeURIComponent(url)}`;
    const needsDirectProxy = location.protocol === 'https:' && /^http:\/\//i.test(url);

    if (needsDirectProxy) {
      return fetch(proxyUrl);
    }

    try {
      const directResp = await fetch(url);
      if (directResp.ok) return directResp;
      return fetch(proxyUrl);
    } catch (err) {
      return fetch(proxyUrl);
    }
  }

  function getPlayableStreamUrl(url) {
    if (!isBrowserPreviewEnv()) return url;
    if (location.protocol === 'https:' && /^http:\/\//i.test(url)) {
      return `/api/stream?url=${encodeURIComponent(url)}`;
    }
    return url;
  }

  /* ========================================================================
     2. Integração Segura com Tizen TV API (com Fallback para Browser PC)
     ======================================================================== */

  function registerTizenKeys() {
    if (window.tizen && window.tizen.tvinputdevice) {
      if (location.protocol === 'file:' && !document.querySelector('script[data-tizen-webapis]')) {
        const s = document.createElement('script');
        s.src = '$WEBAPIS/webapis/webapis.js';
        s.defer = true;
        s.dataset.tizenWebapis = '1';
        document.head.appendChild(s);
      }
      const keysToRegister = [
        'MediaPlayPause',
        'MediaPlay',
        'MediaPause',
        'MediaStop',
        'MediaRewind',
        'MediaFastForward',
        'ChannelUp',
        'ChannelDown',
        'ColorF0Red',
        'ColorF1Green',
        'ColorF2Yellow',
        'ColorF3Blue',
        '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'
      ];
      keysToRegister.forEach((keyName) => {
        try {
          window.tizen.tvinputdevice.registerKey(keyName);
        } catch (err) {
          // Ignora teclas não suportadas em modelos específicos
        }
      });
    }
  }

  function exitTizenApp() {
    if (window.tizen && window.tizen.application) {
      try {
        window.tizen.application.getCurrentApplication().exit();
        return;
      } catch (err) {
        // Fallback em ambiente desktop
      }
    }
    showToast('Simulação de saída do aplicativo (ambiente navegador).');
  }

  /* ========================================================================
     3. Estado Global da Aplicação
     ======================================================================== */

  const AppState = {
    view: 'home', // 'home' | 'live' | 'epg' | 'movies' | 'series' | 'search' | 'details'
    previousView: 'home',
    items: [],
    categories: new Map(), // categoryName -> item[]
    heroItems: [],
    heroIndex: 0,
    heroTimer: null,
    activeCategoryFilter: 'Todas',
    catalogRenderLimit: CATALOG_PAGE_SIZE,
    searchQuery: '',
    searchFilter: 'all',
    sources: [],
    demoEnabled: true,
    sourceCache: new Map(), // sourceId -> { items, epgUrl, xtreamConfig }
    activeSourceId: 'default-demo',
    activeXtreamConfig: null,
    selectedDetailsItem: null,
    lastFocusBeforeDetails: null,
    lastFocusBeforeModal: null,
    lastFocusBeforePlayer: null
  };

  /* ========================================================================
     4. Catálogo Demonstrativo Padrão (Streams Públicos + EPG Dinâmico)
     ======================================================================== */

  const DefaultCatalog = {
    build() {
      const now = Date.now();
      const hour = 3600 * 1000;
      const baseHour = Math.floor(now / hour) * hour - hour; // Começa 1h atrás

      const HERO_ALPINE = './src/assets/images/hero_alpine_cinema_1795901496175.jpg';
      const THUMB_OCEAN = './src/assets/images/thumb_ocean_doc_1795901496371.jpg';
      const THUMB_SCIFI = './src/assets/images/thumb_scifi_horizon_1795901496931.jpg';
      const THUMB_TOKYO = './src/assets/images/thumb_tokyo_neon_1795901497033.jpg';
      const THUMB_SYMPHONY = './src/assets/images/thumb_symphony_hall_1795901497457.jpg';

      const items = [
        // Canais Ao Vivo (HLS + MPEG-DASH reais)
        {
          id: 'ch-luminus-cinema',
          type: 'live',
          number: 101,
          title: 'LuminUs Cinema 4K',
          group: 'Canais Ao Vivo',
          tvgId: 'luminus.cinema.4k',
          tvgName: 'LuminUs Cinema 4K',
          logo: HERO_ALPINE,
          backdrop: HERO_ALPINE,
          isLogo: false,
          resolution: '4K UHD · HLS',
          description: 'Curadoria contínua de longas-metragens aclamados, produções autorais e estreias cinematográficas em ultra definição.',
          url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'
        },
        {
          id: 'ch-terra-doc',
          type: 'live',
          number: 102,
          title: 'Terra Blue Planet',
          group: 'Canais Ao Vivo',
          tvgId: 'terra.blue.planet',
          tvgName: 'Terra Blue Planet',
          logo: makeSvgLogoDataUri('TERRA BLUE', '#38BDF8'),
          backdrop: THUMB_OCEAN,
          isLogo: true,
          resolution: '1080p · HLS',
          description: 'Documentários de história natural, oceanografia e expedições científicas em altíssima qualidade.',
          url: 'https://cph-p2p-msl.akamaized.net/hls/live/2000341/test/master.m3u8'
        },
        {
          id: 'ch-orbital-sci',
          type: 'live',
          number: 103,
          title: 'Orbital Sci-Fi Live',
          group: 'Canais Ao Vivo',
          tvgId: 'orbital.scifi',
          tvgName: 'Orbital Sci-Fi Live',
          logo: makeSvgLogoDataUri('ORBITAL', '#A78BFA'),
          backdrop: THUMB_SCIFI,
          isLogo: true,
          resolution: '1080p · HLS',
          description: 'Ficção científica, astrofísica aplicada e maratonas de clássicos espaciais 24 horas.',
          url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8'
        },
        {
          id: 'ch-symphony-live',
          type: 'live',
          number: 104,
          title: 'Philharmonic Stage',
          group: 'Canais Ao Vivo',
          tvgId: 'philharmonic.stage',
          tvgName: 'Philharmonic Stage',
          logo: makeSvgLogoDataUri('STAGE HD', '#F59E0B'),
          backdrop: THUMB_SYMPHONY,
          isLogo: true,
          resolution: '1080p · DASH',
          description: 'Transmissões ao vivo de concertos sinfônicos, jazz contemporâneo e grandes festivais europeus.',
          url: 'https://dash.akamaized.net/envivio/EnvivioDash3/manifest.mpd'
        },
        {
          id: 'ch-tokyo-culture',
          type: 'live',
          number: 105,
          title: 'Asia Noir & Arts',
          group: 'Canais Ao Vivo',
          tvgId: 'asia.noir',
          tvgName: 'Asia Noir & Arts',
          logo: makeSvgLogoDataUri('ASIA NOIR', '#F43F5E'),
          backdrop: THUMB_TOKYO,
          isLogo: true,
          resolution: '1080p · HLS',
          description: 'Cinema asiático contemporâneo, arquitetura urbana e séries investigativas originais.',
          url: 'https://ireplay.tv/test/blender.m3u8'
        },

        // Filmes VOD (HLS, DASH, MP4 públicos reais)
        {
          id: 'vod-tears-of-steel',
          type: 'movie',
          title: 'Tears of Steel',
          group: 'Filmes em Destaque',
          tvgId: '',
          tvgName: 'Tears of Steel',
          logo: THUMB_SCIFI,
          backdrop: THUMB_SCIFI,
          isLogo: false,
          resolution: '4K · HLS',
          rating: '7.8',
          year: '2012',
          description: 'Em uma Amsterdã futurista, um grupo de cientistas e guerreiros tenta reverter um colapso tecnológico causado por robôs antes que a cidade seja destruída.',
          url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8'
        },
        {
          id: 'vod-sintel',
          type: 'movie',
          title: 'Sintel — A Jornada',
          group: 'Filmes em Destaque',
          tvgId: '',
          tvgName: 'Sintel',
          logo: HERO_ALPINE,
          backdrop: HERO_ALPINE,
          isLogo: false,
          resolution: '1080p · MP4',
          rating: '8.3',
          year: '2010',
          description: 'Uma jovem guerreira cruza montanhas geladas e terras inóspitas em busca de um dragão perdido que salvou sua vida quando ela mais precisava.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4'
        },
        {
          id: 'vod-big-buck',
          type: 'movie',
          title: 'Big Buck Bunny',
          group: 'Animação & Família',
          tvgId: '',
          tvgName: 'Big Buck Bunny',
          logo: THUMB_OCEAN,
          backdrop: THUMB_OCEAN,
          isLogo: false,
          resolution: '1080p · DASH',
          rating: '7.5',
          year: '2008',
          description: 'Clássico curta-metragem de animação em alta definição sobre um coelho pacífico que decide dar uma lição inesquecível em três roedores travessos.',
          url: 'https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd'
        },
        {
          id: 'vod-elephants-dream',
          type: 'movie',
          title: 'Elephants Dream',
          group: 'Filmes em Destaque',
          tvgId: '',
          tvgName: 'Elephants Dream',
          logo: THUMB_TOKYO,
          backdrop: THUMB_TOKYO,
          isLogo: false,
          resolution: '1080p · MP4',
          rating: '7.2',
          year: '2006',
          description: 'Dois personagens exploram uma máquina surreal e infinita onde a fronteira entre realidade, controle e imaginação se desfaz a cada sala.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4'
        },

        // Séries & Documentários
        {
          id: 'ser-alpine-chronicles',
          type: 'series',
          title: 'Crônicas Alpinas',
          group: 'Séries Originais',
          tvgId: '',
          tvgName: 'Crônicas Alpinas',
          logo: HERO_ALPINE,
          backdrop: HERO_ALPINE,
          isLogo: false,
          resolution: '4K · MP4',
          rating: '8.7',
          year: '2025',
          description: 'Isolamento, arquitetura extrema e sobrevivência nas altitudes nevadas dos Alpes enquanto uma equipe investiga sinais misteriosos na montanha.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
          episodes: [
            { season: '1', episodeNum: 1, title: 'Ep. 1 — A Cabana de Vidro', thumb: HERO_ALPINE, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4' },
            { season: '1', episodeNum: 2, title: 'Ep. 2 — Tempestade na Crista', thumb: THUMB_SCIFI, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4' },
            { season: '1', episodeNum: 3, title: 'Ep. 3 — O Último Refúgio', thumb: THUMB_OCEAN, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4' }
          ]
        },
        {
          id: 'ser-abyss-blue',
          type: 'series',
          title: 'Segredos do Abismo',
          group: 'Documentários 4K',
          tvgId: '',
          tvgName: 'Segredos do Abismo',
          logo: THUMB_OCEAN,
          backdrop: THUMB_OCEAN,
          isLogo: false,
          resolution: '1080p · MP4',
          rating: '8.9',
          year: '2024',
          description: 'Série documental explorando rotas migratórias de baleias jubarte e ecossistemas profundos jamais filmados em ultra definição.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          episodes: [
            { season: '1', episodeNum: 1, title: 'Ep. 1 — Correntes Profundas', thumb: THUMB_OCEAN, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4' },
            { season: '1', episodeNum: 2, title: 'Ep. 2 — Gigantes do Pacífico', thumb: HERO_ALPINE, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4' }
          ]
        },
        {
          id: 'ser-night-kyoto',
          type: 'series',
          title: 'Sombras de Tóquio',
          group: 'Séries Originais',
          tvgId: '',
          tvgName: 'Sombras de Tóquio',
          logo: THUMB_TOKYO,
          backdrop: THUMB_TOKYO,
          isLogo: false,
          resolution: '1080p · HLS',
          rating: '8.4',
          year: '2025',
          description: 'Um detetive veterano desvenda desaparecimentos ligados a galerias subterrâneas e segredos antigos sob a chuva noturna de Tóquio.',
          url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          episodes: [
            { season: '1', episodeNum: 1, title: 'Ep. 1 — Chuva em Shinjuku', thumb: THUMB_TOKYO, url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
            { season: '1', episodeNum: 2, title: 'Ep. 2 — O Beco das Lanternas', thumb: THUMB_SYMPHONY, url: 'https://ireplay.tv/test/blender.m3u8' }
          ]
        },
        {
          id: 'ser-sound-architecture',
          type: 'series',
          title: 'Arquitetura do Som',
          group: 'Documentários 4K',
          tvgId: '',
          tvgName: 'Arquitetura do Som',
          logo: THUMB_SYMPHONY,
          backdrop: THUMB_SYMPHONY,
          isLogo: false,
          resolution: '1080p · MP4',
          rating: '8.1',
          year: '2023',
          description: 'Bastidores acústicos das salas de concerto mais emblemáticas do mundo, revelando a engenharia invisível por trás de cada sinfonia.',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
          episodes: [
            { season: '1', episodeNum: 1, title: 'Ep. 1 — Madeira & Ressonância', thumb: THUMB_SYMPHONY, url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4' },
            { season: '1', episodeNum: 2, title: 'Ep. 2 — A Grande Filarmônica', thumb: THUMB_SCIFI, url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8' }
          ]
        }
      ];

      // Programação EPG dinâmica ancorada ao horário atual do sistema
      const epgTemplates = {
        'luminus.cinema.4k': [
          ['O Horizonte Perdido', 'Drama europeu premiado em fotografia anamórfica sobre memória e recomeço.', 45],
          ['Inverno na Montanha', 'Suspense psicológico ambientado em um observatório isolado nos Alpes.', 90],
          ['Cinema de Autor: Bastidores', 'Entrevistas exclusivas com diretores de fotografia contemporâneos.', 45],
          ['Noite em Viena', 'Romance contemporâneo em plano-sequência pelas ruas históricas.', 90],
          ['Sessão Meia-Noite', 'Seleção especial de clássicos restaurados em 4K.', 120]
        ],
        'terra.blue.planet': [
          ['Correntes do Atlântico', 'A jornada anual das baleias jubarte pelas águas geladas do sul.', 60],
          ['Recifes Luminosos', 'Vida microscópica e bioluminescência nos oceanos tropicais.', 45],
          ['As Marés do Ártico', 'Impactos sazonais na fauna polar e nos glaciares costeiros.', 60],
          ['Expedição Mariana', 'Submersíveis autônomos revelam espécies inéditas a 8.000 metros.', 90],
          ['Vozes do Oceano', 'Acústica submarina e comunicação entre grandes cetáceos.', 75]
        ],
        'orbital.scifi': [
          ['Estação Aurora: Piloto', 'Engenheiros enfrentam uma tempestade solar em órbita baixa.', 50],
          ['Paradoxo de Fermi', 'Especial científico sobre exoplanetas habitáveis e telescópios espaciais.', 60],
          ['Tears of Steel (Especial)', 'Exibição comentada do curta cyberpunk em alta definição.', 40],
          ['Colônia Kepler-186f', 'Série dramática sobre os primeiros colonizadores de outro sistema.', 90],
          ['Fronteira Estelar', 'Documentário sobre propulsão iônica e futuras missões tripuladas.', 80]
        ],
        'philharmonic.stage': [
          ['Sinfonia Nº 9 — Ao Vivo', 'Orquestra Filarmônica executa obra monumental sob regência convidada.', 75],
          ['Jazz no Auditório', 'Quarteto acústico apresenta repertório autoral minimalista.', 60],
          ['Cello & Piano Recital', 'Sonatas românticas gravadas em sala de madeira acústica.', 45],
          ['Gala de Ópera', 'Arias clássicas com solistas internacionais.', 90],
          ['Sessão Noturna: Ambient', 'Música eletroacústica contemporânea para instrumentos de corda.', 60]
        ],
        'asia.noir': [
          ['Chuva em Shinjuku', 'Episódio inaugural do thriller policial nas vielas iluminadas.', 55],
          ['Mestres da Fotografia', 'O uso da luz neon e sombras no cinema asiático moderno.', 45],
          ['O Último Trem de Osaka', 'Drama intimista sobre encontros casuais durante uma madrugada.', 80],
          ['Arquitetura Viva', 'Residências minimalistas de madeira e concreto no Japão rural.', 50],
          ['Clássico Restaurado', 'Obra seminal do cinema independente dos anos 90.', 100]
        ]
      };

      const programmesByChannel = new Map();
      Object.keys(epgTemplates).forEach((channelId) => {
        let cursor = baseHour;
        const list = [];
        epgTemplates[channelId].forEach(([title, desc, mins]) => {
          const start = cursor;
          const stop = cursor + mins * 60 * 1000;
          list.push({ channelId, title, desc, start, stop });
          cursor = stop;
        });
        programmesByChannel.set(channelId, list);
      });

      return { items, programmesByChannel };
    }
  };

  /* ========================================================================
     5. Parser Rápido de Playlists M3U / M3U8
     ======================================================================== */

  const M3UParser = {
    RE_TVG_ID: /tvg-id=["']([^"']*)["']/i,
    RE_TVG_NAME: /tvg-name=["']([^"']*)["']/i,
    RE_TVG_LOGO: /tvg-logo=["']([^"']*)["']/i,
    RE_GROUP_TITLE: /group-title=["']([^"']*)["']/i,
    RE_TVG_CHNO: /tvg-chno=["']([^"']*)["']/i,

    parse(text) {
      const lines = text.split(/\r?\n/);
      let epgUrlFromHeader = '';
      const items = [];
      let currentMeta = null;
      let pendingGroup = '';
      let autoIndex = 1;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        if (line.startsWith('#EXTM3U')) {
          const urlTvgMatch = line.match(/(?:url-tvg|x-tvg-url|tvg-url)=["']([^"']+)["']/i);
          if (urlTvgMatch) {
            epgUrlFromHeader = urlTvgMatch[1].split(',')[0].trim();
          }
          continue;
        }

        if (line.startsWith('#EXTGRP:')) {
          pendingGroup = line.slice(8).trim();
          continue;
        }

        if (line.startsWith('#EXTINF:')) {
          const commaIdx = line.lastIndexOf(',');
          const attrPart = commaIdx >= 0 ? line.slice(8, commaIdx) : line.slice(8);
          const title = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : `Canal ${autoIndex}`;

          const mId = attrPart.match(this.RE_TVG_ID);
          const mName = attrPart.match(this.RE_TVG_NAME);
          const mLogo = attrPart.match(this.RE_TVG_LOGO);
          const mGroup = attrPart.match(this.RE_GROUP_TITLE);
          const mChno = attrPart.match(this.RE_TVG_CHNO);

          const tvgId = mId ? mId[1].trim() : '';
          const tvgName = (mName ? mName[1].trim() : '') || title;
          const tvgLogo = mLogo ? mLogo[1].trim() : '';
          const rawGroup = (mGroup ? mGroup[1].trim() : '') || pendingGroup || 'Geral';
          const groupTitle = sanitizeCategoryName(rawGroup);
          const chno = parseInt(mChno ? mChno[1].trim() : '', 10);

          currentMeta = {
            tvgId,
            tvgName,
            tvgLogo,
            groupTitle,
            title: title || tvgName || `Stream ${autoIndex}`,
            number: Number.isFinite(chno) ? chno : autoIndex
          };
          continue;
        }

        if (line.startsWith('#')) {
          continue;
        }

        // Linha com a URL do stream
        if (/^(https?|rtmp|rtsp|udp|mms|file):\/\//i.test(line) || line.endsWith('.m3u8') || line.endsWith('.mp4') || currentMeta) {
          const meta = currentMeta || {
            tvgId: '',
            tvgName: `Canal ${autoIndex}`,
            tvgLogo: '',
            groupTitle: pendingGroup || 'Geral',
            title: `Canal ${autoIndex}`,
            number: autoIndex
          };

          const type = this.inferType(meta.groupTitle, line, meta.title);
          const hasLogo = Boolean(meta.tvgLogo);

          items.push({
            id: `m3u-${autoIndex}-${normalizeKey(meta.title).slice(0, 12)}`,
            type,
            number: type === 'live' ? meta.number : undefined,
            title: meta.title,
            group: meta.groupTitle || (type === 'live' ? 'TV Ao Vivo' : type === 'movie' ? 'Filmes' : 'Séries'),
            tvgId: meta.tvgId,
            tvgName: meta.tvgName,
            logo: meta.tvgLogo,
            backdrop: meta.tvgLogo,
            isLogo: type === 'live' && hasLogo,
            resolution: line.includes('.mpd') ? 'DASH' : line.includes('.m3u8') ? 'HLS' : 'Stream',
            description: `${meta.groupTitle} · Transmissão importada via lista M3U.`,
            url: line
          });

          autoIndex++;
          currentMeta = null;
        }
      }

      return { items, epgUrl: epgUrlFromHeader };
    },

    inferType(group, url, title) {
      const g = normalizeKey(group);
      const u = url.toLowerCase();
      const t = normalizeKey(title);

      if (/serie|series|novela|temporada|episodio/.test(g) || /s\d{1,2}e\d{1,2}/i.test(title) || u.includes('/series/')) {
        return 'series';
      }
      if (/filme|movie|vod|cinema|lancamento|4k/.test(g) || /\.(mp4|mkv|avi|mov)(\?|$)/i.test(u) || u.includes('/movie/')) {
        return 'movie';
      }
      if (/tv|canal|aoivo|live|esporte|noticia|infantil|aberta/.test(g) || t.includes('hd') || t.includes('fhd')) {
        return 'live';
      }
      return 'live';
    }
  };

  /* ========================================================================
     6. Cliente Xtream Codes API
     ======================================================================== */

  const XtreamClient = {
    normalizeBaseUrl(host) {
      let clean = String(host || '').trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(clean)) {
        clean = 'http://' + clean;
      }
      return clean;
    },

    async fetchJson(url) {
      const resp = await smartFetch(url);
      if (!resp.ok) {
        let detail = `HTTP ${resp.status}`;
        try {
          const errJson = await resp.json();
          if (errJson && errJson.error) detail = errJson.error;
        } catch (e) {}
        const err = new Error(detail);
        err.status = resp.status;
        throw err;
      }
      const rawText = (await resp.text()).replace(/^\uFEFF/, '').trim();
      try {
        return JSON.parse(rawText);
      } catch (e) {
        // Alguns painéis PHP imprimem avisos antes do JSON
        const objIdx = rawText.indexOf('{');
        const arrIdx = rawText.indexOf('[');
        const startIdx = [objIdx, arrIdx].filter((i) => i >= 0).sort((a, b) => a - b)[0];
        if (startIdx !== undefined) {
          try {
            return JSON.parse(rawText.slice(startIdx));
          } catch (innerErr) {}
        }
        throw new Error('Resposta inválida do servidor Xtream (não é JSON).');
      }
    },

    async loadCatalog({ host, username, password }) {
      let base = this.normalizeBaseUrl(host);
      let authUrl = `${base}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;

      let authInfo = null;
      try {
        authInfo = await this.fetchJson(authUrl);
      } catch (firstErr) {
        // Tenta HTTPS automaticamente caso HTTP sem porta específica retorne erro
        if (/^http:\/\/[^/:]+$/i.test(base)) {
          const httpsBase = base.replace(/^http:\/\//i, 'https://');
          const httpsAuthUrl = `${httpsBase}/player_api.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
          try {
            authInfo = await this.fetchJson(httpsAuthUrl);
            base = httpsBase;
            authUrl = httpsAuthUrl;
          } catch (httpsErr) {}
        }

        // Fallback final para endpoint M3U padrão (get.php) caso player_api.php esteja desabilitado
        if (!authInfo) {
          const m3uFallbackUrl = `${base}/get.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&type=m3u_plus&output=m3u8`;
          try {
            const m3uResp = await smartFetch(m3uFallbackUrl);
            if (m3uResp.ok) {
              const m3uText = await m3uResp.text();
              const parsed = M3UParser.parse(m3uText);
              if (parsed.items.length) {
                return {
                  items: parsed.items,
                  xmltvUrl: `${base}/xmltv.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`
                };
              }
            }
          } catch (m3uErr) {}
          throw firstErr;
        }
      }

      if (!authInfo || (authInfo.user_info && authInfo.user_info.auth === 0)) {
        throw new Error('Credenciais Xtream inválidas.');
      }

      const [liveCats, liveStreams, vodCats, vodStreams, seriesCats, seriesList] = await Promise.all([
        this.fetchJson(`${authUrl}&action=get_live_categories`).catch(() => []),
        this.fetchJson(`${authUrl}&action=get_live_streams`).catch(() => []),
        this.fetchJson(`${authUrl}&action=get_vod_categories`).catch(() => []),
        this.fetchJson(`${authUrl}&action=get_vod_streams`).catch(() => []),
        this.fetchJson(`${authUrl}&action=get_series_categories`).catch(() => []),
        this.fetchJson(`${authUrl}&action=get_series`).catch(() => [])
      ]);

      const mapCats = (arr) => {
        const m = new Map();
        if (Array.isArray(arr)) {
          arr.forEach((c) => m.set(String(c.category_id), sanitizeCategoryName(c.category_name)));
        }
        return m;
      };

      const liveCatMap = mapCats(liveCats);
      const vodCatMap = mapCats(vodCats);
      const seriesCatMap = mapCats(seriesCats);

      const items = [];

      if (Array.isArray(liveStreams)) {
        liveStreams.forEach((ch, idx) => {
          const group = liveCatMap.get(String(ch.category_id)) || 'Ao Vivo';
          items.push({
            id: `xt-live-${ch.stream_id}`,
            type: 'live',
            number: ch.num || idx + 1,
            streamId: ch.stream_id,
            title: ch.name || `Canal ${idx + 1}`,
            group,
            tvgId: ch.epg_channel_id || '',
            tvgName: ch.name || '',
            logo: ch.stream_icon || '',
            backdrop: ch.stream_icon || '',
            isLogo: Boolean(ch.stream_icon),
            resolution: 'Ao Vivo · HLS',
            description: `${group} · Canal transmitido via Xtream Codes.`,
            url: `${base}/live/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${ch.stream_id}.m3u8`
          });
        });
      }

      if (Array.isArray(vodStreams)) {
        vodStreams.forEach((vod) => {
          const group = vodCatMap.get(String(vod.category_id)) || 'Filmes';
          const ext = vod.container_extension || 'mp4';
          const plotText = String(vod.plot || vod.description || '').trim();
          const imdb = formatImdbRating(vod.rating, vod.rating_5based);
          const yearRaw = vod.year || vod.releasedate || '';
          const yearMatch = String(yearRaw).match(/(19|20)\d{2}/);
          items.push({
            id: `xt-vod-${vod.stream_id}`,
            type: 'movie',
            streamId: vod.stream_id,
            title: vod.name || 'Filme',
            group,
            tvgId: '',
            tvgName: vod.name || '',
            logo: vod.stream_icon || '',
            backdrop: vod.stream_icon || '',
            isLogo: false,
            resolution: ext.toUpperCase(),
            containerExt: ext,
            rating: imdb,
            year: yearMatch ? yearMatch[0] : '',
            genre: vod.genre || '',
            hasPlot: Boolean(plotText),
            description: plotText || `${group} · Filme sob demanda.`,
            url: vod.direct_source || `${base}/movie/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${vod.stream_id}.${ext}`
          });
        });
      }

      if (Array.isArray(seriesList)) {
        seriesList.forEach((ser) => {
          const group = seriesCatMap.get(String(ser.category_id)) || 'Séries';
          const cover = ser.cover || (Array.isArray(ser.backdrop_path) ? ser.backdrop_path[0] : '') || '';
          const plotText = String(ser.plot || ser.description || '').trim();
          const imdb = formatImdbRating(ser.rating, ser.rating_5based);
          const yearRaw = ser.releaseDate || ser.year || '';
          const yearMatch = String(yearRaw).match(/(19|20)\d{2}/);
          items.push({
            id: `xt-series-${ser.series_id}`,
            type: 'series',
            seriesId: ser.series_id,
            title: ser.name || 'Série',
            group,
            tvgId: '',
            tvgName: ser.name || '',
            logo: cover,
            backdrop: cover,
            isLogo: false,
            resolution: 'Série VOD',
            rating: imdb,
            year: yearMatch ? yearMatch[0] : '',
            genre: ser.genre || '',
            hasPlot: Boolean(plotText),
            description: plotText || `${group} · Selecione em Detalhes para escolher o episódio.`,
            url: '' // Carregado via get_series_info sob demanda
          });
        });
      }

      const xmltvUrl = `${base}/xmltv.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
      return { items, xmltvUrl, resolvedHost: base };
    },

    vodInfoCache: new Map(),
    seriesInfoCache: new Map(),

    async fetchVodInfo(config, vodId) {
      let base = this.normalizeBaseUrl(config.host);
      const cacheKey = `${base}|${vodId}`;
      if (this.vodInfoCache.has(cacheKey)) {
        return this.vodInfoCache.get(cacheKey);
      }

      const buildInfoUrl = (b) =>
        `${b}/player_api.php?username=${encodeURIComponent(config.username)}&password=${encodeURIComponent(config.password)}&action=get_vod_info&vod_id=${encodeURIComponent(vodId)}`;

      let data = null;
      try {
        data = await this.fetchJson(buildInfoUrl(base));
      } catch (err) {
        if (/^http:\/\/[^/:]+$/i.test(base)) {
          const httpsBase = base.replace(/^http:\/\//i, 'https://');
          data = await this.fetchJson(buildInfoUrl(httpsBase));
          base = httpsBase;
        } else {
          throw err;
        }
      }

      const info = (data && data.info && typeof data.info === 'object') ? data.info : {};
      const movieData = (data && data.movie_data && typeof data.movie_data === 'object') ? data.movie_data : {};
      const plot = String(info.plot || info.description || info.overview || '').trim();
      const rating = formatImdbRating(info.rating || movieData.rating, info.rating_5based || movieData.rating_5based);
      const yearRaw = info.releasedate || info.release_date || info.year || '';
      const yearMatch = String(yearRaw).match(/(19|20)\d{2}/);
      const backdrop = (Array.isArray(info.backdrop_path) && info.backdrop_path[0]) || info.movie_image || info.cover_big || '';

      const result = {
        plot,
        rating,
        year: yearMatch ? yearMatch[0] : '',
        genre: info.genre || '',
        duration: info.duration || '',
        backdrop
      };
      this.vodInfoCache.set(cacheKey, result);
      return result;
    },

    async fetchSeriesEpisodes(config, seriesId) {
      let base = this.normalizeBaseUrl(config.host);
      const cacheKey = `${base}|${seriesId}`;
      if (this.seriesInfoCache.has(cacheKey)) {
        return this.seriesInfoCache.get(cacheKey);
      }

      const buildInfoUrl = (b) =>
        `${b}/player_api.php?username=${encodeURIComponent(config.username)}&password=${encodeURIComponent(config.password)}&action=get_series_info&series_id=${encodeURIComponent(seriesId)}`;

      let data = null;
      try {
        data = await this.fetchJson(buildInfoUrl(base));
      } catch (err) {
        if (/^http:\/\/[^/:]+$/i.test(base)) {
          const httpsBase = base.replace(/^http:\/\//i, 'https://');
          data = await this.fetchJson(buildInfoUrl(httpsBase));
          base = httpsBase;
        } else {
          throw err;
        }
      }

      const info = (data && data.info && typeof data.info === 'object') ? data.info : {};
      const seriesInfoCover = info.cover || (Array.isArray(info.backdrop_path) ? info.backdrop_path[0] : '') || '';

      const episodes = [];
      const pushEpisode = (ep, fallbackSeason, fallbackNum) => {
        if (!ep || typeof ep !== 'object') return;
        const epId = ep.id || ep.stream_id;
        if (!epId && !ep.direct_source) return;
        const ext = ep.container_extension || 'mp4';
        const season = String(ep.season || fallbackSeason || '1');
        const episodeNum = Number(ep.episode_num || ep.episode || fallbackNum || episodes.length + 1);
        const epUrl = ep.direct_source || `${base}/series/${encodeURIComponent(config.username)}/${encodeURIComponent(config.password)}/${epId}.${ext}`;
        const epThumb = (ep.info && (ep.info.movie_image || ep.info.cover_big || ep.info.cover))
          || ep.movie_image
          || ep.cover
          || seriesInfoCover
          || '';

        episodes.push({
          id: epId ? String(epId) : '',
          season,
          episodeNum,
          title: ep.title || `Temporada ${season} · Episódio ${episodeNum}`,
          thumb: epThumb,
          url: epUrl
        });
      };

      if (data && data.episodes) {
        if (Array.isArray(data.episodes)) {
          data.episodes.forEach((ep, idx) => pushEpisode(ep, ep.season || '1', idx + 1));
        } else if (typeof data.episodes === 'object') {
          Object.keys(data.episodes).forEach((seasonKey) => {
            const seasonBucket = data.episodes[seasonKey];
            if (Array.isArray(seasonBucket)) {
              seasonBucket.forEach((ep, idx) => pushEpisode(ep, seasonKey, idx + 1));
            } else if (seasonBucket && typeof seasonBucket === 'object') {
              Object.keys(seasonBucket).forEach((epKey, idx) => {
                pushEpisode(seasonBucket[epKey], seasonKey, Number(epKey) || idx + 1);
              });
            }
          });
        }
      }

      episodes.sort((a, b) => {
        const sDiff = (Number(a.season) || 0) - (Number(b.season) || 0);
        if (sDiff !== 0) return sDiff;
        return (Number(a.episodeNum) || 0) - (Number(b.episodeNum) || 0);
      });

      const plot = String(info.plot || info.description || '').trim();
      const rating = formatImdbRating(info.rating, info.rating_5based);
      const yearRaw = info.releaseDate || info.year || '';
      const yearMatch = String(yearRaw).match(/(19|20)\d{2}/);
      const result = {
        episodes,
        plot,
        rating,
        year: yearMatch ? yearMatch[0] : '',
        genre: info.genre || '',
        backdrop: (Array.isArray(info.backdrop_path) && info.backdrop_path[0]) || seriesInfoCover
      };
      this.seriesInfoCache.set(cacheKey, result);
      return result;
    },

    async fetchShortEpg(config, streamId) {
      const base = this.normalizeBaseUrl(config.host);
      const url = `${base}/player_api.php?username=${encodeURIComponent(config.username)}&password=${encodeURIComponent(config.password)}&action=get_short_epg&stream_id=${encodeURIComponent(streamId)}&limit=4`;
      const data = await this.fetchJson(url);
      if (!data || !Array.isArray(data.epg_listings)) return [];
      return data.epg_listings.map((entry) => ({
        title: this.safeBase64Decode(entry.title),
        desc: this.safeBase64Decode(entry.description),
        start: Number(entry.start_timestamp) * 1000 || Date.parse(entry.start),
        stop: Number(entry.stop_timestamp) * 1000 || Date.parse(entry.end)
      }));
    },

    safeBase64Decode(str) {
      if (!str) return '';
      try {
        return decodeURIComponent(escape(atob(str)));
      } catch (e) {
        return str;
      }
    }
  };

  /* ========================================================================
     7. Parser XMLTV & Armazenamento de EPG Indexado
     ======================================================================== */

  const EPGStore = {
    channelsById: new Map(),      // id -> { id, displayNames: [], icon }
    channelNameIndex: new Map(),  // normalizedName -> channelId
    programmesByChannel: new Map(), // channelId -> [{ title, desc, start, stop }]

    clear() {
      this.channelsById.clear();
      this.channelNameIndex.clear();
      this.programmesByChannel.clear();
    },

    loadPrebuilt(programmesByChannel, append = false) {
      if (!append) this.clear();
      programmesByChannel.forEach((list, channelId) => {
        const existing = this.programmesByChannel.get(channelId) || [];
        const merged = existing.concat(list);
        merged.sort((a, b) => a.start - b.start);
        this.programmesByChannel.set(channelId, merged);
        this.channelNameIndex.set(normalizeKey(channelId), channelId);
      });
    },

    parseXmltvDate(str) {
      // Formato XMLTV padrão: YYYYMMDDHHmmss +ZZZZ
      const m = String(str || '').trim().match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/);
      if (!m) return NaN;
      const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
      if (m[7]) {
        const tz = `${m[7].slice(0, 3)}:${m[7].slice(3, 5)}`;
        return Date.parse(iso + tz);
      }
      return Date.parse(iso + 'Z');
    },

    async fetchAndParse(url, append = false) {
      if (!url) return 0;
      const resp = await smartFetch(url);
      if (!resp.ok) throw new Error(`Falha ao baixar EPG (${resp.status})`);

      let xmlText = '';
      if (url.toLowerCase().endsWith('.gz') && typeof DecompressionStream !== 'undefined' && resp.body) {
        const decompressedStream = resp.body.pipeThrough(new DecompressionStream('gzip'));
        xmlText = await new Response(decompressedStream).text();
      } else {
        xmlText = await resp.text();
      }

      return this.parseXmlString(xmlText, append);
    },

    parseXmlString(xml, append = false) {
      if (!append) this.clear();
      if (!xml) return 0;

      // Parse leve baseado em regex para baixo uso de RAM em XMLTVs grandes na Smart TV
      const channelRe = /<channel\s+id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/channel>/gi;
      let chMatch;
      while ((chMatch = channelRe.exec(xml)) !== null) {
        const id = decodeXmlEntities(chMatch[1]);
        const body = chMatch[2];
        const names = [];
        const nameRe = /<display-name[^>]*>([\s\S]*?)<\/display-name>/gi;
        let nm;
        while ((nm = nameRe.exec(body)) !== null) {
          const clean = decodeXmlEntities(nm[1].trim());
          if (clean) {
            names.push(clean);
            if (!this.channelNameIndex.has(normalizeKey(clean))) {
              this.channelNameIndex.set(normalizeKey(clean), id);
            }
          }
        }
        if (!this.channelNameIndex.has(normalizeKey(id))) {
          this.channelNameIndex.set(normalizeKey(id), id);
        }
        if (!this.channelsById.has(id)) {
          this.channelsById.set(id, { id, displayNames: names });
        }
      }

      const progRe = /<programme\s+([^>]+)>([\s\S]*?)<\/programme>/gi;
      let pMatch;
      let count = 0;
      const seenKeys = new Set();

      if (append) {
        this.programmesByChannel.forEach((arr, chId) => {
          arr.forEach((p) => seenKeys.add(`${chId}|${p.start}|${p.stop}`));
        });
      }

      while ((pMatch = progRe.exec(xml)) !== null) {
        const attrs = pMatch[1];
        const body = pMatch[2];

        const startStr = (attrs.match(/start=["']([^"']+)["']/i) || [])[1];
        const stopStr = (attrs.match(/stop=["']([^"']+)["']/i) || [])[1];
        const channelId = decodeXmlEntities((attrs.match(/channel=["']([^"']+)["']/i) || [])[1] || '');

        if (!channelId || !startStr || !stopStr) continue;
        const start = this.parseXmltvDate(startStr);
        const stop = this.parseXmltvDate(stopStr);
        if (!Number.isFinite(start) || !Number.isFinite(stop)) continue;

        const dedupKey = `${channelId}|${start}|${stop}`;
        if (append && seenKeys.has(dedupKey)) continue;
        if (append) seenKeys.add(dedupKey);

        const titleMatch = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const descMatch = body.match(/<desc[^>]*>([\s\S]*?)<\/desc>/i);
        const subMatch = body.match(/<sub-title[^>]*>([\s\S]*?)<\/sub-title>/i);

        const title = titleMatch ? decodeXmlEntities(titleMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim()) : 'Sem título';
        const descRaw = descMatch ? descMatch[1] : subMatch ? subMatch[1] : '';
        const desc = decodeXmlEntities(descRaw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim());

        if (!this.programmesByChannel.has(channelId)) {
          this.programmesByChannel.set(channelId, []);
        }
        this.programmesByChannel.get(channelId).push({ channelId, title, desc, start, stop });
        count++;
      }

      this.programmesByChannel.forEach((arr) => arr.sort((a, b) => a.start - b.start));
      return count;
    },

    resolveChannelId(item) {
      if (!item) return null;
      if (item.tvgId && this.programmesByChannel.has(item.tvgId)) {
        return item.tvgId;
      }
      const normId = normalizeKey(item.tvgId);
      if (normId && this.channelNameIndex.has(normId)) {
        return this.channelNameIndex.get(normId);
      }
      const normName = normalizeKey(item.tvgName || item.title);
      if (normName && this.channelNameIndex.has(normName)) {
        return this.channelNameIndex.get(normName);
      }
      // Correspondência parcial aproximada pelo nome do canal
      for (const [key, mappedId] of this.channelNameIndex.entries()) {
        if (normName && (key.includes(normName) || normName.includes(key))) {
          return mappedId;
        }
      }
      return null;
    },

    getProgrammes(item) {
      const resolvedId = this.resolveChannelId(item);
      if (!resolvedId) return [];
      return this.programmesByChannel.get(resolvedId) || [];
    },

    getNowAndNext(item, nowMs = Date.now()) {
      const list = this.getProgrammes(item);
      if (!list.length) return { now: null, next: null, progress: 0 };

      let nowProg = null;
      let nextProg = null;

      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (nowMs >= p.start && nowMs < p.stop) {
          nowProg = p;
          nextProg = list[i + 1] || null;
          break;
        }
        if (p.start > nowMs && !nextProg) {
          nextProg = p;
          break;
        }
      }

      let progress = 0;
      if (nowProg) {
        const total = Math.max(1, nowProg.stop - nowProg.start);
        progress = Math.min(100, Math.max(0, Math.round(((nowMs - nowProg.start) / total) * 100)));
      }

      return { now: nowProg, next: nextProg, progress };
    }
  };

  /* ========================================================================
     8. Player Universal Modular (HLS, MPEG-DASH, TS, MP4, WebM, MKV)
     ======================================================================== */

  const MediaPlayer = {
    isOpen: false,
    currentItem: null,
    seriesContext: null, // { seriesItem, episodes, episodeIndex }
    watchedMarkedForCurrent: false,
    hlsInstance: null,
    dashInstance: null,
    mpegtsInstance: null,
    osdTimer: null,
    progressTimer: null,
    loadTimeout: null,

    open(item, overrideUrl, seriesContext) {
      if (!item) return;
      const streamUrl = overrideUrl || item.url;
      if (!streamUrl) {
        showToast('Nenhuma URL de reprodução disponível para este título.');
        return;
      }

      if (!this.isOpen) {
        AppState.lastFocusBeforePlayer = NavManager.currentFocusEl;
      }
      this.destroyEngines();

      this.currentItem = item;
      this.seriesContext = seriesContext || null;
      this.watchedMarkedForCurrent = false;
      this.isOpen = true;
      RecentStore.record(item, seriesContext);

      const overlay = $('player-overlay');
      const video = $('video-element');
      const buffering = $('player-buffering');
      const statusText = $('player-status-text');
      const spinner = buffering.querySelector('.player-spinner');
      if (spinner) spinner.hidden = false;

      $('player-title').textContent = item.title;
      $('player-meta').textContent = `${item.group} · ${item.resolution || 'HD'}`;

      const isLive = item.type === 'live';
      $('player-live-indicator').hidden = !isLive;
      $('player-epg-panel').hidden = !isLive;
      $('player-vod-bar').hidden = isLive;
      $('player-rw-btn').hidden = isLive;
      $('player-ff-btn').hidden = isLive;
      $('player-ch-prev').hidden = !isLive;
      $('player-ch-next').hidden = !isLive;

      this.renderEpisodesStrip();
      this.syncFavButton();

      overlay.hidden = false;
      buffering.hidden = false;
      statusText.textContent = isLive ? 'Conectando ao canal...' : 'Carregando vídeo...';

      this.updateLiveEpgOsd();
      this.loadStream(video, getPlayableStreamUrl(streamUrl), streamUrl);
      this.showOsd();

      clearInterval(this.progressTimer);
      this.progressTimer = setInterval(() => {
        if (this.currentItem && this.currentItem.type === 'live') {
          this.updateLiveEpgOsd();
        } else {
          this.updateVodProgress();
        }
      }, 1000);

      // Foca botão Play/Pause ao abrir
      NavManager.focusElement($('player-playpause-btn'));
    },

    renderEpisodesStrip() {
      const strip = $('player-episodes-strip');
      const track = $('player-episodes-track');
      const labelEl = $('player-episodes-label');
      if (!strip || !track) return;

      const ctx = this.seriesContext;
      if (!ctx || !Array.isArray(ctx.episodes) || ctx.episodes.length <= 1) {
        strip.hidden = true;
        track.innerHTML = '';
        return;
      }

      const curEp = ctx.episodes[ctx.episodeIndex];
      const seasonLabel = curEp && curEp.season ? `Temporada ${curEp.season}` : 'Episódios';
      if (labelEl) {
        labelEl.textContent = `${seasonLabel} · ${ctx.episodes.length} episódios`;
      }

      track.innerHTML = '';
      const frag = document.createDocumentFragment();
      let currentBtn = null;

      ctx.episodes.forEach((ep, idx) => {
        const isCurrent = idx === ctx.episodeIndex;
        const isWatched = WatchedStore.isWatched(ctx.seriesItem, ep);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `player-ep-card focusable${isCurrent ? ' is-current' : ''}${isWatched ? ' is-watched' : ''}`;
        btn.dataset.focusZone = 'player';
        btn.dataset.epIndex = String(idx);

        const thumbSrc = ep.thumb || (ctx.seriesItem && (ctx.seriesItem.backdrop || ctx.seriesItem.logo)) || '';
        const epCode = `T${escapeHtml(ep.season || '1')} · E${String(ep.episodeNum || idx + 1).padStart(2, '0')}`;

        btn.innerHTML = `
          <div class="player-ep-card__thumb-wrap">
            ${thumbSrc ? `<img class="player-ep-card__img" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(ep.title)}" loading="lazy" referrerpolicy="no-referrer" />` : ''}
            <div class="player-ep-card__fallback" ${thumbSrc ? 'hidden' : ''}>${epCode}</div>
            ${isCurrent ? '<span class="player-ep-card__tag">Assistindo</span>' : ''}
            ${isWatched ? '<span class="watched-badge">✓ Assistido</span>' : ''}
          </div>
          <div class="player-ep-card__body">
            <span class="player-ep-card__num">${epCode}</span>
            <span class="player-ep-card__title">${escapeHtml(ep.title)}</span>
          </div>
        `;

        const imgEl = btn.querySelector('.player-ep-card__img');
        const fallbackEl = btn.querySelector('.player-ep-card__fallback');
        if (imgEl && fallbackEl) {
          imgEl.addEventListener('error', () => {
            imgEl.hidden = true;
            fallbackEl.hidden = false;
          });
        }

        btn.addEventListener('click', () => {
          this.switchEpisode(idx);
        });

        if (isCurrent) currentBtn = btn;
        frag.appendChild(btn);
      });

      track.appendChild(frag);
      strip.hidden = false;

      // Centraliza a faixa no episódio atual para exibir anteriores e próximos logo acima
      if (currentBtn) {
        setTimeout(() => {
          try {
            currentBtn.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'center' });
          } catch (e) {}
        }, 0);
      }
    },

    switchEpisode(epIdx) {
      const ctx = this.seriesContext;
      if (!ctx || !Array.isArray(ctx.episodes) || !ctx.episodes[epIdx]) return;
      const ep = ctx.episodes[epIdx];
      if (!ep.url) {
        showToast('URL deste episódio indisponível.');
        return;
      }
      const nextCtx = {
        seriesItem: ctx.seriesItem,
        episodes: ctx.episodes,
        episodeIndex: epIdx
      };
      showToast(`Reproduzindo: ${ep.title}`);
      this.open(
        {
          ...ctx.seriesItem,
          title: `${ctx.seriesItem.title} — ${ep.title}`
        },
        ep.url,
        nextCtx
      );
    },

    markCurrentEpisodeWatched() {
      const ctx = this.seriesContext;
      if (!ctx || !Array.isArray(ctx.episodes)) return;
      const ep = ctx.episodes[ctx.episodeIndex];
      if (!ep) return;
      this.watchedMarkedForCurrent = true;
      const changed = WatchedStore.markWatched(ctx.seriesItem, ep);
      if (changed) {
        const card = document.querySelector(`#player-episodes-track .player-ep-card[data-ep-index="${ctx.episodeIndex}"]`);
        if (card) {
          card.classList.add('is-watched');
          const thumbWrap = card.querySelector('.player-ep-card__thumb-wrap');
          if (thumbWrap && !thumbWrap.querySelector('.watched-badge')) {
            const badge = document.createElement('span');
            badge.className = 'watched-badge';
            badge.textContent = '✓ Assistido';
            thumbWrap.appendChild(badge);
          }
        }
      }
    },

    showErrorState(message) {
      clearTimeout(this.loadTimeout);
      const buffering = $('player-buffering');
      const statusText = $('player-status-text');
      const spinner = buffering.querySelector('.player-spinner');
      if (spinner) spinner.hidden = true;
      buffering.hidden = false;
      statusText.textContent = message;
    },

    hideBuffering() {
      clearTimeout(this.loadTimeout);
      const buffering = $('player-buffering');
      const spinner = buffering.querySelector('.player-spinner');
      if (spinner) spinner.hidden = false;
      buffering.hidden = true;
    },

    attemptPlay(video) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          if (err && err.name === 'NotAllowedError') {
            video.muted = true;
            $('player-mute-label').textContent = 'Sem Áudio (Clique para ativar)';
            video.play().catch(() => {
              this.hideBuffering();
              this.syncPlayPauseIcons();
            });
          }
        });
      }
    },

    loadStream(video, url, rawOriginalUrl = url, opts = {}) {
      const {
        retriedViaProxy = false,
        forceHls = false,
        triedHlsFallback = false,
        triedMp4Fallback = false
      } = typeof opts === 'boolean' ? { retriedViaProxy: opts } : opts;

      const lower = rawOriginalUrl.toLowerCase();
      const isLive = Boolean(this.currentItem && this.currentItem.type === 'live');
      const mediaNoun = isLive ? 'canal' : (this.seriesContext ? 'episódio' : 'filme');
      const buffering = $('player-buffering');
      const statusText = $('player-status-text');
      const spinner = buffering.querySelector('.player-spinner');
      if (spinner) spinner.hidden = false;

      if (!isTizenDeviceEnv() && /^(rtmp|rtsp|udp|mms):\/\//i.test(rawOriginalUrl)) {
        this.destroyEngines();
        this.showErrorState('Protocolo RTMP/RTSP/UDP não é reproduzível no navegador (suportado diretamente na Smart TV Samsung).');
        return;
      }

      const timeoutMs = isLive ? 22000 : 38000;
      clearTimeout(this.loadTimeout);
      this.loadTimeout = setTimeout(() => {
        if (!this.isOpen || buffering.hidden) return;
        if (video.readyState >= 2 || (video.currentTime && video.currentTime > 0)) {
          this.hideBuffering();
          this.syncPlayPauseIcons();
          return;
        }
        this.destroyEngines();
        this.showErrorState(
          isBrowserPreviewEnv()
            ? `Tempo esgotado ao conectar ao ${mediaNoun}. O servidor pode estar lento ou bloqueando conexões em nuvem.`
            : `Tempo esgotado ao carregar o ${mediaNoun}. Verifique a rede ou tente outro título.`
        );
      }, timeoutMs);

      const onPlaybackReady = () => {
        this.hideBuffering();
        this.syncPlayPauseIcons();
      };

      video.preload = 'auto';
      video.onplaying = onPlaybackReady;
      video.onloadedmetadata = () => {
        if (!isLive) {
          this.updateVodProgress();
        }
      };
      video.onloadeddata = () => {
        if (video.readyState >= 2 && !video.paused) {
          onPlaybackReady();
        }
      };
      video.oncanplay = () => {
        if (!video.paused) {
          onPlaybackReady();
        } else {
          this.attemptPlay(video);
        }
      };
      video.oncanplaythrough = () => {
        if (!video.paused) {
          onPlaybackReady();
        }
      };
      video.ontimeupdate = () => {
        if (!buffering.hidden && (video.currentTime > 0.05 || (video.readyState >= 2 && !video.paused))) {
          onPlaybackReady();
        }
        if (this.seriesContext && !this.watchedMarkedForCurrent && video.currentTime > 0) {
          const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
          if (video.currentTime >= 15 || (dur > 0 && video.currentTime / dur >= 0.7)) {
            this.markCurrentEpisodeWatched();
          }
        }
      };
      video.onended = () => {
        if (this.seriesContext) {
          this.markCurrentEpisodeWatched();
          const nextIdx = this.seriesContext.episodeIndex + 1;
          if (nextIdx < this.seriesContext.episodes.length) {
            this.showOsd();
            showToast('Episódio concluído! Selecione o próximo acima.');
          }
        }
      };
      video.onwaiting = () => {
        if (spinner) spinner.hidden = false;
        buffering.hidden = false;
        statusText.textContent = 'Carregando buffer...';
      };

      const tryProxyOrFallback = (fallbackMessage) => {
        if (!retriedViaProxy && isBrowserPreviewEnv() && !url.startsWith('/api/stream')) {
          this.destroyEngines();
          this.loadStream(video, `/api/stream?url=${encodeURIComponent(rawOriginalUrl)}`, rawOriginalUrl, {
            retriedViaProxy: true,
            forceHls,
            triedHlsFallback,
            triedMp4Fallback
          });
          return true;
        }
        if (!isLive && !triedMp4Fallback && /\.(mkv|avi|mov)(\?|$)/i.test(rawOriginalUrl)) {
          const mp4Url = rawOriginalUrl.replace(/\.(mkv|avi|mov)(\?|$)/i, '.mp4$2');
          this.destroyEngines();
          this.loadStream(video, getPlayableStreamUrl(mp4Url), mp4Url, {
            retriedViaProxy: mp4Url.startsWith('/api/stream'),
            forceHls: false,
            triedHlsFallback,
            triedMp4Fallback: true
          });
          return true;
        }
        if (!triedHlsFallback) {
          if (/\.ts(\?|$)/i.test(rawOriginalUrl) || /[?&]output=(ts|mpegts)\b/i.test(rawOriginalUrl)) {
            const m3u8Url = rawOriginalUrl
              .replace(/\.ts(\?|$)/i, '.m3u8$1')
              .replace(/([?&]output=)(ts|mpegts)\b/i, '$1m3u8');
            this.destroyEngines();
            this.loadStream(video, getPlayableStreamUrl(m3u8Url), m3u8Url, {
              retriedViaProxy: m3u8Url.startsWith('/api/stream'),
              forceHls: true,
              triedHlsFallback: true,
              triedMp4Fallback
            });
            return true;
          }
          if (!forceHls && isLive) {
            this.destroyEngines();
            this.loadStream(video, getPlayableStreamUrl(rawOriginalUrl), rawOriginalUrl, {
              retriedViaProxy,
              forceHls: true,
              triedHlsFallback: true,
              triedMp4Fallback
            });
            return true;
          }
        }
        this.destroyEngines();
        this.showErrorState(fallbackMessage);
        return false;
      };

      video.onerror = () => {
        const errCode = video.error ? video.error.code : 0;
        let msg = `Não foi possível reproduzir este ${mediaNoun} (formato não suportado ou servidor indisponível).`;
        if (errCode === 2) {
          msg = `Erro de rede ao conectar ao ${mediaNoun}. Verifique sua conexão.`;
        } else if (errCode === 3 || errCode === 4) {
          msg = `Formato de vídeo/áudio deste ${mediaNoun} não suportado pelo reprodutor HTML5 da TV.`;
        }
        tryProxyOrFallback(msg);
      };

      const isHlsHint = forceHls || lower.includes('.m3u8') || /[?&]output=(m3u8|hls)\b/i.test(lower);
      const isDashHint = lower.includes('.mpd');
      const isExplicitVod = /\.(mp4|mkv|webm|mov|avi|m4v)(\?|$)/i.test(lower);
      const isTsOrUnknownLive = !isHlsHint && !isDashHint && !isExplicitVod && (
        /\.ts(\?|$)/i.test(lower) ||
        /[?&]output=(ts|mpegts)\b/i.test(lower) ||
        isLive
      );

      if (isHlsHint) {
        if (window.Hls && window.Hls.isSupported()) {
          let networkRecoveryCount = 0;
          let mediaRecoveryCount = 0;

          this.hlsInstance = new window.Hls({
            enableWorker: true,
            lowLatencyMode: false,
            backBufferLength: 30,
            manifestLoadingTimeOut: 15000,
            levelLoadingTimeOut: 15000,
            fragLoadingTimeOut: 15000
          });
          this.hlsInstance.loadSource(url);
          this.hlsInstance.attachMedia(video);
          this.hlsInstance.on(window.Hls.Events.MANIFEST_PARSED, () => {
            this.attemptPlay(video);
          });
          this.hlsInstance.on(window.Hls.Events.FRAG_BUFFERED, () => {
            if (!video.paused && video.readyState >= 2) {
              onPlaybackReady();
            }
          });
          this.hlsInstance.on(window.Hls.Events.ERROR, (_event, data) => {
            if (!data || !data.fatal) return;

            if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
              if (!retriedViaProxy && isBrowserPreviewEnv() && !url.startsWith('/api/stream')) {
                this.destroyEngines();
                this.loadStream(video, `/api/stream?url=${encodeURIComponent(rawOriginalUrl)}`, rawOriginalUrl, {
                  retriedViaProxy: true,
                  forceHls: true,
                  triedHlsFallback,
                  triedMp4Fallback
                });
                return;
              }
              if (networkRecoveryCount < 1) {
                networkRecoveryCount++;
                this.hlsInstance.startLoad();
                return;
              }
              this.destroyEngines();
              this.showErrorState(`Servidor indisponível ao carregar este ${mediaNoun}.`);
            } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveryCount < 2) {
              mediaRecoveryCount++;
              this.hlsInstance.recoverMediaError();
            } else {
              this.destroyEngines();
              this.showErrorState('Erro ao decodificar o stream HLS.');
            }
          });
          return;
        }
        // Fallback nativo (Tizen WebKit / Safari)
        video.src = url;
        video.load();
        this.attemptPlay(video);
        return;
      }

      if (isDashHint) {
        if (window.dashjs) {
          this.dashInstance = window.dashjs.MediaPlayer().create();
          this.dashInstance.on(window.dashjs.MediaPlayer.events.ERROR, () => {
            tryProxyOrFallback('Não foi possível carregar o stream MPEG-DASH.');
          });
          this.dashInstance.on(window.dashjs.MediaPlayer.events.CAN_PLAY, () => {
            this.attemptPlay(video);
          });
          this.dashInstance.initialize(video, url, true);
          return;
        }
        this.showErrorState('Motor MPEG-DASH indisponível offline.');
        return;
      }

      // Streams MPEG-TS (.ts) ou canais ao vivo sem extensão explícita
      if (isTsOrUnknownLive && window.mpegts && window.mpegts.isSupported()) {
        const absoluteStreamUrl = url.startsWith('/') ? new URL(url, location.origin).toString() : url;
        this.mpegtsInstance = window.mpegts.createPlayer(
          {
            type: 'mpegts',
            isLive: true,
            url: absoluteStreamUrl
          },
          {
            enableWorker: false,
            liveBufferLatencyChasing: false,
            autoCleanupSourceBuffer: true
          }
        );
        this.mpegtsInstance.on(window.mpegts.Events.ERROR, () => {
          tryProxyOrFallback('Canal indisponível ou formato incompatível no reprodutor.');
        });
        this.mpegtsInstance.attachMediaElement(video);
        this.mpegtsInstance.load();
        this.attemptPlay(video);
        return;
      }

      // MP4, WebM, MKV, ou reprodução direta na Smart TV Tizen
      video.src = url;
      video.load();
      this.attemptPlay(video);
    },

    updateLiveEpgOsd() {
      if (!this.currentItem || this.currentItem.type !== 'live') return;
      const { now, next, progress } = EPGStore.getNowAndNext(this.currentItem);

      $('player-epg-now-title').textContent = now ? now.title : 'Programação Ao Vivo';
      const nowDescEl = $('player-epg-now-desc');
      if (nowDescEl) {
        const nowDesc = now && now.desc ? String(now.desc).trim() : '';
        nowDescEl.textContent = nowDesc;
        nowDescEl.hidden = !nowDesc;
      }
      $('player-epg-now-time').textContent = now ? `${formatTimeHM(now.start)} — ${formatTimeHM(now.stop)}` : 'Transmissão contínua';
      $('player-epg-now-pct').textContent = `${progress}%`;
      $('player-epg-progress').style.width = `${progress}%`;

      $('player-epg-next-title').textContent = next ? next.title : 'Sem informação seguinte';
      const nextDescEl = $('player-epg-next-desc');
      if (nextDescEl) {
        const nextDesc = next && next.desc ? String(next.desc).trim() : '';
        nextDescEl.textContent = nextDesc;
        nextDescEl.hidden = !nextDesc;
      }
      $('player-epg-next-time').textContent = next ? `${formatTimeHM(next.start)} — ${formatTimeHM(next.stop)}` : '--:--';
    },

    updateVodProgress() {
      const video = $('video-element');
      const cur = video.currentTime || 0;
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      $('player-current-time').textContent = formatDurationSeconds(cur);
      $('player-duration').textContent = formatDurationSeconds(dur);
      const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
      $('player-seekbar-fill').style.width = `${pct}%`;
    },

    togglePlayPause() {
      const video = $('video-element');
      if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
      this.syncPlayPauseIcons();
      this.showOsd();
    },

    syncPlayPauseIcons() {
      const video = $('video-element');
      const paused = video.paused;
      $('player-icon-pause').hidden = paused;
      $('player-icon-play').hidden = !paused;
      $('player-playpause-label').textContent = paused ? 'Reproduzir' : 'Pausar';
    },

    seekBy(deltaSeconds) {
      const video = $('video-element');
      if (!this.currentItem || this.currentItem.type === 'live') return;
      const target = Math.max(0, Math.min(video.duration || Infinity, (video.currentTime || 0) + deltaSeconds));
      video.currentTime = target;
      this.updateVodProgress();
      this.showOsd();
    },

    toggleMute() {
      const video = $('video-element');
      video.muted = !video.muted;
      $('player-mute-label').textContent = video.muted ? 'Sem Áudio' : 'Áudio Ativo';
      this.showOsd();
    },

    getFavoriteTargetItem() {
      if (this.seriesContext && this.seriesContext.seriesItem) {
        return this.seriesContext.seriesItem;
      }
      return this.currentItem;
    },

    syncFavButton() {
      const btn = $('player-fav-btn');
      const label = $('player-fav-label');
      const target = this.getFavoriteTargetItem();
      if (!btn || !label || !target) return;
      const isFav = FavoritesStore.isFavorite(target);
      btn.classList.toggle('btn--fav-active', isFav);
      label.textContent = isFav ? '★ Favorito' : '☆ Favoritar';
    },

    toggleFavoriteCurrent() {
      const target = this.getFavoriteTargetItem();
      if (!target) return;
      toggleFavoriteWithFeedback(target);
      this.syncFavButton();
      this.showOsd();
    },

    zapChannel(step) {
      const liveChannels = AppState.items.filter((i) => i.type === 'live');
      if (liveChannels.length <= 1 || !this.currentItem) return;
      const idx = liveChannels.findIndex((c) => c.id === this.currentItem.id);
      const nextIdx = (idx + step + liveChannels.length) % liveChannels.length;
      const nextChannel = liveChannels[nextIdx];
      showToast(`Sintonizando: ${nextChannel.title}`);
      this.open(nextChannel);
    },

    showOsd() {
      if (!this.isOpen) return;
      const osd = $('player-osd');
      osd.classList.remove('is-hidden');
      clearTimeout(this.osdTimer);
      const hideDelay = this.seriesContext ? 5000 : 3500;
      this.osdTimer = setTimeout(() => {
        if (this.isOpen) {
          osd.classList.add('is-hidden');
        }
      }, hideDelay);
    },

    isOsdVisible() {
      return !$('player-osd').classList.contains('is-hidden');
    },

    destroyEngines() {
      clearTimeout(this.loadTimeout);
      if (this.hlsInstance) {
        try { this.hlsInstance.destroy(); } catch (e) {}
        this.hlsInstance = null;
      }
      if (this.dashInstance) {
        try { this.dashInstance.reset(); } catch (e) {}
        this.dashInstance = null;
      }
      if (this.mpegtsInstance) {
        try {
          this.mpegtsInstance.pause();
          this.mpegtsInstance.unload();
          this.mpegtsInstance.detachMediaElement();
          this.mpegtsInstance.destroy();
        } catch (e) {}
        this.mpegtsInstance = null;
      }
      const video = $('video-element');
      if (video) {
        video.pause();
        video.onplaying = null;
        video.onloadedmetadata = null;
        video.onloadeddata = null;
        video.oncanplay = null;
        video.oncanplaythrough = null;
        video.ontimeupdate = null;
        video.onended = null;
        video.onwaiting = null;
        video.onerror = null;
        video.removeAttribute('src');
        video.load();
      }
    },

    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.seriesContext = null;
      clearTimeout(this.osdTimer);
      clearInterval(this.progressTimer);
      this.destroyEngines();
      $('player-overlay').hidden = true;
      $('player-buffering').hidden = true;
      const strip = $('player-episodes-strip');
      if (strip) strip.hidden = true;

      if (AppState.view === 'home') {
        renderHomeCarousels();
      } else if (
        AppState.view === 'details' &&
        AppState.selectedDetailsItem &&
        AppState.selectedDetailsItem.type === 'series' &&
        Array.isArray(AppState.selectedDetailsItem.episodes) &&
        AppState.selectedDetailsItem.episodes.length
      ) {
        renderEpisodesSelector($('details-episodes'), AppState.selectedDetailsItem, AppState.selectedDetailsItem.episodes);
      }

      if (AppState.lastFocusBeforePlayer && document.contains(AppState.lastFocusBeforePlayer) && !AppState.lastFocusBeforePlayer.closest('[hidden]')) {
        NavManager.focusElement(AppState.lastFocusBeforePlayer);
      } else {
        NavManager.focusFirstInView();
      }
    }
  };

  /* ========================================================================
     9. Gerenciador de Fontes & Persistência (localStorage)
     ======================================================================== */

  const SourceManager = {
    epgBuildToken: 0,

    init() {
      try {
        const storedRaw = localStorage.getItem(STORAGE_SOURCES_KEY);
        const raw = storedRaw !== null ? storedRaw : localStorage.getItem(LEGACY_STORAGE_SOURCES_KEY);
        const legacyActive =
          localStorage.getItem(STORAGE_ACTIVE_KEY) ||
          localStorage.getItem(LEGACY_STORAGE_ACTIVE_KEY) ||
          'default-demo';
        const storedDemoFlag = localStorage.getItem(STORAGE_DEMO_ENABLED_KEY);
        const demoFlag = storedDemoFlag !== null
          ? storedDemoFlag
          : localStorage.getItem(LEGACY_STORAGE_DEMO_ENABLED_KEY);

        const parsed = raw ? JSON.parse(raw) : [];
        AppState.sources = Array.isArray(parsed)
          ? parsed.map((src) => ({
            ...src,
            enabled: typeof src.enabled === 'boolean' ? src.enabled : src.id === legacyActive
          }))
          : [];

        if (demoFlag === 'true' || demoFlag === 'false') {
          AppState.demoEnabled = demoFlag === 'true';
        } else {
          const hasAnyEnabledSource = AppState.sources.some((s) => s.enabled);
          AppState.demoEnabled = !hasAnyEnabledSource || legacyActive === 'default-demo';
        }
      } catch (e) {
        AppState.sources = [];
        AppState.demoEnabled = true;
      }
    },

    saveToStorage() {
      try {
        const persistableSources = AppState.sources.filter((s) => !s.ephemeral);
        localStorage.setItem(STORAGE_SOURCES_KEY, JSON.stringify(persistableSources));
        localStorage.setItem(STORAGE_DEMO_ENABLED_KEY, String(Boolean(AppState.demoEnabled)));
        const firstEnabled = persistableSources.find((s) => s.enabled);
        AppState.activeSourceId = firstEnabled ? firstEnabled.id : (AppState.demoEnabled ? 'default-demo' : '');
        localStorage.setItem(STORAGE_ACTIVE_KEY, AppState.activeSourceId);
      } catch (e) {
        showToast('Espaço de armazenamento local cheio para salvar lista completa.');
      }
    },

    setFeedback(msg, type) {
      const el = $('sources-feedback');
      if (!el) return;
      el.textContent = msg || '';
      el.classList.remove('is-error', 'is-success');
      if (type === 'error') el.classList.add('is-error');
      if (type === 'success') el.classList.add('is-success');
    },

    formatLoadError(sourceName, err) {
      const msg = err && err.message ? err.message : 'Erro desconhecido';
      let hint = '';
      if (err && err.name === 'TypeError') {
        hint = ' (No navegador, o servidor pode bloquear CORS; na Smart TV Samsung o acesso direto é liberado).';
      } else if (/404|403/.test(msg) && isBrowserPreviewEnv()) {
        hint = ' — Verifique URL/porta e credenciais, ou se o servidor IPTV bloqueia acessos via proxy em nuvem (na TV Samsung o acesso usa o IP da sua rede).';
      }
      return `Falha ao carregar "${sourceName}": ${msg}${hint}`;
    },

    stampSourceItems(source, items, xtreamConfig = null) {
      return items.map((item) => ({
        ...item,
        id: `${source.id}::${item.id}`,
        _sourceId: source.id,
        _sourceName: source.name,
        _xtreamConfig: xtreamConfig
      }));
    },

    async fetchSourcePayload(source) {
      let rawItems = [];
      let epgUrl = '';
      let xtreamConfig = null;

      if (source.kind === 'm3u-url') {
        const resp = await smartFetch(source.m3uUrl);
        if (!resp.ok) throw new Error(`Erro HTTP ${resp.status} ao baixar playlist.`);
        const text = await resp.text();
        const parsed = M3UParser.parse(text);
        if (!parsed.items.length) throw new Error('Nenhum canal ou mídia válida encontrada na lista M3U.');
        rawItems = parsed.items;
        epgUrl = source.epgUrl || parsed.epgUrl || '';
      } else if (source.kind === 'm3u-file') {
        const parsed = M3UParser.parse(source.rawContent || '');
        if (!parsed.items.length) throw new Error('Arquivo M3U sem itens válidos.');
        rawItems = parsed.items;
        epgUrl = source.epgUrl || parsed.epgUrl || '';
      } else if (source.kind === 'xtream') {
        const result = await XtreamClient.loadCatalog(source);
        if (!result.items.length) throw new Error('Servidor Xtream retornou catálogo vazio.');
        rawItems = result.items;
        epgUrl = result.xmltvUrl || '';
        xtreamConfig = {
          host: result.resolvedHost || source.host,
          username: source.username,
          password: source.password
        };
      } else {
        throw new Error('Tipo de fonte não suportado.');
      }

      const payload = {
        items: this.stampSourceItems(source, rawItems, xtreamConfig),
        epgUrl,
        xtreamConfig
      };
      AppState.sourceCache.set(source.id, payload);
      return payload;
    },

    refreshVisibleEpgViews() {
      if (AppState.view === 'home') {
        renderHero();
        renderHomeCarousels();
      } else if (AppState.view === 'epg') {
        renderEpgView();
      } else if (AppState.view === 'live') {
        renderCatalogView('live');
      } else if (AppState.view === 'search') {
        renderSearchResults();
      }
    },

    async rebuildCombinedCatalog({ reloadEpg = true } = {}) {
      const enabledSources = AppState.sources.filter((s) => s.enabled);
      const combinedItems = [];
      const epgUrls = [];
      let fallbackXtream = null;

      enabledSources.forEach((src) => {
        const cached = AppState.sourceCache.get(src.id);
        if (cached && Array.isArray(cached.items)) {
          for (let i = 0; i < cached.items.length; i++) {
            combinedItems.push(cached.items[i]);
          }
          if (cached.epgUrl && !epgUrls.includes(cached.epgUrl)) {
            epgUrls.push(cached.epgUrl);
          }
          if (!fallbackXtream && cached.xtreamConfig) {
            fallbackXtream = cached.xtreamConfig;
          }
        }
      });

      let demoEpgMap = null;
      if (AppState.demoEnabled) {
        const demo = DefaultCatalog.build();
        for (let i = 0; i < demo.items.length; i++) {
          combinedItems.push({
            ...demo.items[i],
            _sourceId: 'default-demo',
            _sourceName: 'Catálogo Demonstração Padrão'
          });
        }
        demoEpgMap = demo.programmesByChannel;
      }

      AppState.activeXtreamConfig = fallbackXtream;

      if (reloadEpg) {
        const token = ++this.epgBuildToken;
        EPGStore.clear();
        if (demoEpgMap) {
          EPGStore.loadPrebuilt(demoEpgMap, true);
        }
        if (epgUrls.length) {
          promiseAllSettled(epgUrls.map((u) => EPGStore.fetchAndParse(u, true))).then((results) => {
            if (token !== this.epgBuildToken) return;
            const loadedAny = results.some((r) => r.status === 'fulfilled' && r.value > 0);
            if (loadedAny) {
              this.refreshVisibleEpgViews();
            }
          });
        }
      }

      applyCatalog(combinedItems);
      this.renderSavedList();
    },

    async loadActiveSources() {
      const enabledSources = AppState.sources.filter((s) => s.enabled);
      if (!enabledSources.length && !AppState.demoEnabled) {
        this.rebuildCombinedCatalog();
        return;
      }

      if (enabledSources.length) {
        const results = await promiseAllSettled(
          enabledSources.map((src) => this.fetchSourcePayload(src))
        );
        const failedNames = [];
        results.forEach((res, idx) => {
          if (res.status === 'rejected') {
            enabledSources[idx].enabled = false;
            failedNames.push(enabledSources[idx].name);
          }
        });
        if (failedNames.length) {
          const stillHasEnabled = AppState.sources.some((s) => s.enabled);
          if (!stillHasEnabled && !AppState.demoEnabled) {
            AppState.demoEnabled = true;
          }
          this.saveToStorage();
          showToast(`Não foi possível carregar: ${failedNames.join(', ')}`);
        }
      }

      this.rebuildCombinedCatalog();
    },

    activateDefaultDemo() {
      AppState.demoEnabled = true;
      this.saveToStorage();
      this.rebuildCombinedCatalog();
    },

    async toggleSource(id) {
      if (id === 'default-demo') {
        AppState.demoEnabled = !AppState.demoEnabled;
        this.saveToStorage();
        await this.rebuildCombinedCatalog();
        const stateText = AppState.demoEnabled ? 'ativado' : 'desativado';
        this.setFeedback(`Catálogo Demonstração Padrão ${stateText}. Total ativo: ${AppState.items.length} itens.`, 'success');
        showToast(`Catálogo Padrão ${stateText}`);
        return;
      }

      const source = AppState.sources.find((s) => s.id === id);
      if (!source) return;

      const nextState = !source.enabled;
      if (nextState && !AppState.sourceCache.has(source.id)) {
        this.setFeedback(`Carregando "${source.name}"...`);
        try {
          await this.fetchSourcePayload(source);
        } catch (err) {
          source.enabled = false;
          this.saveToStorage();
          this.renderSavedList();
          this.setFeedback(this.formatLoadError(source.name, err), 'error');
          return;
        }
      }

      source.enabled = nextState;
      this.saveToStorage();
      await this.rebuildCombinedCatalog();

      const label = nextState ? 'ativada' : 'desativada';
      this.setFeedback(`Lista "${source.name}" ${label}. Total ativo: ${AppState.items.length} itens.`, 'success');
      showToast(`${source.name}: ${label}`);
    },

    async reloadSource(id) {
      const source = AppState.sources.find((s) => s.id === id);
      if (!source) return;
      this.setFeedback(`Atualizando "${source.name}"...`);
      try {
        await this.fetchSourcePayload(source);
        source.enabled = true;
        this.saveToStorage();
        await this.rebuildCombinedCatalog();
        const cached = AppState.sourceCache.get(source.id);
        const count = cached && cached.items ? cached.items.length : 0;
        this.setFeedback(`Lista "${source.name}" atualizada (${count} itens). Total ativo: ${AppState.items.length} itens.`, 'success');
        showToast(`Atualizada: ${source.name}`);
      } catch (err) {
        this.setFeedback(this.formatLoadError(source.name, err), 'error');
      }
    },

    async toggleAllSources() {
      if (!AppState.sources.length) return;
      const allEnabled = AppState.sources.every((s) => s.enabled);
      const targetState = !allEnabled;

      if (targetState) {
        this.setFeedback('Ativando todas as listas salvas...');
        const uncached = AppState.sources.filter((s) => !AppState.sourceCache.has(s.id));
        const results = await promiseAllSettled(uncached.map((s) => this.fetchSourcePayload(s)));
        const failed = [];
        AppState.sources.forEach((s) => {
          const uIdx = uncached.indexOf(s);
          if (uIdx >= 0 && results[uIdx].status === 'rejected') {
            s.enabled = false;
            failed.push(s.name);
          } else {
            s.enabled = true;
          }
        });
        this.saveToStorage();
        await this.rebuildCombinedCatalog();
        if (failed.length) {
          this.setFeedback(`Listas ativadas, exceto: ${failed.join(', ')}.`, 'error');
        } else {
          this.setFeedback(`Todas as listas ativadas (${AppState.items.length} itens no total).`, 'success');
        }
      } else {
        AppState.sources.forEach((s) => {
          s.enabled = false;
        });
        this.saveToStorage();
        await this.rebuildCombinedCatalog();
        this.setFeedback('Todas as listas personalizadas foram desativadas.', 'success');
      }
    },

    async addAndActivateSource(source, persistInStorage = true) {
      this.setFeedback(`Carregando "${source.name}"...`);
      try {
        const newSource = {
          ...source,
          enabled: true,
          ephemeral: !persistInStorage
        };
        const payload = await this.fetchSourcePayload(newSource);
        if (newSource.ephemeral) {
          newSource.rawContent = '';
        }
        if (persistInStorage) {
          this.addOrUpdateSource(newSource);
        } else {
          AppState.sources.unshift(newSource);
          this.saveToStorage();
        }
        await this.rebuildCombinedCatalog();
        this.setFeedback(
          `Lista "${newSource.name}" adicionada e ativada (${payload.items.length} itens). Total ativo: ${AppState.items.length} itens.`,
          'success'
        );
        showToast(`Lista ativada: ${newSource.name}`);
        return newSource;
      } catch (err) {
        this.setFeedback(this.formatLoadError(source.name, err), 'error');
        throw err;
      }
    },

    addOrUpdateSource(source) {
      const idx = AppState.sources.findIndex((s) => s.id === source.id);
      if (idx >= 0) {
        AppState.sources[idx] = source;
      } else {
        AppState.sources.unshift(source);
      }
      this.saveToStorage();
      this.renderSavedList();
    },

    removeSource(id) {
      AppState.sources = AppState.sources.filter((s) => s.id !== id);
      AppState.sourceCache.delete(id);
      this.saveToStorage();
      this.rebuildCombinedCatalog();
      this.setFeedback('Fonte removida.', 'success');
    },

    renderSavedList() {
      const container = $('saved-sources-list');
      if (!container) return;

      const activeEl = NavManager && NavManager.currentFocusEl;
      let restoreAction = null;
      if (activeEl && container.contains(activeEl)) {
        const id = activeEl.dataset.id || '';
        const cls = activeEl.classList.contains('js-source-reload')
          ? 'js-source-reload'
          : activeEl.classList.contains('js-source-delete')
            ? 'js-source-delete'
            : 'js-source-toggle';
        restoreAction = { id, cls };
      }

      const enabledUserCount = AppState.sources.filter((s) => s.enabled).length;
      const totalActive = enabledUserCount + (AppState.demoEnabled ? 1 : 0);
      const totalSaved = AppState.sources.length + 1;

      const summaryEl = $('sources-active-summary');
      if (summaryEl) {
        summaryEl.textContent = totalActive === 0
          ? 'Nenhuma lista ativa no momento'
          : `${totalActive} ${totalActive === 1 ? 'fonte ativa' : 'fontes ativas'} de ${totalSaved} · ${AppState.items.length} itens`;
      }

      const toggleAllBtn = $('btn-toggle-all-sources');
      if (toggleAllBtn) {
        toggleAllBtn.hidden = AppState.sources.length === 0;
        const allUserEnabled = AppState.sources.length > 0 && AppState.sources.every((s) => s.enabled);
        toggleAllBtn.textContent = allUserEnabled ? 'Desativar Todas' : 'Ativar Todas';
      }

      const userCardsHtml = AppState.sources.map((src) => {
        const isEnabled = Boolean(src.enabled);
        const cached = AppState.sourceCache.get(src.id);
        const countLabel = cached && cached.items ? ` · ${cached.items.length} itens` : '';
        const kindLabel = src.kind === 'xtream' ? 'Xtream Codes API' : src.kind === 'm3u-file' ? 'Arquivo Local M3U' : 'URL M3U / M3U8';
        const sessionLabel = src.ephemeral ? ' · Apenas sessão' : '';
        return `
          <div class="source-item ${isEnabled ? 'is-active' : 'is-disabled'}" data-source-id="${escapeHtml(src.id)}">
            <div class="source-item__top">
              <span class="source-item__name">${escapeHtml(src.name)}</span>
              <span class="source-item__status">${isEnabled ? 'Ativa' : 'Desativada'}</span>
            </div>
            <p class="source-item__meta">${escapeHtml(kindLabel)}${src.epgUrl ? ' · Com EPG XMLTV' : ''}${countLabel}${sessionLabel}</p>
            <div class="source-item__actions">
              <button type="button" class="btn btn--glass btn--sm focusable js-source-toggle ${isEnabled ? 'btn--toggle-on' : ''}" data-id="${escapeHtml(src.id)}" data-focus-zone="modal" aria-pressed="${isEnabled ? 'true' : 'false'}">
                ${isEnabled ? 'Desativar' : 'Ativar'}
              </button>
              ${src.ephemeral ? '' : `<button type="button" class="btn btn--glass btn--sm focusable js-source-reload" data-id="${escapeHtml(src.id)}" data-focus-zone="modal">Atualizar</button>`}
              <button type="button" class="btn btn--glass btn--sm focusable js-source-delete" data-id="${escapeHtml(src.id)}" data-focus-zone="modal">
                Remover
              </button>
            </div>
          </div>
        `;
      }).join('');

      const demoActive = Boolean(AppState.demoEnabled);
      const demoCardHtml = `
        <div class="source-item ${demoActive ? 'is-active' : 'is-disabled'}" data-source-id="default-demo">
          <div class="source-item__top">
            <span class="source-item__name">Catálogo Demonstração Padrão</span>
            <span class="source-item__status">${demoActive ? 'Ativa' : 'Desativada'}</span>
          </div>
          <p class="source-item__meta">Streams públicos HLS / MPEG-DASH / MP4 · EPG ativo</p>
          <div class="source-item__actions">
            <button type="button" class="btn btn--glass btn--sm focusable js-source-toggle ${demoActive ? 'btn--toggle-on' : ''}" data-id="default-demo" data-focus-zone="modal" aria-pressed="${demoActive ? 'true' : 'false'}">
              ${demoActive ? 'Desativar' : 'Ativar'}
            </button>
          </div>
        </div>
      `;

      container.innerHTML = userCardsHtml + demoCardHtml;

      if (restoreAction && !$('modal-sources').hidden) {
        const targetBtn = Array.from(container.querySelectorAll(`.${restoreAction.cls}`))
          .find((el) => el.dataset.id === restoreAction.id)
          || container.querySelector('.focusable');
        if (targetBtn) {
          NavManager.focusElement(targetBtn);
        }
      }
    }
  };

  /* ========================================================================
     10. Renderização de UI (Spotlight, Carrosséis Leves, Catálogo + Inspector)
     ======================================================================== */

  async function enrichItemMetadata(item) {
    if (!item || item._metaLoaded) return item;
    const xtreamCfg = item._xtreamConfig || AppState.activeXtreamConfig;
    if (!xtreamCfg) {
      item._metaLoaded = true;
      return item;
    }

    try {
      if (item.type === 'movie' && item.streamId) {
        const info = await XtreamClient.fetchVodInfo(xtreamCfg, item.streamId);
        if (info) {
          if (info.plot) {
            item.description = info.plot;
            item.hasPlot = true;
          }
          if (info.rating) item.rating = info.rating;
          if (info.year) item.year = info.year;
          if (info.genre) item.genre = info.genre;
          if (info.duration) item.duration = info.duration;
          if (info.backdrop && !item.backdrop) item.backdrop = info.backdrop;
        }
      } else if (item.type === 'series' && item.seriesId) {
        const info = await XtreamClient.fetchSeriesEpisodes(xtreamCfg, item.seriesId);
        if (info) {
          if (info.plot) {
            item.description = info.plot;
            item.hasPlot = true;
          }
          if (info.rating) item.rating = info.rating;
          if (info.year) item.year = info.year;
          if (info.genre) item.genre = info.genre;
          if (Array.isArray(info.episodes) && info.episodes.length) {
            item.episodes = info.episodes;
          }
        }
      }
    } catch (err) {
      // Mantém metadados básicos em caso de falha de rede
    }

    item._metaLoaded = true;
    return item;
  }

  function applyCatalog(items) {
    items.forEach((item) => {
      item.group = sanitizeCategoryName(item.group || 'Outros');
    });
    AppState.items = items;
    AppState.categories = new Map();

    items.forEach((item) => {
      const group = item.group || 'Outros';
      if (!AppState.categories.has(group)) {
        AppState.categories.set(group, []);
      }
      AppState.categories.get(group).push(item);
    });

    // Prioriza sugestões de Filmes e Séries (com pôster) para o Spotlight da tela inicial
    const vodWithArt = items.filter((i) => (i.type === 'movie' || i.type === 'series') && (i.logo || i.backdrop));
    const vodFallback = items.filter((i) => i.type === 'movie' || i.type === 'series');
    const liveWithArt = items.filter((i) => i.type === 'live' && (i.backdrop || i.logo));

    let spotlightPool = [];
    if (vodWithArt.length) {
      // Mistura filmes e séries para sugestões variadas na Home
      const movies = vodWithArt.filter((i) => i.type === 'movie');
      const series = vodWithArt.filter((i) => i.type === 'series');
      let mi = 0;
      let si = 0;
      while (spotlightPool.length < 5 && (mi < movies.length || si < series.length)) {
        if (mi < movies.length) spotlightPool.push(movies[mi++]);
        if (spotlightPool.length < 5 && si < series.length) spotlightPool.push(series[si++]);
      }
    } else if (vodFallback.length) {
      spotlightPool = vodFallback.slice(0, 5);
    } else if (liveWithArt.length) {
      spotlightPool = liveWithArt.slice(0, 5);
    } else {
      spotlightPool = items.slice(0, 5);
    }

    AppState.heroItems = spotlightPool;
    AppState.heroIndex = 0;

    renderHero();
    startHeroRotation();
    renderHomeCarousels();

    if (AppState.view === 'live' || AppState.view === 'movies' || AppState.view === 'series') {
      renderCatalogView(AppState.view);
    } else if (AppState.view === 'epg') {
      renderEpgView();
    } else if (AppState.view === 'search') {
      renderSearchResults();
    }
  }

  let heroMetaToken = 0;

  function renderHero(rebuildSuggestions = true) {
    const heroItem = AppState.heroItems[AppState.heroIndex] || AppState.items[0];
    const posterImg = $('hero-poster');
    const posterFallback = $('hero-poster-fallback');
    const posterInitials = $('hero-poster-initials');
    const kickerEl = $('hero-kicker');
    const ratingEl = $('hero-rating');
    const playBtnLabel = $('hero-play-btn').querySelector('span');
    const detailsBtn = $('hero-details-btn');
    const favBtn = $('hero-fav-btn');
    const heroMain = $('hero-main');
    const suggWrap = $('hero-suggestions-wrap');
    const suggList = $('hero-suggestions');

    if (!heroItem) {
      if (posterImg) {
        posterImg.hidden = true;
        posterImg.removeAttribute('src');
      }
      if (posterFallback) posterFallback.hidden = false;
      if (posterInitials) posterInitials.textContent = 'TV';
      if (kickerEl) kickerEl.textContent = 'LuminUs TV';
      if (ratingEl) ratingEl.hidden = true;
      $('hero-meta').textContent = 'Catálogo vazio';
      $('hero-title').textContent = 'Nenhuma lista ativa';
      $('hero-epg').hidden = true;
      $('hero-desc').textContent = 'Ative uma ou mais listas em Minhas Listas para assistir a canais ao vivo, filmes e séries.';
      if (playBtnLabel) playBtnLabel.textContent = 'Abrir Minhas Listas';
      if (detailsBtn) detailsBtn.hidden = true;
      if (favBtn) favBtn.hidden = true;
      if (suggWrap) suggWrap.hidden = true;
      $('hero-dots').innerHTML = '';
      return;
    }

    if (playBtnLabel) playBtnLabel.textContent = 'Assistir Agora';
    if (detailsBtn) detailsBtn.hidden = false;
    if (favBtn) favBtn.hidden = false;
    syncHeroFavButton(heroItem);

    if (heroMain && !rebuildSuggestions) {
      heroMain.classList.remove('is-swapping');
      requestAnimationFrame(() => {
        heroMain.classList.add('is-swapping');
      });
    }

    const posterSrc = heroItem.logo || heroItem.backdrop || '';
    if (posterInitials) posterInitials.textContent = getInitials(heroItem.title);

    if (posterImg && posterSrc) {
      posterImg.hidden = false;
      if (posterFallback) posterFallback.hidden = true;
      posterImg.onerror = () => {
        posterImg.hidden = true;
        if (posterFallback) posterFallback.hidden = false;
      };
      posterImg.src = posterSrc;
      posterImg.alt = heroItem.title;
    } else {
      if (posterImg) {
        posterImg.hidden = true;
        posterImg.removeAttribute('src');
      }
      if (posterFallback) posterFallback.hidden = false;
    }

    const { now } = heroItem.type === 'live' ? EPGStore.getNowAndNext(heroItem) : { now: null };
    const typeLabel = heroItem.type === 'live' ? 'Ao Vivo' : heroItem.type === 'movie' ? 'Filme' : 'Série';
    const kickerText = heroItem.type === 'movie'
      ? 'Sugestão de Filme'
      : heroItem.type === 'series'
        ? 'Sugestão de Série'
        : 'Ao Vivo Agora';

    if (kickerEl) kickerEl.textContent = kickerText;
    if (ratingEl) {
      if (heroItem.rating) {
        ratingEl.textContent = `★ IMDb ${heroItem.rating}`;
        ratingEl.hidden = false;
      } else {
        ratingEl.hidden = true;
      }
    }

    const metaParts = [typeLabel, heroItem.group];
    if (heroItem.year) metaParts.push(heroItem.year);
    if (heroItem.resolution) metaParts.push(heroItem.resolution);
    $('hero-meta').textContent = metaParts.join(' · ');
    $('hero-title').textContent = heroItem.title;
    $('hero-epg').textContent = now ? `No ar agora: ${now.title} (${formatTimeHM(now.start)} – ${formatTimeHM(now.stop)})` : '';
    $('hero-epg').hidden = !now;
    $('hero-desc').textContent = now && now.desc ? now.desc : heroItem.description || 'Pressione Assistir Agora para começar a reprodução.';

    // Busca sinopse/IMDb completa em segundo plano se for item Xtream sem sinopse ainda
    const token = ++heroMetaToken;
    if ((heroItem.type === 'movie' || heroItem.type === 'series') && !heroItem._metaLoaded && (heroItem._xtreamConfig || AppState.activeXtreamConfig)) {
      enrichItemMetadata(heroItem).then(() => {
        if (token !== heroMetaToken) return;
        const currentHero = AppState.heroItems[AppState.heroIndex];
        if (!currentHero || currentHero.id !== heroItem.id) return;
        if (heroItem.rating && ratingEl) {
          ratingEl.textContent = `★ IMDb ${heroItem.rating}`;
          ratingEl.hidden = false;
        }
        if (heroItem.description) {
          $('hero-desc').textContent = heroItem.description;
        }
      });
    }

    const dotsWrap = $('hero-dots');
    dotsWrap.innerHTML = AppState.heroItems
      .map((_, idx) => `<span class="hero__dot ${idx === AppState.heroIndex ? 'is-active' : ''}"></span>`)
      .join('');

    if (suggWrap && suggList) {
      if (AppState.heroItems.length <= 1) {
        suggWrap.hidden = true;
      } else {
        suggWrap.hidden = false;
        if (rebuildSuggestions || suggList.children.length !== AppState.heroItems.length) {
          suggList.innerHTML = '';
          const frag = document.createDocumentFragment();
          AppState.heroItems.forEach((sItem, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `hero-sugg-btn focusable${idx === AppState.heroIndex ? ' is-active' : ''}`;
            btn.dataset.focusZone = 'hero';
            btn.dataset.heroIdx = String(idx);
            const sType = sItem.type === 'live' ? 'Ao Vivo' : sItem.type === 'movie' ? 'Filme' : 'Série';
            const sSub = sItem.rating ? `${sType} · ★ ${sItem.rating}` : `${sType} · ${sItem.group}`;
            const sImg = sItem.logo || sItem.backdrop || '';
            btn.innerHTML = `
              ${sImg ? `<img class="hero-sugg-btn__thumb" src="${escapeHtml(sImg)}" alt="" loading="lazy" referrerpolicy="no-referrer" />` : ''}
              <div class="hero-sugg-btn__info">
                <p class="hero-sugg-btn__title">${escapeHtml(sItem.title)}</p>
                <p class="hero-sugg-btn__sub">${escapeHtml(sSub)}</p>
              </div>
            `;
            const tImg = btn.querySelector('.hero-sugg-btn__thumb');
            if (tImg) {
              tImg.addEventListener('error', () => {
                tImg.hidden = true;
              });
            }
            btn.addEventListener('click', () => {
              if (AppState.heroIndex !== idx) {
                AppState.heroIndex = idx;
                renderHero(false);
              } else {
                handleCardActivate(sItem);
              }
            });
            frag.appendChild(btn);
          });
          suggList.appendChild(frag);
        } else {
          Array.from(suggList.children).forEach((el, idx) => {
            el.classList.toggle('is-active', idx === AppState.heroIndex);
          });
        }
      }
    }
  }

  function startHeroRotation() {
    clearInterval(AppState.heroTimer);
    if (AppState.heroItems.length <= 1) return;
    AppState.heroTimer = setInterval(() => {
      const focusInsideHero = NavManager.currentFocusEl && NavManager.currentFocusEl.closest('#hero-banner');
      if (AppState.view === 'home' && !MediaPlayer.isOpen && !isAnyModalOpen() && !focusInsideHero) {
        AppState.heroIndex = (AppState.heroIndex + 1) % AppState.heroItems.length;
        renderHero(false);
      }
    }, 11000);
  }

  function createCardElement(item, usePosterCard = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isPosterItem = item.type === 'movie' || item.type === 'series';
    const variantClass = item.isLogo
      ? 'media-card--logo'
      : (usePosterCard ? 'media-card--poster' : (isPosterItem ? 'media-card--contain' : ''));
    btn.className = `media-card focusable ${variantClass}`.trim();
    btn.dataset.itemId = item.id;
    btn.dataset.focusZone = AppState.view === 'home' ? 'carousel' : AppState.view;
    btn._item = item;

    const isLive = item.type === 'live';
    const epgInfo = isLive ? EPGStore.getNowAndNext(item) : { now: null, progress: 0 };
    const subtitle = isLive
      ? (epgInfo.now ? epgInfo.now.title : item.group)
      : (item.rating ? `★ ${item.rating} · ${item.group}` : `${item.group}${item.resolution ? ' · ' + item.resolution : ''}`);

    const imgSrc = item.logo || item.backdrop || '';
    const isFav = FavoritesStore.isFavorite(item);

    btn.innerHTML = `
      <div class="media-card__thumb-wrap">
        ${isFav ? '<span class="media-card__fav-badge" aria-label="Favorito">★</span>' : ''}
        ${imgSrc ? `<img class="media-card__img" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.title)}" loading="lazy" referrerpolicy="no-referrer" />` : ''}
        <div class="media-card__fallback" ${imgSrc ? 'hidden' : ''}>
          <span class="media-card__fallback-initials">${escapeHtml(getInitials(item.title))}</span>
          <span class="media-card__fallback-sub">${escapeHtml(item.title)}</span>
        </div>
        ${isLive && epgInfo.now ? `
          <div class="media-card__progress-bar">
            <div class="media-card__progress-fill" style="width: ${epgInfo.progress}%"></div>
          </div>` : ''}
      </div>
      <div class="media-card__info">
        <p class="media-card__title">${escapeHtml(item.title)}</p>
        <p class="media-card__subtitle">${escapeHtml(subtitle)}</p>
      </div>
    `;

    // Política Zero-Broken-Image leve (sem imagens duplicadas com blur para máxima fluidez na TV)
    const imgEl = btn.querySelector('.media-card__img');
    const fallbackEl = btn.querySelector('.media-card__fallback');
    if (imgEl && fallbackEl) {
      imgEl.addEventListener('error', () => {
        imgEl.hidden = true;
        fallbackEl.hidden = false;
      });
    }

    btn.addEventListener('click', () => {
      handleCardActivate(item);
    });

    return btn;
  }

  function handleCardActivate(item) {
    if (item.type === 'live') {
      MediaPlayer.open(item);
    } else {
      openDetailsModal(item);
    }
  }

  function renderHomeCarousels() {
    const container = $('home-carousels');
    container.innerHTML = '';

    if (!AppState.categories.size) {
      const emptyBox = document.createElement('div');
      emptyBox.className = 'empty-catalog-state';
      emptyBox.innerHTML = `
        <div>
          <h2 class="empty-catalog-state__title">Nenhuma lista de reprodução ativa</h2>
          <p class="empty-catalog-state__desc">Ative uma lista salva ou adicione uma nova playlist M3U, arquivo local ou Xtream Codes.</p>
        </div>
        <button type="button" id="btn-empty-open-sources" class="btn btn--primary focusable" data-focus-zone="carousel">
          Abrir Minhas Listas
        </button>
      `;
      emptyBox.querySelector('#btn-empty-open-sources').addEventListener('click', openSourcesModal);
      container.appendChild(emptyBox);
      return;
    }

    const recentItems = RecentStore.getRecentItems(AppState.items);
    const favItems = FavoritesStore.getFavoriteItems(AppState.items);
    const entries = [];

    if (recentItems.length) {
      entries.push(['Assistidos Recentemente', recentItems, true]);
    }
    if (favItems.length) {
      entries.push(['★ Meus Favoritos', favItems, false]);
    }

    if (!recentItems.length) {
      const recentEmpty = document.createElement('div');
      recentEmpty.className = 'empty-catalog-state';
      recentEmpty.innerHTML = `
        <div>
          <h2 class="empty-catalog-state__title">Assistidos Recentemente</h2>
          <p class="empty-catalog-state__desc">Você ainda não assistiu a nenhum título. Canais, filmes e séries reproduzidos aparecerão aqui para acesso rápido.</p>
        </div>
        <div class="empty-catalog-state__actions">
          <button type="button" class="btn btn--primary btn--sm focusable" data-quick-nav="live" data-focus-zone="carousel">Ao Vivo</button>
          <button type="button" class="btn btn--glass btn--sm focusable" data-quick-nav="movies" data-focus-zone="carousel">Filmes</button>
          <button type="button" class="btn btn--glass btn--sm focusable" data-quick-nav="series" data-focus-zone="carousel">Séries</button>
        </div>
      `;
      recentEmpty.querySelectorAll('[data-quick-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dest = btn.dataset.quickNav;
          switchView(dest);
          NavManager.focusFirstInView();
        });
      });
      container.appendChild(recentEmpty);
    }

    if (!entries.length) {
      container._expandRows = null;
      container._hasMoreRows = () => false;
      return;
    }

    const frag = document.createDocumentFragment();
    for (let r = 0; r < entries.length; r++) {
      const [groupName, groupItems, isRecentRow] = entries[r];
      const row = document.createElement('section');
      row.className = 'carousel-row';
      row.dataset.rowIndex = String(r);

      row.innerHTML = `
        <div class="carousel-row__header">
          <h2 class="carousel-row__title">${escapeHtml(groupName)}</h2>
          <span class="carousel-row__count">${groupItems.length} ${groupItems.length === 1 ? 'título' : 'títulos'}</span>
        </div>
        <div class="carousel-track" data-group="${escapeHtml(groupName)}"></div>
      `;

      const track = row.querySelector('.carousel-track');
      const isPosterRow = groupItems.length > 0 && groupItems.every((it) => it.type === 'movie' || it.type === 'series');
      let renderedCount = Math.min(CAROUSEL_INITIAL_SLICE, groupItems.length);
      for (let i = 0; i < renderedCount; i++) {
        const card = createCardElement(groupItems[i], isPosterRow);
        if (isRecentRow && groupItems[i].type === 'series') {
          const epTitle = RecentStore.getLastEpisodeTitle(groupItems[i]);
          const subEl = card.querySelector('.media-card__subtitle');
          if (epTitle && subEl) {
            subEl.textContent = `Último: ${epTitle}`;
          }
        }
        track.appendChild(card);
      }

      const expandSliceIfNeeded = () => {
        if (renderedCount >= groupItems.length) return;
        const nextEnd = Math.min(groupItems.length, renderedCount + CAROUSEL_STEP_SLICE);
        const cardFrag = document.createDocumentFragment();
        for (let i = renderedCount; i < nextEnd; i++) {
          const card = createCardElement(groupItems[i], isPosterRow);
          if (isRecentRow && groupItems[i].type === 'series') {
            const epTitle = RecentStore.getLastEpisodeTitle(groupItems[i]);
            const subEl = card.querySelector('.media-card__subtitle');
            if (epTitle && subEl) {
              subEl.textContent = `Último: ${epTitle}`;
            }
          }
          cardFrag.appendChild(card);
        }
        track.appendChild(cardFrag);
        renderedCount = nextEnd;
      };

      track._expandSlice = expandSliceIfNeeded;
      track.addEventListener('scroll', () => {
        if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 450) {
          expandSliceIfNeeded();
        }
      });

      frag.appendChild(row);
    }

    container.appendChild(frag);
    container._expandRows = null;
    container._hasMoreRows = () => false;
  }

  let catalogInspectorTimer = null;
  let catalogInspectorToken = 0;

  function renderCatalogInspectorFields(item, loadingSynopsis) {
    const posterImg = $('inspector-poster');
    const posterFallback = $('inspector-poster-fallback');
    const imdbEl = $('inspector-imdb');
    const yearEl = $('inspector-year');
    const favBadgeEl = $('inspector-fav-badge');
    const metaEl = $('inspector-meta');
    const titleEl = $('inspector-title');
    const descEl = $('inspector-desc');

    if (!item) {
      if (posterImg) {
        posterImg.hidden = true;
        posterImg.removeAttribute('src');
      }
      if (posterFallback) {
        posterFallback.hidden = false;
        posterFallback.textContent = 'TV';
      }
      if (imdbEl) imdbEl.textContent = '★ IMDb —';
      if (yearEl) yearEl.hidden = true;
      if (favBadgeEl) favBadgeEl.hidden = true;
      if (metaEl) metaEl.textContent = '';
      if (titleEl) titleEl.textContent = 'Nenhum título selecionado';
      if (descEl) descEl.textContent = 'Passe o indicador sobre um filme ou série para ver a nota IMDb e a sinopse.';
      return;
    }

    const posterSrc = item.logo || item.backdrop || '';
    if (posterFallback) posterFallback.textContent = getInitials(item.title);
    if (posterImg && posterSrc) {
      posterImg.hidden = false;
      if (posterFallback) posterFallback.hidden = true;
      posterImg.onerror = () => {
        posterImg.hidden = true;
        if (posterFallback) posterFallback.hidden = false;
      };
      posterImg.src = posterSrc;
      posterImg.alt = item.title;
    } else {
      if (posterImg) {
        posterImg.hidden = true;
        posterImg.removeAttribute('src');
      }
      if (posterFallback) posterFallback.hidden = false;
    }

    if (imdbEl) {
      imdbEl.textContent = item.rating ? `★ IMDb ${item.rating}` : '★ IMDb —';
    }
    if (yearEl) {
      if (item.year) {
        yearEl.textContent = item.year;
        yearEl.hidden = false;
      } else {
        yearEl.hidden = true;
      }
    }
    if (favBadgeEl) {
      favBadgeEl.hidden = !FavoritesStore.isFavorite(item);
    }

    const typeLabel = item.type === 'movie' ? 'Filme' : 'Série';
    const metaParts = [typeLabel, item.genre || item.group];
    if (item.duration) metaParts.push(item.duration);
    if (metaEl) metaEl.textContent = metaParts.filter(Boolean).join(' · ');
    if (titleEl) titleEl.textContent = item.title;

    if (descEl) {
      if (loadingSynopsis) {
        descEl.textContent = 'Carregando sinopse e nota IMDb...';
      } else {
        descEl.textContent = item.description || 'Sinopse indisponível na fonte atual.';
      }
    }
  }

  function updateCatalogInspector(item) {
    const inspector = $('catalog-inspector');
    if (!inspector || inspector.hidden) return;

    clearTimeout(catalogInspectorTimer);
    const token = ++catalogInspectorToken;

    if (!item) {
      renderCatalogInspectorFields(null, false);
      return;
    }

    const needsFetch = !item._metaLoaded
      && (item.type === 'movie' || item.type === 'series')
      && Boolean(item._xtreamConfig || AppState.activeXtreamConfig)
      && Boolean(item.streamId || item.seriesId);

    renderCatalogInspectorFields(item, needsFetch && !item.hasPlot);

    if (needsFetch) {
      catalogInspectorTimer = setTimeout(() => {
        enrichItemMetadata(item).then(() => {
          if (token !== catalogInspectorToken) return;
          if ($('catalog-inspector') && !$('catalog-inspector').hidden) {
            renderCatalogInspectorFields(item, false);
          }
        });
      }, 220);
    }
  }

  function renderCatalogGridItems(viewType, visibleItems, isPosterGrid) {
    const grid = $('catalog-grid');
    grid.classList.toggle('media-grid--posters', isPosterGrid);
    grid.innerHTML = '';

    const mainCol = $('catalog-main-col');
    if (mainCol) mainCol.scrollTop = 0;

    const slice = visibleItems.slice(0, AppState.catalogRenderLimit);
    if (!slice.length) {
      const emptyMsg = AppState.activeCategoryFilter === FAVORITES_CATEGORY_NAME
        ? 'Nenhum favorito salvo nesta aba ainda. Pressione o botão Amarelo ou use Favoritar nos detalhes.'
        : 'Nenhum item encontrado nesta categoria.';
      grid.innerHTML = `<p class="search-count">${emptyMsg}</p>`;
      if (isPosterGrid) updateCatalogInspector(null);
    } else {
      const frag = document.createDocumentFragment();
      slice.forEach((item) => frag.appendChild(createCardElement(item, isPosterGrid)));
      grid.appendChild(frag);
      if (isPosterGrid) updateCatalogInspector(slice[0]);
    }

    grid._catalogViewType = viewType;
    grid._catalogAllItems = visibleItems;
    grid._catalogIsPoster = isPosterGrid;
    grid._expandNextBatch = () => {
      const currentLen = grid.children.length;
      if (currentLen >= visibleItems.length) return;
      const nextEnd = Math.min(visibleItems.length, currentLen + CATALOG_PAGE_SIZE);
      AppState.catalogRenderLimit = nextEnd;
      const frag = document.createDocumentFragment();
      for (let i = currentLen; i < nextEnd; i++) {
        frag.appendChild(createCardElement(visibleItems[i], isPosterGrid));
      }
      grid.appendChild(frag);
      const moreWrapEl = $('catalog-more-wrap');
      if (moreWrapEl) moreWrapEl.hidden = nextEnd >= visibleItems.length;
    };

    const moreWrap = $('catalog-more-wrap');
    moreWrap.hidden = slice.length >= visibleItems.length;
  }

  function renderCatalogView(viewType) {
    const mapType = { live: 'live', movies: 'movie', series: 'series' };
    const titleMap = { live: 'TV Ao Vivo', movies: 'Filmes', series: 'Séries' };
    const targetType = mapType[viewType];
    const isLiveView = viewType === 'live';
    const isPosterGrid = viewType === 'movies' || viewType === 'series';

    const rawAll = AppState.items.filter((i) => i.type === targetType);
    const filteredAll = isLiveView
      ? rawAll.filter((i) => !CategoryPrefsStore.isHidden(i.group))
      : rawAll;
    const favItems = FavoritesStore.getFavoriteItems(rawAll, targetType);

    const dynamicCats = isLiveView
      ? CategoryPrefsStore.getVisibleLiveCategories()
      : [...new Set(filteredAll.map((i) => i.group))];

    const categories = isLiveView
      ? [FAVORITES_CATEGORY_NAME, 'Todas', ...dynamicCats]
      : ['Todas', FAVORITES_CATEGORY_NAME, ...dynamicCats];

    if (!categories.includes(AppState.activeCategoryFilter)) {
      AppState.activeCategoryFilter = 'Todas';
    }

    $('catalog-title').textContent = titleMap[viewType];
    $('catalog-subtitle').textContent = `${filteredAll.length} ${filteredAll.length === 1 ? 'título disponível' : 'títulos disponíveis'} · ${favItems.length} ${favItems.length === 1 ? 'favorito' : 'favoritos'}`;

    const hintEl = $('catalog-hint');
    if (hintEl) {
      hintEl.textContent = isLiveView
        ? 'OK: Assistir · Botão Amarelo: Favoritar'
        : 'OK: Detalhes · Botão Amarelo: Favoritar';
    }

    const catBar = $('catalog-categories');
    const liveSidebar = $('live-groups-sidebar');
    const liveGroupsList = $('live-groups-list');
    const inspector = $('catalog-inspector');

    if (inspector) {
      inspector.hidden = !isPosterGrid;
    }

    const getVisibleItemsForCat = (cat) => {
      if (cat === FAVORITES_CATEGORY_NAME) return favItems;
      if (cat === 'Todas') return filteredAll;
      return filteredAll.filter((i) => i.group === cat);
    };

    if (isLiveView) {
      catBar.hidden = true;
      catBar.innerHTML = '';
      if (liveSidebar && liveGroupsList) {
        liveSidebar.hidden = false;
        liveGroupsList.innerHTML = '';

        // Conta canais por categoria de forma rápida
        const counts = new Map();
        filteredAll.forEach((ch) => {
          counts.set(ch.group, (counts.get(ch.group) || 0) + 1);
        });

        const frag = document.createDocumentFragment();
        categories.forEach((cat) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `live-group-btn focusable${AppState.activeCategoryFilter === cat ? ' is-active' : ''}`;
          btn.dataset.focusZone = 'live-groups';
          btn.dataset.cat = cat;
          const cnt = cat === FAVORITES_CATEGORY_NAME
            ? favItems.length
            : cat === 'Todas'
              ? filteredAll.length
              : (counts.get(cat) || 0);

          btn.innerHTML = `
            <span class="live-group-btn__name">${escapeHtml(cat)}</span>
            <span class="live-group-btn__count">${cnt}</span>
          `;
          btn.addEventListener('click', () => {
            AppState.activeCategoryFilter = cat;
            AppState.catalogRenderLimit = CATALOG_PAGE_SIZE;
            Array.from(liveGroupsList.children).forEach((el) => {
              el.classList.toggle('is-active', el.dataset.cat === cat);
            });
            renderCatalogGridItems(viewType, getVisibleItemsForCat(cat), false);
            NavManager.focusElement(btn);
          });
          frag.appendChild(btn);
        });
        liveGroupsList.appendChild(frag);
      }
    } else {
      if (liveSidebar) liveSidebar.hidden = true;
      if (liveGroupsList) liveGroupsList.innerHTML = '';
      catBar.hidden = false;
      catBar.innerHTML = '';
      const frag = document.createDocumentFragment();
      categories.forEach((cat) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `filter-tab focusable${AppState.activeCategoryFilter === cat ? ' is-active' : ''}`;
        btn.dataset.focusZone = 'catalog';
        btn.dataset.cat = cat;
        btn.textContent = cat === FAVORITES_CATEGORY_NAME && favItems.length ? `${cat} (${favItems.length})` : cat;
        btn.addEventListener('click', () => {
          AppState.activeCategoryFilter = cat;
          AppState.catalogRenderLimit = CATALOG_PAGE_SIZE;
          Array.from(catBar.children).forEach((el) => {
            el.classList.toggle('is-active', el.dataset.cat === cat);
          });
          renderCatalogGridItems(viewType, getVisibleItemsForCat(cat), isPosterGrid);
          NavManager.focusElement(btn);
        });
        frag.appendChild(btn);
      });
      catBar.appendChild(frag);
    }

    renderCatalogGridItems(viewType, getVisibleItemsForCat(AppState.activeCategoryFilter), isPosterGrid);
  }

  /* ========================================================================
     11. Tela Guia TV (Grade EPG Estilo Apple TV)
     ======================================================================== */

  function renderEpgView() {
    const header = $('epg-timeline-header');
    const rowsContainer = $('epg-rows');
    const liveChannels = AppState.items.filter((i) => i.type === 'live').slice(0, 60);

    if (!liveChannels.length) {
      header.innerHTML = '';
      rowsContainer.innerHTML = '<p style="padding: 2rem; color: var(--text-secondary);">Nenhum canal ao vivo na lista ativa.</p>';
      return;
    }

    const now = Date.now();
    const halfHour = 30 * 60 * 1000;
    const windowStart = Math.floor((now - halfHour) / halfHour) * halfHour;
    const slotCount = 12; // 6 horas de grade (12 blocos de 30 min)
    const windowEnd = windowStart + slotCount * halfHour;
    const remPerMinute = 14 / 30; // 14rem por 30 minutos

    let slotsHtml = '';
    for (let i = 0; i < slotCount; i++) {
      slotsHtml += `<div class="epg-time-slot">${formatTimeHM(windowStart + i * halfHour)}</div>`;
    }

    header.innerHTML = `
      <div class="epg-corner-cell">Canais (${liveChannels.length})</div>
      <div class="epg-time-slots">${slotsHtml}</div>
    `;

    rowsContainer.innerHTML = '';

    // Linha vertical do horário atual
    const nowOffsetMin = (now - windowStart) / 60000;
    if (nowOffsetMin >= 0 && nowOffsetMin <= slotCount * 30) {
      const nowLine = document.createElement('div');
      nowLine.className = 'epg-now-line';
      nowLine.style.left = `calc(16.5rem + ${nowOffsetMin * remPerMinute}rem)`;
      rowsContainer.appendChild(nowLine);
    }

    liveChannels.forEach((channel, idx) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'epg-row';
      rowEl.dataset.epgRow = String(idx);

      const channelLogo = channel.logo || channel.backdrop || makeSvgLogoDataUri(channel.title, '#60A5FA');
      const chNum = channel.number || idx + 1;

      rowEl.innerHTML = `
        <div class="epg-channel-cell">
          <span class="epg-channel-num">${chNum}</span>
          <img class="epg-channel-logo" src="${escapeHtml(channelLogo)}" alt="" referrerpolicy="no-referrer" />
          <span class="epg-channel-name">${escapeHtml(channel.title)}</span>
        </div>
        <div class="epg-programmes-track"></div>
      `;

      const track = rowEl.querySelector('.epg-programmes-track');
      let progs = EPGStore.getProgrammes(channel).filter((p) => p.stop > windowStart && p.start < windowEnd);

      if (!progs.length) {
        progs = [{
          title: `${channel.title} — Programação Ao Vivo`,
          desc: channel.description || 'Transmissão contínua sem grade XMLTV detalhada.',
          start: windowStart,
          stop: windowEnd
        }];
      }

      // Preenche lacunas ou ajusta bordas ao windowStart/windowEnd
      let cursor = windowStart;
      progs.forEach((p) => {
        const clampedStart = Math.max(windowStart, p.start);
        const clampedStop = Math.min(windowEnd, p.stop);
        if (clampedStart > cursor + 60000) {
          const gapMins = (clampedStart - cursor) / 60000;
          track.appendChild(createEpgBlock(channel, {
            title: 'Programação Local',
            desc: 'Grade não informada neste intervalo.',
            start: cursor,
            stop: clampedStart
          }, gapMins * remPerMinute, now));
        }
        const durMins = Math.max(15, (clampedStop - clampedStart) / 60000);
        track.appendChild(createEpgBlock(channel, p, durMins * remPerMinute, now));
        cursor = Math.max(cursor, clampedStop);
      });

      if (cursor < windowEnd - 60000) {
        const tailMins = (windowEnd - cursor) / 60000;
        track.appendChild(createEpgBlock(channel, {
          title: `${channel.title} — Programação Contínua`,
          desc: channel.description || 'Transmissão ao vivo.',
          start: cursor,
          stop: windowEnd
        }, tailMins * remPerMinute, now));
      }

      rowsContainer.appendChild(rowEl);
    });

    const firstBlock = rowsContainer.querySelector('.epg-block');
    if (firstBlock) {
      updateEpgInspector(firstBlock._channel, firstBlock._prog);
    }
  }

  function createEpgBlock(channel, prog, widthRem, nowMs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isAiring = nowMs >= prog.start && nowMs < prog.stop;
    btn.className = `epg-block focusable ${isAiring ? 'is-airing' : ''}`;
    btn.style.width = `${Math.max(8, widthRem - 0.35)}rem`;
    btn.dataset.focusZone = 'epg';
    btn._channel = channel;
    btn._prog = prog;

    btn.innerHTML = `
      <span class="epg-block__title">${escapeHtml(prog.title)}</span>
      <span class="epg-block__time">${formatTimeHM(prog.start)} – ${formatTimeHM(prog.stop)}</span>
    `;

    btn.addEventListener('click', () => {
      MediaPlayer.open(channel);
    });

    return btn;
  }

  function updateEpgInspector(channel, prog) {
    if (!channel || !prog) return;
    const now = Date.now();
    const total = Math.max(1, prog.stop - prog.start);
    const pct = now >= prog.start && now <= prog.stop
      ? Math.min(100, Math.max(0, Math.round(((now - prog.start) / total) * 100)))
      : now > prog.stop ? 100 : 0;

    $('epg-inspector-channel').textContent = `${channel.title} · ${channel.group}`;
    $('epg-inspector-title').textContent = prog.title;
    $('epg-inspector-desc').textContent = prog.desc || 'Sem sinopse disponível para este horário.';
    $('epg-inspector-time').textContent = `${formatTimeHM(prog.start)} — ${formatTimeHM(prog.stop)}`;
    $('epg-inspector-duration').textContent = `${Math.round(total / 60000)} min`;
    $('epg-inspector-progress').style.width = `${pct}%`;
  }

  /* ========================================================================
     12. Busca Rápida em Tempo Real (Canais, Filmes, Séries e EPG)
     ======================================================================== */

  function renderSearchResults() {
    const q = normalizeKey(AppState.searchQuery);
    const filter = AppState.searchFilter;
    const grid = $('search-results');
    const clearBtn = $('search-clear-btn');
    clearBtn.hidden = !AppState.searchQuery;

    // Sem termo pesquisado: exibe apenas os elementos de busca (sem listar canais)
    if (!q) {
      grid.classList.remove('media-grid--posters');
      grid.innerHTML = '';
      $('search-count').textContent = '';
      return;
    }

    const matches = AppState.items.filter((item) => {
      if (filter === 'favorites' && !FavoritesStore.isFavorite(item)) return false;
      if (filter === 'live' && item.type !== 'live') return false;
      if (filter === 'movie' && item.type !== 'movie') return false;
      if (filter === 'series' && item.type !== 'series') return false;

      const epg = item.type === 'live' ? EPGStore.getNowAndNext(item) : { now: null };
      if (filter === 'epg' && (!epg.now || item.type !== 'live')) return false;

      const titleMatch = normalizeKey(item.title).includes(q);
      const groupMatch = normalizeKey(item.group).includes(q);
      const epgMatch = epg.now && (normalizeKey(epg.now.title).includes(q) || normalizeKey(epg.now.desc).includes(q));
      return titleMatch || groupMatch || epgMatch;
    });

    const isPosterSearch = filter === 'movie' || filter === 'series';
    const limited = matches.slice(0, 60);
    $('search-count').textContent = matches.length
      ? `${matches.length} ${matches.length === 1 ? 'resultado encontrado' : 'resultados encontrados'} para "${AppState.searchQuery}"`
      : `Nenhum resultado encontrado para "${AppState.searchQuery}"`;

    grid.classList.toggle('media-grid--posters', isPosterSearch);
    grid.innerHTML = '';
    const frag = document.createDocumentFragment();
    limited.forEach((item) => frag.appendChild(createCardElement(item, isPosterSearch)));
    grid.appendChild(frag);
  }

  /* ========================================================================
     13. Modais (Detalhes, Minhas Listas, Teclado TV, Confirmação de Saída)
     ======================================================================== */

  const TVKeyboard = {
    isOpen: false,
    targetInput: null,
    value: '',
    shift: false,
    symbols: false,
    showPassword: false,

    shouldUse() {
      return isTizenDeviceEnv();
    },

    getShortcuts(input) {
      const isUrlField = input && (
        input.type === 'url' ||
        /url|host|epg/i.test(input.id || '')
      );
      if (isUrlField) {
        return ['http://', 'https://', ':8080', '.m3u8', '.m3u', '.xml', '.com', '.net', '.tv', '/', ':'];
      }
      return ['http://', 'https://', '.com', '.tv', '_', '-', '.', '@', '/', ':', '?'];
    },

    getRows() {
      if (this.symbols) {
        return [
          ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
          ['!', '@', '#', '$', '%', '&', '*', '(', ')', '='],
          ['?', '/', '\\', ':', ';', '-', '_', '+', '~', ','],
          ['.', '"', "'", '[', ']', '{', '}', '<', '>', '|']
        ];
      }
      const r2 = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
      const r3 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', '-'];
      const r4 = ['z', 'x', 'c', 'v', 'b', 'n', 'm', '.', '_', ':'];
      const mapCase = (arr) => arr.map((ch) => (this.shift && /^[a-z]$/.test(ch) ? ch.toUpperCase() : ch));
      return [
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
        mapCase(r2),
        mapCase(r3),
        mapCase(r4)
      ];
    },

    getFieldLabel(input) {
      if (!input) return 'Digitar texto';
      if (input.id) {
        const labelEl = document.querySelector(`label[for="${input.id}"]`);
        if (labelEl && labelEl.textContent) return labelEl.textContent.trim();
      }
      return input.getAttribute('aria-label') || input.placeholder || 'Digitar texto';
    },

    open(input) {
      if (!input || input.type === 'file') return;
      this.targetInput = input;
      this.value = String(input.value || '');
      this.shift = false;
      this.symbols = false;
      this.showPassword = false;
      this.isOpen = true;

      const labelEl = $('tv-kbd-label');
      if (labelEl) labelEl.textContent = this.getFieldLabel(input);

      const passBtn = $('tv-kbd-toggle-pass');
      if (passBtn) {
        const isPass = input.type === 'password';
        passBtn.hidden = !isPass;
        passBtn.textContent = 'Mostrar';
      }

      this.renderShortcuts();
      this.renderGrid();
      this.updateDisplay();

      const overlay = $('tv-keyboard-overlay');
      if (overlay) {
        overlay.hidden = false;
        const firstShortcut = overlay.querySelector('.tv-kbd-key--shortcut');
        const firstKey = overlay.querySelector('.tv-kbd-key');
        NavManager.focusElement(firstShortcut || firstKey);
      }
    },

    close(commit = true) {
      if (!this.isOpen) return;
      const input = this.targetInput;
      if (commit && input) {
        this.syncToInput(true);
      }
      this.isOpen = false;
      this.targetInput = null;

      const overlay = $('tv-keyboard-overlay');
      if (overlay) overlay.hidden = true;

      if (input && document.contains(input) && !input.closest('[hidden]')) {
        NavManager.focusElement(input);
      }
    },

    syncToInput(dispatchChange = false) {
      if (!this.targetInput) return;
      this.targetInput.value = this.value;
      try {
        this.targetInput.dispatchEvent(new Event('input', { bubbles: true }));
        if (dispatchChange) {
          this.targetInput.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } catch (err) {
        // Fallback para ambientes antigos
      }
    },

    updateDisplay() {
      const valueEl = $('tv-kbd-value');
      if (!valueEl) return;
      const isPass = this.targetInput && this.targetInput.type === 'password' && !this.showPassword;
      if (!this.value) {
        const placeholder = this.targetInput && this.targetInput.placeholder ? this.targetInput.placeholder : '';
        valueEl.textContent = placeholder;
        valueEl.classList.add('is-placeholder');
      } else {
        valueEl.textContent = isPass ? '•'.repeat(this.value.length) : this.value;
        valueEl.classList.remove('is-placeholder');
      }
      const displayBox = valueEl.parentElement;
      if (displayBox) {
        displayBox.scrollLeft = displayBox.scrollWidth;
      }
    },

    insertText(text) {
      this.value += String(text || '');
      this.updateDisplay();
      this.syncToInput(false);
    },

    backspace() {
      if (!this.value.length) return;
      this.value = this.value.slice(0, -1);
      this.updateDisplay();
      this.syncToInput(false);
    },

    clearAll() {
      this.value = '';
      this.updateDisplay();
      this.syncToInput(false);
    },

    toggleShift() {
      this.symbols = false;
      this.shift = !this.shift;
      this.renderGrid('action:shift');
    },

    toggleSymbols() {
      this.symbols = !this.symbols;
      this.renderGrid('action:symbols');
    },

    togglePasswordVisibility() {
      this.showPassword = !this.showPassword;
      const passBtn = $('tv-kbd-toggle-pass');
      if (passBtn) {
        passBtn.textContent = this.showPassword ? 'Ocultar' : 'Mostrar';
      }
      this.updateDisplay();
    },

    createKeyButton(label, extraClass, keyId, onClick) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tv-kbd-key focusable ${extraClass || ''}`.trim();
      btn.dataset.focusZone = 'keyboard';
      btn.dataset.kbdId = keyId;
      btn.textContent = label;
      btn.addEventListener('click', onClick);
      return btn;
    },

    renderShortcuts() {
      const wrap = $('tv-kbd-shortcuts');
      if (!wrap) return;
      wrap.innerHTML = '';
      const shortcuts = this.getShortcuts(this.targetInput);
      shortcuts.forEach((token) => {
        const btn = this.createKeyButton(token, 'tv-kbd-key--shortcut', `sc:${token}`, () => {
          this.insertText(token);
        });
        wrap.appendChild(btn);
      });
    },

    renderGrid(preserveFocusId) {
      const grid = $('tv-kbd-grid');
      if (!grid) return;
      grid.innerHTML = '';

      const rows = this.getRows();
      rows.forEach((chars, rowIdx) => {
        const rowEl = document.createElement('div');
        rowEl.className = 'tv-kbd-row';

        if (rowIdx === 3 && !this.symbols) {
          const shiftBtn = this.createKeyButton(
            this.shift ? 'ABC' : 'abc',
            `tv-kbd-key--fn tv-kbd-key--wide${this.shift ? ' is-active' : ''}`,
            'action:shift',
            () => this.toggleShift()
          );
          rowEl.appendChild(shiftBtn);
        }

        chars.forEach((ch) => {
          const btn = this.createKeyButton(ch, '', `ch:${rowIdx}:${ch}`, () => {
            this.insertText(ch);
          });
          rowEl.appendChild(btn);
        });

        grid.appendChild(rowEl);
      });

      // Linha final de ações
      const actionRow = document.createElement('div');
      actionRow.className = 'tv-kbd-row';

      actionRow.appendChild(
        this.createKeyButton(
          this.symbols ? 'ABC' : '#+=',
          `tv-kbd-key--fn tv-kbd-key--wide${this.symbols ? ' is-active' : ''}`,
          'action:symbols',
          () => this.toggleSymbols()
        )
      );
      actionRow.appendChild(
        this.createKeyButton('Espaço', 'tv-kbd-key--space', 'action:space', () => this.insertText(' '))
      );
      actionRow.appendChild(
        this.createKeyButton('Apagar', 'tv-kbd-key--fn tv-kbd-key--wide', 'action:backspace', () => this.backspace())
      );
      actionRow.appendChild(
        this.createKeyButton('Limpar', 'tv-kbd-key--fn tv-kbd-key--wide', 'action:clear', () => this.clearAll())
      );
      actionRow.appendChild(
        this.createKeyButton('Concluir', 'tv-kbd-key--primary', 'action:done', () => this.close(true))
      );

      grid.appendChild(actionRow);

      if (preserveFocusId) {
        const target = grid.querySelector(`[data-kbd-id="${preserveFocusId}"]`);
        if (target) NavManager.focusElement(target);
      }
    }
  };

  function isAnyModalOpen() {
    return (
      TVKeyboard.isOpen ||
      !$('modal-sources').hidden ||
      !$('modal-exit').hidden ||
      !$('modal-themes').hidden ||
      !$('modal-organize-cats').hidden
    );
  }

  function getActiveModal() {
    if (TVKeyboard.isOpen && !$('tv-keyboard-overlay').hidden) return $('tv-keyboard-overlay');
    if (!$('modal-exit').hidden) return $('modal-exit');
    if (!$('modal-themes').hidden) return $('modal-themes');
    if (!$('modal-organize-cats').hidden) return $('modal-organize-cats');
    if (!$('modal-sources').hidden) return $('modal-sources');
    return null;
  }

  function syncHeroFavButton(item) {
    const btn = $('hero-fav-btn');
    const label = $('hero-fav-label');
    if (!btn || !label || !item) return;
    const isFav = FavoritesStore.isFavorite(item);
    btn.classList.toggle('btn--fav-active', isFav);
    label.textContent = isFav ? '★ Favorito' : 'Favoritar';
  }

  function syncDetailsFavButton(item) {
    const btn = $('btn-details-fav');
    const label = $('btn-details-fav-label');
    if (!btn || !label || !item) return;
    const isFav = FavoritesStore.isFavorite(item);
    btn.classList.toggle('btn--fav-active', isFav);
    label.textContent = isFav ? '★ Favorito' : 'Favoritar';
  }

  function updateCardFavoriteBadges(targetItem, isFav) {
    const targetKey = FavoritesStore.getKey(targetItem);
    document.querySelectorAll('.media-card').forEach((card) => {
      if (!card._item) return;
      if (FavoritesStore.getKey(card._item) !== targetKey) return;
      const thumbWrap = card.querySelector('.media-card__thumb-wrap');
      if (!thumbWrap) return;
      const existing = thumbWrap.querySelector('.media-card__fav-badge');
      if (isFav && !existing) {
        const badge = document.createElement('span');
        badge.className = 'media-card__fav-badge';
        badge.setAttribute('aria-label', 'Favorito');
        badge.textContent = '★';
        thumbWrap.insertBefore(badge, thumbWrap.firstChild);
      } else if (!isFav && existing) {
        existing.remove();
      }
    });
  }

  function toggleFavoriteWithFeedback(item) {
    if (!item) return false;
    const isFav = FavoritesStore.toggle(item);
    showToast(isFav ? `★ "${item.title}" adicionado aos Favoritos` : `"${item.title}" removido dos Favoritos`);
    updateCardFavoriteBadges(item, isFav);

    const heroItem = AppState.heroItems[AppState.heroIndex];
    if (heroItem && FavoritesStore.getKey(heroItem) === FavoritesStore.getKey(item)) {
      syncHeroFavButton(heroItem);
    }
    if (AppState.selectedDetailsItem && FavoritesStore.getKey(AppState.selectedDetailsItem) === FavoritesStore.getKey(item)) {
      syncDetailsFavButton(AppState.selectedDetailsItem);
    }
    if ($('catalog-inspector') && !$('catalog-inspector').hidden) {
      const curFocus = NavManager.currentFocusEl;
      if (curFocus && curFocus._item && FavoritesStore.getKey(curFocus._item) === FavoritesStore.getKey(item)) {
        const favBadgeEl = $('inspector-fav-badge');
        if (favBadgeEl) favBadgeEl.hidden = !isFav;
      }
    }

    // Atualiza contadores e listas de favoritos sem perder o foco
    if (AppState.view === 'home') {
      const prevFocused = NavManager.currentFocusEl;
      const prevInHero = prevFocused && prevFocused.closest('#hero-banner');
      renderHomeCarousels();
      if (prevInHero && document.contains(prevFocused)) {
        NavManager.focusElement(prevFocused);
      }
    } else if (AppState.view === 'live' || AppState.view === 'movies' || AppState.view === 'series') {
      const rawAll = AppState.items.filter((i) => i.type === (AppState.view === 'live' ? 'live' : AppState.view === 'movies' ? 'movie' : 'series'));
      const favCount = FavoritesStore.getFavoriteItems(rawAll).length;
      const visibleCount = AppState.view === 'live'
        ? rawAll.filter((i) => !CategoryPrefsStore.isHidden(i.group)).length
        : rawAll.length;
      $('catalog-subtitle').textContent = `${visibleCount} ${visibleCount === 1 ? 'título disponível' : 'títulos disponíveis'} · ${favCount} ${favCount === 1 ? 'favorito' : 'favoritos'}`;

      if (AppState.view === 'live') {
        const favGroupCountEl = document.querySelector(`#live-groups-list .live-group-btn[data-cat="${FAVORITES_CATEGORY_NAME}"] .live-group-btn__count`);
        if (favGroupCountEl) favGroupCountEl.textContent = String(favCount);
      } else {
        const favTab = document.querySelector(`#catalog-categories .filter-tab[data-cat="${FAVORITES_CATEGORY_NAME}"]`);
        if (favTab) favTab.textContent = favCount ? `${FAVORITES_CATEGORY_NAME} (${favCount})` : FAVORITES_CATEGORY_NAME;
      }

      if (AppState.activeCategoryFilter === FAVORITES_CATEGORY_NAME) {
        renderCatalogView(AppState.view);
        NavManager.focusFirstInView();
      }
    } else if (AppState.view === 'search' && AppState.searchFilter === 'favorites') {
      renderSearchResults();
    }

    return isFav;
  }

  function openThemesModal() {
    AppState.lastFocusBeforeModal = NavManager.currentFocusEl;
    $('modal-themes').hidden = false;
    ThemeManager.renderModal();
  }

  function renderOrganizeCatsList(preserveFocus) {
    const listEl = $('organize-cats-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    const cats = CategoryPrefsStore.getAllLiveCategories();
    if (!cats.length) {
      listEl.innerHTML = '<p class="modal-subtitle">Nenhuma categoria de TV ao vivo disponível na lista ativa.</p>';
      return;
    }

    const counts = new Map();
    AppState.items.forEach((it) => {
      if (it.type === 'live') {
        counts.set(it.group, (counts.get(it.group) || 0) + 1);
      }
    });

    const frag = document.createDocumentFragment();
    let targetFocusBtn = null;

    cats.forEach((cat, idx) => {
      const isHidden = CategoryPrefsStore.isHidden(cat);
      const count = counts.get(cat) || 0;
      const row = document.createElement('div');
      row.className = `org-cat-row${isHidden ? ' is-hidden-cat' : ''}`;

      row.innerHTML = `
        <div class="org-cat-row__info">
          <span class="org-cat-row__pos">${String(idx + 1).padStart(2, '0')}</span>
          <div class="org-cat-row__text">
            <p class="org-cat-row__name">${escapeHtml(cat)}</p>
            <p class="org-cat-row__meta">${count} ${count === 1 ? 'canal' : 'canais'}${isHidden ? ' · Oculta' : ''}</p>
          </div>
        </div>
        <div class="org-cat-row__actions">
          <button type="button" class="btn btn--glass btn--xs focusable js-org-up" data-focus-zone="modal" ${idx === 0 ? 'disabled' : ''}>↑ Subir</button>
          <button type="button" class="btn btn--glass btn--xs focusable js-org-down" data-focus-zone="modal" ${idx === cats.length - 1 ? 'disabled' : ''}>↓ Descer</button>
          <button type="button" class="btn btn--glass btn--xs focusable js-org-hide ${isHidden ? '' : 'btn--toggle-on'}" data-focus-zone="modal">${isHidden ? 'Mostrar' : 'Visível'}</button>
        </div>
      `;

      const upBtn = row.querySelector('.js-org-up');
      const downBtn = row.querySelector('.js-org-down');
      const hideBtn = row.querySelector('.js-org-hide');

      upBtn.addEventListener('click', () => {
        if (CategoryPrefsStore.moveCategory(cat, -1)) {
          syncAfterCategoryOrganize();
          renderOrganizeCatsList({ cat, action: idx - 1 === 0 ? 'down' : 'up' });
        }
      });

      downBtn.addEventListener('click', () => {
        if (CategoryPrefsStore.moveCategory(cat, 1)) {
          syncAfterCategoryOrganize();
          renderOrganizeCatsList({ cat, action: idx + 1 === cats.length - 1 ? 'up' : 'down' });
        }
      });

      hideBtn.addEventListener('click', () => {
        CategoryPrefsStore.toggleHidden(cat);
        syncAfterCategoryOrganize();
        renderOrganizeCatsList({ cat, action: 'hide' });
      });

      if (preserveFocus && preserveFocus.cat === cat) {
        if (preserveFocus.action === 'up' && !upBtn.disabled) targetFocusBtn = upBtn;
        else if (preserveFocus.action === 'down' && !downBtn.disabled) targetFocusBtn = downBtn;
        else targetFocusBtn = hideBtn;
      }

      frag.appendChild(row);
    });

    listEl.appendChild(frag);

    if (targetFocusBtn) {
      NavManager.focusElement(targetFocusBtn);
    } else if (!preserveFocus) {
      const firstFocusable = listEl.querySelector('.focusable:not([disabled])');
      NavManager.focusElement(firstFocusable || $('btn-cats-done'));
    }
  }

  function syncAfterCategoryOrganize() {
    if (AppState.view === 'live') {
      renderCatalogView('live');
    } else if (AppState.view === 'home') {
      renderHomeCarousels();
    }
  }

  function openOrganizeCatsModal() {
    AppState.lastFocusBeforeModal = NavManager.currentFocusEl;
    $('modal-organize-cats').hidden = false;
    renderOrganizeCatsList();
  }

  function renderEpisodesSelector(container, item, episodes) {
    if (!episodes || !episodes.length) {
      container.hidden = true;
      return;
    }

    item._firstEpisodeUrl = episodes[0].url;
    item._firstEpisodeTitle = episodes[0].title;
    container.hidden = false;

    const seasons = [...new Set(episodes.map((e) => String(e.season || '1')))];
    let activeSeason = seasons[0];

    const renderList = () => {
      const filtered = episodes.filter((e) => String(e.season || '1') === activeSeason);
      item._activeSeasonEpisodes = filtered;
      if (filtered.length) {
        item._firstEpisodeUrl = filtered[0].url;
        item._firstEpisodeTitle = filtered[0].title;
      }

      container.innerHTML = '';

      const head = document.createElement('div');
      head.className = 'details-episodes__head';
      const watchedTotal = WatchedStore.countWatched(item, filtered);
      head.innerHTML = `
        <span class="details-episodes__summary">Temporada ${escapeHtml(activeSeason)} · ${filtered.length} ${filtered.length === 1 ? 'episódio' : 'episódios'}</span>
        <span class="details-episodes__summary">${watchedTotal > 0 ? `${watchedTotal} de ${filtered.length} assistidos` : 'Nenhum episódio assistido ainda'}</span>
      `;
      container.appendChild(head);

      if (seasons.length > 1) {
        const seasonsBar = document.createElement('div');
        seasonsBar.className = 'details-seasons';
        seasons.forEach((s) => {
          const sBtn = document.createElement('button');
          sBtn.type = 'button';
          sBtn.className = `filter-tab focusable ${s === activeSeason ? 'is-active' : ''}`;
          sBtn.dataset.focusZone = 'details';
          sBtn.textContent = `Temporada ${s}`;
          sBtn.addEventListener('click', () => {
            activeSeason = s;
            renderList();
          });
          seasonsBar.appendChild(sBtn);
        });
        container.appendChild(seasonsBar);
      }

      const epList = document.createElement('div');
      epList.className = 'details-episodes-list';
      filtered.forEach((ep, epIdx) => {
        const isWatched = WatchedStore.isWatched(item, ep);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `episode-btn focusable${isWatched ? ' is-watched' : ''}`;
        btn.dataset.focusZone = 'details';
        const thumbSrc = ep.thumb || item.backdrop || item.logo || '';
        const epCode = `T${escapeHtml(ep.season)} · E${String(ep.episodeNum).padStart(2, '0')}`;

        btn.innerHTML = `
          <div class="episode-btn__thumb-wrap">
            ${thumbSrc ? `<img class="episode-btn__img" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(ep.title)}" loading="lazy" referrerpolicy="no-referrer" />` : ''}
            <div class="episode-btn__fallback" ${thumbSrc ? 'hidden' : ''}>${epCode}</div>
            ${isWatched ? '<span class="watched-badge">✓ Assistido</span>' : ''}
          </div>
          <div class="episode-btn__body">
            <span class="episode-btn__num">${epCode}</span>
            <span class="episode-btn__title">${escapeHtml(ep.title)}</span>
          </div>
        `;

        const imgEl = btn.querySelector('.episode-btn__img');
        const fallbackEl = btn.querySelector('.episode-btn__fallback');
        if (imgEl && fallbackEl) {
          imgEl.addEventListener('error', () => {
            imgEl.hidden = true;
            fallbackEl.hidden = false;
          });
        }

        btn.addEventListener('click', () => {
          MediaPlayer.open(
            { ...item, title: `${item.title} — ${ep.title}` },
            ep.url,
            { seriesItem: item, episodes: filtered, episodeIndex: epIdx }
          );
        });
        epList.appendChild(btn);
      });
      container.appendChild(epList);
    };

    renderList();
  }

  function syncDetailsHeaderMeta(item) {
    const typeLabel = item.type === 'live' ? 'Canal Ao Vivo' : item.type === 'movie' ? 'Filme' : 'Série';
    const metaParts = [typeLabel, item.genre || item.group];
    if (item.year) metaParts.push(item.year);
    if (item.duration) metaParts.push(item.duration);
    if (item.resolution) metaParts.push(item.resolution);
    $('details-meta').textContent = metaParts.filter(Boolean).join(' · ');

    const imdbEl = $('details-imdb');
    if (imdbEl) {
      if (item.rating) {
        imdbEl.textContent = `★ IMDb ${item.rating}`;
        imdbEl.hidden = false;
      } else {
        imdbEl.hidden = true;
      }
    }
  }

  async function openDetailsModal(item) {
    if (!item) return;
    if (AppState.view !== 'details') {
      AppState.previousView = AppState.view;
      AppState.lastFocusBeforeDetails = NavManager.currentFocusEl;
    }
    AppState.selectedDetailsItem = item;

    const originEl = $('details-origin-label');
    if (originEl) {
      const typeTitle = item.type === 'series' ? 'Série' : item.type === 'movie' ? 'Filme' : 'Canal Ao Vivo';
      originEl.textContent = item.group ? `${typeTitle} · ${item.group}` : typeTitle;
    }

    const img = $('details-image');
    const posterWrap = $('details-poster-wrap');
    const posterEl = $('details-poster');
    const backdropSrc = item.backdrop || item.logo || '';
    const coverSrc = item.logo || item.backdrop || '';

    if (backdropSrc) {
      img.hidden = false;
      img.onerror = () => {
        img.hidden = true;
      };
      img.src = backdropSrc;
    } else {
      img.hidden = true;
      img.removeAttribute('src');
    }
    img.alt = item.title;

    if (coverSrc) {
      posterWrap.hidden = false;
      posterEl.classList.toggle('details-poster--logo', Boolean(item.isLogo));
      posterEl.onerror = () => {
        posterWrap.hidden = true;
      };
      posterEl.src = coverSrc;
      posterEl.alt = item.title;
    } else {
      posterWrap.hidden = true;
      posterEl.removeAttribute('src');
    }

    syncDetailsHeaderMeta(item);
    syncDetailsFavButton(item);
    $('details-title').textContent = item.title;
    $('details-desc').textContent = item.description || 'Sem descrição detalhada.';

    const epgBox = $('details-epg-box');
    const episodesBox = $('details-episodes');
    episodesBox.hidden = true;
    episodesBox.innerHTML = '';

    if (item.type === 'live') {
      const { now, next } = EPGStore.getNowAndNext(item);
      epgBox.hidden = false;
      $('details-epg-now').textContent = now ? `${now.title} (${formatTimeHM(now.start)} – ${formatTimeHM(now.stop)})` : 'Transmissão Ao Vivo';
      $('details-epg-next').textContent = next ? `${next.title} (${formatTimeHM(next.start)} – ${formatTimeHM(next.stop)})` : 'Sem informação seguinte';
    } else {
      epgBox.hidden = true;
    }

    // Abre janela dedicada em tela cheia (#view-details)
    const detailsPageEl = $('view-details').querySelector('.details-page');
    if (detailsPageEl) {
      detailsPageEl.classList.toggle('details-page--series', item.type === 'series');
    }
    AppState.view = 'details';
    $('app-shell').dataset.view = 'details';
    $('view-home').hidden = true;
    $('view-catalog').hidden = true;
    $('view-epg').hidden = true;
    $('view-search').hidden = true;
    $('view-details').hidden = false;
    $('main-content').scrollTop = 0;
    $('top-nav').classList.remove('is-scrolled');
    triggerViewEnterAnimation($('view-details'));
    NavManager.focusElement($('btn-details-play'));

    const xtreamCfg = item._xtreamConfig || AppState.activeXtreamConfig;

    // Se for filme Xtream Codes, busca sinopse completa e IMDb via get_vod_info
    if (item.type === 'movie' && item.streamId && xtreamCfg && !item._metaLoaded) {
      if (!item.hasPlot) {
        $('details-desc').textContent = 'Carregando sinopse do filme...';
      }
      enrichItemMetadata(item).then(() => {
        if (AppState.selectedDetailsItem !== item || AppState.view !== 'details') return;
        syncDetailsHeaderMeta(item);
        $('details-desc').textContent = item.description || 'Sinopse indisponível no servidor para este filme.';
      });
      return;
    }

    // Se a série já possui episódios em cache/catálogo padrão
    if (item.type === 'series' && Array.isArray(item.episodes) && item.episodes.length) {
      renderEpisodesSelector(episodesBox, item, item.episodes);
      return;
    }

    // Se for série Xtream Codes, busca episódios, sinopse e IMDb dinamicamente
    if (item.type === 'series' && item.seriesId && xtreamCfg) {
      const loadEpisodes = async () => {
        episodesBox.hidden = false;
        episodesBox.innerHTML = '<span class="source-item__meta">Carregando episódios...</span>';
        try {
          const info = await XtreamClient.fetchSeriesEpisodes(xtreamCfg, item.seriesId);
          if (AppState.selectedDetailsItem !== item || AppState.view !== 'details') return;
          if (info.plot) {
            item.description = info.plot;
            item.hasPlot = true;
            $('details-desc').textContent = info.plot;
          }
          if (info.rating) item.rating = info.rating;
          if (info.year) item.year = info.year;
          if (info.genre) item.genre = info.genre;
          item._metaLoaded = true;
          syncDetailsHeaderMeta(item);

          if (info.episodes.length) {
            item.episodes = info.episodes;
            renderEpisodesSelector(episodesBox, item, info.episodes);
          } else {
            episodesBox.innerHTML = '<span class="source-item__meta">Nenhum episódio disponível para esta série no servidor.</span>';
          }
        } catch (err) {
          if (AppState.selectedDetailsItem !== item || AppState.view !== 'details') return;
          const reason = err && err.message ? err.message : 'Erro de conexão';
          episodesBox.innerHTML = `
            <span class="source-item__meta" style="color: #FF6961;">Erro ao carregar episódios: ${escapeHtml(reason)}</span>
            <div>
              <button type="button" id="btn-retry-episodes" class="btn btn--glass btn--sm focusable" data-focus-zone="details">Tentar novamente</button>
            </div>
          `;
          const retryBtn = $('btn-retry-episodes');
          if (retryBtn) {
            retryBtn.addEventListener('click', loadEpisodes);
          }
        }
      };
      loadEpisodes();
    }
  }

  function closeDetailsView() {
    if (AppState.view !== 'details') return;
    const prev = AppState.previousView && AppState.previousView !== 'details' ? AppState.previousView : 'home';
    AppState.view = prev;
    $('app-shell').dataset.view = prev;

    document.querySelectorAll('.nav-link').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.nav === prev);
    });

    $('view-details').hidden = true;
    $('view-home').hidden = prev !== 'home';
    $('view-catalog').hidden = !['live', 'movies', 'series'].includes(prev);
    $('view-epg').hidden = prev !== 'epg';
    $('view-search').hidden = prev !== 'search';

    const targetEl = prev === 'home'
      ? $('view-home')
      : prev === 'epg'
        ? $('view-epg')
        : prev === 'search'
          ? $('view-search')
          : $('view-catalog');

    if (prev === 'home') {
      renderHomeCarousels();
    }

    triggerViewEnterAnimation(targetEl);

    if (AppState.lastFocusBeforeDetails && document.contains(AppState.lastFocusBeforeDetails) && !AppState.lastFocusBeforeDetails.closest('[hidden]')) {
      NavManager.focusElement(AppState.lastFocusBeforeDetails);
    } else {
      NavManager.focusFirstInView();
    }
  }

  function openSourcesModal() {
    AppState.lastFocusBeforeModal = NavManager.currentFocusEl;
    SourceManager.renderSavedList();
    SourceManager.setFeedback('');
    $('modal-sources').hidden = false;
    NavManager.focusElement($('btn-close-sources'));
  }

  function openExitModal() {
    AppState.lastFocusBeforeModal = NavManager.currentFocusEl;
    $('modal-exit').hidden = false;
    NavManager.focusElement($('btn-exit-cancel'));
  }

  function closeAllModals(restoreFocus = true) {
    if (TVKeyboard.isOpen) {
      TVKeyboard.close(true);
    }
    $('modal-sources').hidden = true;
    $('modal-exit').hidden = true;
    $('modal-themes').hidden = true;
    $('modal-organize-cats').hidden = true;

    if (restoreFocus && AppState.lastFocusBeforeModal && document.contains(AppState.lastFocusBeforeModal) && !AppState.lastFocusBeforeModal.closest('[hidden]')) {
      NavManager.focusElement(AppState.lastFocusBeforeModal);
    }
  }

  /* ========================================================================
     14. Troca de Telas e Gerenciador de Navegação Espacial (Controle Remoto)
     ======================================================================== */

  function triggerViewEnterAnimation(viewEl) {
    if (!viewEl) return;
    viewEl.classList.remove('view--entering');
    requestAnimationFrame(() => {
      viewEl.classList.add('view--entering');
    });
  }

  function switchView(targetView) {
    AppState.view = targetView;
    $('app-shell').dataset.view = targetView;

    document.querySelectorAll('.nav-link').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.nav === targetView);
    });

    const vHome = $('view-home');
    const vCatalog = $('view-catalog');
    const vEpg = $('view-epg');
    const vSearch = $('view-search');
    const vDetails = $('view-details');

    vHome.hidden = targetView !== 'home';
    vCatalog.hidden = !['live', 'movies', 'series'].includes(targetView);
    vEpg.hidden = targetView !== 'epg';
    vSearch.hidden = targetView !== 'search';
    if (vDetails) vDetails.hidden = targetView !== 'details';

    $('main-content').scrollTop = 0;
    const catCol = $('catalog-main-col');
    if (catCol) catCol.scrollTop = 0;
    $('top-nav').classList.remove('is-scrolled');

    let activeViewEl = vHome;
    if (targetView === 'home') {
      renderHero();
      renderHomeCarousels();
      activeViewEl = vHome;
    } else if (targetView === 'live' || targetView === 'movies' || targetView === 'series') {
      AppState.activeCategoryFilter = 'Todas';
      AppState.catalogRenderLimit = CATALOG_PAGE_SIZE;
      renderCatalogView(targetView);
      activeViewEl = vCatalog;
    } else if (targetView === 'epg') {
      renderEpgView();
      activeViewEl = vEpg;
    } else if (targetView === 'search') {
      renderSearchResults();
      activeViewEl = vSearch;
    }

    triggerViewEnterAnimation(activeViewEl);
  }

  const NavManager = {
    currentFocusEl: null,

    getFocusableScope() {
      if (MediaPlayer.isOpen) return $('player-overlay');
      const modal = getActiveModal();
      if (modal) return modal;
      return document;
    },

    getAllFocusables() {
      const scope = this.getFocusableScope();
      const candidates = Array.from(scope.querySelectorAll('.focusable'));
      return candidates.filter((el) => {
        if (el.disabled || el.hidden) return false;
        if (el.closest('[hidden]')) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
    },

    focusElement(el) {
      if (!el || el.hidden || el.closest('[hidden]')) return;

      if (this.currentFocusEl && this.currentFocusEl !== el) {
        this.currentFocusEl.classList.remove('is-focused');
        if (this.currentFocusEl.tagName === 'INPUT') {
          this.currentFocusEl.blur();
        }
      }

      this.currentFocusEl = el;
      el.classList.add('is-focused');

      // Atualiza prévia do Spotlight ao navegar pelas sugestões da Home
      if (el.classList.contains('hero-sugg-btn')) {
        const hIdx = Number(el.dataset.heroIdx);
        if (Number.isFinite(hIdx) && hIdx !== AppState.heroIndex && AppState.heroItems[hIdx]) {
          AppState.heroIndex = hIdx;
          renderHero(false);
        }
      }

      // Atualiza painel lateral de IMDb & Sinopse em Filmes e Séries + paginação automática
      const catalogGrid = el.closest('#catalog-grid');
      if (catalogGrid && el.classList.contains('media-card')) {
        if ((AppState.view === 'movies' || AppState.view === 'series') && el._item) {
          updateCatalogInspector(el._item);
        }
        if (typeof catalogGrid._expandNextBatch === 'function') {
          const cards = Array.from(catalogGrid.children);
          if (cards.indexOf(el) >= cards.length - 6) {
            catalogGrid._expandNextBatch();
          }
        }
      }

      // Scroll suave 60fps cancelável (zero travamentos na Smart TV Tizen 5.5)
      const track = el.closest('.carousel-track');
      if (track) {
        if (typeof track._expandSlice === 'function') {
          const cards = Array.from(track.children);
          if (cards.indexOf(el) >= cards.length - 4) {
            track._expandSlice();
          }
        }
        const homeCarousels = $('home-carousels');
        const row = track.closest('.carousel-row');
        if (homeCarousels && row && typeof homeCarousels._expandRows === 'function' && homeCarousels._hasMoreRows && homeCarousels._hasMoreRows()) {
          const rIdx = Number(row.dataset.rowIndex || 0);
          if (rIdx >= homeCarousels.children.length - 2) {
            homeCarousels._expandRows();
          }
        }
        SmoothScroller.ensureVisible(track, el, { axis: 'x', inline: 'center', duration: 175 });
        SmoothScroller.ensureVisible($('main-content'), row || el, { axis: 'y', padTop: 110, padBottom: 60, duration: 185 });
      } else if (el.closest('#live-groups-list')) {
        SmoothScroller.ensureVisible($('live-groups-list'), el, { axis: 'y', padTop: 32, padBottom: 32, duration: 150 });
      } else if (el.closest('#catalog-main-col')) {
        SmoothScroller.ensureVisible($('catalog-main-col'), el, { axis: 'y', padTop: 36, padBottom: 48, duration: 165 });
      } else if (el.closest('.filter-strip')) {
        SmoothScroller.ensureVisible(el.closest('.filter-strip'), el, { axis: 'x', inline: 'center', duration: 150 });
      } else if (el.classList.contains('player-ep-card')) {
        SmoothScroller.ensureVisible($('player-episodes-track'), el, { axis: 'x', inline: 'center', duration: 160 });
      } else if (el.classList.contains('episode-btn')) {
        const epTrack = el.closest('.details-episodes-list');
        if (epTrack) SmoothScroller.ensureVisible(epTrack, el, { axis: 'x', inline: 'center', duration: 160 });
        const epBox = $('details-episodes');
        if (epBox) SmoothScroller.ensureVisible($('main-content'), epBox, { axis: 'y', padTop: 95, padBottom: 36, duration: 175 });
      } else if (el.classList.contains('epg-block')) {
        SmoothScroller.ensureVisible($('epg-grid-wrapper'), el, { inline: 'center', padTop: 80, padBottom: 48, duration: 155 });
        updateEpgInspector(el._channel, el._prog);
      } else if (el.closest('.organize-cats-list')) {
        SmoothScroller.ensureVisible(el.closest('.organize-cats-list'), el, { axis: 'y', padTop: 28, padBottom: 28, duration: 145 });
      } else if (el.closest('.saved-sources-list')) {
        SmoothScroller.ensureVisible(el.closest('.saved-sources-list'), el, { axis: 'y', padTop: 28, padBottom: 28, duration: 145 });
      } else if (!el.closest('.top-nav') && !el.closest('.player-overlay') && !el.closest('.modal-backdrop')) {
        SmoothScroller.ensureVisible($('main-content'), el, { axis: 'y', padTop: 110, padBottom: 70, duration: 175 });
      }
    },

    focusFirstInView() {
      const list = this.getAllFocusables();
      if (!list.length) return;
      if (AppState.view === 'live' && !MediaPlayer.isOpen && !isAnyModalOpen()) {
        const activeGroup = $('live-groups-list') && $('live-groups-list').querySelector('.live-group-btn.is-active');
        if (activeGroup) {
          this.focusElement(activeGroup);
          return;
        }
      }
      const preferred = list.find((el) => !el.closest('.top-nav')) || list[0];
      this.focusElement(preferred);
    },

    move(direction) {
      const cur = this.currentFocusEl;
      if (!cur || !document.contains(cur) || cur.closest('[hidden]')) {
        this.focusFirstInView();
        return;
      }

      // Se um input estiver focado no modo edição e usuário apertar Esquerda/Direita, mantém cursor
      if (cur.tagName === 'INPUT' && (direction === 'left' || direction === 'right') && document.activeElement === cur) {
        return;
      }

      // Navegação vertical linear na barra lateral esquerda de grupos de TV Ao Vivo
      if (cur.closest('#live-groups-list')) {
        const groupBtns = Array.from($('live-groups-list').querySelectorAll('.live-group-btn'));
        const idx = groupBtns.indexOf(cur);
        if (direction === 'down') {
          if (idx < groupBtns.length - 1) this.focusElement(groupBtns[idx + 1]);
          return;
        }
        if (direction === 'up') {
          if (idx > 0) {
            this.focusElement(groupBtns[idx - 1]);
          } else {
            const orgBtn = $('btn-organize-live-cats');
            if (orgBtn && !orgBtn.hidden) this.focusElement(orgBtn);
          }
          return;
        }
        if (direction === 'right') {
          const firstCard = $('catalog-grid') && $('catalog-grid').querySelector('.focusable');
          if (firstCard) this.focusElement(firstCard);
          return;
        }
        if (direction === 'left') {
          return;
        }
      }

      // Do botão "Organizar" na sidebar de TV Ao Vivo para baixo -> primeiro grupo
      if (cur.id === 'btn-organize-live-cats' && direction === 'down') {
        const firstGrp = $('live-groups-list') && $('live-groups-list').querySelector('.live-group-btn');
        if (firstGrp) {
          this.focusElement(firstGrp);
          return;
        }
      }

      // Na grade de TV Ao Vivo, apertar Esquerda na primeira coluna volta para o grupo ativo à esquerda
      if (AppState.view === 'live' && cur.closest('#catalog-grid') && direction === 'left') {
        const gridCards = Array.from($('catalog-grid').querySelectorAll('.media-card'));
        const curRect = cur.getBoundingClientRect();
        const hasLeftNeighbor = gridCards.some((c) => {
          if (c === cur) return false;
          const r = c.getBoundingClientRect();
          return r.right <= curRect.left + 12 && Math.abs(r.top - curRect.top) < curRect.height * 0.7;
        });
        if (!hasLeftNeighbor) {
          const activeGrp = $('live-groups-list') && ($('live-groups-list').querySelector('.live-group-btn.is-active') || $('live-groups-list').querySelector('.live-group-btn'));
          if (activeGrp) {
            this.focusElement(activeGrp);
            return;
          }
        }
      }

      // Navegação linear em faixas horizontais (teclado TV, carrosséis, sugestões, episódios, categorias)
      const linearContainer = cur.closest('.tv-kbd-row, .carousel-track, .player-episodes-track, .details-episodes-list, .hero__suggestions, .filter-strip');
      if (linearContainer && (direction === 'left' || direction === 'right')) {
        const items = Array.from(linearContainer.querySelectorAll('.focusable'));
        const idx = items.indexOf(cur);
        if (direction === 'right' && idx < items.length - 1) {
          this.focusElement(items[idx + 1]);
          return;
        }
        if (direction === 'left' && idx > 0) {
          this.focusElement(items[idx - 1]);
          return;
        }
        return;
      }

      // Tratamento especial na Grade EPG para navegação precisa entre horários e canais
      if (cur.classList.contains('epg-block')) {
        const row = cur.closest('.epg-row');
        if (direction === 'left' || direction === 'right') {
          const blocks = Array.from(row.querySelectorAll('.epg-block'));
          const idx = blocks.indexOf(cur);
          if (direction === 'right' && idx < blocks.length - 1) {
            this.focusElement(blocks[idx + 1]);
          } else if (direction === 'left' && idx > 0) {
            this.focusElement(blocks[idx - 1]);
          }
          return;
        }

        const allRows = Array.from($('epg-rows').querySelectorAll('.epg-row'));
        const rIdx = allRows.indexOf(row);
        if (direction === 'down' && rIdx < allRows.length - 1) {
          const nextBlocks = Array.from(allRows[rIdx + 1].querySelectorAll('.epg-block'));
          this.focusNearestHorizontal(cur, nextBlocks);
          return;
        }
        if (direction === 'up' && rIdx > 0) {
          const prevBlocks = Array.from(allRows[rIdx - 1].querySelectorAll('.epg-block'));
          this.focusNearestHorizontal(cur, prevBlocks);
          return;
        }
      }

      // Tratamento especial na barra de progresso do Player VOD
      if (cur.id === 'player-seekbar' && (direction === 'left' || direction === 'right')) {
        MediaPlayer.seekBy(direction === 'right' ? 10 : -10);
        return;
      }

      // Solucionador Espacial Geométrico Geral
      const candidates = this.getAllFocusables().filter((el) => el !== cur);
      const curRect = cur.getBoundingClientRect();
      const cx = curRect.left + curRect.width / 2;
      const cy = curRect.top + curRect.height / 2;

      let best = null;
      let bestScore = Infinity;

      candidates.forEach((cand) => {
        const r = cand.getBoundingClientRect();
        const tx = r.left + r.width / 2;
        const ty = r.top + r.height / 2;
        const dx = tx - cx;
        const dy = ty - cy;

        let valid = false;
        let primaryDist = 0;
        let secondaryDist = 0;

        if (direction === 'up' && dy < -8) {
          valid = true;
          primaryDist = -dy;
          secondaryDist = Math.abs(dx);
        } else if (direction === 'down' && dy > 8) {
          valid = true;
          primaryDist = dy;
          secondaryDist = Math.abs(dx);
        } else if (direction === 'left' && dx < -8) {
          valid = true;
          primaryDist = -dx;
          secondaryDist = Math.abs(dy);
        } else if (direction === 'right' && dx > 8) {
          valid = true;
          primaryDist = dx;
          secondaryDist = Math.abs(dy);
        }

        if (!valid) return;

        // Penaliza desalinhamento perpendicular para manter movimento ortogonal intuitivo na TV
        const score = primaryDist + secondaryDist * 2.1;
        if (score < bestScore) {
          bestScore = score;
          best = cand;
        }
      });

      if (best) {
        this.focusElement(best);
      }
    },

    focusNearestHorizontal(refEl, targets) {
      if (!targets.length) return;
      const refRect = refEl.getBoundingClientRect();
      const refMid = refRect.left + refRect.width / 2;
      let best = targets[0];
      let bestDist = Infinity;
      targets.forEach((t) => {
        const r = t.getBoundingClientRect();
        const dist = Math.abs((r.left + r.width / 2) - refMid);
        if (dist < bestDist) {
          bestDist = dist;
          best = t;
        }
      });
      this.focusElement(best);
    },

    activateCurrent() {
      const cur = this.currentFocusEl;
      if (!cur) return;
      if (cur.tagName === 'INPUT') {
        if (TVKeyboard.shouldUse() && cur.type !== 'file') {
          TVKeyboard.open(cur);
          return;
        }
        cur.focus();
        return;
      }
      cur.click();
    }
  };

  /* ========================================================================
     15. Eventos de Controle Remoto (Keydown) e Interação
     ======================================================================== */

  function handleGlobalKeyDown(e) {
    const code = e.keyCode;
    const key = e.key;

    // Botão Voltar Tizen (10009) ou Escape
    if (code === 10009 || key === 'Escape') {
      e.preventDefault();
      if (TVKeyboard.isOpen) {
        TVKeyboard.close(true);
      } else if (MediaPlayer.isOpen) {
        MediaPlayer.close();
      } else if (isAnyModalOpen()) {
        closeAllModals(true);
      } else if (AppState.view === 'details') {
        closeDetailsView();
      } else if (AppState.view !== 'home') {
        switchView('home');
        NavManager.focusElement(document.querySelector('.nav-link[data-nav="home"]'));
      } else {
        openExitModal();
      }
      return;
    }

    // Atalhos diretos de dígitos e apagar quando o teclado próprio da TV está aberto
    if (TVKeyboard.isOpen) {
      if (key === 'Backspace') {
        e.preventDefault();
        TVKeyboard.backspace();
        return;
      }
      if (/^[0-9]$/.test(key)) {
        e.preventDefault();
        TVKeyboard.insertText(key);
        return;
      }
    }

    // Teclas dedicadas de mídia e canal do controle Samsung
    if (MediaPlayer.isOpen) {
      if (code === 10252 || code === 415 || code === 19) { // MediaPlayPause / Play / Pause
        e.preventDefault();
        MediaPlayer.togglePlayPause();
        return;
      }
      if (code === 413) { // MediaStop
        e.preventDefault();
        MediaPlayer.close();
        return;
      }
      if (code === 412) { // MediaRewind
        e.preventDefault();
        MediaPlayer.seekBy(-10);
        return;
      }
      if (code === 417) { // MediaFastForward
        e.preventDefault();
        MediaPlayer.seekBy(10);
        return;
      }
      if (code === 427) { // ChannelUp
        e.preventDefault();
        MediaPlayer.zapChannel(1);
        return;
      }
      if (code === 428) { // ChannelDown
        e.preventDefault();
        MediaPlayer.zapChannel(-1);
        return;
      }

      // Se OSD oculto no player ao vivo, setas Cima/Baixo trocam de canal rapidamente
      if (!MediaPlayer.isOsdVisible()) {
        if (key === 'ArrowUp' && MediaPlayer.currentItem && MediaPlayer.currentItem.type === 'live') {
          e.preventDefault();
          MediaPlayer.zapChannel(1);
          return;
        }
        if (key === 'ArrowDown' && MediaPlayer.currentItem && MediaPlayer.currentItem.type === 'live') {
          e.preventDefault();
          MediaPlayer.zapChannel(-1);
          return;
        }
        MediaPlayer.showOsd();
        if (key.startsWith('Arrow') || code === 13) {
          e.preventDefault();
          return;
        }
      } else {
        MediaPlayer.showOsd();
      }
    }

    // Atalho Botão Amarelo (ColorF2Yellow = 405) ou tecla F para favoritar item focado
    const isTyping = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (!TVKeyboard.isOpen && !isTyping && (code === 405 || key === 'f' || key === 'F')) {
      if (MediaPlayer.isOpen) {
        e.preventDefault();
        MediaPlayer.toggleFavoriteCurrent();
        return;
      }
      if (!isAnyModalOpen()) {
        const curEl = NavManager.currentFocusEl;
        let favTarget = null;
        if (AppState.view === 'details' && AppState.selectedDetailsItem) {
          favTarget = AppState.selectedDetailsItem;
        } else if (curEl && curEl._item) {
          favTarget = curEl._item;
        } else if (curEl && curEl.closest('#hero-banner')) {
          favTarget = AppState.heroItems[AppState.heroIndex] || AppState.items[0];
        }
        if (favTarget) {
          e.preventDefault();
          toggleFavoriteWithFeedback(favTarget);
          return;
        }
      }
    }

    // Navegação Direcional
    if (key === 'ArrowUp') {
      e.preventDefault();
      NavManager.move('up');
    } else if (key === 'ArrowDown') {
      e.preventDefault();
      NavManager.move('down');
    } else if (key === 'ArrowLeft') {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      e.preventDefault();
      NavManager.move('left');
    } else if (key === 'ArrowRight') {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      e.preventDefault();
      NavManager.move('right');
    } else if (code === 13 || key === 'Enter') {
      // Não bloqueia submit nativo se usuário já estiver digitando e pressionar Enter no botão submit
      if (document.activeElement && document.activeElement.tagName === 'INPUT') {
        document.activeElement.blur();
        return;
      }
      e.preventDefault();
      NavManager.activateCurrent();
    }
  }

  /* ========================================================================
     16. Inicialização de Listeners e Relógio da TV
     ======================================================================== */

  function bindUIEvents() {
    // Navegação superior
    document.querySelectorAll('.nav-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchView(btn.dataset.nav);
        NavManager.focusElement(btn);
      });
    });

    $('btn-open-themes').addEventListener('click', openThemesModal);
    $('btn-close-themes').addEventListener('click', () => closeAllModals(true));
    $('btn-open-sources').addEventListener('click', openSourcesModal);
    $('btn-close-sources').addEventListener('click', () => closeAllModals(true));
    $('btn-details-back-top').addEventListener('click', closeDetailsView);
    $('btn-details-back').addEventListener('click', closeDetailsView);

    // Organizador de Categorias de TV Ao Vivo
    $('btn-organize-live-cats').addEventListener('click', openOrganizeCatsModal);
    $('btn-close-organize').addEventListener('click', () => closeAllModals(true));
    $('btn-cats-done').addEventListener('click', () => closeAllModals(true));
    $('btn-cats-sort-az').addEventListener('click', () => {
      CategoryPrefsStore.sortAlphabetical();
      syncAfterCategoryOrganize();
      renderOrganizeCatsList();
      showToast('Categorias ordenadas de A a Z.');
    });
    $('btn-cats-show-all').addEventListener('click', () => {
      CategoryPrefsStore.showAll();
      syncAfterCategoryOrganize();
      renderOrganizeCatsList();
      showToast('Todas as categorias estão visíveis.');
    });
    $('btn-cats-reset').addEventListener('click', () => {
      CategoryPrefsStore.reset();
      syncAfterCategoryOrganize();
      renderOrganizeCatsList();
      showToast('Ordem padrão de categorias restaurada.');
    });

    // Hero Actions
    $('hero-play-btn').addEventListener('click', () => {
      const heroItem = AppState.heroItems[AppState.heroIndex] || AppState.items[0];
      if (!heroItem) {
        openSourcesModal();
        return;
      }
      if (heroItem.type === 'series') {
        if (Array.isArray(heroItem.episodes) && heroItem.episodes.length) {
          const ep0 = heroItem.episodes[0];
          MediaPlayer.open(
            { ...heroItem, title: `${heroItem.title} — ${ep0.title}` },
            ep0.url,
            { seriesItem: heroItem, episodes: heroItem.episodes, episodeIndex: 0 }
          );
        } else {
          openDetailsModal(heroItem);
        }
      } else {
        MediaPlayer.open(heroItem);
      }
    });
    $('hero-details-btn').addEventListener('click', () => {
      const heroItem = AppState.heroItems[AppState.heroIndex] || AppState.items[0];
      if (heroItem) openDetailsModal(heroItem);
    });
    $('hero-fav-btn').addEventListener('click', () => {
      const heroItem = AppState.heroItems[AppState.heroIndex] || AppState.items[0];
      if (heroItem) toggleFavoriteWithFeedback(heroItem);
    });

    // Botão assistir e favoritar dentro do modal Detalhes
    $('btn-details-play').addEventListener('click', () => {
      const item = AppState.selectedDetailsItem;
      if (!item) return;
      const playUrl = item._firstEpisodeUrl || item.url;
      if (!playUrl) {
        showToast('Selecione um episódio abaixo ou aguarde o carregamento.');
        return;
      }
      const playTitle = item._firstEpisodeTitle ? `${item.title} — ${item._firstEpisodeTitle}` : item.title;
      const seasonEps = Array.isArray(item._activeSeasonEpisodes) && item._activeSeasonEpisodes.length
        ? item._activeSeasonEpisodes
        : (Array.isArray(item.episodes) ? item.episodes : null);
      const seriesCtx = item.type === 'series' && seasonEps && seasonEps.length
        ? { seriesItem: item, episodes: seasonEps, episodeIndex: 0 }
        : null;
      MediaPlayer.open({ ...item, title: playTitle }, playUrl, seriesCtx);
    });
    $('btn-details-fav').addEventListener('click', () => {
      const item = AppState.selectedDetailsItem;
      if (item) toggleFavoriteWithFeedback(item);
    });

    // Paginação da grade de catálogo (mantém posição de rolagem suave)
    $('btn-catalog-more').addEventListener('click', () => {
      const grid = $('catalog-grid');
      if (grid && typeof grid._expandNextBatch === 'function') {
        const prevCount = grid.children.length;
        grid._expandNextBatch();
        const nextCard = grid.children[prevCount];
        if (nextCard) NavManager.focusElement(nextCard);
        return;
      }
      AppState.catalogRenderLimit += CATALOG_PAGE_SIZE;
      renderCatalogView(AppState.view);
    });

    // Busca rápida em tempo real
    $('search-input').addEventListener('input', (e) => {
      AppState.searchQuery = e.target.value;
      renderSearchResults();
    });
    $('search-clear-btn').addEventListener('click', () => {
      AppState.searchQuery = '';
      $('search-input').value = '';
      renderSearchResults();
      NavManager.focusElement($('search-input'));
    });
    document.querySelectorAll('[data-search-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        AppState.searchFilter = btn.dataset.searchFilter;
        document.querySelectorAll('[data-search-filter]').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        renderSearchResults();
      });
    });

    // Tabs do Modal Minhas Listas
    document.querySelectorAll('[data-source-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.dataset.sourceTab;
        document.querySelectorAll('[data-source-tab]').forEach((b) => b.classList.toggle('is-active', b === tabBtn));
        document.querySelectorAll('[data-tab-panel]').forEach((panel) => {
          panel.hidden = panel.dataset.tabPanel !== target;
        });
        SourceManager.setFeedback('');
      });
    });

    // Ativar / Desativar Todas as listas personalizadas
    $('btn-toggle-all-sources').addEventListener('click', () => {
      SourceManager.toggleAllSources().catch(() => {});
    });

    // Ativar Catálogo Demonstração Padrão
    $('btn-restore-demo').addEventListener('click', () => {
      SourceManager.activateDefaultDemo();
      SourceManager.setFeedback(`Catálogo demonstrativo padrão ativado. Total ativo: ${AppState.items.length} itens.`, 'success');
      showToast('Catálogo padrão ativado.');
    });

    // Delegação para ativar/desativar, atualizar ou remover fontes salvas
    $('saved-sources-list').addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('.js-source-toggle');
      const reloadBtn = e.target.closest('.js-source-reload');
      const deleteBtn = e.target.closest('.js-source-delete');

      if (toggleBtn) {
        SourceManager.toggleSource(toggleBtn.dataset.id).catch(() => {});
      } else if (reloadBtn) {
        SourceManager.reloadSource(reloadBtn.dataset.id).catch(() => {});
      } else if (deleteBtn) {
        SourceManager.removeSource(deleteBtn.dataset.id);
      }
    });

    // Formulário 1: Link M3U + EPG
    $('form-m3u-url').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('m3u-name').value.trim();
      const m3uUrl = $('m3u-url').value.trim();
      const epgUrl = $('epg-url').value.trim();
      if (!name || !m3uUrl) return;

      const source = {
        id: 'src-' + Date.now(),
        kind: 'm3u-url',
        name,
        m3uUrl,
        epgUrl,
        enabled: true
      };
      try {
        await SourceManager.addAndActivateSource(source, true);
      } catch (err) {}
    });

    // Formulário 2: Arquivo Local M3U via FileReader
    let pendingLocalContent = '';
    $('btn-pick-file').addEventListener('click', () => {
      $('local-file-input').click();
    });
    $('local-file-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      $('local-file-name').textContent = file.name;
      if (!$('local-name').value.trim()) {
        $('local-name').value = file.name.replace(/\.(m3u8?|txt)$/i, '');
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        pendingLocalContent = String(ev.target.result || '');
        SourceManager.setFeedback(`Arquivo "${file.name}" pronto para importar.`, 'success');
      };
      reader.onerror = () => {
        SourceManager.setFeedback('Erro ao ler arquivo local.', 'error');
      };
      reader.readAsText(file);
    });
    $('form-m3u-file').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!pendingLocalContent) {
        SourceManager.setFeedback('Selecione primeiro um arquivo .m3u ou .m3u8.', 'error');
        return;
      }
      const name = $('local-name').value.trim() || 'Lista Local';
      const epgUrl = $('local-epg-url').value.trim();
      const source = {
        id: 'src-' + Date.now(),
        kind: 'm3u-file',
        name,
        rawContent: pendingLocalContent,
        epgUrl,
        enabled: true
      };
      try {
        const persistInStorage = pendingLocalContent.length < 2000000;
        const added = await SourceManager.addAndActivateSource(source, persistInStorage);
        if (!persistInStorage && added) {
          const cached = AppState.sourceCache.get(added.id);
          const count = cached && cached.items ? cached.items.length : AppState.items.length;
          SourceManager.setFeedback(`Lista "${name}" carregada com ${count} itens (arquivo grande mantido na sessão atual).`, 'success');
        }
      } catch (err) {}
    });

    // Formulário 3: Xtream Codes API
    $('form-xtream').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('xtream-name').value.trim();
      const host = $('xtream-host').value.trim();
      const username = $('xtream-user').value.trim();
      const password = $('xtream-pass').value.trim();
      if (!name || !host || !username || !password) return;

      const source = {
        id: 'src-' + Date.now(),
        kind: 'xtream',
        name,
        host,
        username,
        password,
        enabled: true
      };
      try {
        await SourceManager.addAndActivateSource(source, true);
      } catch (err) {}
    });

    // Teclado Virtual Próprio para Smart TV (não interfere no preview web)
    $('tv-kbd-done-top').addEventListener('click', () => TVKeyboard.close(true));
    $('tv-kbd-toggle-pass').addEventListener('click', () => TVKeyboard.togglePasswordVisibility());

    if (TVKeyboard.shouldUse()) {
      document.querySelectorAll('input.focusable').forEach((input) => {
        if (input.type === 'file') return;
        input.setAttribute('inputmode', 'none');
        input.addEventListener('click', (e) => {
          e.preventDefault();
          input.blur();
          TVKeyboard.open(input);
        });
        input.addEventListener('focus', () => {
          input.blur();
        });
      });
    }

    // Modal de Saída
    $('btn-exit-cancel').addEventListener('click', () => closeAllModals(true));
    $('btn-exit-confirm').addEventListener('click', exitTizenApp);

    // Controles do Player Universal
    $('player-back-btn').addEventListener('click', () => MediaPlayer.close());
    $('player-playpause-btn').addEventListener('click', () => MediaPlayer.togglePlayPause());
    $('player-rw-btn').addEventListener('click', () => MediaPlayer.seekBy(-10));
    $('player-ff-btn').addEventListener('click', () => MediaPlayer.seekBy(10));
    $('player-ch-prev').addEventListener('click', () => MediaPlayer.zapChannel(-1));
    $('player-ch-next').addEventListener('click', () => MediaPlayer.zapChannel(1));
    $('player-fav-btn').addEventListener('click', () => MediaPlayer.toggleFavoriteCurrent());
    $('player-mute-btn').addEventListener('click', () => MediaPlayer.toggleMute());

    $('player-seekbar').addEventListener('click', (e) => {
      const video = $('video-element');
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      video.currentTime = ratio * video.duration;
      MediaPlayer.updateVodProgress();
      MediaPlayer.showOsd();
    });

    $('player-overlay').addEventListener('mousemove', () => {
      if (MediaPlayer.isOpen) MediaPlayer.showOsd();
    });

    // Glassmorphism reativo no Top Nav e expansão progressiva de carrosséis durante rolagem
    $('main-content').addEventListener('scroll', () => {
      const mainEl = $('main-content');
      $('top-nav').classList.toggle('is-scrolled', mainEl.scrollTop > 32);
      if (AppState.view === 'home') {
        const homeCarousels = $('home-carousels');
        if (homeCarousels && typeof homeCarousels._expandRows === 'function' && homeCarousels._hasMoreRows && homeCarousels._hasMoreRows()) {
          if (mainEl.scrollTop + mainEl.clientHeight >= mainEl.scrollHeight - 700) {
            homeCarousels._expandRows();
          }
        }
      }
    });

    // Foco por mouse/ponteiro (para testes suaves em desktop também)
    document.addEventListener('pointerover', (e) => {
      const focusable = e.target.closest('.focusable');
      if (focusable && !focusable.closest('[hidden]') && e.pointerType === 'mouse') {
        NavManager.focusElement(focusable);
      }
    });

    // Garante que o navegador mobile nunca permaneça deslocado após fechar o teclado virtual
    document.addEventListener('focusout', (e) => {
      if (e.target && e.target.tagName === 'INPUT') {
        window.scrollTo(0, 0);
        document.documentElement.scrollLeft = 0;
        document.body.scrollLeft = 0;
      }
    });

    // Evento global de controle remoto / teclado
    window.addEventListener('keydown', handleGlobalKeyDown);
  }

  function startClock() {
    const update = () => {
      const now = new Date();
      $('tv-clock').textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    };
    update();
    setInterval(update, 15000);
  }

  function updateTvViewportScale() {
    const shell = $('app-shell');
    if (!shell) return;
    const vw = window.innerWidth || 1920;
    const vh = window.innerHeight || 1080;
    const scale = Math.min(vw / 1920, vh / 1080);
    shell.style.transform = Math.abs(scale - 1) < 0.005 ? 'none' : `scale(${scale})`;
  }

  /* ========================================================================
     17. Bootstrap da Aplicação
     ======================================================================== */

  document.addEventListener('DOMContentLoaded', async () => {
    ThemeManager.init();
    FavoritesStore.init();
    CategoryPrefsStore.init();
    WatchedStore.init();
    RecentStore.init();
    updateTvViewportScale();
    window.addEventListener('resize', updateTvViewportScale);
    registerTizenKeys();
    startClock();
    bindUIEvents();
    await detectBackendProxy();
    SourceManager.init();
    await SourceManager.loadActiveSources();

    // Inicia foco no botão principal do Hero ("Assistir")
    NavManager.focusElement($('hero-play-btn'));
  });
})();
