/**
 * LuminUs TV — Core, Constantes, Utilitários, Rede & Tizen
 * Chaves de armazenamento, estado global (AppState), utilitários de formatação/DOM, rolagem suave, integração Tizen e carregamento sob demanda dos motores de vídeo.
 */
(function (App) {
  'use strict';
  const STORAGE_SOURCES_KEY = 'luminus_tv_sources_v1';

  const STORAGE_ACTIVE_KEY = 'luminus_tv_active_source_v1';

  const STORAGE_DEMO_ENABLED_KEY = 'luminus_tv_demo_enabled_v1';

  const STORAGE_WATCHED_KEY = 'luminus_tv_watched_v1';

  const STORAGE_RECENT_KEY = 'luminus_tv_recent_v1';

  const STORAGE_THEME_KEY = 'luminus_tv_theme_v1';

  const STORAGE_FAVORITES_KEY = 'luminus_tv_favorites_v1';

  const STORAGE_LIVE_CATS_KEY = 'luminus_tv_live_cats_v1';

  const STORAGE_PROGRESS_KEY = 'luminus_tv_progress_v1';

  const STORAGE_SETTINGS_KEY = 'luminus_tv_settings_v1';

  const STORAGE_PARENTAL_KEY = 'luminus_tv_parental_v1';

  const STORAGE_CATALOG_CACHE_PREFIX = 'luminus_tv_cat_ls_v1_';

  const STORAGE_CATALOG_INDEX_KEY = 'luminus_tv_cat_index_v1';

  const STORAGE_META_CACHE_KEY = 'luminus_tv_meta_cache_v1';

  const STORAGE_EPG_CACHE_KEY = 'luminus_tv_epg_cache_v1';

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

  const StreamEngineLoader = {
    urls: {
      hls: 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js',
      dash: 'https://cdn.jsdelivr.net/npm/dashjs@4.7.4/dist/dash.all.min.js',
      mpegts: 'https://cdn.jsdelivr.net/npm/mpegts.js@1.7.3/dist/mpegts.js'
    },
    promises: {},

    isLoaded(name) {
      if (name === 'hls') return Boolean(window.Hls);
      if (name === 'dash') return Boolean(window.dashjs);
      if (name === 'mpegts') return Boolean(window.mpegts);
      return false;
    },

    ensure(name, timeoutMs = 10000) {
      if (this.isLoaded(name)) return Promise.resolve(true);
      const src = this.urls[name];
      if (!src) return Promise.resolve(false);
      if (this.promises[name]) return this.promises[name];

      this.promises[name] = new Promise((resolve) => {
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (!ok) delete this.promises[name];
          resolve(ok);
        };
        const timer = setTimeout(() => finish(this.isLoaded(name)), timeoutMs);
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.onload = () => finish(this.isLoaded(name));
        script.onerror = () => finish(false);
        document.head.appendChild(script);
      });
      return this.promises[name];
    }
  };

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

  Object.assign(App, {
    STORAGE_SOURCES_KEY, STORAGE_ACTIVE_KEY, STORAGE_DEMO_ENABLED_KEY, STORAGE_WATCHED_KEY,
    STORAGE_RECENT_KEY, STORAGE_THEME_KEY, STORAGE_FAVORITES_KEY, STORAGE_LIVE_CATS_KEY,
    STORAGE_PROGRESS_KEY, STORAGE_SETTINGS_KEY, STORAGE_PARENTAL_KEY, STORAGE_CATALOG_CACHE_PREFIX,
    STORAGE_CATALOG_INDEX_KEY, STORAGE_META_CACHE_KEY, STORAGE_EPG_CACHE_KEY, LEGACY_STORAGE_SOURCES_KEY,
    LEGACY_STORAGE_ACTIVE_KEY, LEGACY_STORAGE_DEMO_ENABLED_KEY, FAVORITES_CATEGORY_NAME, CAROUSEL_INITIAL_SLICE,
    CAROUSEL_STEP_SLICE, CATALOG_PAGE_SIZE, $, formatImdbRating,
    SmoothScroller, promiseAllSettled, escapeHtml, decodeXmlEntities,
    normalizeKey, formatTimeHM, formatDurationSeconds, getInitials,
    sanitizeCategoryName, makeSvgLogoDataUri, showToast, isTizenBrewEnv,
    isTizenDeviceEnv, isBrowserPreviewEnv, detectBackendProxy, smartFetch,
    getPlayableStreamUrl, StreamEngineLoader, registerTizenKeys, exitTizenApp,
    AppState
  });
})(window.LuminUs = window.LuminUs || {});
