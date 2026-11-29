/**
 * LuminUs TV — Camada de Cache Local & Disco
 * Persistência compacta de listas de canais (LocalStorage + IndexedDB), cache de metadados enriquecidos (IMDb/sinopses) e snapshot de EPG.
 */
(function (App) {
  'use strict';

  const $ = App.$;
  const CatalogDiskCache = {
    dbName: 'luminus_tv_catalog_cache_v1',
    storeName: 'sources',
    dbPromise: null,
    staleMs: 25 * 60 * 1000,

    open() {
      if (this.dbPromise) return this.dbPromise;
      if (typeof indexedDB === 'undefined') {
        this.dbPromise = Promise.resolve(null);
        return this.dbPromise;
      }
      this.dbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open(this.dbName, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(this.storeName)) {
              db.createObjectStore(this.storeName, { keyPath: 'id' });
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
      return this.dbPromise;
    },

    async get(id) {
      const db = await this.open();
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(this.storeName, 'readonly');
          const req = tx.objectStore(this.storeName).get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    },

    async set(id, payload) {
      const db = await this.open();
      if (!db || !payload || !Array.isArray(payload.items)) return;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(this.storeName, 'readwrite');
          tx.objectStore(this.storeName).put({
            id,
            items: payload.items,
            epgUrl: payload.epgUrl || '',
            xtreamConfig: payload.xtreamConfig || null,
            savedAt: Date.now()
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    },

    async remove(id) {
      const db = await this.open();
      if (!db) return;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(this.storeName, 'readwrite');
          tx.objectStore(this.storeName).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    },

    async clearAll() {
      const db = await this.open();
      if (!db) return;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(this.storeName, 'readwrite');
          tx.objectStore(this.storeName).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    }
  };

  const LocalCatalogCache = {
    maxTotalBytes: 2400000,
    maxSingleBytes: 2100000,
    staleMs: 30 * 60 * 1000,

    readIndex() {
      try {
        const raw = localStorage.getItem(App.STORAGE_CATALOG_INDEX_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        return [];
      }
    },

    writeIndex(entries) {
      try {
        localStorage.setItem(App.STORAGE_CATALOG_INDEX_KEY, JSON.stringify(entries));
      } catch (e) {}
    },

    encodeXtreamUrl(item, xtreamConfig) {
      if (!item || !item.url) return '';
      if (!xtreamConfig || !xtreamConfig.host || !item.streamId) return item.url;
      const base = String(xtreamConfig.host).replace(/\/+$/, '');
      const u = encodeURIComponent(xtreamConfig.username || '');
      const p = encodeURIComponent(xtreamConfig.password || '');
      if (item.type === 'live') {
        const tpl = `${base}/live/${u}/${p}/${item.streamId}.m3u8`;
        if (item.url === tpl) return '';
      } else if (item.type === 'movie') {
        const ext = item.containerExt || 'mp4';
        const tpl = `${base}/movie/${u}/${p}/${item.streamId}.${ext}`;
        if (item.url === tpl) return '';
      }
      return item.url;
    },

    decodeXtreamUrl(type, compactUrl, streamId, ext, xtreamConfig) {
      if (compactUrl) return compactUrl;
      if (!xtreamConfig || !xtreamConfig.host || !streamId) return '';
      const base = String(xtreamConfig.host).replace(/\/+$/, '');
      const u = encodeURIComponent(xtreamConfig.username || '');
      const p = encodeURIComponent(xtreamConfig.password || '');
      if (type === 'live') {
        return `${base}/live/${u}/${p}/${streamId}.m3u8`;
      }
      if (type === 'movie') {
        return `${base}/movie/${u}/${p}/${streamId}.${ext || 'mp4'}`;
      }
      return '';
    },

    packPayload(source, items, epgUrl, xtreamConfig, partial, totalCount) {
      const groups = [];
      const groupIdxMap = new Map();
      const prefix = source && source.id ? `${source.id}::` : '';
      const rows = [];

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const grp = it.group || 'Outros';
        let gIdx = groupIdxMap.get(grp);
        if (gIdx === undefined) {
          gIdx = groups.length;
          groupIdxMap.set(grp, gIdx);
          groups.push(grp);
        }

        const rawId = prefix && it.id && it.id.indexOf(prefix) === 0
          ? it.id.slice(prefix.length)
          : String(it.id || i);
        const typeCode = it.type === 'movie' ? 1 : it.type === 'series' ? 2 : 0;
        const title = it.title || '';
        const compactUrl = this.encodeXtreamUrl(it, xtreamConfig);
        const logo = it.logo || '';
        const backdropDiff = it.backdrop && it.backdrop !== logo ? it.backdrop : '';
        const tvgId = it.tvgId || '';
        const tvgNameDiff = it.tvgName && it.tvgName !== title ? it.tvgName : '';
        const num = it.number ? Number(it.number) : 0;
        const rating = it.rating || '';
        const year = it.year || '';
        const res = it.resolution || '';
        const streamId = it.streamId !== undefined && it.streamId !== null ? it.streamId : '';
        const seriesId = it.seriesId !== undefined && it.seriesId !== null ? it.seriesId : '';
        const ext = it.containerExt && it.containerExt !== 'mp4' ? it.containerExt : '';
        const genre = it.genre || '';
        const plot = it.hasPlot && it.description ? String(it.description).slice(0, 320) : '';
        const duration = it.duration || '';

        const tuple = [
          rawId,
          typeCode,
          title,
          gIdx,
          compactUrl,
          logo,
          backdropDiff,
          tvgId,
          tvgNameDiff,
          num,
          rating,
          year,
          res,
          streamId,
          seriesId,
          ext,
          genre,
          plot,
          duration
        ];
        while (tuple.length > 4 && !tuple[tuple.length - 1]) {
          tuple.pop();
        }
        rows.push(tuple);
      }

      return {
        v: 1,
        savedAt: Date.now(),
        partial: Boolean(partial),
        totalCount: totalCount || items.length,
        epgUrl: epgUrl || '',
        xtreamConfig: xtreamConfig || null,
        groups,
        rows
      };
    },

    unpackPayload(source, data) {
      if (!data || !Array.isArray(data.rows) || !Array.isArray(data.groups)) return null;
      const groups = data.groups;
      const xtCfg = data.xtreamConfig || null;
      const srcId = source && source.id ? source.id : '';
      const srcName = source && source.name ? source.name : '';
      const items = [];

      for (let i = 0; i < data.rows.length; i++) {
        const t = data.rows[i];
        if (!Array.isArray(t) || t.length < 4) continue;
        const rawId = t[0];
        const typeCode = t[1];
        const type = typeCode === 1 ? 'movie' : typeCode === 2 ? 'series' : 'live';
        const title = t[2] || '';
        const group = groups[t[3]] || 'Outros';
        const compactUrl = t[4] || '';
        const logo = t[5] || '';
        const backdrop = t[6] || logo;
        const tvgId = t[7] || '';
        const tvgName = t[8] || title;
        const number = t[9] || undefined;
        const rating = t[10] || '';
        const year = t[11] || '';
        const resolution = t[12] || (type === 'live' ? 'Ao Vivo' : type === 'series' ? 'Série VOD' : 'MP4');
        const streamId = t[13] !== undefined && t[13] !== '' ? t[13] : undefined;
        const seriesId = t[14] !== undefined && t[14] !== '' ? t[14] : undefined;
        const containerExt = t[15] || (type === 'movie' ? 'mp4' : undefined);
        const genre = t[16] || '';
        const plot = t[17] || '';
        const duration = t[18] || '';

        const url = this.decodeXtreamUrl(type, compactUrl, streamId, containerExt, xtCfg);
        const defaultDesc = type === 'live'
          ? `${group} · Canal ao vivo.`
          : type === 'series'
            ? `${group} · Selecione em Detalhes para escolher o episódio.`
            : `${group} · Filme sob demanda.`;

        const item = {
          id: srcId ? `${srcId}::${rawId}` : String(rawId),
          type,
          title,
          group,
          tvgId,
          tvgName,
          logo,
          backdrop,
          isLogo: type === 'live' && Boolean(logo),
          resolution,
          hasPlot: Boolean(plot),
          description: plot || defaultDesc,
          url,
          _sourceId: srcId,
          _sourceName: srcName,
          _xtreamConfig: xtCfg
        };
        if (number !== undefined) item.number = number;
        if (rating) item.rating = rating;
        if (year) item.year = year;
        if (streamId !== undefined) item.streamId = streamId;
        if (seriesId !== undefined) item.seriesId = seriesId;
        if (containerExt) item.containerExt = containerExt;
        if (genre) item.genre = genre;
        if (duration) item.duration = duration;
        items.push(item);
      }

      return {
        items,
        epgUrl: data.epgUrl || '',
        xtreamConfig: xtCfg,
        savedAt: data.savedAt || 0,
        partial: Boolean(data.partial),
        totalCount: data.totalCount || items.length
      };
    },

    selectPriorityItems(items, limit) {
      if (items.length <= limit) return items;
      const picked = [];
      const seen = new Set();

      const addItem = (it) => {
        if (picked.length >= limit || !it || seen.has(it.id)) return;
        seen.add(it.id);
        picked.push(it);
      };

      // 1. Favoritos e Recentes sempre garantidos no snapshot de abertura rápida
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (App.FavoritesStore.isFavorite(it) || App.ProgressStore.getItemProgress(it)) {
          addItem(it);
        }
      }
      // 2. Canais ao vivo
      const liveCap = Math.min(limit, Math.max(1200, Math.floor(limit * 0.55)));
      for (let i = 0; i < items.length && picked.length < liveCap; i++) {
        if (items[i].type === 'live') addItem(items[i]);
      }
      // 3. Filmes e Séries com capa
      for (let i = 0; i < items.length && picked.length < limit; i++) {
        if ((items[i].type === 'movie' || items[i].type === 'series') && (items[i].logo || items[i].backdrop)) {
          addItem(items[i]);
        }
      }
      // 4. Restante até o limite
      for (let i = 0; i < items.length && picked.length < limit; i++) {
        addItem(items[i]);
      }
      return picked;
    },

    set(source, payload) {
      if (!source || !source.id || source.ephemeral || !payload || !Array.isArray(payload.items)) return false;

      let candidateItems = payload.items;
      let isPartial = false;
      let packed = this.packPayload(source, candidateItems, payload.epgUrl, payload.xtreamConfig, false, payload.items.length);
      let json = JSON.stringify(packed);

      // Se a lista for muito extensa para o limite de LocalStorage, salva um snapshot prioritário para boot imediato
      const fallbackLimits = [6000, 3500, 1800, 900];
      for (let li = 0; li < fallbackLimits.length && json.length > this.maxSingleBytes; li++) {
        if (candidateItems.length > fallbackLimits[li]) {
          candidateItems = this.selectPriorityItems(payload.items, fallbackLimits[li]);
          isPartial = candidateItems.length < payload.items.length;
          packed = this.packPayload(source, candidateItems, payload.epgUrl, payload.xtreamConfig, isPartial, payload.items.length);
          json = JSON.stringify(packed);
        }
      }

      if (json.length > this.maxSingleBytes) return false;

      const key = App.STORAGE_CATALOG_CACHE_PREFIX + source.id;
      let index = this.readIndex().filter((e) => e && e.id !== source.id);

      // Mantém orçamento total seguro no LocalStorage por política LRU
      let usedBytes = index.reduce((sum, e) => sum + (Number(e.bytes) || 0), 0);
      index.sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));
      while (index.length && usedBytes + json.length > this.maxTotalBytes) {
        const oldest = index.shift();
        if (oldest && oldest.id) {
          try { localStorage.removeItem(App.STORAGE_CATALOG_CACHE_PREFIX + oldest.id); } catch (e) {}
          usedBytes -= (Number(oldest.bytes) || 0);
        }
      }

      const tryWrite = () => {
        localStorage.setItem(key, json);
        index.push({
          id: source.id,
          savedAt: packed.savedAt,
          bytes: json.length,
          count: candidateItems.length,
          partial: isPartial
        });
        this.writeIndex(index);
      };

      try {
        tryWrite();
        return true;
      } catch (err) {
        // QuotaExceededError: libera cache de EPG e fontes antigas e tenta novamente
        try { localStorage.removeItem(App.STORAGE_EPG_CACHE_KEY); } catch (e) {}
        while (index.length) {
          const oldest = index.shift();
          if (oldest && oldest.id) {
            try { localStorage.removeItem(App.STORAGE_CATALOG_CACHE_PREFIX + oldest.id); } catch (e) {}
          }
        }
        try {
          tryWrite();
          return true;
        } catch (err2) {
          return false;
        }
      }
    },

    get(source) {
      if (!source || !source.id) return null;
      try {
        const raw = localStorage.getItem(App.STORAGE_CATALOG_CACHE_PREFIX + source.id);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return this.unpackPayload(source, parsed);
      } catch (e) {
        return null;
      }
    },

    remove(sourceId) {
      if (!sourceId) return;
      try {
        localStorage.removeItem(App.STORAGE_CATALOG_CACHE_PREFIX + sourceId);
        const index = this.readIndex().filter((e) => e && e.id !== sourceId);
        this.writeIndex(index);
      } catch (e) {}
    },

    clearAll() {
      try {
        const index = this.readIndex();
        for (let i = 0; i < index.length; i++) {
          if (index[i] && index[i].id) {
            localStorage.removeItem(App.STORAGE_CATALOG_CACHE_PREFIX + index[i].id);
          }
        }
        localStorage.removeItem(App.STORAGE_CATALOG_INDEX_KEY);
      } catch (e) {}
    },

    getStats() {
      const index = this.readIndex();
      let itemCount = 0;
      let bytes = 0;
      for (let i = 0; i < index.length; i++) {
        itemCount += Number(index[i].count) || 0;
        bytes += Number(index[i].bytes) || 0;
      }
      return {
        sourceCount: index.length,
        itemCount,
        approxKB: Math.round(bytes / 1024)
      };
    }
  };

  const MetadataCache = {
    map: {},
    maxEntries: 360,
    ttlMs: 7 * 24 * 60 * 60 * 1000,
    saveTimer: null,

    init() {
      this.map = {};
      try {
        const raw = localStorage.getItem(App.STORAGE_META_CACHE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        if (parsed && typeof parsed === 'object') {
          const now = Date.now();
          const keys = Object.keys(parsed);
          for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            const entry = parsed[k];
            if (entry && entry.t && now - entry.t <= this.ttlMs) {
              this.map[k] = entry;
            }
          }
        }
      } catch (e) {
        this.map = {};
      }
    },

    save(immediate = false) {
      const flush = () => {
        this.saveTimer = null;
        try {
          const keys = Object.keys(this.map);
          if (keys.length > this.maxEntries) {
            keys
              .sort((a, b) => ((this.map[a] && this.map[a].t) || 0) - ((this.map[b] && this.map[b].t) || 0))
              .slice(0, keys.length - this.maxEntries)
              .forEach((k) => { delete this.map[k]; });
          }
          localStorage.setItem(App.STORAGE_META_CACHE_KEY, JSON.stringify(this.map));
        } catch (err) {
          // QuotaExceededError: remove os 35% mais antigos e tenta salvar novamente
          try {
            const keys = Object.keys(this.map).sort(
              (a, b) => ((this.map[a] && this.map[a].t) || 0) - ((this.map[b] && this.map[b].t) || 0)
            );
            const dropCount = Math.max(20, Math.ceil(keys.length * 0.35));
            for (let i = 0; i < dropCount && i < keys.length; i++) {
              delete this.map[keys[i]];
            }
            localStorage.setItem(App.STORAGE_META_CACHE_KEY, JSON.stringify(this.map));
          } catch (e) {}
        }
      };

      if (immediate) {
        clearTimeout(this.saveTimer);
        flush();
        return;
      }
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(flush, 350);
    },

    put(item) {
      if (!item || item.type === 'live') return;
      const key = App.FavoritesStore.getKey(item);
      if (!key) return;
      const plot = item.hasPlot && item.description ? String(item.description).slice(0, 420) : '';
      const rating = item.rating ? String(item.rating) : '';
      const year = item.year ? String(item.year) : '';
      const genre = item.genre ? String(item.genre).slice(0, 80) : '';
      const duration = item.duration ? String(item.duration).slice(0, 32) : '';
      const backdrop = item.backdrop && item.backdrop !== item.logo ? String(item.backdrop) : '';

      if (!plot && !rating && !year && !genre && !duration && !backdrop) return;

      const entry = { t: Date.now() };
      if (plot) entry.p = plot;
      if (rating) entry.r = rating;
      if (year) entry.y = year;
      if (genre) entry.g = genre;
      if (duration) entry.d = duration;
      if (backdrop) entry.b = backdrop;

      this.map[key] = entry;
      this.save(false);
    },

    applyToItem(item) {
      if (!item || item.type === 'live') return false;
      const key = App.FavoritesStore.getKey(item);
      const entry = key ? this.map[key] : null;
      if (!entry) return false;

      if (entry.p && !item.hasPlot) {
        item.description = entry.p;
        item.hasPlot = true;
      }
      if (entry.r && !item.rating) item.rating = entry.r;
      if (entry.y && !item.year) item.year = entry.y;
      if (entry.g && !item.genre) item.genre = entry.g;
      if (entry.d && !item.duration) item.duration = entry.d;
      if (entry.b && (!item.backdrop || item.backdrop === item.logo)) item.backdrop = entry.b;

      if (item.type === 'movie' && (entry.p || entry.r || entry.d)) {
        item._metaLoaded = true;
      }
      return true;
    },

    applyToItems(items) {
      if (!Array.isArray(items) || !items.length) return 0;
      if (!Object.keys(this.map).length) return 0;
      let hits = 0;
      for (let i = 0; i < items.length; i++) {
        if (items[i] && items[i].type !== 'live' && this.applyToItem(items[i])) {
          hits++;
        }
      }
      return hits;
    },

    clear() {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
      this.map = {};
      try {
        localStorage.removeItem(App.STORAGE_META_CACHE_KEY);
      } catch (e) {}
    },

    getCount() {
      return Object.keys(this.map).length;
    }
  };

  const EPGLocalCache = {
    maxChannels: 120,
    maxBytes: 220000,
    windowMs: 3 * 60 * 60 * 1000,

    saveFromEpgStore() {
      if (!App.EPGStore.programmesByChannel.size) return false;
      const now = Date.now();
      const horizon = now + this.windowMs;
      const progsObj = {};
      const includedIds = new Set();
      let chCount = 0;

      App.EPGStore.programmesByChannel.forEach((list, chId) => {
        if (chCount >= this.maxChannels) return;
        const compactList = [];
        for (let i = 0; i < list.length && compactList.length < 6; i++) {
          const p = list[i];
          if (p.stop > now && p.start < horizon) {
            compactList.push([
              String(p.title || '').slice(0, 90),
              String(p.desc || '').slice(0, 150),
              Math.floor(p.start / 1000),
              Math.floor(p.stop / 1000)
            ]);
          }
        }
        if (compactList.length) {
          progsObj[chId] = compactList;
          includedIds.add(chId);
          chCount++;
        }
      });

      if (!chCount) return false;

      const names = [];
      App.EPGStore.channelNameIndex.forEach((chId, normKey) => {
        if (includedIds.has(chId) && names.length < 360) {
          names.push([normKey, chId]);
        }
      });

      const payload = { v: 1, savedAt: now, names, progs: progsObj };
      let json = JSON.stringify(payload);
      if (json.length > this.maxBytes) {
        const ids = Object.keys(progsObj);
        const keep = Math.max(25, Math.floor(ids.length * (this.maxBytes / json.length) * 0.85));
        const trimmedProgs = {};
        const keepSet = new Set();
        for (let i = 0; i < keep && i < ids.length; i++) {
          trimmedProgs[ids[i]] = progsObj[ids[i]];
          keepSet.add(ids[i]);
        }
        const trimmedNames = names.filter((pair) => keepSet.has(pair[1]));
        json = JSON.stringify({ v: 1, savedAt: now, names: trimmedNames, progs: trimmedProgs });
      }

      try {
        localStorage.setItem(App.STORAGE_EPG_CACHE_KEY, json);
        return true;
      } catch (e) {
        return false;
      }
    },

    restoreToEpgStore() {
      try {
        const raw = localStorage.getItem(App.STORAGE_EPG_CACHE_KEY);
        if (!raw) return 0;
        const data = JSON.parse(raw);
        if (!data || !data.progs || typeof data.progs !== 'object') return 0;

        const now = Date.now();
        let restored = 0;
        const chIds = Object.keys(data.progs);
        for (let i = 0; i < chIds.length; i++) {
          const chId = chIds[i];
          const arr = data.progs[chId];
          if (!Array.isArray(arr)) continue;
          const valid = [];
          for (let j = 0; j < arr.length; j++) {
            const p = arr[j];
            if (!Array.isArray(p) || p.length < 4) continue;
            const start = Number(p[2]) * 1000;
            const stop = Number(p[3]) * 1000;
            if (stop > now) {
              valid.push({ channelId: chId, title: p[0], desc: p[1], start, stop });
              restored++;
            }
          }
          if (valid.length) {
            App.EPGStore.programmesByChannel.set(chId, valid);
            App.EPGStore.channelNameIndex.set(App.normalizeKey(chId), chId);
          }
        }
        if (Array.isArray(data.names)) {
          for (let i = 0; i < data.names.length; i++) {
            const pair = data.names[i];
            if (Array.isArray(pair) && pair[0] && pair[1] && App.EPGStore.programmesByChannel.has(pair[1])) {
              App.EPGStore.channelNameIndex.set(pair[0], pair[1]);
            }
          }
        }
        return restored;
      } catch (e) {
        return 0;
      }
    },

    clear() {
      try {
        localStorage.removeItem(App.STORAGE_EPG_CACHE_KEY);
      } catch (e) {}
    }
  };

  Object.assign(App, {
    CatalogDiskCache, LocalCatalogCache, MetadataCache, EPGLocalCache
  });
})(window.LuminUs = window.LuminUs || {});
