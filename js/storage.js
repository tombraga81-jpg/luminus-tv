/**
 * LuminUs TV — Armazenamento & Preferências do Usuário
 * Stores persistentes em LocalStorage: histórico assistido, recentes, configurações, progresso de reprodução, controle parental (PIN), temas, favoritos e organização de categorias.
 */
(function (App) {
  'use strict';

  const $ = App.$;
  const WatchedStore = {
    map: {},

    init() {
      try {
        const raw = localStorage.getItem(App.STORAGE_WATCHED_KEY);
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
        localStorage.setItem(App.STORAGE_WATCHED_KEY, JSON.stringify(this.map));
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
        const raw = localStorage.getItem(App.STORAGE_RECENT_KEY);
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
        localStorage.setItem(App.STORAGE_RECENT_KEY, JSON.stringify(this.entries));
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

  const SettingsStore = {
    defaults: {
      resumePlayback: true,
      autoNextEpisode: true,
      focusEffects: true,
      osdTimeoutMs: 5000,
      videoFit: 'contain',
      subtitleSize: 'medium'
    },
    data: {},

    init() {
      this.data = { ...this.defaults };
      try {
        const raw = localStorage.getItem(App.STORAGE_SETTINGS_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.resumePlayback === 'boolean') this.data.resumePlayback = parsed.resumePlayback;
          if (typeof parsed.autoNextEpisode === 'boolean') this.data.autoNextEpisode = parsed.autoNextEpisode;
          if (typeof parsed.focusEffects === 'boolean') this.data.focusEffects = parsed.focusEffects;
          if ([3000, 5000, 8000, 12000].indexOf(Number(parsed.osdTimeoutMs)) !== -1) {
            this.data.osdTimeoutMs = Number(parsed.osdTimeoutMs);
          }
          if (['contain', 'cover', 'fill'].indexOf(parsed.videoFit) !== -1) {
            this.data.videoFit = parsed.videoFit;
          }
          if (['small', 'medium', 'large'].indexOf(parsed.subtitleSize) !== -1) {
            this.data.subtitleSize = parsed.subtitleSize;
          }
        }
      } catch (e) {}
      this.applySubtitleSize();
      this.applyFocusEffects();
    },

    save() {
      try {
        localStorage.setItem(App.STORAGE_SETTINGS_KEY, JSON.stringify(this.data));
      } catch (e) {}
    },

    get(key) {
      return Object.prototype.hasOwnProperty.call(this.data, key) ? this.data[key] : this.defaults[key];
    },

    set(key, value) {
      this.data[key] = value;
      this.save();
      if (key === 'subtitleSize') {
        this.applySubtitleSize();
      } else if (key === 'focusEffects') {
        this.applyFocusEffects();
      }
    },

    applySubtitleSize() {
      document.documentElement.setAttribute('data-sub-size', this.get('subtitleSize') || 'medium');
    },

    applyFocusEffects() {
      document.documentElement.setAttribute('data-focus-effects', this.get('focusEffects') ? 'on' : 'off');
    }
  };

  const ProgressStore = {
    map: {},

    init() {
      try {
        const raw = localStorage.getItem(App.STORAGE_PROGRESS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        this.map = parsed && typeof parsed === 'object' ? parsed : {};
      } catch (e) {
        this.map = {};
      }
    },

    save() {
      try {
        const keys = Object.keys(this.map);
        if (keys.length > 400) {
          keys
            .sort((a, b) => ((this.map[a] && this.map[a].updatedAt) || 0) - ((this.map[b] && this.map[b].updatedAt) || 0))
            .slice(0, keys.length - 400)
            .forEach((k) => {
              delete this.map[k];
            });
        }
        localStorage.setItem(App.STORAGE_PROGRESS_KEY, JSON.stringify(this.map));
      } catch (e) {}
    },

    clearAll() {
      this.map = {};
      this.save();
    },

    getSeriesLastKey(seriesItem) {
      const k = FavoritesStore.getKey(seriesItem);
      return k ? `series_last:${k}` : '';
    },

    getPlaybackKey(item, seriesContext) {
      if (seriesContext && seriesContext.seriesItem && Array.isArray(seriesContext.episodes)) {
        const ep = seriesContext.episodes[seriesContext.episodeIndex];
        const epKey = WatchedStore.getEpisodeKey(seriesContext.seriesItem, ep);
        return epKey ? `ep:${epKey}` : '';
      }
      if (!item || item.type === 'live') return '';
      const k = FavoritesStore.getKey(item);
      return k ? `vod:${k}` : '';
    },

    record(item, seriesContext, currentTime, duration) {
      if (!item || item.type === 'live') return;
      if (!Number.isFinite(duration) || duration <= 30) return;
      if (!Number.isFinite(currentTime) || currentTime < 8) return;

      const key = this.getPlaybackKey(item, seriesContext);
      if (!key) return;

      const pct = Math.min(100, Math.max(0, Math.round((currentTime / duration) * 100)));
      if (pct >= 93) {
        delete this.map[key];
        if (seriesContext && seriesContext.seriesItem) {
          const sKey = this.getSeriesLastKey(seriesContext.seriesItem);
          if (sKey && this.map[sKey] && this.map[sKey].epKey === key) {
            delete this.map[sKey];
          }
        }
        this.save();
        return;
      }

      const entry = {
        currentTime: Math.floor(currentTime),
        duration: Math.floor(duration),
        pct,
        updatedAt: Date.now()
      };

      if (seriesContext && seriesContext.seriesItem && Array.isArray(seriesContext.episodes)) {
        const ep = seriesContext.episodes[seriesContext.episodeIndex];
        if (ep) {
          entry.epKey = key;
          entry.epId = ep.id || '';
          entry.epUrl = ep.url || '';
          entry.epTitle = ep.title || '';
          entry.season = String(ep.season || '1');
          entry.episodeNum = Number(ep.episodeNum || seriesContext.episodeIndex + 1);
          const sKey = this.getSeriesLastKey(seriesContext.seriesItem);
          if (sKey) {
            this.map[sKey] = { ...entry };
          }
        }
      }

      this.map[key] = entry;
      this.save();
    },

    clearPlayback(item, seriesContext) {
      const key = this.getPlaybackKey(item, seriesContext);
      if (key && this.map[key]) {
        delete this.map[key];
      }
      if (seriesContext && seriesContext.seriesItem) {
        const sKey = this.getSeriesLastKey(seriesContext.seriesItem);
        if (sKey && this.map[sKey] && this.map[sKey].epKey === key) {
          delete this.map[sKey];
        }
      }
      this.save();
    },

    getForPlayback(item, seriesContext) {
      if (!SettingsStore.get('resumePlayback')) return null;
      const key = this.getPlaybackKey(item, seriesContext);
      const saved = key ? this.map[key] : null;
      if (!saved || saved.currentTime < 15 || saved.pct >= 93) return null;
      return saved;
    },

    getItemProgress(item) {
      if (!item || item.type === 'live') return null;
      if (item.type === 'series') {
        const sKey = this.getSeriesLastKey(item);
        const saved = sKey ? this.map[sKey] : null;
        return saved && saved.pct >= 2 && saved.pct < 93 ? saved : null;
      }
      const k = FavoritesStore.getKey(item);
      const saved = k ? this.map[`vod:${k}`] : null;
      return saved && saved.pct >= 2 && saved.pct < 93 ? saved : null;
    },

    getEpisodeProgress(seriesItem, ep) {
      const epKey = WatchedStore.getEpisodeKey(seriesItem, ep);
      const saved = epKey ? this.map[`ep:${epKey}`] : null;
      return saved && saved.pct >= 2 && saved.pct < 93 ? saved : null;
    }
  };

  const ParentalStore = {
    enabled: false,
    pin: '',
    lockedCategories: [],
    unlockedSession: false,

    init() {
      try {
        const raw = localStorage.getItem(App.STORAGE_PARENTAL_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === 'object') {
          this.enabled = Boolean(parsed.enabled && parsed.pin && /^\d{4}$/.test(String(parsed.pin)));
          this.pin = this.enabled ? String(parsed.pin) : '';
          this.lockedCategories = Array.isArray(parsed.lockedCategories) ? parsed.lockedCategories : [];
        }
      } catch (e) {
        this.enabled = false;
        this.pin = '';
        this.lockedCategories = [];
      }
      this.unlockedSession = false;
    },

    save() {
      try {
        localStorage.setItem(
          App.STORAGE_PARENTAL_KEY,
          JSON.stringify({
            enabled: this.enabled,
            pin: this.pin,
            lockedCategories: this.lockedCategories
          })
        );
      } catch (e) {}
    },

    setPin(newPin) {
      this.pin = String(newPin || '');
      this.enabled = /^\d{4}$/.test(this.pin);
      this.unlockedSession = true;
      this.save();
    },

    disable() {
      this.enabled = false;
      this.pin = '';
      this.unlockedSession = false;
      this.save();
    },

    lockSession() {
      this.unlockedSession = false;
    },

    verifyPin(candidate) {
      return this.enabled && String(candidate || '') === this.pin;
    },

    isCategoryMarkedLocked(catName) {
      return Boolean(catName && this.lockedCategories.indexOf(catName) !== -1);
    },

    isCategoryLocked(catName) {
      return Boolean(this.enabled && !this.unlockedSession && this.isCategoryMarkedLocked(catName));
    },

    isItemLocked(item) {
      return Boolean(item && this.isCategoryLocked(item.group));
    },

    toggleCategory(catName) {
      if (!catName) return false;
      const idx = this.lockedCategories.indexOf(catName);
      if (idx >= 0) {
        this.lockedCategories.splice(idx, 1);
        this.save();
        return false;
      }
      this.lockedCategories.push(catName);
      this.save();
      return true;
    },

    getAllCatalogCategories() {
      const seen = new Set();
      const list = [];
      for (let i = 0; i < App.AppState.items.length; i++) {
        const g = App.AppState.items[i] && App.AppState.items[i].group;
        if (g && !seen.has(g)) {
          seen.add(g);
          list.push(g);
        }
      }
      list.sort((a, b) => a.localeCompare(b, 'pt-BR'));
      return list;
    },

    lockAdultCategories() {
      const adultRe = /(^|[\s\-_|/\[(])(xxx|adult|adulto|adultos|\+18|18\+|erotic|erotico|erotica|porn|porno|playboy|sexy|hot|proibido|proibidos)([\s\-_|/\])]|$)/i;
      const cats = this.getAllCatalogCategories();
      let added = 0;
      for (let i = 0; i < cats.length; i++) {
        if (adultRe.test(cats[i]) && this.lockedCategories.indexOf(cats[i]) === -1) {
          this.lockedCategories.push(cats[i]);
          added++;
        }
      }
      if (added > 0) this.save();
      return added;
    },

    unlockAllCategories() {
      this.lockedCategories = [];
      this.save();
    },

    requireAccess(label, onGranted) {
      if (!this.enabled || this.unlockedSession) {
        if (typeof onGranted === 'function') onGranted();
        return;
      }
      App.PinModal.openVerify(label || 'Conteúdo protegido', () => {
        this.unlockedSession = true;
        App.showToast('Controle Parental desbloqueado nesta sessão.');
        if (typeof onGranted === 'function') onGranted();
      });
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
        id: 'gray',
        name: 'Cinza',
        desc: 'Tons de grafite neutro confortáveis para qualquer ambiente.',
        bg: '#1D2024',
        card: '#2C3137',
        accent: '#F5F6F7',
        accentText: '#16181B',
        themeColor: '#1D2024'
      },
      {
        id: 'light',
        name: 'Branco',
        desc: 'Superfícies claras de alta nitidez para salas iluminadas.',
        bg: '#F3F4F6',
        card: '#FFFFFF',
        accent: '#141619',
        accentText: '#FFFFFF',
        themeColor: '#F3F4F6'
      }
    ],

    init() {
      let saved = 'dark';
      try {
        const raw = localStorage.getItem(App.STORAGE_THEME_KEY);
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
        localStorage.setItem(App.STORAGE_THEME_KEY, target.id);
      } catch (e) {}
      if (!$('modal-themes').hidden) {
        this.renderModal(target.id);
      }
      if (notify) {
        App.showToast(`Tema aplicado: ${target.name}`);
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
            <span class="theme-card__name">${App.escapeHtml(theme.name)}</span>
            ${isActive ? '<span class="theme-card__badge">Ativo</span>' : ''}
          </div>
          <p class="theme-card__desc">${App.escapeHtml(theme.desc)}</p>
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
        App.NavManager.focusElement(focusTarget);
      }
    }
  };

  const FavoritesStore = {
    map: {},

    init() {
      try {
        const raw = localStorage.getItem(App.STORAGE_FAVORITES_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        this.map = parsed && typeof parsed === 'object' ? parsed : {};
      } catch (e) {
        this.map = {};
      }
    },

    save() {
      try {
        localStorage.setItem(App.STORAGE_FAVORITES_KEY, JSON.stringify(this.map));
      } catch (e) {}
    },

    getKey(item) {
      if (!item) return '';
      const type = item.type || 'live';
      if (item.streamId) return `${type}:sid:${item.streamId}`;
      if (item.seriesId) return `${type}:ser:${item.seriesId}`;
      if (item.tvgId) return `${type}:tvg:${App.normalizeKey(item.tvgId)}`;
      const titleKey = App.normalizeKey(item.title);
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
        const raw = localStorage.getItem(App.STORAGE_LIVE_CATS_KEY);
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
          App.STORAGE_LIVE_CATS_KEY,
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
      for (let i = 0; i < App.AppState.items.length; i++) {
        const it = App.AppState.items[i];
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

  Object.assign(App, {
    WatchedStore, RecentStore, SettingsStore, ProgressStore,
    ParentalStore, ThemeManager, FavoritesStore, CategoryPrefsStore
  });
})(window.LuminUs = window.LuminUs || {});
